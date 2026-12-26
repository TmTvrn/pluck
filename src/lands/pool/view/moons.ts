// The moons: round lamps of pearl with dimples in them, each on its own fine line round Gulp. The more often one has been
// knocked, the more of the colour inside shows. One that Gulp has thrown glows like a coal.
import * as THREE from 'three';
import { clamp } from '../../../math/index.ts';
import { patchShader } from '../../../shaders/index.ts';
import { TINTS } from '../../../engine/model/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { TIME, TINT_COLORS, porcelain } from '../../../engine/view/index.ts';
import type { Pool } from '../sim/index.ts';
import { GULP, MOON } from '../sim/index.ts';

const MOST = 16;
const HIGH = 50;

export class Moons implements Part {
  private readonly pool: Pool;
  private readonly balls: THREE.InstancedMesh;
  private readonly heat: THREE.InstancedBufferAttribute;
  private readonly lines: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
  private readonly mark: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly tide: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly waves: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  private readonly turns = new Map<number, THREE.Quaternion>();
  private readonly place = new THREE.Matrix4();
  private readonly step = new THREE.Quaternion();
  private readonly axis = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly tint = new THREE.Color();

  constructor(scene: THREE.Scene, pool: Pool) {
    this.pool = pool;
    const ball = dimpled();
    this.heat = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3);
    ball.setAttribute('aState', this.heat);
    this.balls = new THREE.InstancedMesh(ball, moonStuff(), MOST);
    for (let i = 0; i < MOST; i++) this.balls.setColorAt(i, this.tint);
    this.balls.castShadow = true;
    this.balls.frustumCulled = false;
    this.lines = MOON.radii.map((r) => {
      const line = new THREE.Mesh(
        new THREE.TorusGeometry(r, 1.8, 6, 160).rotateX(Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: '#e9fbff', transparent: true, opacity: 0.6, depthWrite: false }),
      );
      line.position.y = 13;
      line.renderOrder = 2;
      return line;
    });
    this.mark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), laneStuff());
    this.tide = new THREE.Mesh(new THREE.RingGeometry(GULP.tideFrom, GULP.tideTo, 128, 1), gapStuff());
    this.tide.rotation.x = -Math.PI / 2;
    this.waves = [0, 1, 2].map(() => new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 160, 8), waveStuff()));
    for (const mesh of [this.mark, this.tide, ...this.waves]) {
      mesh.frustumCulled = mesh.visible = false;
      mesh.renderOrder = 3;
    }
    scene.add(this.balls, ...this.lines, this.mark, this.tide, ...this.waves);
  }

  update({ world, dt }: Frame): void {
    const { moons, fall, gaps, tides } = this.pool;
    this.balls.count = moons.length;
    this.balls.visible = moons.length > 0;
    moons.slice(0, MOST).forEach((moon, i) => {
      let turn = this.turns.get(moon.id);
      if (!turn) this.turns.set(moon.id, (turn = new THREE.Quaternion()));
      // It rolls the way it goes.
      const r = MOON.radii[moon.place]!;
      const round = MOON.speeds[moon.place]! * r;
      const [vx, vy] = moon.isLoose
        ? [moon.vx, moon.vy]
        : [-Math.sin(moon.angle) * round, Math.cos(moon.angle) * round];
      const speed = Math.hypot(vx, vy);
      this.axis.set(vy / (speed || 1), 0, -vx / (speed || 1));
      turn.premultiply(this.step.setFromAxisAngle(this.axis, (speed / MOON.r) * dt));
      const grown = clamp(moon.grown, 0, 1);
      const pop = grown < 1 ? grown * (1 + 0.5 * Math.sin(grown * Math.PI)) : 1;
      const jolt = 1 + 0.16 * moon.jolt * Math.sin(moon.jolt * 14);
      const isNext = fall?.moon === moon ? 1 : 0;
      const shiver = isNext ? 3 * Math.sin(world.time * 70) : 0;
      this.at.set(moon.x + shiver, HIGH - 90 * (1 - grown) ** 2, moon.y);
      this.place.compose(this.at, turn, this.size.setScalar(MOON.r * pop * jolt));
      this.balls.setMatrixAt(i, this.place);
      this.balls.setColorAt(i, this.tint.set(TINT_COLORS[TINTS[moon.tint]!]));
      const hurt = moon.isLoose ? 1 : 1 - moon.holds / MOON.holds;
      this.heat.setXYZ(i, hurt, Math.max(isNext * 0.8, clamp(moon.hot * 3, 0, 1)), moon.jolt);
    });
    this.balls.instanceMatrix.needsUpdate = this.heat.needsUpdate = true;
    if (this.balls.instanceColor) this.balls.instanceColor.needsUpdate = true;
    if (this.turns.size > 40) this.turns.clear();
    this.lines.forEach((line, place) => {
      const on = moons.some((moon) => moon.place === place && !moon.isLoose);
      line.material.opacity += ((on ? 0.55 : 0) - line.material.opacity) * (1 - Math.exp(-5 * dt));
      line.visible = line.material.opacity > 0.02;
    });

    const { boss } = world;
    const warned = clamp(boss.since / GULP.warn.moonfall, 0, 1);
    this.mark.visible = !!fall && boss.mood === 'warning';
    if (fall && this.mark.visible) {
      const long = GULP.thrown * MOON.hot;
      this.mark.position.set(
        fall.moon.x + (Math.cos(fall.angle) * long) / 2,
        19,
        fall.moon.y + (Math.sin(fall.angle) * long) / 2,
      );
      this.mark.scale.set(long, 1, MOON.r * 2.2);
      this.mark.rotation.y = -fall.angle;
      this.mark.material.uniforms.uFill!.value = warned;
      this.mark.material.uniforms.uLock!.value = boss.isLocked ? 1 : 0;
    }
    const flood = tides[tides.length - 1];
    const shown = gaps.length ? gaps : flood?.gaps;
    this.tide.visible = !!shown;
    if (shown) {
      const { uGaps, uFill, uFade } = this.tide.material.uniforms;
      (uGaps!.value as THREE.Vector2).set(shown[0]!, shown[1]!);
      uFill!.value = gaps.length ? clamp(boss.since / GULP.warn.tide, 0, 1) : 1;
      uFade!.value = gaps.length ? 1 : clamp((GULP.tideTo - flood!.r) / 400, 0, 1);
    }
    this.waves.forEach((mesh, i) => {
      const at = tides[i];
      mesh.visible = !!at;
      if (!at) return;
      mesh.material.uniforms.uR!.value = at.r;
      (mesh.material.uniforms.uGaps!.value as THREE.Vector2).set(at.gaps[0]!, at.gaps[1]!);
      mesh.material.uniforms.uFade!.value = clamp((GULP.tideTo - at.r) / 120, 0, 1);
    });
  }
}

