// The Still: a huge sleeping porcelain creature — one great wet eye with real lids, a soft ear, a folded hand,
// a real opening mouth with a heart glowing far inside, and stolen colours swirling through its cracks.
import * as THREE from 'three';
import { clamp } from '../../../../math/index.ts';
import { patchShader } from '../../../../shaders/index.ts';
import { TINTS } from '../../../../engine/model/index.ts';
import { BOSS } from '../../../../engine/sim/index.ts';
import type { Frame, Part } from '../../../../engine/view/index.ts';
import { INK, TIME, TINT_COLORS, awake, glow, porcelain } from '../../../../engine/view/index.ts';

/** Builds the Still's porcelain body material with stolen colours (blue, violet, etc.) swirling through its cracks. */
function stillSkinMaterial(): {
  material: THREE.MeshPhysicalMaterial;
  uniforms: {
    uStillFull: THREE.IUniform<number>;
    uStillTints: THREE.IUniform<THREE.Color[]>;
    uStillComet: THREE.IUniform<number>;
    uTime: THREE.IUniform<number>;
  };
} {
  const uniforms = {
    uStillFull: { value: 0 },
    uStillTints: { value: TINTS.map((t) => new THREE.Color(TINT_COLORS[t])) },
    uStillComet: { value: 0 },
    uTime: TIME,
  };
  const material = patchShader(porcelain(), {
    name: 'white-still-skin',
    uniforms,
    vertex: {
      after: {
        common: 'varying vec3 vStillLocal;',
        begin_vertex: 'vStillLocal = position;',
      },
    },
    fragment: {
      after: {
        common: `
varying vec3 vStillLocal;
uniform float uStillFull;
uniform vec3 uStillTints[5];
uniform float uStillComet;
uniform float uTime;
float stillCrackVein(vec3 p) {
  // Organic 3D crackle ridges across the porcelain dome so stolen blue/violet veins read plainly from every angle.
  vec3 q = p * 0.038 + vec3(sin(p.z * 0.025), cos(p.x * 0.025), sin(p.y * 0.025)) * 0.55;
  float a = abs(sin(q.x * 2.1 + cos(q.y * 1.9 + q.z * 1.3)));
  float b = abs(sin(q.z * 2.3 - sin(q.x * 1.7 - q.y * 2.1)));
  float v1 = 1.0 - smoothstep(0.0, 0.19, a);
  float v2 = 1.0 - smoothstep(0.0, 0.17, b);
  return max(v1, v2 * 0.85);
}`,
        emissivemap_fragment: `
{
  #ifdef USE_ROUGHNESSMAP
    float fineCrack = texelRoughness.r;
  #else
    float fineCrack = 0.0;
  #endif
  // Stolen colours (especially the bowl's blue and violet, plus emerald) shine plainly through cracks as it fills up.
  float band = 0.5 + 0.5 * sin(vStillLocal.y * 0.042 - uTime * 1.4 + atan(vStillLocal.z, vStillLocal.x) * 1.5);
  float band2 = 0.5 + 0.5 * cos(vStillLocal.x * 0.035 - vStillLocal.z * 0.035 + uTime * 0.9);
  vec3 coolStolen = mix(uStillTints[3], uStillTints[4], smoothstep(0.2, 0.8, band));
  vec3 lushStolen = mix(coolStolen, uStillTints[2], smoothstep(0.62, 1.0, band2) * 0.45);
  vec3 crackColor = mix(lushStolen, uStillTints[4], uStillComet * 0.75);

  float fullness = smoothstep(0.05, 0.95, uStillFull);
  float vein = max(stillCrackVein(vStillLocal), smoothstep(0.22, 0.75, fineCrack) * 0.75);
  float bellyGlow = (1.0 - smoothstep(-55.0, 45.0, vStillLocal.y)) * (0.14 + 0.2 * band);
  // Cut through the ivory diffuse layer before lighting the fissure from below.
  diffuseColor.rgb = mix(diffuseColor.rgb, crackColor * 0.22, vein * sqrt(fullness));
  totalEmissiveRadiance += crackColor * fullness * (vein * 0.94 + bellyGlow);
}`,
      },
    },
  });
  return { material, uniforms };
}

