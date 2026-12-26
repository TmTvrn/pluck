// Where we look from. It never turns: up is always away from you. It leads you a little, squeezes at the pass, and opens wide for the Still.
import * as THREE from 'three';
import { clamp } from '../../math/index.ts';
import type { GameEvent, World } from '../model/index.ts';
import { outside } from '../model/index.ts';
import { duelOf } from '../sim/index.ts';

// Elevation above the floor, in degrees. Stay high enough to see over a bank in portrait.
const TRAVEL = 33;
const SQUEEZE = 1140;
const NEAR = 1360;
const FAR = 1870;

const smooth = (edge0: number, edge1: number, x: number): number => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Where a scene wants to look from, and at what. Heights are y, as in the picture. */
export interface Film {
  eye: readonly [number, number, number];
  at: readonly [number, number, number];
  /** 0 leaves the camera to the game, 1 takes all of it. */
  share: number;
}

export class CameraRig {
  readonly lens = new THREE.PerspectiveCamera(30, 1, 60, 4900);
  readonly focus = { x: 0, y: 0 };
  /** A scene has the camera, or some of it. The game's own goes on below, so that it can be handed back. */
  film?: Film | undefined;
  /** The middle of what is seen on the ground, scene or no scene. */
  readonly sees = { x: 0, y: 0 };
  /** How much of the shaking you want to see, 0 to 1. */
  shaking = 1;
  private elevation = TRAVEL;
  private distance = NEAR;
  private leadX = 0;
  private leadY = 0;
  private shake = 0;
  private kickX = 0;
  private kickY = 0;
  private zoom = 0;
  private dip = 0;
  private tossed = 0;
  /** 0 to 1: how much this is about a duel. */
  private duel = 0;
  private speedBreath = 0;
  private isPlaced = false;
  private readonly before = { eye: new THREE.Vector3(), turn: new THREE.Quaternion() };

