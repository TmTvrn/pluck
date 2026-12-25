// The Still: a huge sleeping porcelain creature — one great wet eye with real lids, a soft ear, a folded hand,
// a small mouth, a glowing heart, and stolen colour swirling inside its cracks.
import * as THREE from 'three';
import { clamp } from '../../math/index.ts';
import { patchShader } from '../../view/materials/index.ts';
import { TINTS } from '../model/index.ts';
import { BOSS } from '../sim/index.ts';
import { INK, TIME, TINT_COLORS, awake, glow, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';

/** Builds the Still's porcelain body material with stolen colour swirling up through its cracks and thin glaze. */
function stillSkinMaterial(): {
  material: THREE.MeshPhysicalMaterial;
  uniforms: {
    uStillFull: THREE.IUniform<number>;
    uStillSwirl: THREE.IUniform<THREE.Color>;
    uStillBare: THREE.IUniform<number>;
    uTime: THREE.IUniform<number>;
  };
} {
  const uniforms = {
    uStillFull: { value: 0 },
    uStillSwirl: { value: new THREE.Color(TINT_COLORS.violet) },
    uStillBare: { value: 0 },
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
uniform vec3 uStillSwirl;
uniform float uStillBare;
uniform float uTime;`,
        emissivemap_fragment: `
{
  #ifdef USE_ROUGHNESSMAP
    float stillCrack = texelRoughness.r;
  #else
    float stillCrack = 0.0;
  #endif
  // Stolen colour swirls softly inside the Still's belly and seeps through its crazed porcelain cracks.
  float swirlWave = 0.5 + 0.5 * sin(vStillLocal.y * 0.055 - uTime * 2.2 + sin(vStillLocal.x * 0.04 + vStillLocal.z * 0.04) * 2.4);
  float bellyMask = smoothstep(55.0, -45.0, vStillLocal.y);
  float underGlaze = uStillFull * (0.12 + 0.24 * swirlWave) * (0.35 + 0.65 * bellyMask);
  float crackLeak = uStillFull * stillCrack * (0.55 + 0.45 * swirlWave);
  totalEmissiveRadiance += uStillSwirl * (underGlaze + crackLeak * 0.85);
  // When bare (heart exposed), warm golden-coral light radiates out through the thin porcelain around its chest.
  float chestMask = smoothstep(75.0, 0.0, length(vStillLocal - vec3(88.0, 2.0, 0.0)));
  totalEmissiveRadiance += vec3(1.0, 0.45, 0.18) * uStillBare * chestMask * 0.65;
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
  hollow.scale.set(0.28, 0.82, 0.66);
  hollow.position.x = r * 0.09;
  ear.add(outer, rim, hollow);
  ear.position.set(r * 0.12, r * 0.48, -r * 0.86);
  ear.rotation.set(-0.14, 0.42, -0.18);
  return ear;
}

/** Builds the Still's huge folded porcelain hand resting beside it (from still-a). */
function buildHand(skin: THREE.Material, r: number): THREE.Group {
  const hand = new THREE.Group();
  const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.26, r * 0.48, 8, 18), skin);
  forearm.rotation.set(0.2, 0, Math.PI / 2 - 0.12);
  forearm.position.set(-r * 0.24, r * 0.2, -r * 0.08);
  const palm = new THREE.Mesh(new THREE.SphereGeometry(r * 0.34, 28, 20), skin);
  palm.scale.set(1.1, 0.62, 0.92);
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
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.088, r * 0.28 * len, 6, 14), skin);
    finger.rotation.set(0, yaw, Math.PI / 2 + 0.18);
    finger.position.set(r * (0.42 + (1 - Math.abs(zOff) * 2) * 0.08), r * 0.11, r * zOff * 1.15);
    hand.add(finger);
  }
  hand.position.set(r * 0.36, 16, r * 0.92);
  hand.rotation.set(0, -0.35, 0);
  return hand;
}

export class Still implements Part {
  private readonly body = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly ear: THREE.Group;
  private readonly hand: THREE.Group;
  private readonly upperLid: THREE.Mesh;
  private readonly lowerLid: THREE.Mesh;
  private readonly irisMesh: THREE.Mesh;
  private readonly pupilMesh: THREE.Mesh;
  private readonly mouth: THREE.Group;
  private readonly heart: THREE.Mesh;
  private readonly skinUniforms: ReturnType<typeof stillSkinMaterial>['uniforms'];
  /** What it stole shows in its wet jewel iris. */
  private readonly irisMat = awake('#8d8aa0');
  private readonly nextTint = new THREE.Color();
  private readonly idleIris = new THREE.Color('#8d8aa0');
  private readonly cometTint = new THREE.Color(TINT_COLORS.violet);
  private flinch = 0;
  private worry = 0;
  private open = 0;
  private squint = 0;
  private mouthOpen = 0.2;

