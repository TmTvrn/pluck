// A player who rides, catches, waits for a clear line and lets go. Not clever, but honest:
// it sees the world late, by `react` seconds, and its hands are only as good as its skill.
import type { Vec } from '../../../src/math/index.ts';
import { TAU, angleOf, mod, pointAt, seededRandom, shortestTurn } from '../../../src/math/index.ts';
import type { Hold, Intent, Rail, Shot, Top, World } from '../../../src/classic/model/index.ts';
import { Game, NO_INTENT, TICK } from '../../../src/classic/sim/game.ts';
import { traceHold } from '../../../src/classic/sim/holds/index.ts';
import { HOLD_SPECS } from '../../../src/classic/sim/layout/index.ts';
import { railRadiusAt } from '../../../src/classic/sim/top/index.ts';

export interface Skill {
  name: string;
  /** Seconds between looking and doing. */
  react: number;
  /** Error in judging when to open the field. */
  sloppy: number;
  /** Chance to notice danger at all. */
  wary: number;
  /** Does it look for the open line, and wait for the organ to open? */
  aims: boolean;
  /** Does it know what a surge is for? */
  surges: boolean;
}
export const SKILLS: Skill[] = [
  { name: 'new', react: 0.36, sloppy: 0.17, wary: 0.5, aims: false, surges: false },
  { name: 'able', react: 0.25, sloppy: 0.08, wary: 0.8, aims: true, surges: true },
  { name: 'sharp', react: 0.17, sloppy: 0.035, wary: 0.96, aims: true, surges: true },
];

/** Seconds between one look and the next, and how long it leans out to leave a rail. */
const LOOK_EVERY = 0.05;
const LEAN_OUT = 0.3;
/** Stands for no direction at all, so that whatever comes next is a new one. */
const NOWHERE = 9;
/** It looks no further ahead than this many seconds for something to catch. */
const FORESIGHT = 9;
const NO_KEY: Vec = { x: 0, y: 0 };

/** What it means to do once its hands catch up with its eyes. */
interface Plan {
  /** The time to do it. */
  at: number;
  /** Which way round the rail: 1 clockwise, -1 counter-clockwise, 0 let go. */
  way: number;
  field: boolean;
  throwNow: boolean;
  wear: boolean;
  surge: boolean;
  /** Leave the rail. */
  leanOut: boolean;
}
const newPlan = (): Plan => ({
  at: 0,
  way: 0,
  field: false,
  throwNow: false,
  wear: false,
  surge: false,
  leanOut: false,
});

/** One look at the world from a Hold's rail. */
interface Look {
  world: World;
  top: Top;
  hold: Hold;
  rail: Rail;
  /** How far out the top is, and which way it lies from the Hold. */
  r: number;
  bearing: number;
  /** What the Hold is doing now, by a name it will not have again. */
  turn: string;
  plan: Plan;
  /** Which way to run, 0 if nothing is wrong, and whether here is the best place to be. */
  flee: number;
  stay: boolean;
}
/** A crystal it could catch, how soon, and where round the rail it will cross. */
interface Catch {
  shot: Shot;
  eta: number;
  bearing: number;
}

export class Bot {
  private readonly skill: Skill;
  private readonly random: () => number;
  private readonly plans: Plan[] = [];
  private doing: Plan = newPlan();
  private lookIn = 0;
  /** How wrong it is, this time, about when a crystal will arrive. */
  private misjudgement = 0;
  /** Each danger is noticed, or not, once and for all. */
  private readonly noticed = new Map<string, boolean>();
  // Its hands.
  private way = 0;
  private key: Vec = NO_KEY;
  private hasSurged = false;
  private leanOutLeft = 0;
  private heldBefore = 0;
  private caughtAt = 0;

  constructor(skill: Skill, seed = 1) {
    this.skill = skill;
    this.random = seededRandom(seed);
  }

  intent(world: World): Intent {
    this.lookIn -= TICK;
    if (this.lookIn <= 0) {
      this.lookIn = LOOK_EVERY;
      const plan = this.look(world);
      if (plan) this.plans.push({ ...plan, at: world.time + this.skill.react });
    }
    while (this.plans.length && this.plans[0]!.at <= world.time) {
      this.doing = this.plans.shift()!;
      this.hasSurged = false;
    }
    return world.top.mode === 'rail' ? this.ride(world, this.doing) : this.goHome(world);
  }

  // ---- Hands ----