  update(world: World, events: readonly GameEvent[], dt: number, time: number, calm: boolean): void {
    const { top, boss } = world;
    const away = Math.hypot(top.x - boss.x, top.y - boss.y);

    // Smoothly transition from narrow pass (squeeze) to the open hollow (reveal).
    const isFighting = boss.mood !== 'asleep' && boss.mood !== 'freed';
    const title = world.phase === 'title';
    // Track the simulated flight directly: the usual spring lags by an entire
    // screen at launch speed, and carries that error through the landing.
    const flying = world.thrown >= 0;
    const progress = flying ? clamp(world.thrown / world.flight.lasts, 0, 1) : 0;
    const flight = 4 * progress * (1 - progress);
    const liftOff = smooth(0.17, calm ? 1.02 : 0.78, world.thrown);
    // The great throw shows you the whole land; a spring only the next stretch.
    const climb = flight * flight * (flying ? clamp(world.flight.lasts / 2.6, 0, 1) ** 1.4 : 1);
    const ending = boss.mood === 'freed' ? smooth(0, 5.5, boss.since) : 0;
    const fight = isFighting ? smooth(1120, 740, away) : 0;
    const reveal = boss.mood === 'asleep' ? smooth(910, 790, away) : 0;
    const freed = boss.mood === 'freed' ? smooth(1150, 760, away) : 0;
    const hollow = Math.max(fight, reveal, freed);

    const inPass = smooth(1280, 1080, away) * (1 - smooth(860, 740, away));
    const narrow = smooth(-340, -235, outside(top.x, top.y));
    const squeeze = boss.mood === 'asleep' && top.y > 420 ? inPass * narrow : 0;

    // Smooth velocity look-ahead separately so sudden bounces or reversals never jerk the view.
    const leadScale = flying ? 0 : calm ? 0.08 : 0.22;
    const maxLead = calm ? 55 : 155;
    let rawLeadX = top.vx * leadScale;
    let rawLeadY = top.vy * leadScale;
    const rawLen = Math.hypot(rawLeadX, rawLeadY);
    if (rawLen > maxLead) {
      rawLeadX *= maxLead / rawLen;
      rawLeadY *= maxLead / rawLen;
    }
    const leadShare = this.isPlaced ? 1 - Math.exp(-(calm ? 2.2 : 4) * dt) : 1;
    this.leadX += (rawLeadX - this.leadX) * leadShare;
    this.leadY += (rawLeadY - this.leadY) * leadShare;

    // Gently frame the nearest active foe when outside the boss fight so threats never blindside you.
    let threatX = 0;
    let threatY = 0;
    if (!flying && hollow < 0.8) {
      let bestCost = 680;
      for (const foe of world.foes) {
        const dx = foe.x - top.x;
        const dy = foe.y - top.y;
        const dist = Math.hypot(dx, dy);
        const urgent = foe.mood === 'warning' || foe.mood === 'charging' ? 0.78 : 1;
        if (dist * urgent < bestCost) {
          bestCost = dist * urgent;
          const pull = (1 - dist / 680) * 0.22 * (1 - hollow);
          threatX = clamp(dx * pull, -130, 130);
          threatY = clamp(dy * pull, -130, 130);
        }
      }
    }

    // Center cleanly between you and the Still during drink and fight so both stay well inside the frame.
    const bossLean =
      fight * 0.5 + reveal * 0.62 + squeeze * (1 - reveal) * 0.1 + freed * (0.64 - ending * 0.03);
    const leadWeight = 1 - hollow * 0.8;
    let targetX = top.x + (boss.x - top.x) * bossLean + this.leadX * leadWeight + threatX;
    let targetY =
      top.y + (boss.y - top.y) * bossLean + this.leadY * leadWeight + threatY - 40 * (1 - fight * 0.65);

    // A duel is seen whole: the dish stays where it is, and only the two of you move.
    const duel = duelOf(world);
    const isDuel = !!duel && duel.mood !== 'empty' && duel.mood !== 'over' && !flying;
    const near = isDuel ? smooth(520, 330, Math.hypot(top.x - duel.dish.x, top.y - duel.dish.y)) : 0;
    this.duel += (near - this.duel) * (1 - Math.exp(-3 * dt));
    if (duel) {
      targetX += (duel.dish.x - targetX) * 0.8 * this.duel;
      targetY += (duel.dish.y - 30 - targetY) * 0.8 * this.duel;
    }

    // Rising sense of speed in a groove: subtly breathe wider as your whirl builds up.
    const speed = Math.hypot(top.vx, top.vy);
    const targetBreath = calm || top.groove < 0 ? 0 : smooth(500, 800, speed) * 55;
    this.speedBreath += (targetBreath - this.speedBreath) * (1 - Math.exp(-3.5 * dt));

    // Move in at the shield, then give the whole volley room as soon as its
    // warning starts. Keep the wider composition through the last fan shot.
    const volley =
      boss.mood === 'blasting' || (boss.act !== 'shot' && (boss.mood === 'warning' || boss.shotsLeft > 0));
    const close = smooth(660, 370, away);
    const framing =
      !isFighting || calm || boss.mood === 'drinking' ? 0 : fight * (volley ? 70 : -220 * close);

    const baseDistance =
      NEAR +
      (FAR - NEAR) * hollow +
      framing +
      210 * reveal +
      (240 - 145 * ending) * freed -
      (NEAR - SQUEEZE) * squeeze * (1 - hollow) +
      this.speedBreath;
    // Tall screens pull back slightly so the arena and nearby threats still fit across.
    const narrowBoost = this.lens.aspect < 1 ? 1 + (1 - this.lens.aspect) * (0.45 + 0.44 * hollow) : 1;
    const desiredDistance = baseDistance * narrowBoost;

    const rate = calm ? 2.6 : 3.6;
    const share = this.isPlaced && !flying ? 1 - Math.exp(-rate * dt) : 1;
    const distShare = this.isPlaced && !flying ? share * 0.75 : 1;
    // Drop at the lip of the hollow, then rise to read the attack lanes.
    const degrees = TRAVEL + 4 * fight - 7 * reveal - 9 * ending;
    const floor = 16 + this.lens.fov * 0.4;
    // Keep the far side visible as each hollow rushes past.
    const pitch = Math.max(degrees, floor);
    const cruise = calm ? 41 : 45;
    this.elevation += (pitch + climb * (cruise - pitch) - this.elevation) * distShare;
    const elevation = THREE.MathUtils.degToRad(this.elevation);
    this.isPlaced = true;
    this.focus.x += (targetX - this.focus.x) * share;
    this.focus.y += (targetY - this.focus.y) * share;
    this.distance += (desiredDistance + climb * (calm ? 880 : 1780) - this.distance) * distShare;

    // Keep the player comfortably inside the safe inner frame at every aspect ratio.
    const halfH = this.distance * Math.tan((this.lens.fov * Math.PI) / 360);
    const halfW = halfH * this.lens.aspect;
    const halfD = halfH / Math.sin(elevation);
    // A top closer than the focal plane projects larger along both axes.
    const maxOffY = (halfD * 0.62) / (1 + (halfD / this.distance) * 0.62 * Math.cos(elevation));
    this.focus.y = clamp(this.focus.y, top.y - maxOffY, top.y + maxOffY);
    const topDepth = this.distance - (top.y - this.focus.y) * Math.cos(elevation);
    const maxOffX = (halfW * 0.62 * topDepth) / this.distance;
    this.focus.x = clamp(this.focus.x, top.x - maxOffX, top.x + maxOffX);

    const kickAway = (fromX: number, fromY: number, amount: number): void => {
      const dx = top.x - fromX;
      const dy = top.y - fromY;
      const len = Math.hypot(dx, dy);
      if (len < 1) return;
      this.kickX += (dx / len) * amount;
      this.kickY += (dy / len) * amount;
    };

    for (const { type, x, y, angle = 0, size = 0.5, n = 1, charm } of events) {
      if (type === 'shoot') {
        this.kickX -= Math.cos(angle) * 1.6;
        this.kickY -= Math.sin(angle) * 1.6;
      } else if (type === 'throw') {
        const push = 4.5 + Math.min(8, n) * 1.4;
        this.kickX -= Math.cos(angle) * push;
        this.kickY -= Math.sin(angle) * push;
      } else if (type === 'groove-in') {
        // Small tactile dip as you drop into the porcelain trough.
        this.dip = Math.max(this.dip, 0.55 + 0.45 * size);
        this.kickX += Math.cos(angle) * 3 * size;
        this.kickY += Math.sin(angle) * 3 * size;
      } else if (type === 'hurt') {
        this.shake = Math.max(this.shake, 16);
        this.kickX += Math.cos(angle) * 18;
        this.kickY += Math.sin(angle) * 18;
      } else if (type === 'boss-blast') {
        this.shake = Math.max(this.shake, 16);
        this.kickX += Math.cos(angle) * 14;
        this.kickY += Math.sin(angle) * 14;
        this.zoom = Math.max(this.zoom, 0.55);
      } else if (type === 'boss-wound' || type === 'boss-freed') {
        this.shake = Math.max(this.shake, 16);
        kickAway(x, y, 18);
        this.zoom = 1;
      } else if (type === 'ram') {
        this.shake = Math.max(this.shake, 16);
        this.kickX += Math.cos(angle) * 16;
        this.kickY += Math.sin(angle) * 16;
        this.zoom = Math.max(this.zoom, 0.85);
      } else if (type === 'doll-land') {
        this.shake = Math.max(this.shake, 3 + 4 * (n ?? 0));
      } else if (type === 'whirl' || type === 'slam' || type === 'chord') {
        this.shake = Math.max(this.shake, type === 'slam' ? 18 : 12);
        this.zoom = Math.max(this.zoom, 0.6);
      } else if (type === 'boss-counter') {
        this.shake = Math.max(this.shake, 10);
        kickAway(x, y, 14);
        this.zoom = Math.max(this.zoom, 0.75);
      } else if (type === 'ring-gone' || type === 'comet-burst') {
        this.shake = Math.max(this.shake, 7);
        kickAway(x, y, 10);
        this.zoom = Math.max(this.zoom, 0.45);
      } else if (type === 'arc-burst' || type === 'foe-burst') {
        this.shake = Math.max(this.shake, 6);
        kickAway(x, y, 5);
      } else if (type === 'duel-hit') {
        this.shake = Math.max(this.shake, 6 + 10 * size);
        this.zoom = Math.max(this.zoom, 0.25 * size);
      } else if (type === 'duel-land') this.shake = Math.max(this.shake, 15);
      else if (type === 'ring-out' || type === 'duel-out' || type === 'duel-lost') {
        this.shake = Math.max(this.shake, 14);
        this.zoom = Math.max(this.zoom, 0.5);
        kickAway(x, y, 12);
      } else if (type === 'clash') {
        this.shake = Math.max(this.shake, 9 * size);
        kickAway(x, y, 10 * size);
      } else if (type === 'slingshot') {
        this.shake = Math.max(this.shake, 3.5 * size);
        this.kickX += Math.cos(angle) * 6 * size;
        this.kickY += Math.sin(angle) * 6 * size;
      } else if (type === 'charm-act' && charm === 'drum') {
        this.shake = Math.max(this.shake, 11);
        this.zoom = Math.max(this.zoom, 0.6);
      } else if (type === 'charm-act' && charm === 'domino') this.shake = Math.max(this.shake, 5);
      else if (type === 'thread-snap') {
        this.shake = Math.max(this.shake, 5 * size);
        kickAway(x, y, 6 * size);
      } else if (type === 'stalk') {
        this.shake = Math.max(this.shake, 3 * size);
        this.kickX += Math.cos(angle) * 5 * size;
        this.kickY += Math.sin(angle) * 5 * size;
      }
    }

    const kickLen = Math.hypot(this.kickX, this.kickY);
    if (kickLen > 28) {
      this.kickX *= 28 / kickLen;
      this.kickY *= 28 / kickLen;
    }
    const kickDecay = Math.exp(-18 * dt);
    this.kickX *= kickDecay;
    this.kickY *= kickDecay;
    this.zoom = Math.max(0, this.zoom - dt / 0.6);
    this.dip = Math.max(0, this.dip - dt / 0.26);
    this.shake *= Math.exp(-7 * dt);

    const felt = calm ? 0 : this.shaking;
    const shaken = felt * this.shake;
    const kx = felt * this.kickX;
    const ky = felt * this.kickY;
    const zoomScale = calm ? 1 : 1 - 0.045 * Math.sin(Math.PI * (1 - this.zoom)) * this.zoom;
    const dipDrop = calm ? 0 : 28 * Math.sin(Math.PI * (1 - this.dip)) * this.dip;
    const dist = this.distance * zoomScale - dipDrop;

    const sx = this.focus.x + Math.sin(time * 71) * shaken + kx;
    const sy = this.focus.y + Math.sin(time * 89 + 1) * shaken + ky;
    this.lens.position.set(sx, Math.sin(elevation) * dist, sy + Math.cos(elevation) * dist);
    // Title poster. The wordmark occupies the upper quarter; sight just above
    // the skyline to stack the distant ear, jewel and point below it.
    const blend = title ? 1 : flying ? 1 - liftOff : 0;
    const airborne = 300 * flight;
    // Up with you, a little, when the land tosses you.
    this.tossed += ((calm ? 0 : 0.3 * top.lift) - this.tossed) * (1 - Math.exp(-6 * dt));
    // At takeoff keep the jewel in the close-up. Once overhead, let it rise
    // above the centre so there is space to see its shadow far below it.
    this.lens.position.y += airborne * 0.36 + this.tossed;
    const tall = smooth(1.2, 0.5, this.lens.aspect);
    const span = 417 - 48 * tall;
    const lift = 55 + 53 * tall;
    const side = 116 - 88 * tall;
    this.lens.position.x += blend * (top.x + side - this.lens.position.x);
    this.lens.position.y += blend * (lift + airborne - this.lens.position.y);
    this.lens.position.z += blend * (top.y + span - this.lens.position.z);
    this.lens.lookAt(
      sx + blend * (top.x + 33 - 22 * tall - sx),
      (lift + 17 - 10 * tall + airborne) * blend + airborne * 0.36 * (1 - blend),
      sy + blend * (top.y - sy),
    );
    this.follow(shaken * Math.sin(time * 71), shaken * Math.sin(time * 89 + 1));
    this.lens.updateMatrixWorld();
  }

