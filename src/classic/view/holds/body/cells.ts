// The cells of a Hold as things to look at: they swell, crack, break, bud and sink, and carry their crystals.
import * as THREE from 'three';
import type { Vec } from '../../../../math/index.ts';
import { Spring, approach, clamp, overshoot, pointAt, smoothstep, wander } from '../../../../math/index.ts';
import type { Cell, GameEvent, Hold } from '../../../model/index.ts';
import type { CrystalTray } from '../../crystals/index.ts';
import { Hoops, sharedCrystalTray } from '../../crystals/index.ts';
import { pose } from '../../geometry/index.ts';
import type { Feelings } from './feelings.ts';
import type { FleshPool } from './flesh-pool.ts';
import type { Mood } from './flesh.ts';
import type { Skin } from './skins.ts';
import { Slabs } from './slabs.ts';

/** How long a new cell takes to spring up. Seconds. */
const GROWING = 0.7;
/** A broken cell shows a bud this long before it is back. Seconds. */
const BUDDING = 1.3;

interface CellState {
  jolt: Spring;
  /** How big its crystal has grown back, 0..1. */
  ripeness: number;
}

export interface ArcLook {
  height?: number;
  /** Of its foot above the ground. */
  base?: number;
  /** Radius of its crystal. */
  stone?: number;
}

export interface KnobLook {
  /** Of its foot above the ground. */
  y: number;
  /** The radius its shape was modelled at. */
  modelRadius: number;
  /** Where it stands and how big it is, if not as the simulation says. */
  at?: Vec;
  radius?: number;
  /** Height of its crystal's collar, for a radius of one. */
  seat?: number;
  /** Radius of its crystal. */
  stone?: number;
  color?: THREE.Color;
  yaw?: number;
  pitch?: number;
  /** Once the Hold is free, it grows back and stays instead of sinking away. */
  staysWhenFree?: boolean;
}

const matrix = new THREE.Matrix4();
const color = new THREE.Color();

export class CellBodies {
  readonly slabs: Slabs;
  readonly collars: Hoops;
  /** Whether they sink into the ground once the Hold is free. */
  sinkWhenFree = true;
  private readonly crystals: CrystalTray;
  private readonly states: CellState[];

  constructor(
    scene: THREE.Scene,
    private readonly hold: Hold,
    private readonly skin: Skin,
    private readonly feelings: Feelings,
    mood: Mood,
  ) {
    const { surface, scale, glow } = skin;
    const arcs = hold.cells.filter((cell) => cell.kind === 'arc').length;
    this.crystals = sharedCrystalTray(scene);
    this.slabs = new Slabs(scene, arcs * 2 + 14, { surface, scale, glow }, skin.raw, mood);
    this.collars = new Hoops(scene, hold.cells.length + 24, {
      scale: 0.6,
      glow,
      castsShadow: false,
      segments: 24,
      sides: 7,
    });
    this.states = hold.cells.map(() => ({ jolt: new Spring(520, 15), ripeness: 1 }));
  }

  begin(isFar: boolean, isSpeck: boolean): void {
    this.slabs.setDistant(isFar, !isSpeck);
    this.slabs.begin();
    this.collars.begin();
  }

  /** From afar the collars are too small to draw. */
  end(isFar: boolean): void {
    if (isFar) this.collars.begin();
    this.slabs.end();
    this.collars.end();
  }

  react(event: GameEvent): void {
    if (event.type === 'crack') this.states[event.cell]?.jolt.kick(-16);
    else if (event.type === 'regrow') this.states[event.cell]!.ripeness = 0;
  }

  /** How far a freed cell has sunk: 0 in place, 1 gone into the ground. */
  sunk(i: number): number {
    const { freeFor } = this.feelings;
    return freeFor && this.sinkWhenFree ? smoothstep((freeFor - 0.35 - ((i * 7) % 11) * 0.06) / 1.1) : 0;
  }

  /** A slab of a ring: thick, soft, and showing what it is up to. */
  drawArc(i: number, look: ArcLook = {}): void {
    const cell = this.hold.cells[i]!;
    if (isGoneForGood(cell)) return;
    const jolt = clamp(this.states[i]!.jolt.pullTo(0, this.feelings.dt), -0.5, 0.5);
    const sunk = this.sunk(i);
    if (sunk >= 1) return;
    if (cell.hp <= 0) this.drawArcBed(i, look.base ?? 0, sunk);
    else this.drawLivingArc(i, look, jolt, sunk);
  }

