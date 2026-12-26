// What runs over the floor of the Music Box, and what is about to: chords and drumbeats, notes on their way down, the edge
// that will scrape, and the way a blade will fly. What the floor shows is what is hit.
import * as THREE from 'three';
import { clamp } from '../../../math/index.ts';
import { TINTS } from '../../../engine/model/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { TIME, TINT_COLORS, awake } from '../../../engine/view/index.ts';
import type { Hum } from '../sim/index.ts';
import { DRUMMER, HUM, flightOf } from '../sim/index.ts';

const NOTES = 14;
const STEPS = 48;

export class Marks implements Part {
  private readonly hum: Pick<Hum, 'box' | 'mood' | 'act'>;
  private readonly rings: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  private readonly spots: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  private readonly notes: THREE.Group[];
  private readonly sweep: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly paths: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  private readonly track: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(scene: THREE.Scene, hum: Pick<Hum, 'box' | 'mood' | 'act'>) {
    this.hum = hum;
    const flat = (r: number): THREE.BufferGeometry => new THREE.CircleGeometry(r, 72).rotateX(-Math.PI / 2);
    this.rings = Array.from(
      { length: 8 },
      () => new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 96, 6), ringStuff()),
    );
    this.spots = Array.from({ length: NOTES }, () => new THREE.Mesh(flat(HUM.noteR), spotStuff()));
    this.notes = this.spots.map(() => noteToy());
    this.sweep = new THREE.Mesh(flat(HUM.scrapeTo), sweepStuff());
    this.paths = [0, 1].map(() => new THREE.Mesh(pathShape(), pathStuff()));
    this.track = new THREE.Mesh(new THREE.RingGeometry(420, 620, 128, 1).rotateX(-Math.PI / 2), trackStuff());
    this.sweep.position.y = this.track.position.y = 20;
    for (const mesh of [...this.rings, ...this.spots, this.sweep, ...this.paths, this.track]) {
      mesh.renderOrder = 3;
      mesh.frustumCulled = mesh.visible = false;
      scene.add(mesh);
    }
    scene.add(...this.notes);
  }

  update({ world, time }: Frame): void {
    const { box, mood, act } = this.hum;
    const { boss } = world;
    this.rings.forEach((mesh, i) => {
      const ripple = box.ripples[box.ripples.length - 1 - i];
      mesh.visible = !!ripple;
      if (!ripple) return;
      mesh.position.set(ripple.x, 0, ripple.y);
      const { uR, uFade, uTint, uYours } = mesh.material.uniforms;
      uR!.value = ripple.r;
      uFade!.value = clamp((ripple.to - ripple.r) / (ripple.isYours ? 140 : 40), 0, 1);
      uYours!.value = ripple.isYours ? 1 : 0;
      (uTint!.value as THREE.Color).set(TINT_COLORS[TINTS[ripple.tint]!]);
    });
    this.spots.forEach((mesh, i) => {
      const note = box.notes[i];
      const toy = this.notes[i]!;
      mesh.visible = toy.visible = !!note;
      if (!note) return;
      const share = 1 - note.in / HUM.noteFalls;
      mesh.position.set(note.x, 18, note.y);
      mesh.material.uniforms.uFill!.value = share;
      toy.position.set(note.x, 40 + 620 * (1 - share * share), note.y);
      toy.rotation.set(0.35 * Math.sin(time * 5 + i), time * 3 + i, 0.3);
      toy.scale.setScalar(1.15);
      const tint = TINT_COLORS[TINTS[note.tint]!];
      toy.traverse((part) => {
        if (part instanceof THREE.Mesh) (part.material as THREE.MeshPhysicalMaterial).color.set(tint);
      });
    });
    const { scrape } = box;
    this.sweep.visible = !!scrape;
    if (scrape) {
      const { uFrom, uWay, uFill, uAt, uLock } = this.sweep.material.uniforms;
      uFrom!.value = scrape.from;
      uWay!.value = scrape.way;
      uFill!.value = mood === 'winding' ? clamp(boss.since / HUM.warn.scrape, 0, 1) : 1;
      uAt!.value = mood === 'scraping' ? scrape.at : -1;
      uLock!.value = boss.isLocked || mood === 'scraping' ? 1 : 0;
    }
    this.paths.forEach((mesh, i) => {
      const aim = act === 'throw' ? (box.aims[i] ?? box.thrown[i]) : undefined;
      mesh.visible = !!aim;
      if (!aim) return;
      layPath(mesh.geometry, aim);
      const flying = 'since' in aim ? (aim as { since: number }).since / HUM.flies : -1;
      mesh.material.uniforms.uFill!.value = clamp(boss.since / HUM.warn.throw, 0, 1);
      mesh.material.uniforms.uAt!.value = flying;
    });
    this.track.visible = mood === 'falling';
    this.track.material.uniforms.uSpun!.value = box.spun;
  }
}

