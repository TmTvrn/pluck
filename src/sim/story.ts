// OWNER: Cartographer. Who says what, and when. Turns events into 'say' events; never touches rules.
// The Eyes were drawn on the map to look after it. Something rolled off the edge once, while one of them
// was looking away, so they folded the sky shut: folded things stay. The ship is the torn corner they lost.
// It never speaks. It has a few printed words on it, and each Eye reads a little more of them.
import type { Castle, GameEvent, RegionId, World } from '../types.ts';
import { foldPress, fresh } from './world.ts';

export type Line = readonly [who: string, line: string];
export const LONGEST = 12;
/** How long a line needs on screen. The slip and the queue share it. */
export const readTime = (line: string): number => 1.5 + line.split(' ').length * 0.3;

type Beat = 'arrive' | 'wake' | 'phase1' | 'phase2' | 'near' | 'shut';
interface Voice { beats: Partial<Record<Beat, Line[]>>; idle: Line[][]; fall: Line[]; }
const own = (who: string, ...lines: string[]): Line[] => lines.map((l) => [who, l] as const);
const twins: Voice = {
  beats: {
    arrive: [['left', 'Something’s coming in on the—'], ['right', '—left. No. My left.']],
    wake: [['left', 'A visitor, from the—'], ['right', '—outside. There is no—'], ['left', '—outside. We folded it.']],
    phase1: [['left', 'It’s on my blind—'], ['right', '—side. I have it. I have you.']],
  },
  idle: [
    [['left', 'It says “continued” on your—'], ['right', '—wing. Continued where?']],
    [['right', 'We hold one river between—'], ['left', '—us. It used to go places.']],
    [['left', 'We have never once been—'], ['right', '—apart. You can see the seam.']],
  ],
  fall: [['left', 'It’s down. We didn’t mean—'], ['right', '—that hard.'], ['right', 'Up you get. We only wanted to—'], ['left', '—keep you.']],
};
export const VOICES: Record<string, Voice> = {
  blink: {
    beats: {
      wake: own('blink', 'Oh no. You’re small. Small things get lost.', 'I have to look at you until you stop.'),
      phase1: own('blink', 'I’m telling the big one about you!'), phase2: own('blink', 'I’m allowed to be scared. It’s in the rules.'),
      near: own('blink', 'If I close, will everything still be here?'),
      shut: own('blink', 'Oh.', 'It’s still here. I can hear it.', 'Take this light. I was only minding it.'),
    },
    idle: [own('blink', 'I haven’t blinked since the folding.'), own('blink', 'You’ve got writing on you. “Con…” something.'), own('blink', 'The sea used to go past here. We put it away.')],
    fall: own('blink', 'Sorry! Sorry. Are you creased?', 'I didn’t mean to be good at it.', 'Take your time. I’ll be here. Obviously.'),
  },
  left: twins, right: twins,
  squint: {
    beats: {
      arrive: own('squint', 'I see you. I’ve seen you since the harbor.'),
      wake: own('squint', 'Move or don’t. I’ve got all night.', 'I only open the eye to shoot. Trade secret.'),
      phase1: own('squint', 'Hm. You’ve done this before.'), phase2: own('squint', 'Both hands, then. If I had hands.'),
      near: own('squint', 'Careful. I might actually get some rest.'),
      shut: own('squint', 'Good shot.', 'Wake me never.'),
    },
    idle: [own('squint', 'Small print, that. “…on next…” My eyes aren’t great.'), own('squint', 'These rocks were a mountain. I kept count.'), own('squint', 'Missed a comet once. Best night of my life.')],
    fall: own('squint', 'Nothing personal. It’s only geometry.', 'You leaned left. Everyone leans left.', 'Go round again. I’m not going anywhere.'),
  },
  sleepless: {
    beats: {
      arrive: own('sleepless', 'Shh. Something’s moving. Oh, good. Company.'),
      wake: own('sleepless', 'Is it morning? Don’t answer. It’s never morning.', 'Mind the drones. They’re only thoughts.'),
      phase1: own('sleepless', 'I’m so tired I’m starting to like you.'), phase2: own('sleepless', 'Round and round and round and round.'),
      near: own('sleepless', 'Don’t stop. I think it’s working.'),
      shut: own('sleepless', 'Oh.', 'So that’s what it’s like.'),
    },
    idle: [own('sleepless', 'I’ve read every word in this sky. Except yours.'), own('sleepless', 'I counted the stars twice. We’re one short.'), own('sleepless', '“…next sheet.” Next sheet of what?'), own('sleepless', 'I mend at night. It’s always night.')],
    fall: own('sleepless', 'Lucky. You got to lie down.', 'Is that all it takes? Falling over?', 'Up again? I know the feeling.'),
  },
  great: {
    beats: {
      arrive: own('great', 'Mind the crease. The map is worn thin here.'),
      wake: own('great', 'There you are. The corner. I have missed you.', 'I did not fold the sky to be cruel.'),
      phase1: own('great', 'The old marksman taught me this one.', 'If it lies open, things will leave.'), phase2: own('great', 'And this is from the one who never sleeps.', 'Who will count them, if I do not?'),
      near: own('great', 'Wait. There is writing on you. Come closer.'),
      shut: own('great', '“Continued on next sheet.”', 'There is a next sheet?'),
    },
    idle: [own('great', 'A moon rolled off the edge once. I had looked away.'), own('great', 'So I folded it all up. Folded things stay.'), own('great', 'Nobody visits, folded. I had not thought of that.'), own('great', 'Do you know how much there is to watch?')],
    fall: own('great', 'I have you. Rest. Nothing is lost here.', 'Stay down. It is safe, down.', 'Again? You are very like the others I kept.'),
  },
};
/** The Great Eye, from a long way off, as the others close. Index: how many of the three outer regions are done. */
const AFAR: Line[][] = [own('great', 'Something has opened. I felt a draft.'), own('great', 'That was one of mine. Put it back.'), own('great', 'Everything you open, I shall have to look for.'), own('great', 'Come here, then. Let me see you.')];
/** Notes in the mapmaker's margins, one on each scrap. */
export const PRINT: Record<string, string> = {
  s1: 'Here, the sea. Please return it when finished.', s2: 'No ferry on Sundays, nor on the moon.', s3: 'Do not fold along the river.',
  s4: 'Road closed by snow. Road opened by children.', s5: 'Here the two halves meet, and argue, and marry.', s6: 'Good view. Bring somebody.',
  s7: 'Mountain drawn to scale. Goats are not.', s8: 'Falling rocks. Also rising ones, if you wait.', s9: 'Lamp left on for whoever is late.',
  s10: 'Not surveyed. We ran out of evening.', s11: 'Keeper wanted. Must know when to look away.', s12: 'Correction: the edge is not the edge.',
};
/** Things Blink lets slip, once each, the first time they happen near anyone. They point at the catch before the hint names the key. */
const ONCE = {
  offer: own('blink', 'Don’t catch that! It’s part of a lighthouse.'), red: own('blink', 'Not the red ones. Nobody catches the red ones.'),
  caught: own('blink', 'You caught it. You’re not supposed to catch it.'), thrown: own('blink', 'Don’t send it back! It lives here!'), broke: own('blink', 'That was a wall. I liked that wall.'),
  lid: own('squint', 'That’s eyelid. Try me when I’m aiming.'),
  alone_left: own('right', 'Left? You always finish my', 'I keep leaving room for him.'), alone_right: own('left', 'Right? I can’t end a', 'I keep leaving room for him.'),
  both: [['left', 'It’s dark. Is it dark—'], ['right', '—for you too? Good.']] as Line[],
  folded: own('great', 'That part is put away. For safety.'), foldedBlink: own('blink', 'That part’s put away. I’d have to close first.'),
} satisfies Record<string, Line[]>;
/** Read over the open map at the end. The last is the picture we leave on. */
export const ENDING = ['The sky lies flat. It creaks a little, getting used to it.', 'Things will be lost now. One comet already is.', 'Things will also arrive.', 'One corner is still missing. Through it, you can see the next sheet.'] as const;
/** Every spoken or printed line, for the length test. */
export const allLines = (): string[] => [...[...new Set(Object.values(VOICES))].flatMap((v) => [...Object.values(v.beats).flat(), ...v.idle.flat(), ...v.fall]), ...AFAR.flat(), ...Object.values(ONCE).flat()].map((l) => l[1]).concat(Object.values(PRINT));