  /** A round cell in the shape of `pool`: a cushion with a crystal, or without. */
  drawKnob(i: number, pool: FleshPool, look: KnobLook): void {
    const cell = this.hold.cells[i]!;
    if (isGoneForGood(cell)) return;
    const jolt = clamp(this.states[i]!.jolt.pullTo(0, this.feelings.dt), -0.5, 0.5);
    if (this.sunk(i) >= 1 && !look.staysWhenFree) return;
    const at = look.at ?? cell;
    const x = at.x + Math.sin(cell.angle) * jolt * 12;
    const z = at.y - Math.cos(cell.angle) * jolt * 12;
    const growsBack = look.staysWhenFree && this.feelings.freeFor > 0;
    if (cell.hp > 0 || growsBack) this.drawLivingKnob(i, pool, look, x, z, jolt);
    else this.drawKnobBed(i, pool, look, x, z);
  }

  private drawLivingArc(i: number, look: ArcLook, jolt: number, sunk: number): void {
    const cell = this.hold.cells[i]!;
    const { skin, feelings } = this;
    const { height = 22, base = 0, stone = Math.min(14, cell.thickness * 0.44) } = look;
    const grown = this.grownFromBud(cell);
    const charge = smoothstep(cell.charge);
    const breath = feelings.isCalm ? 0 : Math.sin(feelings.time * 1.7 + i * 0.9) * 0.6 * feelings.awake;
    const yaw = -cell.angle;
    const at = pointAt(cell, cell.angle, cell.r + jolt * 14);
    const tall = (height + breath + charge * 9) * (0.3 + 0.7 * grown);
    const drop = sunk * (height + 8);
    color.copy(cell.power ? skin.main : skin.alt);
    if (!cell.power) color.lerp(skin.dark, 0.14 + 0.1 * (i % 3));
    color.lerp(skin.pale, charge * 0.45);
    pose(matrix, at.x + feelings.tremble(i, charge * 1.3), base - drop, at.y, yaw + jolt * 0.12);
    this.slabs.add(matrix, color, {
      length: 2 * cell.halfAngle * cell.r * (0.6 + 0.4 * grown),
      thickness: (cell.thickness + charge * 7) * (0.6 + 0.4 * grown),
      height: tall,
      radius: cell.r,
      heat: charge * 0.8,
      cracks: cell.hp < cell.maxHp ? 1 : 0,
      seed: i,
      bevel: 7,
    });
    this.drawCrystal(i, at.x, base + tall - 1 - drop, at.y, stone, yaw);
  }

  /** The raw bed a broken arc leaves, and perhaps a bud in it. */
  private drawArcBed(i: number, base: number, sunk: number): void {
    const cell = this.hold.cells[i]!;
    const { skin } = this;
    const at = pointAt(cell, cell.angle, cell.r);
    const length = 2 * cell.halfAngle * cell.r;
    this.slabs.add(
      pose(matrix, at.x, base - sunk * 12, at.y, -cell.angle),
      color.copy(skin.raw).multiplyScalar(0.62),
      {
        length: length * 0.9,
        thickness: cell.thickness * 0.74,
        height: 6,
        radius: cell.r,
        seed: i,
        bevel: 3,
      },
    );
    if (cell.reload <= 0) return;
    const bud = budding(cell);
    this.slabs.add(
      pose(matrix, at.x, base + 4, at.y, -cell.angle),
      color.copy(skin.raw).lerp(skin.pale, 0.5),
      {
        length: length * (0.2 + 0.4 * bud),
        thickness: cell.thickness * (0.35 + 0.35 * bud),
        height: 6 + 12 * bud * (1 + 0.1 * Math.sin(this.feelings.time * 22)),
        radius: cell.r,
        heat: 0.15,
        seed: i,
        bevel: 5,
      },
    );
  }