  /** Hands as much of the camera to the scene as it asks for. */
  private follow(shakeX: number, shakeY: number): void {
    const { film, lens, before, focus, sees } = this;
    const share = film ? clamp(film.share, 0, 1) : 0;
    [sees.x, sees.y] = [focus.x, focus.y];
    if (!film || !share) return;
    before.eye.copy(lens.position);
    before.turn.copy(lens.quaternion);
    const [x, y, z] = film.at;
    // A tall picture steps back until as much fits across.
    const across = Math.tan((lens.fov * Math.PI) / 360) * lens.aspect;
    const back = Math.max(1, (0.4 / across) ** 0.85);
    lens.position.set(
      x + (film.eye[0] - x) * back + shakeX * 0.6,
      y + (film.eye[1] - y) * back + shakeY * 0.6,
      z + (film.eye[2] - z) * back,
    );
    lens.lookAt(x + shakeX * 0.6, y + shakeY * 0.6, z);
    lens.position.lerpVectors(before.eye, lens.position, share);
    lens.quaternion.slerp(before.turn, 1 - share);
    sees.x += (x - sees.x) * share;
    sees.y += (z - sees.y) * share;
  }

  resize(aspect: number): void {
    this.lens.aspect = aspect;
    // A tall screen sees across the arena without fisheye warp.
    this.lens.fov = aspect >= 1.2 ? 30 : Math.min(54, 36 / aspect);
    this.lens.updateProjectionMatrix();
  }
}