function dimpled(): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(1, 52, 34);
  const at = geometry.getAttribute('position');
  const dents: [THREE.Vector3, number][] = Array.from({ length: 15 }, (_, i) => {
    // Spread like the seeds of a sunflower.
    const y = 1 - ((i + 0.5) / 15) * 2;
    const angle = i * 2.39996;
    const wide = Math.sqrt(1 - y * y);
    return [
      new THREE.Vector3(Math.cos(angle) * wide, y, Math.sin(angle) * wide),
      0.2 + 0.17 * ((i * 7) % 5) * 0.4,
    ];
  });
  const p = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i).normalize();
    let r = 1;
    for (const [middle, wide] of dents) {
      const off = p.angleTo(middle) / wide;
      if (off < 1.5) r += off < 1 ? -0.1 * (1 - off * off) + 0.028 * off ** 6 : 0.028 * (1.5 - off) * 2;
    }
    at.setXYZ(i, p.x * r, p.y * r, p.z * r);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function moonStuff(): THREE.MeshPhysicalMaterial {
  return patchShader(porcelain('#ffffff'), {
    name: 'gulp-moon',
    uniforms: { uTime: TIME },
    vertex: {
      after: {
        common: 'attribute vec3 aState;\nvarying vec3 vState, vBall;',
        begin_vertex: 'vState = aState;\nvBall = position;',
      },
    },
    fragment: {
      after: {
        common: 'uniform float uTime;\nvarying vec3 vState, vBall;',
        color_fragment: `
  vec3 inside = diffuseColor.rgb;
  float dent = 1. - smoothstep(.9, 1.0, length(vBall));
  float veins = sin(vBall.x * 7. + sin(vBall.y * 9.) * 1.4) * sin(vBall.z * 8. + sin(vBall.x * 6.) * 1.3);
  float open = smoothstep(1. - vState.x * 1.25, 1.12 - vState.x * 1.1, 1. - abs(veins));
  vec3 pearl = mix(vec3(1., .96, .86), vec3(.72, .8, .98), .5 - .5 * vBall.y);
  diffuseColor.rgb = mix(pearl, inside, clamp(max(open * step(.01, vState.x), dent * .85), 0., 1.));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .16, .04), vState.y * .9);`,
        lights_fragment_end: `
  // Lamps: they give a little light of their own.
  reflectedLight.indirectDiffuse += diffuseColor.rgb * (.42 + .4 * vState.z);
  reflectedLight.indirectDiffuse += vec3(1., .3, .06) * vState.y * (.7 + .3 * sin(uTime * 30.));`,
      },
    },
  });
}

const GAPS = `
uniform vec2 uGaps;
float gapAt(float angle) {
  vec2 off = abs(mod(vec2(angle) - uGaps + 3.14159265, 6.2831853) - 3.14159265);
  return min(off.x, off.y);
}`;

