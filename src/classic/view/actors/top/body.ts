import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, followShare, mod, smoothstep } from '../../../../math/index.ts';
import { ROLE_COLOR } from '../../../theme/index.ts';
import { addSolid, bendMaterial, cluster, lathe, painted } from '../../geometry/index.ts';
import { matte, steel } from '../../materials/index.ts';
import type { Balance } from './balance.ts';
import { FLUTED, GHOST_FRAGMENT, GHOST_VERTEX, TYRE } from './body-shaders.ts';
import type { Moment } from './moment.ts';

const INK = '#241226';
const GHOST_COLOR = '#b8ffe9';
/** From this spin on, it sings. */
const SINGING = 0.8;
/** Seconds after a blow, when it blinks because nothing can hurt it yet. */
const BLINKING = { from: 0.45, to: 1.4 };
/** From tip to crown: radius, height. */
const STEEL_OUTLINE = [
  [0, 0],
  [1.6, 0.6],
  [2.6, 3],
  [4.5, 9],
  [9, 14],
  [19, 18],
  [26, 21],
  [27, 24],
  [24.5, 27.4],
  [19, 27.8],
  [14, 28.6],
  [10, 31],
  [6.4, 33],
  [5.4, 37],
  [5.6, 42],
  [8, 44.2],
  [8.6, 46.4],
  [7, 48.4],
  [0, 49],
];

/** Steel, tyre and jewel: they squash together, lean together and spin together. */
export class Body {
  /** When something last hurt it, by the picture's clock. */
  struckAt = -9;
  private readonly root = new THREE.Group();
  private readonly leaning = new THREE.Group();
  private readonly spinning = new THREE.Group();
  private readonly jewel = jewelMaterial();
  /** 1 when each flute can be seen, 0 when speed has smeared them away. */
  private readonly flutes = { value: 1 };
  private readonly blur = { value: 0 };
  private readonly singing = { value: 0 };
  private readonly hurt = { value: 0 };

  constructor(scene: THREE.Scene) {
    addSolid(
      this.spinning,
      lathe(STEEL_OUTLINE, 0, 108),
      bendMaterial(steel(0.12), { ...FLUTED, uniforms: { uFlutes: this.flutes, uBlur: this.blur } }),
    );
    addSolid(
      this.spinning,
      rubberParts(),
      bendMaterial(matte({ color: '#ffffff', surface: 'rubber', scale: 0.7, glow: '#ffd7b8' }), {
        ...TYRE,
        uniforms: { uBlur: this.blur, uSing: this.singing, uHurt: this.hurt },
      }),
    );
    addSolid(
      this.spinning,
      new THREE.IcosahedronGeometry(5.2, 0).scale(1, 0.9, 1).translate(0, 50, 0),
      this.jewel,
    );
    this.leaning.add(this.spinning);
    this.root.add(this.leaning);
    this.root.matrixAutoUpdate = false;
    scene.add(this.root);
    this.leaning.add(ghostRing());
  }

  pose(moment: Moment, balance: Balance): void {
    const { top, height } = moment;
    this.root.matrix.copy(balance.squashed).setPosition(top.x, height, top.y);
    this.root.matrixWorldNeedsUpdate = true;
    this.leaning.quaternion.copy(balance.lean);
    this.spinning.rotation.y = -mod(top.totalTurn, 1) * TAU;
    this.shine(moment, balance.spin);
  }

  private shine({ frame, top, dt, isDown }: Moment, spin: number): void {
    const { singing } = this;
    this.blur.value = smoothstep((spin - 0.28) / 0.45);
    this.flutes.value = 1 - 0.95 * this.blur.value;
    singing.value += (Number(top.spin >= SINGING && !isDown) - singing.value) * followShare(8, dt);
    this.jewel.emissiveIntensity = 0.06 + spin * spin * 1.5 + singing.value * 0.6;
    const sinceBlow = frame.time - this.struckAt;
    this.hurt.value = isDown ? 0 : 1 - smoothstep((sinceBlow - 0.2) / 0.3);
    const isSafe = top.safeFor > 0 && sinceBlow > BLINKING.from && sinceBlow < BLINKING.to;
    this.spinning.visible = !(isSafe && !frame.calm && !isDown && mod(sinceBlow * 7, 1) < 0.3);
  }
}

/** Tyre, gasket, collar and cuff. The last number is what the shader knows each by. */
function rubberParts(): THREE.BufferGeometry {
  const lying = (radius: number, thickness: number, sides: number, around: number): THREE.BufferGeometry =>
    new THREE.TorusGeometry(radius, thickness, sides, around).rotateX(Math.PI / 2);
  const parts = [
    painted(lying(28, 6.2, 18, 72).scale(1, 1.05, 1).translate(0, 23.5, 0), ROLE_COLOR.ivory, 1),
    painted(lying(33.6, 4.7, 12, 72).translate(0, 18.6, 0), INK, 0),
    painted(lying(11, 2.9, 12, 48).translate(0, 31.4, 0), ROLE_COLOR.mint, 2),
    painted(lying(6.4, 1.7, 10, 32).translate(0, 41.4, 0), ROLE_COLOR.ivory, 0),
  ];
  return mergeVertices(cluster(parts));
}

const jewelMaterial = (): THREE.MeshPhysicalMaterial =>
  new THREE.MeshPhysicalMaterial({
    color: '#0a7a5e',
    emissive: ROLE_COLOR.mint,
    emissiveIntensity: 0.5,
    roughness: 0.08,
    clearcoat: 1,
    flatShading: true,
    envMapIntensity: 1.6,
  });

function ghostRing(): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(29, 4.2, 8, 56).rotateX(Math.PI / 2).translate(0, 23, 0),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthFunc: THREE.GreaterDepth,
      uniforms: { uColor: { value: new THREE.Color(GHOST_COLOR) } },
      vertexShader: GHOST_VERTEX,
      fragmentShader: GHOST_FRAGMENT,
    }),
  );
  ring.renderOrder = 20;
  return ring;
}