/** Builds a soft cupped porcelain ear like still-a. */
function buildEar(skin: THREE.Material, innerMat: THREE.Material, r: number): THREE.Group {
  const ear = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.SphereGeometry(r * 0.34, 28, 20), skin);
  outer.scale.set(0.42, 1.05, 0.82);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.25, r * 0.085, 14, 28), skin);
  rim.rotation.y = Math.PI / 2;
  rim.scale.set(0.84, 1.06, 1);
  rim.position.x = r * 0.06;
  const hollow = new THREE.Mesh(new THREE.SphereGeometry(r * 0.21, 20, 14), innerMat);
  hollow.scale.set(0.34, 1.02, 0.82);
  hollow.position.x = r * 0.125;
  ear.add(outer, rim, hollow);
  ear.position.set(r * 0.12, r * 0.72, -r * 0.99);
  ear.scale.setScalar(1.65);
  ear.rotation.set(-0.14, 0.42, -0.18);
  return ear;
}

/** Builds the Still's huge folded porcelain hand (rests on the floor when bare, or leans on the inner ring rim). */
function buildHand(skin: THREE.Material, r: number): THREE.Group {
  const hand = new THREE.Group();
  const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.25, r * 0.48, 8, 18), skin);
  forearm.rotation.set(0.2, 0, Math.PI / 2 - 0.12);
  forearm.position.set(-r * 0.24, r * 0.19, -r * 0.08);
  const palm = new THREE.Mesh(new THREE.SphereGeometry(r * 0.33, 28, 20), skin);
  palm.scale.set(1.21, 0.73, 1.09);
  palm.position.set(r * 0.16, r * 0.14, 0);
  hand.add(forearm, palm);

  // Four plump, soft-edged porcelain fingers curled warmly forward.
  const fingerOffsets = [
    [-0.18, 0.92, -0.14],
    [-0.06, 1.05, -0.04],
    [0.07, 1.02, 0.06],
    [0.19, 0.86, 0.16],
  ] as const;
  for (const [zOff, len, yaw] of fingerOffsets) {
    // Bend the entire finger round its middle joint. Keep a broad first knuckle,
    // narrow the crease just after it, then taper toward the tucked fingertip.
    const shape = new THREE.CapsuleGeometry(0.098, 0.37 * len, 6, 14, 8);
    const points = shape.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      const t = points.getY(i);
      const girth = 1 + 0.16 * Math.exp(-((t + 0.08) ** 2) * 340) - 0.42 * t;
      const angle = (t + 0.15) * 2.9;
      const rad = 1 / 2.9 + points.getX(i) * girth;
      points.setXYZ(
        i,
        r * (Math.sin(angle) * rad - 0.14),
        r * (Math.cos(angle) * rad - 0.29),
        -r * points.getZ(i) * girth,
      );
    }
    shape.computeVertexNormals();
    const finger = new THREE.Mesh(shape, skin);
    finger.rotation.y = yaw;
    finger.position.set(r * (0.47 - Math.abs(zOff) * 0.21), r * 0.174, r * zOff * 1.48);
    hand.add(finger);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.12, r * 0.19, 6, 14), skin);
  thumb.rotation.set(0, -0.68, 1.74);
  thumb.position.set(0.21 * r, 0.19 * r, 0.28 * r);
  hand.add(thumb);
  hand.rotation.set(0, -0.35, 0);
  return hand;
}

