// Everything the simulation can say has happened. Picture, sound and words react to these and to nothing else.
export type EventType =
  // You
  | 'dash'
  | 'slingshot' // a dash that left a groove
  | 'shoot'
  | 'catch' // n: how many you now hold
  | 'throw' // n: how many flew
  | 'hurt' // n: blades left
  | 'blade-off'
  | 'blade-back' // n: blades left
  | 'topple'
  | 'rise'
  | 'wall'
  | 'stalk' // a springy stem let go. size: how hard, 0..1
  // The boss and its shield
  | 'arc-hit' // n: how much it still takes
  | 'arc-crack'
  | 'arc-burst' // ring, slot
  | 'arc-grow'
  | 'ring-gone'
  | 'boss-wake'
  | 'boss-warn' // act: what is coming
  | 'boss-spit'
  | 'boss-blast' // the big one
  | 'boss-hit' // n: how much it still takes
  | 'boss-wound' // n: wounds so far
  | 'boss-freed'
  // Others
  | 'foe-warn'
  | 'foe-spit'
  | 'clash'
  | 'foe-hit'
  | 'foe-burst'
  | 'mote-burst'
  // The land
  | 'bloom' // a big splash of colour. size: radius
  | 'blanch' // colour taken away. size: radius
  | 'milestone' // n: tenths of the land in colour
  | 'won';

export interface GameEvent {
  type: EventType;
  x: number;
  y: number;
  angle?: number;
  size?: number;
  n?: number;
  ring?: number;
  slot?: number;
  act?: BossAct;
}

export type BossAct = 'motes' | 'fan' | 'blast';