interface Queued { line: Line; rank: number; until: number; }
interface Teller { seen: GameEvent[] | undefined; read: number; said: Set<string>; queue: Queued[]; clear: number; rank: number; quiet: number; idle: Map<string, number>; falls: Map<string, number>; }
const tellers = new WeakMap<World, Teller>();
function tellerOf(w: World): Teller {
  let t = tellers.get(w); if (t) return t;
  t = { seen: undefined, read: 0, said: new Set(), queue: [], clear: 0, rank: 0, quiet: 0, idle: new Map(), falls: new Map() };
  // A resumed journey does not repeat its introductions.
  if (w.castles.some((c) => c.shutAt !== undefined)) for (const k of Object.keys(ONCE)) if (!/^(alone|both|lid)/.test(k)) t.said.add(k);
  tellers.set(w, t); return t;
}
const pick = (w: World, id: string): Castle | undefined => w.castles.find((c) => c.id === id);
const open = (c: Castle | undefined): boolean => c !== undefined && c.shutAt === undefined;

export function updateStory(w: World, _dt: number): void {
  const t = tellerOf(w);
  /** rank: 0 idle, 1 teaching and asides, 2 fight beats, 3 last words. Higher ranks sweep lower ones aside. */
  const say = (lines: readonly Line[], rank: number, wait = 6): void => { if (t.queue.some((q) => q.rank > rank)) return; t.queue = t.queue.filter((q) => q.rank >= rank); if (rank > t.rank && t.clear > w.time + 0.9) t.clear = w.time + 0.9; let until = Math.max(t.clear, w.time) + wait; for (const line of lines) { t.queue.push({ line, rank, until }); until += readTime(line[1]); } };
  const once = (key: string, lines: readonly Line[] | undefined, rank: number): boolean => { if (!lines || t.said.has(key)) return false; t.said.add(key); say(lines, rank, rank >= 2 ? 12 : 4); return true; };
  const beat = (c: Castle, b: Beat, rank = 2): boolean => once(`${c.region === 'twins' ? 'twins' : c.id}:${b}`, VOICES[c.id]?.beats[b], rank);
  for (const e of fresh(w, t)) switch (e.type) {
    case 'enter': { const c = w.castles.find((q) => q.region === e.region && open(q)); if (c) beat(c, 'arrive'); break; }
    case 'wake': { const c = pick(w, e.castle); if (c) beat(c, 'wake'); break; }
    case 'charge': if (e.castle === 'blink') once('offer', ONCE.offer, 1); break;
    case 'fire': case 'snipe': if (e.castle === 'blink' && !('power' in e && e.power)) once('red', ONCE.red, 1); break;
    case 'catch': if (w.here === 'harbor' && open(pick(w, 'blink'))) once('caught', ONCE.caught, 1); break;
    case 'throw': if (w.here === 'harbor' && open(pick(w, 'blink'))) once('thrown', ONCE.thrown, 1); break;
    case 'ricochet': { const c = pick(w, 'squint'); if (c && c.awake && open(c) && c.eye.lid > 0.5 && Math.hypot(e.x - c.x, e.y - c.y) < c.eye.r + 30) once('lid', ONCE.lid, 2); break; }
    case 'break': if (e.castle === 'blink') once('broke', ONCE.broke, 1); break;
    case 'phase': { const c = pick(w, e.castle); if (c && open(c)) beat(c, e.phase >= 2 ? 'phase2' : 'phase1'); break; }
    case 'eye-hit': { const c = pick(w, e.castle); if (c && open(c) && c.eye.hp <= Math.max(1, c.eye.maxHp * 0.2)) beat(c, 'near'); break; }
    case 'shut': {
      if (e.castle === 'left' || e.castle === 'right') { const other = pick(w, e.castle === 'left' ? 'right' : 'left'); if (open(other)) once(`alone_${e.castle}`, e.castle === 'left' ? ONCE.alone_left : ONCE.alone_right, 3); else once('both', ONCE.both, 3); }
      else { const c = pick(w, e.castle); if (c) beat(c, 'shut', 3); }
      const c = pick(w, e.castle); if (c && c.region !== 'center' && w.castles.every((q) => q.region !== c.region || !open(q))) { const n = c.region === 'harbor' ? 0 : (['twins', 'belt', 'loom'] as RegionId[]).filter((id) => w.castles.every((q) => q.region !== id || !open(q))).length; t.queue.push(...AFAR[n]!.map((line) => ({ line, rank: 2, until: w.time + 20 }))); }
      break;
    }
    case 'fall': { const c = w.castles.filter((q) => q.awake && open(q)).sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y))[0]; if (!c) break; const v = VOICES[c.id]!; const step = c.region === 'twins' ? 2 : 1; const key = c.region; const n = t.falls.get(key) ?? 0; t.falls.set(key, n + 1); t.queue = []; if (n * step < v.fall.length) say(v.fall.slice(n * step, n * step + step), 2); break; }
    case 'scrap': say([['scrap', PRINT[e.id] ?? '']], 2, 8); break;
    case 'ending': t.queue = t.queue.filter((q) => q.rank === 3); break;
  }
  if (w.phase === 'title') return;
  if (w.phase === 'play') {
    if (foldPress(w) > 0.35) { if (open(pick(w, 'blink'))) once('foldedBlink', ONCE.foldedBlink, 1); else once('folded', ONCE.folded, 1); }
    // Idle talk only in a fight, only after a proper silence, and never the same remark twice.
    if (t.queue.length || w.time < t.clear) t.quiet = w.time; else if (w.time - t.quiet > 11) {
      const c = w.castles.filter((q) => q.awake && open(q)).sort((a, b) => Math.hypot(a.x - w.ship.x, a.y - w.ship.y) - Math.hypot(b.x - w.ship.x, b.y - w.ship.y))[0];
      if (c && Math.hypot(c.x - w.ship.x, c.y - w.ship.y) < 650) { const alone = c.region === 'twins' && w.castles.some((q) => q.region === 'twins' && !open(q)); const v = VOICES[c.id]!; const n = t.idle.get(c.region) ?? 0; if (!alone && n < v.idle.length) { t.idle.set(c.region, n + 1); say(v.idle[n]!, 0, 2); } }
      t.quiet = w.time;
    }
  }
  while (t.queue.length && t.queue[0]!.until < w.time) t.queue.shift();
  const q = t.queue[0]; if (!q || w.time < t.clear) return;
  t.queue.shift(); t.clear = w.time + readTime(q.line[1]) + 0.25; t.rank = q.rank; w.events.push({ type: 'say', who: q.line[0], line: q.line[1] });
}
