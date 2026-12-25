// Beyond the banks: huge broken porcelain arches of ancient rings, soft layered hills, slow drifting clouds,
// and one great landmark arch that draws you from the shore toward the Still. Wakes last of all.
import * as THREE from 'three';
import { clamp, seededRandom } from '../../../math/index.ts';
import { TINTS } from '../../model/index.ts';
import { PORCELAIN, TINT_COLORS, glow, porcelain } from '../materials.ts';
import type { Frame, Part } from '../part.ts';

interface Cloud {
  x: number;
  y: number;
  z: number;
  speed: number;
  sx: number;
  sy: number;
  sz: number;
  phase: number;
}

export class Far implements Part {
  private readonly hills: THREE.InstancedMesh;
  private readonly hillData: { mat: THREE.Matrix4; tint: THREE.Color }[] = [];
  private readonly arches: THREE.InstancedMesh;
  private readonly archData: { mat: THREE.Matrix4; tint: THREE.Color }[] = [];
  private readonly clouds: THREE.InstancedMesh;
  private readonly cloudList: Cloud[] = [];
  private readonly star: THREE.Mesh;
  private readonly blank = new THREE.Color(PORCELAIN);
  private readonly tempColor = new THREE.Color();
  private readonly matrix = new THREE.Matrix4();
  private readonly pos = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private lastWake = -1;

  constructor(scene: THREE.Scene) {
    const rand = seededRandom(42);
    const tints = TINTS.map((t) => new THREE.Color(TINT_COLORS[t]));

    // 1. Soft layered porcelain dome hills ringing the far west, north, and east horizons (never south of the shore).
    const hillGeo = new THREE.SphereGeometry(1, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.6);
    const hillMat = porcelain('#ffffff');
    const hillCount = 24;
    this.hills = new THREE.InstancedMesh(hillGeo, hillMat, hillCount);
    this.hills.frustumCulled = false;
    for (let i = 0; i < hillCount; i++) {
      // Sweep from west-south-west (PI * 1.05) around north (1.5 * PI) to east-south-east (1.95 * PI).
      const t = i / (hillCount - 1);
      const angle = Math.PI * (0.98 + t * 1.04) + (rand() - 0.5) * 0.06;
      const distX = 2450 + rand() * 850;
      const distZ = 2150 + rand() * 850;
      const r = 340 + rand() * 340;
      const h = 180 + rand() * 240;
      this.pos.set(Math.cos(angle) * distX, -70, 350 + Math.sin(angle) * distZ);
      this.quat.setFromEuler(new THREE.Euler(0, rand() * Math.PI, 0));
      this.scale.set(r, h, r * (0.85 + rand() * 0.3));
      const mat = new THREE.Matrix4().compose(this.pos, this.quat, this.scale);
      this.hills.setMatrixAt(i, mat);
      const tint = tints[i % tints.length]!.clone().lerp(new THREE.Color('#ffffff'), 0.28);
      this.hills.setColorAt(i, this.blank);
      this.hillData.push({ mat, tint });
    }
    this.hills.instanceMatrix.needsUpdate = true;
    scene.add(this.hills);

    // 2. Huge broken porcelain arches of ancient rings curving up into the sky (straight from still-a!),
    // including one towering landmark arch directly behind the Still's hollow (north, z = -1550) that draws you up from the shore.
    const archGeo = new THREE.TorusGeometry(1, 0.055, 10, 28, Math.PI * 0.78);
    const archMat = porcelain('#ffffff');
    const archSpecs: {
      x: number;
      y: number;
      z: number;
      r: number;
      rx: number;
      ry: number;
      rz: number;
      tint: number;
    }[] = [
      // The great landmark arch framing the Still's hollow from the slope.
      { x: 0, y: -120, z: -1580, r: 920, rx: 0.24, ry: 0.08, rz: -0.18, tint: 4 },
      { x: -160, y: -180, z: -1780, r: 1180, rx: 0.3, ry: -0.14, rz: 0.22, tint: 3 },
      // Broken ring segments sweeping around the outer horizon.
      { x: -1850, y: -90, z: -900, r: 740, rx: 0.35, ry: 0.9, rz: -0.25, tint: 3 },
      { x: 1850, y: -110, z: -850, r: 780, rx: 0.32, ry: -0.85, rz: 0.3, tint: 2 },
      { x: -2050, y: -140, z: 650, r: 680, rx: 0.28, ry: 1.5, rz: -0.15, tint: 1 },
      { x: 2050, y: -120, z: 700, r: 720, rx: 0.26, ry: -1.45, rz: 0.2, tint: 0 },
      { x: -950, y: -200, z: -2100, r: 1050, rx: 0.42, ry: 0.45, rz: -0.35, tint: 4 },
      { x: 1050, y: -180, z: -2050, r: 980, rx: 0.38, ry: -0.5, rz: 0.28, tint: 3 },
    ];
    this.arches = new THREE.InstancedMesh(archGeo, archMat, archSpecs.length);
    this.arches.frustumCulled = false;
    archSpecs.forEach((spec, i) => {
      this.pos.set(spec.x, spec.y, spec.z);
      this.quat.setFromEuler(new THREE.Euler(spec.rx, spec.ry, spec.rz));
      this.scale.setScalar(spec.r);
      const mat = new THREE.Matrix4().compose(this.pos, this.quat, this.scale);
      this.arches.setMatrixAt(i, mat);
      this.arches.setColorAt(i, this.blank);
      this.archData.push({
        mat,
        tint: tints[spec.tint]!.clone().lerp(new THREE.Color('#fffaf2'), 0.52),
      });
    });
    this.arches.instanceMatrix.needsUpdate = true;
    scene.add(this.arches);

    // 3. Slow drifting porcelain-cream clouds high in the air (always moving softly).
    const cloudGeo = new THREE.SphereGeometry(1, 14, 10);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#fffbf6',
      roughness: 0.92,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const cloudCount = 14;
    this.clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
    this.clouds.frustumCulled = false;
    for (let i = 0; i < cloudCount; i++) {
      this.cloudList.push({
        x: (rand() - 0.5) * 4400,
        y: 620 + rand() * 340,
        z: -1400 - rand() * 1400,
        speed: 14 + rand() * 18,
        sx: 220 + rand() * 240,
        sy: 44 + rand() * 38,
        sz: 120 + rand() * 110,
        phase: rand() * Math.PI * 2,
      });
    }
    scene.add(this.clouds);

    // 4. Something rare: a quiet glowing golden-pearl star gliding high across the northern arch every ~26 seconds.
    this.star = new THREE.Mesh(new THREE.OctahedronGeometry(26, 1), glow('#ffe28a', 2.0));
    this.star.visible = false;
    scene.add(this.star);
  }