function layPath(geometry: THREE.BufferGeometry, aim: { angle: number; way: number }): void {
  const at = geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i <= STEPS; i++) {
    const here = flightOf(aim, i / STEPS);
    const next = flightOf(aim, i / STEPS + 0.01);
    const [dx, dy] = [next.x - here.x, next.y - here.y];
    const long = Math.hypot(dx, dy) || 1;
    const half = HUM.bladeR;
    at.setXYZ(i * 2, here.x - (dy / long) * half, 20, here.y + (dx / long) * half);
    at.setXYZ(i * 2 + 1, here.x + (dy / long) * half, 20, here.y - (dx / long) * half);
  }
  at.needsUpdate = true;
}

function pathShape(): THREE.BufferGeometry {
  const index: number[] = [];
  const uv: number[] = [];
  for (let i = 0; i <= STEPS; i++) {
    uv.push(i / STEPS, 0, i / STEPS, 1);
    if (i < STEPS) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((STEPS + 1) * 6), 3))
    .setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    .setIndex(index);
}

/** A fat quaver. */
function noteToy(): THREE.Group {
  const stuff = awake('#ffffff');
  const head = new THREE.Mesh(new THREE.SphereGeometry(20, 22, 16).scale(1.25, 0.9, 0.9), stuff);
  head.rotation.z = 0.35;
  const stem = new THREE.Mesh(new THREE.CapsuleGeometry(4.2, 58, 6, 12), stuff);
  stem.position.set(20, 32, 0);
  const flag = new THREE.Mesh(new THREE.CapsuleGeometry(5.5, 22, 6, 12), stuff);
  flag.position.set(29, 56, 0);
  flag.rotation.z = 0.75;
  const toy = new THREE.Group();
  toy.add(head, stem, flag);
  toy.traverse((part) => (part.castShadow = true));
  toy.visible = false;
  return toy;
}

const FLAT_VERTEX = `
varying vec2 vAt;
void main() {
  vAt = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;
const flatStuff = (
  uniforms: Record<string, { value: unknown }>,
  fragmentShader: string,
  vertexShader = FLAT_VERTEX,
): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { ...uniforms, uTime: TIME },
    vertexShader,
    fragmentShader,
  });

const spotStuff = (): THREE.ShaderMaterial =>
  flatStuff(
    { uFill: { value: 0 } },
    `
uniform float uFill;
varying vec2 vAt;
void main() {
  float r = length(vAt) / ${HUM.noteR.toFixed(1)};
  float rim = smoothstep(.86, .9, r) * (1. - smoothstep(.96, 1., r));
  float filled = 1. - smoothstep(uFill - .03, uFill, r);
  vec3 col = mix(vec3(1., .3, .12), vec3(1., .85, .4), rim * .4 + smoothstep(.85, 1., uFill) * .5);
  gl_FragColor = vec4(col, max(rim, .14 + .42 * filled) * (1. - smoothstep(.98, 1., r)));
  #include <colorspace_fragment>
}`,
  );

const sweepStuff = (): THREE.ShaderMaterial =>
  flatStuff(
    {
      uFrom: { value: 0 },
      uWay: { value: 1 },
      uFill: { value: 0 },
      uAt: { value: -1 },
      uLock: { value: 0 },
    },
    `
uniform float uFrom, uWay, uFill, uAt, uLock, uTime;
varying vec2 vAt;
void main() {
  float r = length(vAt);
  float along = (atan(vAt.y, vAt.x) - uFrom) * uWay;
  along = mod(along + .6, 6.2831853) - .6;
  float total = ${HUM.scrapes.toFixed(3)};
  float on = smoothstep(-${HUM.scrapeHalf.toFixed(2)}, -${(HUM.scrapeHalf - 0.03).toFixed(2)}, along) * (1. - smoothstep(total, total + .04, along));
  float edgeR = smoothstep(${(HUM.scrapeTo - 16).toFixed(1)}, ${(HUM.scrapeTo - 12).toFixed(1)}, r);
  // Big arrows, the way it will go.
  float run = fract(along * 2.2 - uTime * 1.4 + abs(r - 400.) / 330.);
  float arrow = smoothstep(0., .06, run) * (1. - smoothstep(.34, .42, run)) * smoothstep(250., 270., r) * (1. - smoothstep(560., 580., r));
  float filled = 1. - smoothstep(uFill * total - .05, uFill * total, along);
  vec3 col = mix(vec3(1., .5, .14), vec3(1., .16, .1), uLock);
  float alpha = on * max(max(.1 + .16 * filled, edgeR * .8), arrow * mix(.35, .85, filled));
  if (uAt >= 0.) {
    // The edge itself: white-hot, with sparks trailing after it.
    float edge = uAt * total;
    float behind = edge - along;
    float hot = 1. - smoothstep(.0, ${HUM.scrapeHalf.toFixed(2)}, abs(behind));
    float tail = step(0., behind) * exp(-behind * 5.) * (.55 + .45 * sin(r * .16 + uTime * 60.));
    alpha = on * max(max(.1 * step(behind, 0.), hot), tail * .8);
    col = mix(vec3(1., .3, .08), vec3(1., .96, .8), hot);
  }
  alpha *= smoothstep(120., 200., r) * (1. - smoothstep(${(HUM.scrapeTo - 3).toFixed(1)}, ${HUM.scrapeTo.toFixed(1)}, r));
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}`,
  );

const pathStuff = (): THREE.ShaderMaterial =>
  flatStuff(
    { uFill: { value: 0 }, uAt: { value: -1 } },
    `