export class Still implements Part {
  private readonly body = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly socket = new THREE.Group();
  private readonly gaze = new THREE.Group();
  private readonly ear: THREE.Group;
  private readonly hand: THREE.Group;
  private readonly elbow: THREE.Mesh;
  private readonly upperLid: THREE.Mesh;
  private readonly lowerLid: THREE.Mesh;
  private readonly irisMesh: THREE.Mesh;
  private readonly pupilMesh: THREE.Mesh;
  private readonly smile: THREE.Mesh;
  private readonly glint: THREE.Mesh;
  private readonly mouth: THREE.Group;
  private readonly upperLip: THREE.Mesh;
  private readonly lowerLip: THREE.Mesh;
  private readonly throat: THREE.Mesh;
  private readonly heart: THREE.Mesh;
  private readonly skinUniforms: ReturnType<typeof stillSkinMaterial>['uniforms'];
  /** What it stole shows in its wet jewel iris. */
  private readonly irisMat = awake('#8d8aa0');
  private readonly nextTint = new THREE.Color();
  private readonly idleIris = new THREE.Color('#8d8aa0');
  private readonly cometTint = new THREE.Color(TINT_COLORS.violet);
  private flinch = 0;
  private worry = 0;
  private fear = 0;
  private facing = 0;
  private impactAge = 1;
  /** How far its mouth hangs open while it is out of breath. */
  private gape = 1;
  private open = 0;
  private squint = 0;
  private mouthOpen = 0.06;
  private handLift = 0;

