// The few words and numbers that sit over the picture. Moulded rubber, and every fact in exactly one place.
// Whatever the world can show by itself (an open organ, the way to go, a flipper in reach) the lamps show, not this.
import type { Input } from '../input/index.ts';
import type { GameEvent, Phase, World } from '../model/index.ts';
import { LiveElement, MOULD_FILTERS } from './basics/index.ts';
import type { Project } from './hud/index.ts';
import { Hud } from './hud/index.ts';
import { EndingCard, PauseCard, Thought, TitleScreen, Veil } from './screens/index.ts';

/** Seconds into the ending at which the name comes back and a new game may begin. */
export const ENDING_CARD_AFTER = 12;

export class GameUi {
  private readonly root: LiveElement;
  private readonly input: Input;
  private readonly hud: Hud;
  private readonly titleScreen: TitleScreen;
  private readonly veil = new Veil();
  private readonly thought = new Thought();
  private readonly pauseCard = new PauseCard();
  private readonly endingCard = new EndingCard();
  private world: World | undefined;

  constructor(root: HTMLElement, input: Input) {
    this.root = new LiveElement(root);
    this.input = input;
    if (hasOnlyTouch()) input.device = 'touch'; // name thumbs, not keys, before the first touch
    this.hud = new Hud(input);
    this.titleScreen = new TitleScreen(input);
    root.innerHTML = MOULD_FILTERS;
    root.append(
      this.veil.node,
      this.hud.node,
      this.thought.node,
      this.pauseCard.node,
      this.titleScreen.node,
      this.endingCard.node,
    );
  }

  /** What the player has picked on the title. */
  get choice(): 'new' | 'continue' {
    return this.titleScreen.choice;
  }

  title(hasSave: boolean): void {
    this.setPhase('title');
    this.endingCard.close();
    this.thought.hide();
    this.pauseCard.close();
    this.titleScreen.open(hasSave);
  }

  /** A key that does nothing in the game itself. */
  key(code: string, world: World): void {
    if (world.phase === 'title' && (code === 'ArrowUp' || code === 'ArrowDown'))
      this.titleScreen.moveChoice();
  }

  paused(isPaused: boolean): void {
    if (isPaused) this.pauseCard.open(this.input.device);
    else this.pauseCard.close();
  }

  update(world: World, events: readonly GameEvent[], dt: number, project: Project): void {
    if (world !== this.world) this.reset(world);
    this.setPhase(world.phase);
    if (world.phase === 'title') {
      this.titleScreen.update();
      return;
    }
    this.titleScreen.close();
    for (const event of events) if (event.type === 'freed') this.thought.prepare(event.holdId);
    this.hud.update(world, events, dt, project);
    this.veil.update(world);
    this.thought.update(world);
    if (world.phase === 'ending' && world.phaseTime >= ENDING_CARD_AFTER && !this.endingCard.isOpen)
      this.endingCard.open(world, this.input.device);
  }

  /** A new game: forgets the last one. */
  private reset(world: World): void {
    this.world = world;
    this.hud.reset(world);
    this.veil.update(world);
    this.thought.reset();
    this.endingCard.close();
  }

  /** The stylesheets hide and show what belongs to each phase. */
  private setPhase(phase: Phase): void {
    this.root.setData('phase', phase);
  }
}

const hasOnlyTouch = (): boolean =>
  matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