  update({ world, time }: Frame): void {
    // Slow drifting clouds always move gently across the distant sky.
    for (let i = 0; i < this.cloudList.length; i++) {
      const c = this.cloudList[i]!;
      const x = ((((c.x + time * c.speed + 2400) % 4800) + 4800) % 4800) - 2400;
      const bob = Math.sin(time * 0.35 + c.phase) * 14;
      this.pos.set(x, c.y + bob, c.z);
      this.quat.identity();
      this.scale.set(c.sx, c.sy, c.sz);
      this.matrix.compose(this.pos, this.quat, this.scale);
      this.clouds.setMatrixAt(i, this.matrix);
    }
    this.clouds.instanceMatrix.needsUpdate = true;

    // Rare gliding sky-spark across the great arch (~26s cycle, visible for 4.5s).
    const cycle = time % 26;
    const starActive = cycle > 20.5 && cycle < 25;
    this.star.visible = starActive;
    if (starActive) {
      const t = (cycle - 20.5) / 4.5;
      this.star.position.set(-1400 + t * 2800, 520 + Math.sin(t * Math.PI) * 260, -1650);
      this.star.rotation.set(time * 2, time * 3, 0);
      this.star.scale.setScalar(Math.sin(t * Math.PI) * 1.15);
    }

    // The distance wakes last of all (starts waking once >55% of the land is awake, or when freed).
    const wake = world.boss.mood === 'freed' ? 1 : clamp((world.paint.share - 0.55) / 0.45, 0, 1);
    if (Math.abs(wake - this.lastWake) > 0.01) {
      this.lastWake = wake;
      for (let i = 0; i < this.hillData.length; i++) {
        this.tempColor.copy(this.blank).lerp(this.hillData[i]!.tint, wake);
        this.hills.setColorAt(i, this.tempColor);
      }
      if (this.hills.instanceColor) this.hills.instanceColor.needsUpdate = true;
      for (let i = 0; i < this.archData.length; i++) {
        this.tempColor.copy(this.blank).lerp(this.archData[i]!.tint, wake * 0.75);
        this.arches.setColorAt(i, this.tempColor);
      }
      if (this.arches.instanceColor) this.arches.instanceColor.needsUpdate = true;
    }
  }
}
