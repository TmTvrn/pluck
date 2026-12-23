import type { MinionKind } from './hostiles.ts';
import type { LandId } from './lands.ts';
import type { Power } from './powers.ts';
import type { PartKind } from './table.ts';

export type GameEvent =
  | { type: 'field-open' | 'field-close' | 'field-full' | 'no-surge' | 'singing' }
  | { type: 'catch'; power: Power; hot: boolean; count: number; x: number; y: number }
  | { type: 'throw'; power: Power; hot: boolean; x: number; y: number; angle: number }
  | { type: 'wear'; power: Power; x: number; y: number }
  | { type: 'worn-out'; power: Power }
  | { type: 'blocked'; x: number; y: number }
  | { type: 'surge'; x: number; y: number; angle: number }
  | { type: 'lane-change'; x: number; y: number; out: boolean }
  | { type: 'let-go'; x: number; y: number; speed: number }
  | { type: 'latch'; x: number; y: number; railId: string; speed: number }
  | { type: 'part'; kind: PartKind; id: string; x: number; y: number; nx: number; ny: number; speed: number }
  | { type: 'bump'; x: number; y: number; nx: number; ny: number; speed: number }
  | { type: 'combo'; count: number; x: number; y: number }
  | { type: 'bank-cleared'; bank: string; x: number; y: number }
  | { type: 'score'; points: number; x: number; y: number }
  | { type: 'hit'; x: number; y: number; spin: number; from: string }
  | { type: 'topple'; x: number; y: number }
  | { type: 'reset'; x: number; y: number }
  | { type: 'wake'; holdId: string }
  | { type: 'charge'; holdId: string; cell: number; power: Power }
  | { type: 'fire'; holdId: string; power?: Power; x: number; y: number; angle: number }
  | { type: 'aim' | 'lock'; holdId: string }
  | { type: 'act'; holdId: string; act: string; x: number; y: number }
  | { type: 'grab' | 'fling'; holdId: string; x: number; y: number }
  | {
      type: 'crack' | 'break' | 'regrow';
      holdId: string;
      cell: number;
      x: number;
      y: number;
      angle: number;
      power?: Power;
    }
  | { type: 'organ-hit'; holdId: string; x: number; y: number; damage: number; hp: number; counter: boolean }
  | { type: 'organ-shut'; holdId: string; x: number; y: number }
  | { type: 'phase'; holdId: string; phase: number }
  | { type: 'freed'; holdId: string }
  | { type: 'blast'; x: number; y: number; r: number }
  | { type: 'ricochet'; x: number; y: number }
  | { type: 'clear-glass'; x: number; y: number; r: number }
  | { type: 'minion-out' | 'minion-hit' | 'minion-die'; kind: MinionKind; x: number; y: number }
  | { type: 'open-land'; land: LandId }
  | { type: 'enter'; land: LandId }
  | { type: 'word'; holdId: string; word: string; x: number; y: number }
  | { type: 'ending' };

/** The event of this type. Unlike `Extract`, it also finds types that share one line above. */
export type EventOf<Type extends GameEvent['type'], Event = GameEvent> = Event extends { type: infer Types }
  ? Type extends Types
    ? Event & { type: Type }
    : never
  : never;