/** Two green ways through what is about to turn red. */
function gapStuff(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uGaps: { value: new THREE.Vector2() },
      uFill: { value: 0 },
      uFade: { value: 1 },
      uTime: TIME,
    },
    vertexShader: `
varying vec2 vAt;
void main() {
  vec4 at = modelMatrix * vec4(position, 1.);
  vAt = at.xz;
  at.y = 17.;
  gl_Position = projectionMatrix * viewMatrix * at;
}`,
    fragmentShader: `${GAPS}
uniform float uFill, uFade, uTime;
varying vec2 vAt;
void main() {
  float r = length(vAt);
  float off = gapAt(atan(vAt.y, vAt.x));
  float half_ = ${GULP.gap.toFixed(3)};
  float soft = 2.5 / r;
  float inGap = 1. - smoothstep(half_ - soft, half_ + soft, off);
  float edge = 1. - smoothstep(4. / r, 7. / r, abs(off - half_));
  float reach = (r - ${GULP.tideFrom.toFixed(1)}) / ${(GULP.tideTo - GULP.tideFrom).toFixed(1)};
  float filled = 1. - smoothstep(uFill - .02, uFill, reach);
  // Arrows run in through the gaps.
  float run = fract(r / 95. + uTime * 1.2 + off * 1.4);
  float arrow = smoothstep(0., .08, run) * (1. - smoothstep(.36, .44, run)) * (1. - smoothstep(half_ * .45, half_ * .6, off));
  vec3 col = mix(vec3(1., .12, .1), vec3(.3, 1., .75), max(inGap, edge));
  float alpha = mix(.18 + .3 * filled, .1 + .6 * arrow, inGap);
  alpha = max(alpha, edge * .95);
  alpha *= smoothstep(0., .05, reach) * (1. - smoothstep(.9, 1., reach));
  gl_FragColor = vec4(col, alpha * uFade);
  #include <colorspace_fragment>
}`,
  });
}

/** The tide itself: a wall of water with two doors in it. */
function waveStuff(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uR: { value: 1 },
      uFade: { value: 1 },
      uGaps: { value: new THREE.Vector2() },
      uTime: TIME,
    },
    transparent: true,
    side: THREE.DoubleSide,
    vertexShader: `${GAPS}
uniform float uR, uTime;
varying float vHigh, vAcross, vOff;
void main() {
  float angle = uv.x * 6.2831853 - 3.14159265;
  float across = uv.y * 2. - 1.;
  float off = gapAt(angle);
  float wall = smoothstep(${GULP.gap.toFixed(3)}, ${(GULP.gap + 0.13).toFixed(3)}, off);
  float crest = 44. + 7. * sin(angle * 19. + uTime * 5.) + 5. * sin(angle * 43. - uTime * 7.);
  float bump = pow(max(0., 1. - across * across), .9) * crest * wall;
  // It leans over the way it runs.
  float r = uR + across * 26. + bump * .35;
  vHigh = bump / 50.;
  vAcross = across;
  vOff = off;
  gl_Position = projectionMatrix * viewMatrix * vec4(cos(angle) * r, 13. + bump, sin(angle) * r, 1.);
}`,
    fragmentShader: `
uniform float uFade;
varying float vHigh, vAcross, vOff;
void main() {
  if (vOff < ${GULP.gap.toFixed(3)}) discard;
  vec3 col = mix(vec3(.5, .02, .12), vec3(1., .22, .14), smoothstep(.08, .55, vHigh));
  col = mix(col, vec3(1., .95, .88), smoothstep(.72, .95, vHigh));
  col = mix(col, vec3(.12, .02, .1), smoothstep(.84, .98, abs(vAcross)));
  gl_FragColor = vec4(col, uFade);
  #include <colorspace_fragment>
}`,
  });
}

/** Where a moon is about to fly. */
function laneStuff(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uFill: { value: 0 }, uLock: { value: 0 } },
    vertexShader: `
varying vec2 vAt;
void main() {
  vAt = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
    fragmentShader: `
uniform float uFill, uLock;
varying vec2 vAt;
void main() {
  float across = abs(vAt.y - .5) * 2.;
  float run = fract(vAt.x * 9. + across * .42);
  float arrow = smoothstep(0., .06, run) * (1. - smoothstep(.42, .5, run)) * (1. - smoothstep(.74, .8, across));
  float filled = 1. - smoothstep(uFill - .02, uFill, vAt.x);
  float edge = smoothstep(.88, .93, across);
  vec3 col = mix(vec3(1., .4, .1), vec3(1., .14, .1), uLock);
  float alpha = max(max(.14 + .2 * filled, edge * .8), arrow * mix(.4, .95, filled));
  gl_FragColor = vec4(col, alpha * (1. - smoothstep(.86, 1., vAt.x)));
  #include <colorspace_fragment>
}`,
  });
}