  private drawLivingKnob(
    i: number,
    pool: FleshPool,
    look: KnobLook,
    x: number,
    z: number,
    jolt: number,
  ): void {
    const { skin, feelings } = this;
    const cell = this.hold.cells[i]!;
    const grown = cell.hp > 0 ? 0.35 + 0.65 * this.grownFromBud(cell) : this.sunk(i);
    const { y, yaw = -cell.angle, radius = cell.r, stone = radius * 0.6, seat = 0.6, pitch = 0 } = look;
    const size = radius / look.modelRadius;
    const charge = smoothstep(cell.charge);
    const breath = feelings.isCalm ? 0 : Math.sin(feelings.time * 1.7 + i * 0.9) * 0.02 * feelings.awake;
    const drop = look.staysWhenFree ? 0 : this.sunk(i) * 50;
    const swollen = size * grown * (1 + charge * 0.13);
    const across = swollen * (1 - jolt * 0.2);
    const tall = swollen * (1 + breath + jolt * 0.35 + charge * 0.12);
    const cracks = cell.hp > 0 && cell.hp < cell.maxHp ? 0.5 + 0.5 * (1 - cell.hp / cell.maxHp) : 0;
    color.copy(look.color ?? (cell.power ? skin.main : skin.alt)).lerp(skin.pale, charge * 0.4);
    pose(matrix, x + feelings.tremble(i, charge * 1.4), y - drop, z, yaw, across, tall, across, pitch);
    pool.add(matrix, color, charge * 0.75, cracks, i, size);
    this.drawCrystal(i, x, y + seat * radius * (1 + charge * 0.15) - drop, z, stone, yaw);
  }

  /** What a broken round cell leaves, and the bud swelling in it. */
  private drawKnobBed(i: number, pool: FleshPool, look: KnobLook, x: number, z: number): void {
    const { skin } = this;
    const cell = this.hold.cells[i]!;
    const bud = cell.reload > 0 ? budding(cell) : 0;
    const size = (look.radius ?? cell.r) / look.modelRadius;
    const across = size * (0.62 + 0.2 * bud);
    pose(matrix, x, look.y * 0.4, z, look.yaw ?? -cell.angle, across, size * (0.2 + 0.4 * bud), across);
    color
      .copy(skin.raw)
      .lerp(skin.pale, 0.35 * bud)
      .multiplyScalar(0.7 + 0.3 * bud);
    pool.add(matrix, color, 0.12 * bud, 0, i, size);
  }

  /** A power's crystal in its setting. `seat` is the height of the collar. */
  private drawCrystal(i: number, x: number, seat: number, z: number, size: number, yaw: number): void {
    const { feelings } = this;
    const cell = this.hold.cells[i]!;
    if (!cell.power) return;
    const state = this.states[i]!;
    const ripe = cell.reload > 0 ? 0.3 + 0.4 * (1 - clamp(cell.reload / 1.8, 0, 1)) : 1;
    state.ripeness = approach(state.ripeness, ripe, cell.reload > 2 ? 30 : 7, feelings.dt);
    const { charge } = cell;
    const swelling = smoothstep(charge);
    const sunk = this.sunk(i);
    const risen = feelings.freeFor ? smoothstep((feelings.freeFor - (i % 5) * 0.07) / 1.3) : 0;
    if (risen >= 1) return;
    const isBlade = cell.power === 'bore';
    const spin = feelings.isCalm ? 0 : charge * charge * 5;
    const lean = wander(i * 3.1, 1) * 0.16;
    const radius = Math.max(0.01, size * state.ripeness * (1 + 0.55 * swelling) * (1 - risen));
    pose(
      matrix,
      x + feelings.tremble(i, charge * 1.5),
      seat + size * 0.22 + swelling * size * 0.75 + risen * 90 - sunk * 6,
      z,
      yaw + (isBlade ? 0 : spin + feelings.time * 0.15 * feelings.awake),
      radius,
      radius,
      radius,
      isBlade ? 0.16 : lean,
      lean,
    );
    this.crystals.add(cell.power, matrix, 0.02 + 0.1 * feelings.awake + 0.95 * charge * charge + risen * 0.6);
    if (sunk) return;
    this.collars.add(
      pose(matrix, x, seat, z),
      size * (1.06 + 0.14 * charge),
      size * 0.24 * (1 + 0.3 * charge),
      color.copy(this.skin.dark).lerp(this.skin.pale, 0.15 + 0.6 * charge),
      charge * 0.6,
    );
  }

  /** 0..1 and a little over, as a new cell springs up. */
  private grownFromBud(cell: Cell): number {
    const age = this.feelings.worldTime - cell.changedAt;
    return age < GROWING && age >= 0 ? overshoot(age / GROWING) : 1;
  }
}

/** Broken, with nothing to come back. */
const isGoneForGood = (cell: Cell): boolean => cell.changedAt === Infinity && cell.hp <= 0;

const budding = (cell: Cell): number => smoothstep(1 - clamp(cell.reload / BUDDING, 0, 1));