  private ride(world: World, plan: Plan): Intent {
    const surge = plan.surge && !this.hasSurged;
    if (surge) this.hasSurged = true;
    if (plan.leanOut && this.leanOutLeft <= 0) this.leanOutLeft = LEAN_OUT;
    const field = this.holdField(world, plan);
    if (this.leanOutLeft > 0) return { ...NO_INTENT, ...this.leanOut(world.top), field };
    if (!this.press(world.top, plan.way)) return { ...NO_INTENT, field, surge };
    return { ...this.key, field, surge, wear: plan.wear };
  }

  /** Lets the keys go for a moment, then pushes straight out. */
  private leanOut(top: Top): Vec {
    this.leanOutLeft -= TICK;
    this.way = NOWHERE;
    this.key = NO_KEY;
    return this.leanOutLeft > 0.2 ? NO_KEY : { x: Math.sin(top.angle), y: -Math.cos(top.angle) };
  }

  /** Presses the key that leads the way asked. False if it is already down and must be let go first. */
  private press(top: Top, way: number): boolean {
    if (way === this.way) return true;
    this.way = way;
    if (!way) {
      this.key = NO_KEY;
      return true;
    }
    const dx = Math.cos(top.angle) * way;
    const dy = Math.sin(top.angle) * way;
    const key = Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) };
    if (key.x === this.key.x && key.y === this.key.y) {
      this.key = NO_KEY;
      this.way = NOWHERE;
      return false;
    }
    this.key = key;
    return true;
  }

  /** Holds X from the catch until the throw. */
  private holdField({ top, time }: World, plan: Plan): boolean {
    if (top.held.length > this.heldBefore) this.caughtAt = time;
    this.heldBefore = top.held.length;
    return this.heldBefore ? !plan.throwNow : plan.field;
  }

  /** Loose: back to a rail, unless something is breathing in. */
  private goHome(world: World): Intent {
    const { top } = world;
    const rail = nearestHoldRail(world);
    if (!rail) return NO_INTENT;
    if (top.mode === 'held') {
      const side = Math.floor(world.time * 2) % 2 ? 1 : -1;
      return { ...NO_INTENT, x: side, surge: this.random() < 0.05 };
    }
    const isInside = Math.hypot(rail.x - top.x, rail.y - top.y) < rail.r;
    const heading = angleOf(rail.x - top.x, rail.y - top.y) + (isInside ? Math.PI : 0);
    const hold = world.holds.find(({ id }) => id === rail.holdId);
    const isBreathedIn = this.skill.surges && hold !== undefined && hold.pull > 300 && isInside;
    return {
      x: Math.sin(heading),
      y: -Math.cos(heading),
      field: top.held.length > 0,
      surge: isBreathedIn && top.surgeCooldown <= 0 && this.random() < 0.02,
      wear: false,
    };
  }

  // ---- Eyes ----

  private look(world: World): Plan | undefined {
    const { top } = world;
    const rail = world.rails.find(({ id }) => id === top.railId);
    const hold = world.holds.find(({ id }) => id === rail?.holdId);
    if (!rail || !hold) return undefined;
    const look: Look = {
      world,
      top,
      hold,
      rail,
      r: railRadiusAt(rail, top.angle),
      bearing: angleOf(top.x - hold.x, top.y - hold.y),
      turn: `${hold.id}${hold.organ.act}${Math.round((world.time - hold.memory.actTime!) * 5)}`,
      plan: newPlan(),
      flee: 0,
      stay: false,
    };
    // What cannot be caught, first.
    this.watchGlass(look);
    this.watchRings(look);
    this.watchMinions(look);
    this.watchHold(look);
    const next = this.soonestCatch(look);
    this.goToMeet(look, next);
    this.keepClear(look);
    if (top.held.length) this.waitForLine(look, next);
    const { plan, stay } = look;
    // Keep moving when nothing is happening: sitting still draws a lump.
    if (!plan.way && !next && !top.held.length && !stay) plan.way = Math.floor(world.time / 3) % 2 ? 1 : -1;
    return plan;
  }

  private notices(danger: string): boolean {
    if (!this.noticed.has(danger)) this.noticed.set(danger, this.random() < this.skill.wary);
    return this.noticed.get(danger)!;
  }

  private watchGlass(look: Look): void {
    const { hold, turn, world } = look;
    const { aim } = hold;
    if (aim && aim.elapsed > aim.lock - 0.12 && this.notices(turn))
      look.flee ||= dodge(look, hold, aim.angle, aim.pattern === 'spread' ? 50 : 56);
    for (const shot of world.shots)
      if (!shot.fromPlayer && !shot.power && !shot.ring && this.notices(`s${shot.id}`))
        look.flee ||= dodge(look, shot, angleOf(shot.vx, shot.vy), 48);
  }

  /** Each ring is let by through its nearest gap, or behind something big. */
  private watchRings(look: Look): void {
    const { top, r, plan } = look;
    for (const shot of look.world.shots) {
      if (!shot.ring || !this.notices(`r${shot.id}`)) continue;
      const eta = (Math.hypot(top.x - shot.x, top.y - shot.y) - shot.r) / shot.ring.speed;
      if (eta < -0.05 || eta > 1.1) continue;
      const toGap = turnToShelter(look, shot);
      if (Math.abs(toGap) > 0.02 && toGap !== NOWHERE) look.flee ||= Math.sign(toGap);
      else if (!toGap && eta < 0.7) {
        look.flee = 0;
        look.stay = true;
      }
      const isTooFar = Math.abs(toGap) * r > 440 * eta + 25;
      if (this.canSurge(top) && isTooFar && eta < this.skill.react + 0.12) plan.surge = true;
    }
  }

  private watchMinions(look: Look): void {
    const { top, rail, bearing, plan } = look;
    for (const minion of look.world.minions) {
      const distance = Math.hypot(minion.x - top.x, minion.y - top.y);
      if (minion.mode !== 'hunting' || distance >= 170 || !this.notices(`m${minion.id}`)) continue;
      if (this.canSurge(top) && distance < 110) plan.surge = true;
      look.flee ||= shortestTurn(angleOf(minion.x - rail.x, minion.y - rail.y), bearing) > 0 ? 1 : -1;
    }
  }

  private canSurge(top: Top): boolean {
    return this.skill.surges && top.surgeCooldown <= 0;
  }

  /** What the Hold itself is up to. */
  private watchHold(look: Look): void {
    const { top, hold, r, bearing, turn, plan } = look;
    const { memory, organ } = hold;
    const { act } = organ;
    const isCommitted = organ.windUp > 0.6 || (memory.going! > 0 && memory.actTime! < 0.35);
    if ((act === 'tap' || act === 'reach') && isCommitted && !memory.grip && this.notices(turn)) {
      const off = shortestTurn(angleOf(memory.targetX! - hold.x, memory.targetY! - hold.y), bearing);
      if (Math.abs(off) * r < 85)
        look.flee ||= Math.abs(top.orbit) > 0.3 ? Math.sign(top.orbit) : Math.sign(off) || 1;
    }
    if (act === 'sweep' && this.notices(turn)) look.flee ||= memory.dir!;
    if (act === 'pinch' && this.skill.surges && this.notices(turn) && organ.windUp > 0.2) plan.leanOut = true;
    if (act === 'inhale') {
      const offFront = shortestTurn(organ.facing, bearing);
      if (Math.abs(offFront) < 0.62 && r < 300 && this.notices(turn)) look.flee ||= offFront > 0 ? 1 : -1;
    }
    // Be anywhere but where it is listening.
    if (hold.kind === 'listener' && memory.sure! > 0.3 && this.skill.aims) {
      const ear = hold.joints[0]!;
      const off = shortestTurn(angleOf(ear.x - hold.x, ear.y - hold.y), bearing);
      if (Math.abs(off) < 0.95) look.flee ||= off > 0 ? 1 : -1;
    }
  }

  /** What can be caught, soonest first. */
  private soonestCatch({ world, hold, r, bearing }: Look): Catch | undefined {
    let soonest: Catch | undefined;
    for (const shot of world.shots) {
      if (shot.fromPlayer || !shot.power || shot.ring || shot.age <= 0.05) continue;
      const eta = secondsToCross(shot, hold, r);
      if (eta === undefined || eta >= (soonest?.eta ?? FORESIGHT)) continue;
      const crossing = angleOf(shot.x + shot.vx * eta - hold.x, shot.y + shot.vy * eta - hold.y);
      const isInReach = Math.abs(shortestTurn(bearing, crossing)) * r < 400 * eta + 70;
      if (isInReach) soonest = { shot, eta, bearing: crossing };
    }
    return soonest;
  }

  private goToMeet({ top, r, bearing, plan }: Look, next: Catch | undefined): void {
    const { react, sloppy } = this.skill;
    const isBusy = top.held.length > 0 && !(top.breath > 0.1 && top.fieldUp);
    if (!next || isFull(top) || isBusy) {
      this.misjudgement = (this.random() * 2 - 1) * sloppy;
      return;
    }
    const lead = top.fieldUp || top.held.length ? 0 : react;
    const toGo = shortestTurn(bearing, next.bearing) * r - top.orbit * r * 0.14;
    if (Math.abs(toGo) > 30) plan.way = Math.sign(toGo);
    if (next.eta - lead < (sloppy > 0.05 ? 0.26 : 0.16) + this.misjudgement) plan.field = true;
  }

  private keepClear(look: Look): void {
    const { world, top, r, plan } = look;
    // Hands full or out of breath: what cannot be caught must be stepped round.
    const cannotCatch = isFull(top) || (top.held.length > 0 && !(top.fieldUp && top.breath > 0.12));
    if (!look.flee && this.skill.wary > 0.6 && cannotCatch)
      for (const shot of world.shots)
        if (!shot.fromPlayer && shot.power && Math.hypot(shot.x - top.x, shot.y - top.y) < 190)
          look.flee ||= dodge(look, shot, angleOf(shot.vx, shot.vy), 40);
    if (look.flee) plan.way = look.flee;
    else if (look.stay) {
      plan.way = 0;
      if (Math.abs(top.orbit) * r < 60) this.way = 0;
    }
  }

  /** Holding something: waits for a line worth having, but not for ever. */
  private waitForLine(look: Look, next: Catch | undefined): void {
    const { world, top, hold, r, bearing, plan } = look;
    const { power } = top.held.at(-1)!;
    if (power === 'mend' && top.spin < 0.45) {
      plan.wear = true;
      return;
    }
    const isMoreComing = next !== undefined && next.eta < 0.8 && !isFull(top) && top.fieldUp;
    if (isMoreComing) return;
    const isOpen = hold.organ.open > 0.4 || power === 'mend';
    const waited = world.time - this.caughtAt;
    const walls = wallsBetween(hold, bearing + top.orbit * this.skill.react, r);
    if (this.isWorthThrowing(top, walls, isOpen, waited) && waited > 0.12) plan.throwNow = true;
    else if (this.skill.aims && !look.flee && !look.stay) plan.way = Math.sign(wayToOpenLine(look));
  }

  private isWorthThrowing(top: Top, walls: number, isOpen: boolean, waited: number): boolean {
    if (!this.skill.aims) return waited > (isOpen ? 0.2 : 1.2);
    const patience = !top.fieldUp ? 1.1 : isFull(top) ? 1.4 : 3;
    return (walls === 0 && isOpen) || waited > patience || (walls > 0 && waited > 1.3 && !isOpen);
  }
}