  constructor(scene: THREE.Scene) {
    const r = BOSS.r;
    const { material: skin, uniforms } = stillSkinMaterial();
    this.skinUniforms = uniforms;

    // Seated sculpted porcelain torso/head dome with soft cheek fullness.
    const shell = new THREE.Mesh(new THREE.SphereGeometry(r, 56, 36), skin);
    shell.scale.set(1.04, 0.84, 1.06);
    const brow = new THREE.Mesh(new THREE.TorusGeometry(r * 0.54, r * 0.095, 14, 36), skin);
    brow.rotation.y = Math.PI / 2;
    brow.position.set(r * 0.56, r * 0.4, 0);

    // One great wet eye with glossy sclera, jewel iris, expressive pupil, and bright catchlight.
    const eyeCenter = new THREE.Vector3(r * 0.52, r * 0.4, 0);
    const white = new THREE.Mesh(new THREE.SphereGeometry(r * 0.54, 40, 28), porcelain('#fffbf4'));
    white.position.copy(eyeCenter);

    this.irisMesh = new THREE.Mesh(new THREE.SphereGeometry(r * 0.32, 32, 22), this.irisMat);
    this.irisMesh.position.set(r * 0.81, r * 0.49, 0);

    this.pupilMesh = new THREE.Mesh(new THREE.SphereGeometry(r * 0.17, 24, 16), awake(INK));
    this.pupilMesh.position.set(r * 0.99, r * 0.54, 0);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(r * 0.055, 12, 8), glow('#fffdf8', 1.4));
    glint.position.set(r * 1.05, r * 0.63, -r * 0.11);

    // Real sculpted upper and lower porcelain eyelids.
    this.upperLid = new THREE.Mesh(
      new THREE.SphereGeometry(r * 0.61, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.54),
      skin,
    );
    this.upperLid.position.copy(eyeCenter);

    this.lowerLid = new THREE.Mesh(
      new THREE.SphereGeometry(r * 0.6, 36, 14, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44),
      skin,
    );
    this.lowerLid.position.copy(eyeCenter);

