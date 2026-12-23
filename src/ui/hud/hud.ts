import './hud.css';
import type { Input } from '../../input/index.ts';
import type { GameEvent, World } from '../../model/index.ts';
import { makeElement } from '../basics/index.ts';
import { Actions } from './actions.ts';
import { awakeHold } from './awake-hold.ts';
import { ComboBadge } from './combo-badge.ts';
import { CrystalTray } from './crystal-tray.ts';
import { Hints } from './hints.ts';
import { HoldPointer } from './hold-pointer.ts';
import { HoldStuds } from './hold-studs.ts';
import { LandName } from './land-name.ts';
import { PointPops } from './point-pops.ts';
import type { Project } from './project.ts';
import { ScoreReels } from './score-reels.ts';
import { Speech } from './speech.ts';
import { SpinDial } from './spin-dial.ts';
import { TouchStick } from './touch-stick.ts';

/** Everything that lies over the picture while you play, each fact in exactly one place. */
export class Hud {
  readonly node = makeElement('hud');
  private readonly input: Input;
  private readonly tray = new CrystalTray();
  private readonly dial = new SpinDial();
  private readonly actions = new Actions();
  private readonly score = new ScoreReels();
  private readonly combo = new ComboBadge();
  private readonly pops: PointPops;
  private readonly speech: Speech;
  private readonly studs = new HoldStuds();
  private readonly pointer = new HoldPointer();
  private readonly hints = new Hints();
  private readonly landName = new LandName();
  private readonly stick = new TouchStick();

  constructor(input: Input) {
    this.input = input;
    const overhead = makeElement('overhead');
    this.pops = new PointPops(overhead);
    this.speech = new Speech(overhead);
    const dashboard = makeElement('dashboard');
    dashboard.append(this.tray.node, this.dial.node, this.actions.node);
    const score = makeElement('score');
    score.append(this.score.node, this.combo.node);
    this.node.append(
      overhead,
      this.pointer.node,
      this.stick.node,
      dashboard,
      score,
      this.studs.node,
      this.hints.node,
      this.landName.node,
    );
  }

  /** A new game: forgets the last one. */
  reset(world: World): void {
    this.score.reset(world.score);
    this.combo.reset();
    this.pops.reset();
    this.speech.reset();
    this.studs.reset();
    this.hints.reset(world);
    this.landName.reset();
    if (world.phase !== 'title') this.landName.announce(world.currentLand);
  }

  update(world: World, events: readonly GameEvent[], dt: number, project: Project): void {
    this.hints.passTime(dt);
    for (const event of events) this.react(event, world, project);
    const { device, stick } = this.input;
    const awake = awakeHold(world);
    this.dial.update(world);
    this.tray.update(world.top.held);
    this.actions.update(world.top, device);
    this.score.update(world.score, dt);
    this.combo.update(world.combo);
    this.pops.update(dt);
    this.studs.update(world, awake, dt);
    this.pointer.update(world, awake, project);
    this.speech.update(dt, project);
    this.hints.update(world, awake, device, dt);
    this.stick.update(stick);
    this.landName.update(dt);
  }

  private react(event: GameEvent, world: World, project: Project): void {
    this.hints.notice(event);
    switch (event.type) {
      case 'word': {
        const speaker = holdById(world, event.holdId);
        if (speaker) this.speech.say(speaker, event.word);
        break;
      }
      case 'enter':
        this.landName.announce(event.land);
        break;
      case 'score':
        this.pops.add(event.points, event.x, event.y, project);
        break;
      case 'freed':
        this.studs.sayFarewell(holdById(world, event.holdId));
        break;
      case 'reset':
        this.studs.cutFarewellShort();
        break;
      case 'organ-hit':
        this.studs.showHit();
        break;
      case 'hit':
        this.dial.showHit();
        break;
      case 'singing':
        this.dial.showSinging();
        break;
      case 'no-surge':
        this.actions.refuseSurge();
        break;
    }
  }
}

const holdById = (world: World, id: string) => world.holds.find((hold) => hold.id === id);