const isFull = (top: Top): boolean => top.held.length >= 3;

function nearestHoldRail({ rails, top }: World): Rail | undefined {
  let nearest: Rail | undefined;
  let least = Infinity;
  for (const rail of rails) {
    if (!rail.holdId || rail.spiral) continue;
    const distance = Math.abs(Math.hypot(rail.x - top.x, rail.y - top.y) - rail.r);
    if (distance < least) {
      least = distance;
      nearest = rail;
    }
  }
  return nearest;
}

/** Which way to step aside for something that comes from a place at an angle, `width` to either side. 0 if it will miss. */
function dodge({ top, rail }: Look, from: Vec, angle: number, width: number): number {
  const dx = Math.sin(angle);
  const dy = -Math.cos(angle);
  const px = top.x - from.x;
  const py = top.y - from.y;
  if (px * dx + py * dy < 0) return 0;
  const side = px * -dy + py * dx;
  if (Math.abs(side) > width) return 0;
  const onRail = angleOf(top.x - rail.x, top.y - rail.y);
  const clockwise = Math.cos(onRail) * -dy + Math.sin(onRail) * dx;
  const away = Math.sign(side * clockwise) || 1;
  const isDeadCentre = Math.abs(side) < 14;
  return isDeadCentre && Math.abs(top.orbit) > 0.4 ? Math.sign(top.orbit) : away;
}

