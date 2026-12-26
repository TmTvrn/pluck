// The Cup: all six rivals, one after another, in one great dish. You have three falls. Beat the six and the Cup is yours, and
// one fall is forgiven; then they come again, quicker, on floors that turn, melt and slip. Or somebody sits down beside you
// and takes the other top.
import { clamp, seededRandom } from '../../math/index.ts';
import type { Vec } from '../../math/index.ts';
import type { DishFloor, Intent, RivalName, World } from '../../engine/model/index.ts';
import type { Country, Creature, Second } from '../../engine/sim/index.ts';
import { challenge, duelOf, tell } from '../../engine/sim/index.ts';
import { CUP_LAND, DISH_R } from './land.ts';

export const CUP = {
  falls: 3,
  /** Seconds between two rivals. */
  between: 2.3,
  /** Each time round they are this much quicker, down to so much. */
  quicker: 0.84,
  quickest: 0.52,
  points: 1000,
  clean: 500,
  /** Seconds you lie there, how long the hop back takes and how high it goes. */
  lies: 0.65,
  hop: 0.6,
  high: 190,
  /** Of two of you, whoever sends the other out this often. */
  wins: 3,
} as const;

/** How far from the middle you get where the benches are. */
const ROOM = DISH_R + 74;
const ORDER: readonly RivalName[] = ['pip', 'posy', 'twill', 'clank', 'drip', 'tick'];
/** What the dish does the first time round. After that, luck decides. */
const FLOORS: readonly DishFloor[] = ['still', 'still', 'turns', 'melts', 'ice', 'turns'];
const ALL: readonly DishFloor[] = ['turns', 'melts', 'ice', 'still'];

export class Contest implements Creature {
  readonly second: Second | undefined;
  /** Rivals sent home for good. */
  beaten = 0;
  /** Your falls so far; against somebody else, since the last bout was over. */
  falls = 0;
  /** Bouts won, by you and by whoever sits beside you. */
  readonly won: [number, number] = [0, 0];
  /** Seconds since the last rival was beaten, or -1. */
  private since = 1;
  private isClean = true;
  private hop: { from: Vec; since: number } | undefined;
  private lay = -1;
  private bout = 0;
  private was = '';
  /** Who of two holds what. */
  line = '';
  private readonly random: () => number;

  constructor(luck: number, isForTwo: boolean) {
    this.random = seededRandom(luck * 131 + 9);
    if (isForTwo)
      this.second = {
        intent: { x: 0, y: 0, shoot: false, hold: false, dash: false },
        dashing: 0,
        dashRest: 0,
      };
  }

  get left(): number {
    return Math.max(0, CUP.falls - this.falls);
  }
  /** Times round. */
  get lap(): number {
    return Math.floor(this.beaten / ORDER.length);
  }

  update(world: World, _intent: Intent, dt: number): void {
    if (world.phase !== 'play' || world.thrown >= 0) return;
    const duel = duelOf(world)!;
    const { top } = world;
    top.safe = Math.max(top.safe, 0.2);
    // Dashes last one press.
    if (this.second) this.second.intent = { ...this.second.intent, dash: false };
    if (duel.mood !== this.was) {
      this.was = duel.mood;
      if (duel.mood === 'gloats') this.lost(world);
      else if (duel.mood === 'over') this.beat(world);
    }
    this.hopBack(world, dt);
    const far = Math.hypot(top.x, top.y);
    if (this.lay < 0 && !this.hop && far > ROOM && top.y < 150) {
      // The benches are for looking on.
      const [nx, ny] = [top.x / far, top.y / far];
      const into = Math.max(0, top.vx * nx + top.vy * ny);
      [top.x, top.y] = [nx * ROOM, ny * ROOM];
      [top.vx, top.vy] = [top.vx - nx * into, top.vy - ny * into];
    }
    if (this.second && duel.mood === 'bows') {
      // Fair is fair: both of you start from the same distance.
      const share = 1 - Math.exp(-9 * dt);
      top.x += (duel.dish.x * 2 - duel.to.x - top.x) * share;
      top.y += (duel.dish.y * 2 - duel.to.y - top.y) * share;
      top.vx = top.vy = 0;
    }
    if (this.since < 0) return;
    this.since += dt;
    if (this.since < CUP.between) return;
    if (this.left <= 0 && !this.second) {
      world.phase = 'won';
      world.phaseTime = 0;
      return tell(world, 'over', top.x, top.y, { n: this.beaten });
    }
    this.next(world);
  }

  private next(world: World): void {
    this.since = -1;
    this.isClean = true;
    const n = this.second ? this.bout : this.beaten;
    const floor =
      this.second || this.lap ? ALL[Math.floor(this.random() * ALL.length)]! : FLOORS[n % FLOORS.length]!;
    if (this.second) this.falls = 0;
    challenge(world, ORDER[n % ORDER.length]!, {
      // The first bout of two is plain, to get to know it.
      floor: this.second && !this.bout ? 'still' : floor,
      haste: Math.max(CUP.quickest, CUP.quicker ** this.lap),
      rage: this.lap,
    });
    this.bout++;
    const duel = duelOf(world)!;
    if (this.second) duel.second = this.second;
  }

