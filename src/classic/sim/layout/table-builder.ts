// Lays out one land's table. Each is planned round its Hold in clock terms: degrees clockwise from up, and distance out.
import type { Vec } from '../../../math/index.ts';
import { TAU, angleOf, mod, pointAt } from '../../../math/index.ts';
import type { LandId, Part, PartKind, Power, Rail } from '../../model/index.ts';
import type { ClockPosition } from './lands.ts';
import { DEGREE, atClock, landSpec } from './lands.ts';
import type { PartSpec } from './part-shapes.ts';
import { FLIPPER_REST_TO_AIM, FLIPPER_SHAPE, WELL_DISH } from './part-shapes.ts';

/** A curved wall is made of straight pieces about this long. */
const BEND_PIECE = 130;

export class TableBuilder {
  readonly parts: PartSpec[] = [];
  /** Loops and ramps: rails that belong to no Hold. */
  readonly rails: Rail[] = [];
  private readonly land: LandId;
  private readonly centre: Vec;

  constructor(land: LandId) {
    this.land = land;
    this.centre = landSpec(land);
  }

  bumper(degrees: number, distance: number, size = 54): void {
    this.addRound('bumper', degrees, distance, size);
  }

  post(degrees: number, distance: number, size = 15): void {
    this.addRound('post', degrees, distance, size);
  }

  well(degrees: number, distance: number, dish = 78): void {
    this.addRound('well', degrees, distance, Math.round(dish / WELL_DISH));
  }

  crystal(degrees: number, distance: number, power: Power, set?: string): void {
    const bank = set ? { bank: this.bankId(set) } : {};
    this.addRound('crystal', degrees, distance, 24, degrees, { power, ...bank });
  }

  /** `way` is the way through, in degrees; outward if left out. */
  spinner(degrees: number, distance: number, way = degrees, size = 62): void {
    this.addRound('spinner', degrees, distance, size, way);
  }

  lane(degrees: number, distance: number, set: string, way = degrees): void {
    this.addRound('lane', degrees, distance, 24, way, { bank: this.bankId(set) });
  }

  sling(from: ClockPosition, to: ClockPosition): void {
    this.addSegment('sling', this.at(from), this.at(to), 17);
  }

  wall(...points: ClockPosition[]): void {
    for (let i = 1; i < points.length; i++)
      this.addSegment('wall', this.at(points[i - 1]!), this.at(points[i]!), 8);
  }

  /** A curved guide: straight pieces along an arc about the Hold. */
  curvedWall(
    distance: number,
    from: number,
    to: number,
    pieces = Math.max(2, Math.round((Math.abs(to - from) * DEGREE * distance) / BEND_PIECE)),
  ): void {
    const points = Array.from({ length: pieces + 1 }, (_, i): ClockPosition => [
      from + ((to - from) * i) / pieces,
      distance,
    ]);
    this.wall(...points);
  }

  /** Pivot, and the way it should send you, in degrees. The rest pose follows from that. */
  flipper(
    degrees: number,
    distance: number,
    aim: number,
    side: 1 | -1,
    length: number = FLIPPER_SHAPE.length,
  ): void {
    const pivot = this.at([degrees, distance]);
    const rest = aim * DEGREE - side * FLIPPER_REST_TO_AIM;
    this.addSegment('flipper', pivot, pointAt(pivot, rest, length), 16, { side });
  }

  /** A straight row of drop targets from one place to another, facing the Hold. */
  bank(set: string, from: ClockPosition, to: ClockPosition, count: number): void {
    const a = this.at(from);
    const b = this.at(to);
    let facing = angleOf(b.y - a.y, a.x - b.x);
    const middle = { x: (a.x + b.x) / 2 - this.centre.x, y: (a.y + b.y) / 2 - this.centre.y };
    const facesOut = Math.sin(facing) * middle.x - Math.cos(facing) * middle.y > 0;
    if (facesOut) facing = mod(facing + Math.PI, TAU);
    for (let i = 0; i < count; i++) {
      const target = {
        x: a.x + ((b.x - a.x) * i) / (count - 1),
        y: a.y + ((b.y - a.y) * i) / (count - 1),
      };
      this.add('drop', target, target, 27, facing, { bank: this.bankId(set) });
    }
  }

  /** `target` is where it throws you. */
  saucer(degrees: number, distance: number, target: Vec): void {
    const dish = this.at([degrees, distance]);
    this.add('saucer', dish, target, 40, angleOf(target.x - dish.x, target.y - dish.y));
  }

  /** A full circle to ride. */
  loop(name: string, degrees: number, distance: number, r: number): void {
    this.addRail(name, this.at([degrees, distance]), r);
  }

  /** Part of a circle about the Hold, or about `centre`. */
  ramp(name: string, from: number, to: number, r: number, centre: Vec = this.centre): void {
    const spiral = { inner: r, turns: (to - from) / 360, from: mod(from * DEGREE, TAU) };
    this.addRail(name, centre, r, spiral);
  }

  /** A ramp from one place to another, bowed clockwise with radius `r`. */
  rampBetween(name: string, from: ClockPosition, to: ClockPosition, r: number): void {
    const a = this.at(from);
    const b = this.at(to);
    const halfChord = Math.hypot(b.x - a.x, b.y - a.y) / 2;
    const chordToCentre = Math.sqrt(r * r - halfChord * halfChord);
    const centre = {
      x: (a.x + b.x) / 2 - ((b.y - a.y) / (2 * halfChord)) * chordToCentre,
      y: (a.y + b.y) / 2 + ((b.x - a.x) / (2 * halfChord)) * chordToCentre,
    };
    const start = angleOf(a.x - centre.x, a.y - centre.y);
    const end = angleOf(b.x - centre.x, b.y - centre.y);
    this.ramp(name, start / DEGREE, start / DEGREE + mod(end - start, TAU) / DEGREE, r, centre);
  }

  private at(position: ClockPosition): Vec {
    return atClock(this.land, position);
  }

  private bankId(set: string): string {
    return `${this.land}:${set}`;
  }

  /** `facing` is in degrees; outward if left out. */
  private addRound(
    kind: PartKind,
    degrees: number,
    distance: number,
    size: number,
    facing = degrees,
    more?: Partial<Part>,
  ): void {
    const middle = this.at([degrees, distance]);
    this.add(kind, middle, middle, size, mod(facing * DEGREE, TAU), more);
  }

  private addSegment(kind: PartKind, from: Vec, to: Vec, r: number, more?: Partial<Part>): void {
    this.add(kind, from, to, r, angleOf(to.x - from.x, to.y - from.y), more);
  }

  private add(kind: PartKind, from: Vec, to: Vec, r: number, angle: number, more: Partial<Part> = {}): void {
    const number = this.parts.filter((part) => part.kind === kind).length + 1;
    this.parts.push({
      id: `${this.land}:${kind}${number}`,
      kind,
      land: this.land,
      x: from.x,
      y: from.y,
      x2: to.x,
      y2: to.y,
      r,
      angle,
      ...more,
    });
  }

  private addRail(name: string, centre: Vec, r: number, spiral?: Rail['spiral']): void {
    this.rails.push({
      id: `${this.land}:${name}`,
      land: this.land,
      lane: 0,
      x: centre.x,
      y: centre.y,
      r,
      ...(spiral ? { spiral } : {}),
    });
  }
}