/** How far to turn to let a ring by: 0 if it is safe here, NOWHERE if it is safe nowhere. */
function turnToShelter({ top, hold }: Look, shot: Shot): number {
  const bearing = angleOf(top.x - shot.x, top.y - shot.y) + top.orbit * 0.16;
  const gaps = [...shot.ring!.gaps];
  for (const cell of hold.cells) {
    if (cell.hp <= 0 || cell.kind !== 'gem' || cell.r < 24) continue;
    const distance = Math.hypot(cell.x - shot.x, cell.y - shot.y);
    if (distance > shot.r)
      gaps.push({ angle: angleOf(cell.x - shot.x, cell.y - shot.y), halfAngle: (cell.r + 14) / distance });
  }
  let least = NOWHERE;
  for (const { angle, halfAngle } of gaps) {
    const off = shortestTurn(bearing, angle);
    if (Math.abs(off) < halfAngle * 0.6) return 0;
    if (Math.abs(off) < Math.abs(least)) least = off;
  }
  return least;
}

/** Seconds until a shot crosses the circle of radius `r` round `centre` on its way out. */
function secondsToCross(shot: Shot, centre: Vec, r: number): number | undefined {
  const x = shot.x - centre.x;
  const y = shot.y - centre.y;
  const a = shot.vx * shot.vx + shot.vy * shot.vy;
  const b = x * shot.vx + y * shot.vy;
  const discriminant = b * b - a * (x * x + y * y - r * r);
  if (discriminant < 0 || a === 0) return undefined;
  const t = (-b + Math.sqrt(discriminant)) / a;
  return t > 0 ? t : undefined;
}