  private beat(world: World): void {
    this.since = 0;
    if (this.second) {
      this.won[0]++;
      return tell(world, 'cup-bout', 0, 0, { n: 0 });
    }
    this.beaten++;
    world.score.owed += CUP.points * Math.ceil(this.beaten / 2) + (this.isClean ? CUP.clean : 0);
    if (this.isClean) tell(world, 'clean', world.top.x, world.top.y, { n: CUP.clean });
    if (this.beaten % ORDER.length) return;
    tell(world, 'cup-won', 0, 0, { n: this.lap });
    if (!this.falls) return;
    this.falls--;
    tell(world, 'spared', world.top.x, world.top.y, { n: this.left });
  }

  private lost(world: World): void {
    this.falls++;
    this.isClean = false;
    this.lay = 0;
    if (this.left > 0) return;
    this.since = 0;
    if (!this.second) return;
    this.won[1]++;
    tell(world, 'cup-bout', 0, 0, { n: 1 });
  }

  /** Over the rim you lie for a moment, and are back with a hop. */
  private hopBack(world: World, dt: number): void {
    const { top } = world;
    const to = { x: 0, y: DISH_R * 0.5 };
    if (this.lay >= 0) {
      this.lay += dt;
      if (this.lay < CUP.lies || (this.left <= 0 && !this.second)) return;
      this.lay = -1;
      this.hop = { from: { x: top.x, y: top.y }, since: 0 };
      tell(world, 'doll-leap', top.x, top.y);
    }
    const { hop } = this;
    if (!hop) return;
    hop.since += dt;
    const share = clamp(hop.since / CUP.hop, 0, 1);
    [top.x, top.y] = [hop.from.x + (to.x - hop.from.x) * share, hop.from.y + (to.y - hop.from.y) * share];
    top.vx = top.vy = 0;
    top.lift = Math.max(1, 4 * share * (1 - share) * CUP.high);
    if (share < 1) return;
    top.lift = 0;
    this.hop = undefined;
    tell(world, 'land', top.x, top.y, { size: 0.5, n: 1 });
  }
}

const all = new WeakMap<World, Contest>();
export const contestOf = (world: World): Contest | undefined => all.get(world);

const countryOf = (isForTwo: boolean): Country => ({
  land: isForTwo ? { ...CUP_LAND, id: 'two', name: 'Two Tops' } : CUP_LAND,
  first: [],
  second: [],
  creature(world) {
    Object.assign(world.boss, { x: 0, y: -9e5 });
    world.drops.length = 0;
    world.paint.amount.fill(1);
    world.paint.version++;
    const contest = new Contest(world.luck, isForTwo);
    all.set(world, contest);
    return contest;
  },
  hint(world) {
    const contest = all.get(world)!;
    return contest.second && contest.won[0] + contest.won[1] === 0 ? contest.line : undefined;
  },
  calls(world, { type, n = 0 }) {
    const contest = all.get(world)!;
    const { name } = duelOf(world)!.rival;
    const colour = '#8f4bf0';
    const own = '#12a67c';
    if (type === 'duel-drop') {
      const its = { still: '', turns: 'It turns!', melts: 'It melts!', ice: 'Ice!' }[duelOf(world)!.floor];
      return its ? { sign: `${name} · ${its}`, colour } : { sign: name, colour };
    }
    if (contest.second) {
      if (type === 'cup-bout')
        return n ? { big: `${name} wins!`, colour } : { big: 'Green wins!', colour: own };
      if (type === 'duel-ready')
        return { sign: `Green ${contest.won[0]} : ${contest.won[1]} ${name}`, colour };
      return undefined;
    }
    if (type === 'duel-won') return { big: `${name} is beaten!`, colour };
    if (type === 'cup-won')
      return { big: n > 1 ? `The Cup, ${n} times!` : 'The Cup is yours!', colour: '#e08a00' };
    if (type === 'duel-ready' && n < 3) return { sign: `${name} · ${n} to go`, colour };
    if (type !== 'duel-lost') return undefined;
    const { left } = contest;
    return left > 0 ? { sign: left > 1 ? '2 falls left' : 'Last chance', colour: '#ef3d55' } : undefined;
  },
  ...(!isForTwo && {
    verdict(world: World) {
      const { beaten, lap } = all.get(world)!;
      const many = beaten === 1 ? 'One beaten' : `${beaten} beaten`;
      return {
        title: lap ? 'The Cup is yours!' : many,
        round: beaten,
        per: 3,
        goal: (n: number) => `with ${n} beaten`,
      };
    },
  }),
});
export const THE_CUP = countryOf(false);
export const FOR_TWO = countryOf(true);
