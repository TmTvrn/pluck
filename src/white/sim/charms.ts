// What every charm does. Each is a new way to behave, and is told only through the hooks in hooks.ts.
import { TAU, clamp, shortestTurn } from '../../math/index.ts';
import type { Vec } from '../../math/index.ts';
import type { Foe, GameEvent, World } from '../model/index.ts';
import { outside } from '../model/index.ts';
import { daze, hitFoe, isRooted } from './foes.ts';
import type { Charm } from './hooks.ts';
import { register } from './hooks.ts';
import { paintAt } from './paint.ts';
import { fire, isTheirs, tell } from './shared.ts';
import { CHARM, FIGHT, MOVE } from './tuning.ts';

const far = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);
const wayTo = (from: Vec, to: Vec): number => Math.atan2(to.y - from.y, to.x - from.x);

/** It does its thing here. */
const act = (world: World, charm: string, { x, y }: Vec, more: Partial<GameEvent> = {}): void =>
  tell(world, 'charm-act', x, y, { charm, ...more });

/** Thieves that can be touched at all. */
const standing = ({ foes }: World): Foe[] => foes.filter(({ life, mood }) => life > 0 && mood !== 'rising');

const isAwake = ({ boss }: World): boolean =>
  boss.mood !== 'asleep' && boss.mood !== 'drinking' && boss.mood !== 'freed' && boss.wounds < 3;

function nearest<T extends Vec>(from: Vec, all: readonly T[], reach: number): T | undefined {
  let best: T | undefined;
  let least = reach;
  for (const it of all) {
    const away = far(from, it);
    if (away < least) [best, least] = [it, away];
  }
  return best;
}

/** One after the other: a charm may touch the same thief again only after a rest. */
function mayTouch(world: World, foe: Foe, rest: number): boolean {
  if (world.time < (foe.cutAt ?? -1)) return false;
  foe.cutAt = world.time + rest;
  return true;
}