/** Steps round the rail to where the fewest cells are in the way, nearer ones first. */
function wayToOpenLine({ hold, bearing, r }: Look): number {
  let best = 0;
  let least = Infinity;
  for (let step = -12; step <= 12; step++) {
    const cost = wallsBetween(hold, bearing + step * 0.13, r) + Math.abs(step) * 0.06;
    if (cost < least) {
      least = cost;
      best = step;
    }
  }
  return best;
}

/** Cells standing between a place on the rail and the organ: 0, 1, or 2 for any more. */
function wallsBetween(hold: Hold, angle: number, r: number): number {
  const from = pointAt(hold, angle, r);
  const hit = traceHold(hold, from.x, from.y, hold.x, hold.y, 11);
  if (!hit || hit.kind === 'organ') return 0;
  const cell = hold.cells[hit.cell]!;
  const hpBefore = cell.hp;
  cell.hp = 0;
  const behind = traceHold(hold, from.x, from.y, hold.x, hold.y, 11);
  cell.hp = hpBefore;
  return behind?.kind === 'cell' ? 2 : 1;
}

/** Everything a Hold needs freed before it can be reached. */
function freedBefore(id: string): string[] {
  if (id === 'looker') return [];
  if (id !== 'still') return ['looker'];
  return HOLD_SPECS.filter((spec) => spec.id !== 'still').map((spec) => spec.id);
}

/** The top set down on a Hold's outer rail. */
export function sit(world: World, id: string, angle = Math.PI): void {
  const rail = world.rails.filter(({ holdId }) => holdId === id).at(-1)!;
  Object.assign(world.top, {
    mode: 'rail',
    railId: rail.id,
    angle: mod(angle, TAU),
    orbit: 0,
    vx: 0,
    vy: 0,
    worn: undefined,
    ...pointAt(rail, angle, rail.r),
  });
}

export function arrive(id: string, angle = Math.PI): { game: Game; w: World; h: Hold } {
  const game = new Game({ freed: freedBefore(id), score: 0 });
  const { world } = game;
  game.start();
  sit(world, id, angle);
  return { game, w: world, h: world.holds.find((hold) => hold.id === id)! };
}

export interface Bout {
  won: boolean;
  time: number;
  topples: number;
  hits: number;
  caught: number;
  thrown: number;
  blows: number;
  shut: number;
  offered: number;
  broken: number;
  /** What hurt it. */
  by: Record<string, number>;
  phases: number[];
}
const newBout = (): Bout => ({
  won: false,
  time: 0,
  topples: 0,
  hits: 0,
  caught: 0,
  thrown: 0,
  blows: 0,
  shut: 0,
  offered: 0,
  broken: 0,
  by: {},
  phases: [],
});

/** Ends when the Hold lets go, or time is up. A topple sets it down again on the outer rail, as the world does near by. */
export function fight(id: string, skill: Skill, seed: number, limit = 420): Bout {
  const { game, w: world, h: hold } = arrive(id, Math.PI + seed);
  const bot = new Bot(skill, seed * 131 + 7);
  const bout = newBout();
  for (let n = 0; n < limit / TICK; n++) {
    game.tick(bot.intent(world));
    bout.time += TICK;
    for (const event of game.takeEvents()) {
      if (event.type === 'hit') {
        bout.hits++;
        bout.by[event.from] = (bout.by[event.from] ?? 0) + 1;
      } else if (event.type === 'catch') bout.caught++;
      else if (event.type === 'throw') bout.thrown++;
      else if (event.type === 'organ-hit') bout.blows++;
      else if (event.type === 'organ-shut') bout.shut++;
      else if (event.type === 'break') bout.broken++;
      else if (event.type === 'fire' && event.power) bout.offered++;
      else if (event.type === 'topple') bout.topples++;
      else if (event.type === 'reset') sit(world, id, Math.PI + seed + bout.topples);
      else if (event.type === 'phase') bout.phases.push(Math.round(bout.time));
      else if (event.type === 'freed' && event.holdId === hold.id) {
        bout.won = true;
        return bout;
      }
    }
  }
  return bout;
}