  constructor(scene: THREE.Scene) {
    const r = BOSS.r;
    const { material: skin, uniforms } = stillSkinMaterial();
    this.skinUniforms = uniforms;

    // Seated sculpted porcelain torso/head dome with smooth silhouette from behind and sides.
    const shell = new THREE.Mesh(new THREE.SphereGeometry(r, 56, 36), skin);
    shell.scale.set(1.04, 1.08, 1.18);

    // Subtle low-profile eye-socket rim blended flush into the head so the back/side view stays handsome.
    const brow = new THREE.Mesh(new THREE.TorusGeometry(r * 0.55, r * 0.102, 12, 36), skin);
    brow.rotation.y = Math.PI / 2;
    brow.scale.set(1, 1, 0.88);
    brow.position.set(r * 0.59, r * 0.54, 0);

    // One great wet eye with glossy sclera, jewel iris, expressive pupil, and bright catchlight.
    const eyeCenter = new THREE.Vector3(r * 0.52, r * 0.54, 0);
    const white = new THREE.Mesh(new THREE.SphereGeometry(r * 0.53, 40, 28), porcelain('#fffbf4'));
    white.position.copy(eyeCenter);

    this.irisMesh = new THREE.Mesh(new THREE.SphereGeometry(r * 0.32, 32, 22), this.irisMat);
    this.irisMesh.position.set(r * 0.8, r * 0.49, 0);

    this.pupilMesh = new THREE.Mesh(new THREE.SphereGeometry(r * 0.17, 24, 16), awake(INK));
    this.pupilMesh.position.set(r * 0.98, r * 0.54, 0);

    const glint = (this.glint = new THREE.Mesh(
      new THREE.SphereGeometry(r * 0.055, 12, 8),
      glow('#fffdf8', 1.4),
    ));
    glint.position.set(r * 1.1, r * 0.64, -r * 0.11);

    // Real sculpted upper and lower porcelain eyelids.
    this.upperLid = new THREE.Mesh(
      new THREE.SphereGeometry(r * 0.585, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.54),
      skin,
    );
    this.upperLid.position.copy(eyeCenter);

    this.lowerLid = new THREE.Mesh(
      new THREE.SphereGeometry(r * 0.575, 36, 14, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44),
      skin,
    );
    this.lowerLid.position.copy(eyeCenter);

    // Real 3D opening mouth: dark recessed depth behind soft porcelain upper/lower lips, heart glowing far inside.
    this.mouth = new THREE.Group();
    this.mouth.position.set(r * 0.99, -r * 0.02, 0);

    const throatMat = new THREE.MeshStandardMaterial({
      color: '#6b1824',
      emissive: new THREE.Color('#d9381e'),
      emissiveIntensity: 0.65,
      roughness: 0.72,
      metalness: 0,
    });
    this.throat = new THREE.Mesh(new THREE.SphereGeometry(r * 0.26, 22, 16), throatMat);
    this.throat.scale.set(0.32, 0.78, 1.15);
    this.throat.position.set(r * 0.02, 0, 0);

    const lipGeo = new THREE.TorusGeometry(r * 0.26, r * 0.052, 12, 24, Math.PI);
    this.upperLip = new THREE.Mesh(lipGeo, skin);
    this.upperLip.rotation.set(0, Math.PI / 2, 0);
    this.upperLip.scale.set(1.12, 0.72, 0.85);
    this.upperLip.position.set(r * 0.13, r * 0.01, 0);

    this.lowerLip = new THREE.Mesh(lipGeo, skin);
    this.lowerLip.rotation.set(0, Math.PI / 2, Math.PI);
    this.lowerLip.scale.set(1.12, 0.72, 0.85);
    this.lowerLip.position.set(r * 0.13, -r * 0.01, 0);

    // Blazing heart sits deep inside the dark throat cavity, revealed when the mouth opens wide.
    const heart = new THREE.Shape();
    heart.moveTo(0, 0.08);
    heart.bezierCurveTo(-0.11, 0.26, -0.32, 0.055, 0, -0.16);
    heart.bezierCurveTo(0.32, 0.055, 0.11, 0.26, 0, 0.08);
    const jewel = new THREE.ExtrudeGeometry(heart, {
      depth: 0.032,
      bevelSize: 0.018,
      bevelThickness: 0.027,
      bevelSegments: 3,
      curveSegments: 12,
    });
    jewel.scale(r, r, r);
    jewel.rotateY(Math.PI / 2);
    this.heart = new THREE.Mesh(jewel, glow('#ffb332', 3.2));
    this.heart.position.set(r * 0.03, -r * 0.01, 0);

    this.mouth.add(this.throat, this.heart, this.upperLip, this.lowerLip);

    const earInner = porcelain('#f7a686');
    this.ear = buildEar(skin, earInner, r);
    this.hand = buildHand(skin, r);
    // A second section of the arm emerges from the bank below the wrist.
    this.elbow = new THREE.Mesh(new THREE.SphereGeometry(r * 0.51, 18, 14), skin);
    this.elbow.castShadow = this.elbow.receiveShadow = true;
    this.body.add(this.elbow);

    // A smile wraps the cheeks in depth as well as turning up at each end.
    const smilePath = new THREE.CatmullRomCurve3(
      [-1, -0.6, 0, 0.6, 1].map(
        (t) => new THREE.Vector3(r * (1.09 - 0.093 * t * t), r * (-0.14 + 0.19 * t * t), r * t * 0.43),
      ),
    );
    this.smile = new THREE.Mesh(new THREE.TubeGeometry(smilePath, 24, 0.035 * r, 8), porcelain('#7f3542'));

    // The bead rolls in the socket, then the brow and finally the head follow it.
    this.gaze.position.copy(eyeCenter);
    for (const part of [this.irisMesh, this.pupilMesh, glint]) {
      part.position.sub(eyeCenter);
      this.gaze.add(part);
    }
    this.socket.name = 'Still eye';
    this.socket.add(brow, white, this.gaze, this.upperLid, this.lowerLid);
    this.head.add(this.smile, shell, this.socket, this.ear);
    this.head.position.y = r * 0.72;
    this.body.add(this.head, this.hand);
    // Independent of the soft body so a locked shot never slips out of line.
    this.mouth.name = 'Still mouth';
    this.hand.name = 'Still hand';
    this.pupilMesh.name = 'Still pupil';

    // Only large silhouettes cast shadows; tiny eye parts and glowing heart skip the shadow pass.
    shell.castShadow = true;
    shell.receiveShadow = true;
    this.ear.traverse((item) => {
      if (item instanceof THREE.Mesh) item.castShadow = true;
    });
    this.hand.traverse((item) => {
      if (item instanceof THREE.Mesh) {
        item.castShadow = true;
        item.receiveShadow = true;
      }
    });
    scene.add(this.body, this.mouth);
  }