uniform float uFill, uAt, uTime;
varying vec2 vAt;
void main() {
  float across = abs(vAt.y - .5) * 2.;
  float run = fract(vAt.x * 16. + across * .5 - uTime * 1.5);
  float arrow = smoothstep(0., .08, run) * (1. - smoothstep(.42, .5, run)) * (1. - smoothstep(.7, .76, across));
  float filled = 1. - smoothstep(uFill - .02, uFill, vAt.x);
  float alpha = max(max(.12 + .16 * filled, smoothstep(.86, .92, across) * .85), arrow * mix(.3, .9, filled));
  // Behind it the way is clear again.
  alpha *= step(uAt, vAt.x);
  gl_FragColor = vec4(1., .3, .12, alpha);
  #include <colorspace_fragment>
}`,
    `
varying vec2 vAt;
void main() {
  vAt = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
  );

/** Round it goes, all colours, and fills as Old Hum gets its spin back. */
const trackStuff = (): THREE.ShaderMaterial =>
  flatStuff(
    { uSpun: { value: 0 } },
    `
uniform float uSpun, uTime;
varying vec2 vAt;
void main() {
  float r = length(vAt);
  float turn = atan(vAt.y, vAt.x) / 6.2831853;
  float across = abs(r - 520.) / 100.;
  float run = fract(turn * 26. - uTime * (1. + 2.4 * uSpun) + across * .55);
  float arrow = smoothstep(0., .08, run) * (1. - smoothstep(.44, .52, run)) * (1. - smoothstep(.5, .56, across));
  vec3 rainbow = .55 + .45 * cos(6.2831853 * (turn * 2. - uTime * .15 + vec3(0., .33, .67)));
  float lit = 1. - smoothstep(uSpun - .02, uSpun, fract(turn + .25));
  float rim = smoothstep(.9, .94, across) * (1. - smoothstep(.97, 1., across));
  vec3 col = mix(vec3(1.), rainbow, .75);
  gl_FragColor = vec4(col, max(arrow * (.55 + .4 * lit), max(rim * .8, lit * .35)));
  #include <colorspace_fragment>
}`,
  );

const ringStuff = (): THREE.ShaderMaterial =>
  flatStuff(
    {
      uR: { value: 1 },
      uFade: { value: 1 },
      uYours: { value: 0 },
      uTint: { value: new THREE.Color() },
    },
    `
uniform float uFade, uYours;
uniform vec3 uTint;
varying float vHigh, vAcross;
void main() {
  vec3 theirs = mix(vec3(.55, .02, .1), vec3(1., .24, .12), smoothstep(.05, .5, vHigh));
  theirs = mix(theirs, vec3(1., .95, .85), smoothstep(.7, .92, vHigh));
  vec3 yours = mix(uTint, vec3(1.), smoothstep(.35, .9, vHigh) * .85);
  float edge = 1. - smoothstep(.8, 1., abs(vAcross));
  gl_FragColor = vec4(mix(theirs, yours, uYours), uFade * edge * mix(1., .85, uYours));
  #include <colorspace_fragment>
}`,
    `
uniform float uR, uYours, uTime;
varying float vHigh, vAcross;
void main() {
  float angle = uv.x * 6.2831853;
  float across = uv.y * 2. - 1.;
  float wide = mix(${DRUMMER.half.toFixed(1)}, 42., uYours);
  float bump = pow(max(0., 1. - across * across), 1.2);
  // A drum's ring rattles, a chord's rolls.
  float shape = mix(1. + .25 * sin(angle * 28.), 1. + .4 * sin(angle * 7. + uTime * 9.), uYours);
  float r = uR + across * wide * 1.25;
  vHigh = bump * shape * .8;
  vAcross = across;
  gl_Position = projectionMatrix * viewMatrix * (modelMatrix * vec4(cos(angle) * r, 14. + bump * shape * mix(20., 30., uYours), sin(angle) * r, 1.));
}`,
  );