const LIST: readonly Charm[] = [
  {
    id: 'carousel',
    name: 'Carousel',
    line: 'Shots you have caught cut what you touch',
    colour: '#f07a12',
    tick(world, dt) {
      const { top, toys } = world;
      toys.cutIn = Math.max(0, toys.cutIn - dt);
      if (!top.held || top.down >= 0 || world.thrown >= 0) return;
      const { r, wide, every, hit, more } = CHARM.carousel;
      for (const foe of standing(world)) {
        if (Math.abs(far(top, foe) - r) > foe.r + wide || !mayTouch(world, foe, every)) continue;
        act(world, 'carousel', foe);
        hitFoe(world, foe, hit + Math.floor(top.held / more));
      }
      // Hands full, nothing more can be caught: the rim shreds it instead.
      if (top.held >= FIGHT.mostHeld)
        world.shots = world.shots.filter((shot) => {
          if (!isTheirs(shot) || shot.kind === 'comet' || far(top, shot) > r + wide + shot.r) return true;
          act(world, 'carousel', shot);
          return false;
        });
      if (toys.cutIn > 0 || !isAwake(world) || far(top, world.boss) > world.boss.r + r + wide + 30) return;
      toys.cutIn = every;
      const way = wayTo(top, world.boss);
      fire(
        world,
        'bolt',
        top.x + Math.cos(way) * r,
        top.y + Math.sin(way) * r,
        way,
        FIGHT.boltSpeed,
      ).isChild = true;
    },
  },
  {
    id: 'cherries',
    name: 'Twin Cherries',
    line: 'A throw splits in two on whatever it hits',
    colour: '#ed3045',
    struck(world, shot, foe) {
      if (shot.kind !== 'thrown' || shot.isChild) return;
      const { apart, reach } = CHARM.cherries;
      const at = foe ?? shot;
      const others = standing(world).filter((each) => each !== foe && far(each, at) < reach);
      others.sort((a, b) => far(a, at) - far(b, at));
      const on = Math.atan2(shot.vy, shot.vx);
      act(world, 'cherries', at);
      [-1, 1].forEach((side, i) => {
        const to = others[i];
        const way = to ? wayTo(at, to) : on + side * apart;
        const out = (foe?.r ?? 0) + 18;
        const [x, y] = [at.x + Math.cos(way) * out, at.y + Math.sin(way) * out];
        fire(world, 'thrown', x, y, way, FIGHT.thrownSpeed).isChild = true;
      });
    },
  },
  {
    id: 'ribbon',
    name: 'Silk Ribbon',
    line: 'A dash leaves silk: you glide on it, thieves slip',
    colour: '#d6409f',
    tick(world, dt) {
      const { top, toys } = world;
      const { step, wide, lasts, speed, push, rest, flies } = CHARM.ribbon;
      const { ribbon } = toys;
      for (const each of ribbon) each.age += dt;
      while (ribbon.length && ribbon[0]!.age > lasts) ribbon.shift();
      if (top.down >= 0 || world.thrown >= 0) return;
      const last = ribbon.at(-1);
      const now = Math.hypot(top.vx, top.vy);
      // It runs on behind you for as long as you are quicker than you could run: a loop of it carries you round.
      const isLaying = top.dashing > 0 || (!!last && last.age < 0.12 && now > flies);
      if (isLaying && (!last || far(last, top) > step)) ribbon.push({ x: top.x, y: top.y, age: 0 });
      const isOnIt = ribbon.some((each) => each.age > 0.25 && far(each, top) < wide);
      if (isOnIt && now > 120 && now < speed) {
        const more = Math.min(speed - now, push * dt) / now;
        top.vx += top.vx * more;
        top.vy += top.vy * more;
      }
      if (!ribbon.length) return;
      for (const foe of standing(world)) {
        if (isRooted(foe) || foe.mood === 'dizzy') continue;
        if (!ribbon.some((each) => far(each, foe) < wide * 0.7 + foe.r * 0.5)) continue;
        if (!mayTouch(world, foe, rest)) continue;
        daze(foe);
        act(world, 'ribbon', foe);
      }
    },
  },
  {
    id: 'house',
    name: 'Little House',
    line: 'Lost blades fly home, through any thief about',
    colour: '#1478e0',
    tick(world, dt) {
      const { top, loose } = world;
      const { waits, reach, speed, hit, most } = CHARM.house;
      if (top.down >= 0 || world.thrown >= 0) return;
      const prey = (blade: Vec, cuts: readonly number[]): (Vec & { id: number })[] => [
        ...standing(world).filter((foe) => !cuts.includes(foe.id) && far(foe, blade) < reach),
        ...world.shots.filter((shot) => shot.kind === 'mote' && far(shot, blade) < reach),
      ];
      // One at a time, and only when there is somebody to go through.
      let blade = loose.find(({ cuts }) => cuts);
      if (!blade) {
        blade = loose.find((each) => each.age > waits && prey(each, []).length);
        if (!blade) return;
        blade.cuts = [];
        act(world, 'house', blade);
      }
      const cuts = blade.cuts!;
      blade.age = Math.min(blade.age, waits);
      const to = (cuts.length < most && nearest(blade, prey(blade, cuts), reach)) || top;
      const way = wayTo(blade, to);
      const share = 1 - Math.exp(-9 * dt);
      blade.vx += (Math.cos(way) * speed - blade.vx) * share;
      blade.vy += (Math.sin(way) * speed - blade.vy) * share;
      for (const foe of standing(world)) {
        if (cuts.includes(foe.id) || far(foe, blade) > foe.r + 20) continue;
        cuts.push(foe.id);
        act(world, 'house', foe);
        hitFoe(world, foe, hit);
      }
      const mote = world.shots.find((shot) => shot.kind === 'mote' && far(shot, blade) < shot.r + 22);
      if (!mote) return;
      cuts.push(mote.id);
      world.shots.splice(world.shots.indexOf(mote), 1);
      tell(world, 'mote-burst', mote.x, mote.y);
    },
  },
  {
    id: 'drum',
    name: 'Tin Drum',
    line: 'A ram ends in a shockwave',
    colour: '#c2371d',
    tick(world) {
      const { top, toys } = world;
      const isRam = top.ram > 0 && top.down < 0;
      const isOver = toys.wasRam && !isRam && top.down < 0;
      toys.wasRam = isRam;
      if (!isOver) return;
      const { r, hit, push, shots, early } = CHARM.drum;
      act(world, 'drum', top, { size: r });
      for (const foe of standing(world)) {
        const away = far(foe, top) || 1;
        if (away > r + foe.r) continue;
        if (!isRooted(foe)) {
          foe.vx += ((foe.x - top.x) / away) * push;
          foe.vy += ((foe.y - top.y) / away) * push;
          daze(foe);
        }
        hitFoe(world, foe, hit);
      }
      world.shots = world.shots.filter(
        (shot) => !isTheirs(shot) || shot.kind === 'comet' || far(shot, top) > r,
      );
      for (let i = 0; i < shots; i++) {
        const way = (i / shots) * TAU;
        const shot = fire(world, 'chip', top.x + Math.cos(way) * 40, top.y + Math.sin(way) * 40, way, 900);
        Object.assign(shot, { isChild: true, age: -early });
      }
    },
  },
  {
    id: 'hourglass',
    name: 'Hourglass',
    line: 'A near miss holds the world’s breath',
    colour: '#e09a00',
    tick({ toys }, dt) {
      toys.breath = Math.max(0, toys.breath - dt);
      toys.breathRest = Math.max(0, toys.breathRest - dt);
    },
    heard: {
      near(world) {
        const { toys, top } = world;
        if (toys.breathRest > 0) return;
        toys.breath = CHARM.hourglass.lasts;
        toys.breathRest = CHARM.hourglass.rest;
        act(world, 'hourglass', top);
      },
    },
  },
  {
    id: 'pinwheel',
    name: 'Pinwheel',
    line: 'Whirling flicks sparks at whoever is near',
    colour: '#0a8f9c',
    tick(world, dt) {
      const { top, toys } = world;
      toys.sparkIn = Math.max(0, toys.sparkIn - dt);
      if (top.groove < 0 || top.down >= 0 || world.thrown >= 0 || toys.sparkIn > 0) return;
      const { every, reach, speed, early } = CHARM.pinwheel;
      toys.sparkIn = every;
      const motes = world.shots.filter(({ kind }) => kind === 'mote' || kind === 'comet');
      const prey: Vec[] = [...standing(world), ...motes, ...(isAwake(world) ? [world.boss] : [])];
      const to = nearest(top, prey, reach + (isAwake(world) ? 90 : 0));
      // With nobody about they fly off the rim, just for the look of it.
      const way = to ? wayTo(top, to) : top.turn;
      const shot = fire(world, 'chip', top.x + Math.cos(way) * 44, top.y + Math.sin(way) * 44, way, speed);
      Object.assign(shot, { isChild: true, age: to ? -early : 0 });
      act(world, 'pinwheel', shot);
    },
  },
  {
    id: 'star',
    name: 'Seven-Star',
    line: 'A ×4 combo grows a seventh blade that takes a blow for you',
    colour: '#d99100',
    tick(world) {
      const { toys, score, top } = world;
      // After a blow it takes a higher combo to win it back, or a new one.
      if (score.times === 1) toys.sevenAt = CHARM.star.from - 1;
      if (toys.hasSeventh || top.down >= 0 || score.times <= Math.max(toys.sevenAt, CHARM.star.from - 1))
        return;
      toys.hasSeventh = true;
      tell(world, 'seventh', top.x, top.y, { n: 1, charm: 'star' });
    },
    takesBlow(world) {
      const { toys, top, score } = world;
      if (!toys.hasSeventh) return false;
      toys.hasSeventh = false;
      toys.sevenAt = score.times;
      top.safe = Math.max(top.safe, CHARM.star.safe);
      for (let i = 0; i < CHARM.star.shards; i++) {
        const way = (i / CHARM.star.shards) * TAU + top.turn;
        const shot = fire(world, 'chip', top.x + Math.cos(way) * 36, top.y + Math.sin(way) * 36, way, 900);
        Object.assign(shot, { isChild: true, age: -0.1 });
      }
      tell(world, 'seventh', top.x, top.y, { n: 0, charm: 'star' });
      return true;
    },
  },
  {
    id: 'pebbles',
    name: 'Skipping Stones',
    line: 'Your bolts skip on to the next thief',
    colour: '#5a6b8c',
    struck(world, shot, foe) {
      if (shot.kind !== 'bolt' || shot.isChild) return;
      const motes = world.shots.filter(({ kind }) => kind === 'mote');
      const others: Vec[] = [...standing(world).filter((each) => each !== foe), ...motes];
      const to = nearest(shot, others, CHARM.pebbles.reach);
      if (!to) return;
      // Off the far side of the one it struck.
      const at = foe ?? shot;
      const way = wayTo(at, to);
      const out = (foe?.r ?? 0) + 14;
      const [x, y] = [at.x + Math.cos(way) * out, at.y + Math.sin(way) * out];
      fire(world, 'bolt', x, y, way, FIGHT.boltSpeed).isChild = true;
      act(world, 'pebbles', shot);
    },
  },
  {
    id: 'globe',
    name: 'Snow Globe',
    line: 'Catch at the last moment and the thrower freezes',
    colour: '#3a8fd9',
    tick({ toys }, dt) {
      toys.chill = Math.max(0, toys.chill - dt);
      toys.chillRest = Math.max(0, toys.chillRest - dt);
    },
    heard: {
      catch(world, { size, angle = 0 }) {
        if (size !== 1) return;
        const { top, toys, boss } = world;
        const { lasts, reach, wide, chill, rest } = CHARM.globe;
        const isThatWay = (it: Vec): boolean => Math.abs(shortestTurn(angle, wayTo(top, it))) < wide;
        const foe = nearest(top, standing(world).filter(isThatWay), reach);
        const isBoss = isAwake(world) && toys.chillRest <= 0 && isThatWay(boss) && far(top, boss) < reach;
        if (isBoss && (!foe || far(top, boss) < far(top, foe))) {
          toys.chill = chill;
          toys.chillRest = rest;
          tell(world, 'freeze', boss.x, boss.y, { size: boss.r, charm: 'globe' });
        } else if (foe) {
          foe.frozen = lasts;
          foe.vx = foe.vy = 0;
          tell(world, 'freeze', foe.x, foe.y, { size: foe.r, charm: 'globe' });
        }
      },
    },
  },
  {
    id: 'needle',
    name: 'Needle',
    line: 'Dash right through thieves, and at once again',
    colour: '#7b3ff2',
    // Once in, you come out on the far side, even if the dash ends halfway.
    goesThrough: ({ top, time }, foe) => top.dashing > 0 || time < (foe.cutAt ?? -1),
  },
  {
    id: 'domino',
    name: 'Domino',
    line: 'A thief that bursts bowls its neighbours over',
    colour: '#3a2350',
    tick(world, dt) {
      const { falling } = world.toys;
      if (!falling.length) return;
      const { r, hit, push } = CHARM.domino;
      for (const it of falling) it.in -= dt;
      for (const it of falling.filter((each) => each.in <= 0)) {
        falling.splice(falling.indexOf(it), 1);
        act(world, 'domino', it, { size: r });
        for (const foe of standing(world)) {
          const away = far(foe, it) || 1;
          if (away > r + foe.r) continue;
          if (!isRooted(foe)) {
            foe.vx += ((foe.x - it.x) / away) * push;
            foe.vy += ((foe.y - it.y) / away) * push;
            daze(foe);
          }
          hitFoe(world, foe, hit);
        }
        // What was in the air there is yours now.
        for (const shot of world.shots) {
          if (!isTheirs(shot) || shot.kind === 'comet' || far(shot, it) > r) continue;
          const to = nearest(shot, standing(world), 700);
          const way = to ? wayTo(shot, to) : Math.atan2(-shot.vy, -shot.vx);
          const [vx, vy] = [Math.cos(way) * FIGHT.thrownSpeed, Math.sin(way) * FIGHT.thrownSpeed];
          Object.assign(shot, { kind: 'thrown', r: 13, age: 0, vx, vy, life: 1, isChild: true });
        }
      }
    },
    heard: {
      'foe-burst': ({ toys }, { x, y }) => void toys.falling.push({ x, y, in: CHARM.domino.after }),
    },
  },
  {
    id: 'ladle',
    name: 'Ladle',
    line: 'Dash through shots to catch them',
    colour: '#0ca868',
    scoops: ({ top }) => top.dashing > 0,
  },
  {
    id: 'brush',
    name: 'Paintbrush',
    line: 'Running over colour winds you up to a ram',
    colour: '#8f4bf0',
    winds({ top, paint }) {
      const { rate, speed, colour } = CHARM.brush;
      if (Math.hypot(top.vx, top.vy) < speed) return 0;
      return paintAt(paint, top.x, top.y) >= colour ? rate : 0;
    },
  },
  {
    id: 'yoyo',
    name: 'Yo-yo',
    line: 'Throws that miss come back to your hands',
    colour: '#1fa35a',
    tick(world, dt) {
      const { top } = world;
      if (top.down >= 0 || world.thrown >= 0) return;
      const { after, turn, speed, reach } = CHARM.yoyo;
      world.shots = world.shots.filter((shot) => {
        if (shot.kind !== 'thrown' || shot.isChild) return true;
        shot.isBack ||= shot.age > after || outside(shot.x, shot.y) > 0;
        if (!shot.isBack) return true;
        const heading = Math.atan2(shot.vy, shot.vx);
        const off = shortestTurn(heading, wayTo(shot, top));
        const next = heading + clamp(off, -turn * dt, turn * dt);
        // It hangs for a moment at the end of its string.
        const now = speed * (Math.abs(off) > 1.2 ? 0.45 : 1);
        [shot.vx, shot.vy] = [Math.cos(next) * now, Math.sin(next) * now];
        if (far(shot, top) > MOVE.r + reach) return true;
        if (top.held >= FIGHT.mostHeld) return false;
        top.held++;
        act(world, 'yoyo', top);
        return false;
      });
    },
  },
];
register(LIST);