  update({ world: { boss, phase, thrown: seconds, flight }, events, dt, time, calm, greets }: Frame): void {
    // The eye cracks open before the wrist snaps forward; the hand falls
    // back to sleep before the flight camera has cleared the hollow.
    const ramp = THREE.MathUtils.smoothstep;
    const thrown = flight.lasts > 2 ? seconds : -1;
    // Meeting you it opens it a crack, thinks better of it, and then looks properly.
    const wakes =
      greets === undefined
        ? 0
        : (0.45 * ramp(greets, 0.16, 0.24) * (1 - ramp(greets, 0.3, 0.36)) + ramp(greets, 0.42, 0.52)) *
          (1 - ramp(greets, 0.86, 0.97));
    const peek = Math.max(wakes, ramp(thrown, 0, 0.07) * (1 - ramp(thrown, 0.19, 0.39)));
    const cock = ramp(thrown, 0, 0.055) * (1 - ramp(thrown, 0.055, 0.11));
    const flick = ramp(thrown, 0.055, 0.135) * (1 - ramp(thrown, 0.16, 0.4));
    const lift = ramp(thrown, 0, 0.135) * (1 - ramp(thrown, 0.17, 0.4)) * (calm ? 0.45 : 1);
    const wrist = (flick - 0.38 * cock) * (calm ? 0.45 : 1);
    const snore = phase === 'title' ? Math.max(0, Math.sin(time * 1.85)) ** 3 : 0;
    const flutter = calm ? 0 : snore * Math.sin(time * 34);
    this.impactAge += dt;
    for (const { type, size = 1 } of events) {
      // Shut, it hardly notices a bolt. Open, every one goes home.
      const force = type === 'boss-hit' ? 0.25 + 0.75 * size : type === 'boss-wound' ? 1 : 0;
      if (type === 'boss-hit' && size > 0.6) this.impactAge = 0;
      this.flinch = Math.max(this.flinch, force);
      if (type === 'ring-gone' || type === 'arc-burst') this.worry = Math.max(this.worry, 0.85);
    }
    this.flinch *= Math.exp(-8 * dt);
    this.worry *= Math.exp(-2.2 * dt);

    const isAsleep = boss.mood === 'asleep';
    const isDrinking = boss.mood === 'drinking';
    const isWarning = boss.mood === 'warning';
    const isReeling = boss.mood === 'reeling';
    const isFreed = boss.mood === 'freed';
    // Out of breath: it slumps, mouth wide open, and heaves.
    const isPanting = boss.isBare && !isWarning && boss.mood !== 'blasting' && !isFreed;
    const pant = isPanting && !calm ? Math.sin(time * 13) : 0;
    const isBlast = (isWarning && boss.act === 'blast') || boss.mood === 'blasting';
    const isAimShot = isWarning && (boss.act === 'shot' || boss.act === 'fan');
    const isComet = isWarning && boss.act === 'comet';
    const isMotes = isWarning && boss.act === 'motes';

    const wind = isWarning ? clamp(boss.since / Math.max(0.1, BOSS.warn[boss.act]), 0, 1) : 0;
    const gulp = isDrinking ? clamp(boss.since / BOSS.drinkFor, 0, 1) : 0;
    const isTurningSoon = boss.turnIn > 0 && boss.turnIn < 1.2 && !isAsleep && !isFreed;
    const isGrowingSoon = boss.growIn > 0 && boss.growIn < 1.0 && !isAsleep && !isFreed;

    // Smooth eye openness, focused squint, and mouth opening (wide for drinking/blast/bare, nearly shut otherwise).
    const wantOpen = isAsleep
      ? 0
      : isReeling
        ? 0.25
        : isFreed
          ? 0.95
          : isDrinking || isBlast || boss.isBare
            ? isPanting
              ? 0.7
              : 1.22
            : isAimShot
              ? 0.62
              : 0.9;
    const wantSquint =
      isReeling || this.flinch > 0.35 ? 0.85 : isAimShot ? 0.55 + 0.3 * wind : isComet ? 0.35 : 0;
    const wantMouth = isFreed || isAsleep ? 0 : isDrinking || isBlast || boss.isBare ? 1.05 : 0.05;
    // Unfurl onto the bank when there is no longer anything to hit.
    const relief = isFreed ? 1 - Math.exp(-boss.since * 2.2) : 0;
    const stretch = isAsleep ? 1 : isDrinking ? (1 - gulp) ** 2 : relief;
    this.body.scale.setScalar(1 + stretch * 0.84);

    const ease = 1 - Math.exp(-9 * dt);
    this.open += (wantOpen - this.open) * ease;
    this.squint += (wantSquint - this.squint) * ease;
    this.mouthOpen += (wantMouth - this.mouthOpen) * ease;
    this.handLift += ((boss.rings.length > 0 && !isFreed ? 1 : 0) - this.handLift) * (1 - Math.exp(-6 * dt));

    // Shiver before the rings reverse direction, or tremble on hit/reel.
    const shiver = calm ? 0 : (isTurningSoon ? 0.045 * (1 - boss.turnIn / 1.2) : 0) + (isReeling ? 0.035 : 0);
    const jitterX = shiver ? Math.sin(time * 58) * shiver * 35 : 0;
    const jitterZ = shiver ? Math.cos(time * 67) * shiver * 35 : 0;

    this.body.position.set(boss.x + jitterX, 0, boss.y + jitterZ);
    const sway = isFreed ? Math.sin(time * 2.1) * 0.12 : 0;
    // Map the full orbit onto the camera-facing half of the dome. A player
    // crossing directly behind pulls the eye up over the brow, never out of view.
    const tracking = 1 - stretch;
    const side = Math.cos(boss.gaze) * tracking;
    const back = Math.max(0, -Math.sin(boss.gaze)) * tracking;
    const look = 0.96 * side;
    this.facing += (look - this.facing) * (1 - Math.exp(-6 * dt));
    this.body.rotation.set(-0.09 * stretch, -Math.PI / 2 + this.facing + sway, 0);
    this.socket.rotation.y = clamp(look - this.facing, -0.36, 0.36);
    this.socket.rotation.z = 0.23 * back;
    // Read the mood even in silhouette: a drooping ear, a questioning tilt,
    // then a low crouch with the hand drawn up to guard the cheek.
    const alarm = isReeling || isBlast || (boss.isBare && !isAsleep && !isFreed) ? 1 : this.worry;
    this.fear += (alarm - this.fear) * ease;
    const drowsy = isAsleep ? 1 - peek : 0;
    const curiosity = !isWarning && !isReeling ? tracking * (1 - this.fear) : 0;
    this.gaze.rotation.set(0, 0.29 * side - 0.14 * peek, 0.54 * back + 0.1 * curiosity - 0.16 * peek);

    const lid = this.open + 0.87 * peek;
    this.irisMesh.visible = this.pupilMesh.visible = this.glint.visible = lid > 0.3;

    // Eyelids: upper lid opens/closes, lower lid rises on squint/wince/smile.
    this.upperLid.rotation.z = -0.12 + lid * 1.08 - this.squint * 0.42 - this.flinch * 0.55;
    this.lowerLid.rotation.z = -0.46 * lid + this.squint * 0.15 + relief * 0.16 - this.flinch * 0.3;

    // Pupil dilates in wonder/drinking, narrows when aiming/locked.
    const pupilScale =
      isFreed || isDrinking
        ? 1.18
        : isAimShot && boss.isLocked
          ? 0.72
          : 0.95 + 0.12 * curiosity - 0.19 * this.fear;
    this.pupilMesh.scale.setScalar(pupilScale);

    // Stolen colours swirl in the iris and through the body's porcelain cracks, brightening as it fills up.
    const at = (time * (isDrinking ? 4.8 : isComet ? 1.8 : 0.42)) % TINTS.length;
    const low = Math.floor(at);
    this.irisMat.color
      .set(TINT_COLORS[TINTS[low]!])
      .lerp(this.nextTint.set(TINT_COLORS[TINTS[(low + 1) % TINTS.length]!]), at - low);
    if (isComet) this.irisMat.color.lerp(this.cometTint, 0.75);
    this.irisMat.color.lerp(this.idleIris, clamp(1 - boss.full, 0, 1) * (isFreed ? 0.25 : 0.85));
    this.skinUniforms.uStillFull.value = isFreed ? 0 : boss.full;
    this.skinUniforms.uStillComet.value = isComet ? 1 : 0;

    // Expressive body squash/stretch: heavy sleep breath, wide inhale gulp, lean-in aim, puff for motes, hit wince.
    const breath = 1 + (isAsleep ? 0.036 : 0.022) * Math.sin(time * (isAsleep ? 1.05 : 2.3));
    const puff = isMotes ? 0.1 * wind * (0.7 + 0.3 * Math.sin(time * 16)) : 0;
    const growPulse = isGrowingSoon ? 0.06 * Math.sin(time * 24) : 0;
    const blastGulp = isBlast ? 0.16 * wind : 0;
    const aimLean = isAimShot ? 0.09 * wind : 0;

    this.head.scale.set(
      (1 + aimLean - 0.1 * blastGulp + 0.15 * gulp + puff + growPulse) * breath + 0.11 * this.flinch,
      (1 + 0.16 * blastGulp + 0.15 * gulp + puff * 0.6) * breath - 0.14 * this.flinch,
      (1 + 0.12 * blastGulp + 0.16 * gulp + puff + growPulse) * breath + 0.08 * this.flinch,
    );
    this.head.scale.y *=
      1.14 +
      0.065 * snore -
      0.05 * wrist -
      this.worry * 0.12 -
      (isReeling ? 0.16 : isPanting ? 0.1 : 0) -
      0.055 * pant;
    this.head.scale.x *= 1 + 0.04 * pant;
    // A squash, an overshoot, then two diminishing ripples. Compensate along
    // the other axes to conserve the volume of the porcelain shell.
    const wobble =
      calm || this.impactAge >= 1
        ? 0
        : 0.17 * Math.exp(-5.5 * this.impactAge) * Math.sin(31 * this.impactAge);
    const spread = 1 / Math.sqrt(1 - wobble);
    this.head.scale.x *= spread;
    this.head.scale.z *= spread;
    this.head.scale.y *= 1 - wobble;
    this.head.rotation.x = relief * 0.13 - this.fear * 0.21 + 0.24 * curiosity + 0.55 * wobble;
    this.head.rotation.z =
      0.14 * stretch -
      0.1 * drowsy +
      0.1 * this.fear +
      (isBlast ? 0.16 * wind : 0) -
      (isAimShot ? 0.08 * wind : 0) -
      (isComet ? 0.11 * wind : 0) +
      (isDrinking ? 0.14 * gulp : 0) +
      this.flinch * 0.22;

    // Real 3D mouth opening: warm red heart-lit depth when open; soft, closed smile when freed.
    this.smile.visible = isFreed;
    this.mouth.visible = !isFreed;
    const openFrac = clamp(this.mouthOpen + 0.38 * snore + 0.055 * flutter, 0.0, 1.15);
    const lipSpread = openFrac * BOSS.r * 0.085;
    const reach = boss.r * this.body.scale.x;
    this.mouth.position.set(
      boss.x + Math.cos(boss.gaze) * reach,
      0.7 * reach,
      boss.y + Math.sin(boss.gaze) * reach,
    );
    this.mouth.rotation.set(0, -boss.gaze, isBlast ? 0.26 : 0);
    this.gape += ((isPanting ? 1.5 : 1) - this.gape) * ease;
    this.mouth.scale.copy(this.body.scale).multiplyScalar(this.gape + 0.08 * pant);
    this.upperLip.position.x = this.lowerLip.position.x = BOSS.r * (0.13 + 0.08 * openFrac);
    this.upperLip.position.y = lipSpread;
    this.lowerLip.position.y = -lipSpread;
    this.upperLip.scale.set(1.12, 0.2 + openFrac * 0.68, 0.85);
    this.lowerLip.scale.set(1.12, 0.2 + openFrac * 0.68, 0.85);
    this.throat.visible = openFrac > 0.12;
    this.throat.scale.set(0.19, 0.12 + openFrac * 0.72, 0.82 + openFrac * 0.35);
    const throatMat = this.throat.material as THREE.MeshStandardMaterial;
    throatMat.emissiveIntensity = boss.isBare || isBlast ? 1.15 : 0.65;

    const showHeart = !isAsleep && openFrac > 0.22;
    this.heart.visible = showHeart;
    if (showHeart) {
      const pulse =
        boss.isBare || isBlast ? 1.05 + 0.18 * Math.sin(time * 22) : 0.78 + 0.08 * Math.sin(time * 6);
      this.heart.scale.setScalar(clamp((openFrac - 0.18) * 1.15, 0.28, 1.1) * pulse);
      this.heart.position.x = BOSS.r * (isBlast ? 0.104 : 0.081);
    }

    // Ear perks up in wonder/listening, pins back on wince/worry.
    this.ear.position.y = BOSS.r * (0.72 - 0.22 * drowsy + 0.19 * curiosity - 0.33 * this.fear);
    this.ear.rotation.z = -0.18 + (isFreed || isDrinking ? 0.18 : 0) - this.flinch * 0.35 - this.worry * 0.16;
    this.ear.rotation.x =
      -0.14 + 0.06 * flutter - 0.24 * peek - 0.28 * stretch + 0.18 * curiosity - 0.51 * this.fear + wobble;
    this.ear.rotation.y = 0.22 + this.socket.rotation.y + Math.sin(time * (isAsleep ? 1.05 : 2.5)) * 0.06;

    // Folded hand rests on the floor when bare, and leans warmly on top of the inner ring rim when rings are up.
    const curl = this.worry + (isGrowingSoon ? 1 - boss.growIn : 0);
    this.hand.scale.setScalar(1.29 + stretch * 0.96 - curl * 0.13);
    const restY = 12 + this.handLift * 20 + curl * 14 + 39 * this.fear;
    const restZ = BOSS.r * (1.02 + stretch * 0.64);
    this.hand.position.set(
      BOSS.r * (0.16 + stretch * 0.29 + wrist * 0.58),
      restY +
        197 * lift +
        (isAsleep ? 3 * Math.sin(time * 1.05) : 0) +
        (boss.isLocked ? 5 : 0) +
        this.flinch * 12,
      restZ - BOSS.r * (0.16 * wrist + 0.09 * this.fear),
    );
    this.hand.rotation.set(
      this.handLift * 0.12,
      0.15 - stretch * 0.58 + 0.78 * wrist,
      1.36 * lift +
        0.38 * this.fear +
        this.flinch * 0.22 -
        (boss.isLocked ? 0.08 : 0) +
        (isFreed ? 0.06 * Math.sin(time * 2.1) : 0),
    );

    // Follow the bent wrist with a planted elbow. Its lower end remains
    // inside the bank even at the high point of the launch.
    this.elbow.visible = lift > 0;
    if (this.elbow.visible) {
      const height = this.hand.position.y;
      this.elbow.position.set(this.hand.position.x - 0.27 * height, height * 0.47, this.hand.position.z);
      this.elbow.rotation.z = -0.28;
      this.elbow.scale.set(1, (1.27 * height) / BOSS.r, 1);
    }
  }
}