    // Expressive small mouth framing the glowing heart cavity.
    this.mouth = new THREE.Group();
    this.mouth.position.set(r * 0.82, r * 0.02, 0);
    const lipRim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.24, r * 0.06, 12, 28), skin);
    lipRim.rotation.y = Math.PI / 2;
    lipRim.scale.set(1.2, 0.72, 1);
    const cavity = new THREE.Mesh(new THREE.SphereGeometry(r * 0.23, 20, 14), porcelain('#5c3448'));
    cavity.scale.set(0.55, 0.68, 1.12);
    cavity.position.x = -r * 0.04;
    this.mouth.add(lipRim, cavity);

    // Warm blazing heart glowing inside the mouth/chest.
    this.heart = new THREE.Mesh(new THREE.SphereGeometry(r * 0.28, 24, 16), glow('#ff6824', 2.2));
    this.heart.position.set(r * 0.9, r * 0.02, 0);

    const earInner = porcelain('#f2d4c8');
    this.ear = buildEar(skin, earInner, r);
    this.hand = buildHand(skin, r);

    this.head.add(
      shell,
      brow,
      white,
      this.irisMesh,
      this.pupilMesh,
      glint,
      this.upperLid,
      this.lowerLid,
      this.mouth,
      this.heart,
      this.ear,
    );
    this.head.position.y = r * 0.54;
    this.body.add(this.head, this.hand);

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
    scene.add(this.body);
  }

  update({ world: { boss }, events, dt, time }: Frame): void {
    for (const { type } of events) {
      if (type === 'boss-hit' || type === 'boss-wound') this.flinch = 1;
      if (type === 'ring-gone' || type === 'arc-burst') this.worry = Math.max(this.worry, 0.85);
    }
    this.flinch *= Math.exp(-8 * dt);
    this.worry *= Math.exp(-2.2 * dt);

    const isAsleep = boss.mood === 'asleep';
    const isDrinking = boss.mood === 'drinking';
    const isWarning = boss.mood === 'warning';
    const isReeling = boss.mood === 'reeling';
    const isFreed = boss.mood === 'freed';
    const isBlast = (isWarning && boss.act === 'blast') || boss.mood === 'blasting';
    const isAimShot = isWarning && (boss.act === 'shot' || boss.act === 'fan');
    const isComet = isWarning && boss.act === 'comet';
    const isMotes = isWarning && boss.act === 'motes';

    const wind = isWarning ? clamp(boss.since / Math.max(0.1, BOSS.warn[boss.act]), 0, 1) : 0;
    const gulp = isDrinking ? clamp(boss.since / BOSS.drinkFor, 0, 1) : 0;
    const isTurningSoon = boss.turnIn > 0 && boss.turnIn < 1.2 && !isAsleep && !isFreed;
    const isGrowingSoon = boss.growIn > 0 && boss.growIn < 1.0 && !isAsleep && !isFreed;

    // Smooth eye openness, focused squint, and mouth gulp for unmistakable silhouettes per mood.
    const wantOpen = isAsleep
      ? 0
      : isReeling
        ? 0.25
        : isFreed
          ? 0.95
          : isDrinking || isBlast || boss.isBare
            ? 1.22
            : isAimShot
              ? 0.62
              : 0.9;
    const wantSquint =
      isReeling || this.flinch > 0.35 ? 0.85 : isAimShot ? 0.55 + 0.3 * wind : isComet ? 0.35 : 0;
    const wantMouth = isDrinking
      ? 1.45
      : isBlast || boss.isBare
        ? 1.35 + 0.2 * Math.sin(time * 18)
        : isFreed
          ? 0.52
          : isAsleep
            ? 0.25
            : isAimShot
              ? 0.18
              : 0.35;

    const ease = 1 - Math.exp(-9 * dt);
    this.open += (wantOpen - this.open) * ease;
    this.squint += (wantSquint - this.squint) * ease;
    this.mouthOpen += (wantMouth - this.mouthOpen) * ease;

    // Shiver before the rings reverse direction, or tremble on hit/reel.
    const shiver = (isTurningSoon ? 0.045 * (1 - boss.turnIn / 1.2) : 0) + (isReeling ? 0.035 : 0);
    const jitterX = shiver ? Math.sin(time * 58) * shiver * 35 : 0;
    const jitterZ = shiver ? Math.cos(time * 67) * shiver * 35 : 0;

    this.body.position.set(boss.x + jitterX, 0, boss.y + jitterZ);
    const sway = isFreed ? Math.sin(time * 2.1) * 0.12 : 0;
    this.body.rotation.set(0, -boss.gaze + sway, 0);

    // Eyelids: upper lid opens/closes, lower lid rises on squint/wince/smile.
    this.upperLid.rotation.z = 0.28 + this.open * 1.08 - this.squint * 0.42 - this.flinch * 0.55;
    this.lowerLid.rotation.z = -0.22 - this.squint * 0.46 - (isFreed ? 0.16 : 0) - this.flinch * 0.3;

    // Pupil dilates in wonder/drinking, narrows when aiming/locked.
    const pupilScale = isFreed || isDrinking ? 1.18 : isAimShot && boss.isLocked ? 0.72 : 0.95;
    this.pupilMesh.scale.setScalar(pupilScale);

    // Stolen colour swirls in the iris and through the body's porcelain cracks (less with each wound).
    const at = (time * (isDrinking ? 4.8 : isComet ? 1.8 : 0.42)) % TINTS.length;
    const low = Math.floor(at);
    this.irisMat.color
      .set(TINT_COLORS[TINTS[low]!])
      .lerp(this.nextTint.set(TINT_COLORS[TINTS[(low + 1) % TINTS.length]!]), at - low);
    if (isComet) this.irisMat.color.lerp(this.cometTint, 0.75);
    this.skinUniforms.uStillSwirl.value.copy(this.irisMat.color);
    this.irisMat.color.lerp(this.idleIris, clamp(1 - boss.full, 0, 1) * (isFreed ? 0.25 : 0.85));
    this.skinUniforms.uStillFull.value = isFreed ? 0.22 : boss.full;
    this.skinUniforms.uStillBare.value = boss.isBare || isBlast ? 1 : isDrinking ? 0.55 : isFreed ? 0.3 : 0;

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
    this.head.rotation.z =
      (isBlast ? 0.16 * wind : 0) -
      (isAimShot ? 0.08 * wind : 0) -
      (isComet ? 0.11 * wind : 0) +
      (isDrinking ? 0.14 * gulp : 0) +
      this.flinch * 0.22;

    // Mouth and blazing heart: unmistakable when isBare or gulping for the big blast.
    this.mouth.scale.set(1, clamp(this.mouthOpen, 0.22, 1.7), clamp(0.85 + this.mouthOpen * 0.28, 0.8, 1.35));
    const heartPulse =
      boss.isBare || isBlast
        ? 1.28 + 0.22 * Math.sin(time * 22)
        : isDrinking
          ? 0.92
          : isFreed
            ? 0.85 + 0.08 * Math.sin(time * 4)
            : 0.48;
    this.heart.scale.setScalar(heartPulse);

    // Ear perks up in wonder/listening, pins back on wince/worry.
    this.ear.rotation.z = -0.18 + (isFreed || isDrinking ? 0.18 : 0) - this.flinch * 0.35 - this.worry * 0.16;
    this.ear.rotation.y = 0.42 + Math.sin(time * (isAsleep ? 1.05 : 2.5)) * 0.06;

    // Folded hand breathes gently, tenses when locked, recoils on hit.
    this.hand.position.y =
      16 + (isAsleep ? 3 * Math.sin(time * 1.05) : 0) + (boss.isLocked ? 6 : 0) + this.flinch * 14;
    this.hand.rotation.z =
      this.flinch * 0.24 - (boss.isLocked ? 0.08 : 0) + (isFreed ? 0.06 * Math.sin(time * 2.1) : 0);
  }
}
