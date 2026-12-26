// Good hands play the row whose chord comes out next to the thief.
import { CHIME, MUSICBOX, boxOf } from '../../../src/lands/box/sim/index.ts';
import type { Walk } from '../../support/walker.ts';
import { walkLand } from '../../support/walker.ts';
import { alongRow, asHum, humBot } from './support.ts';

export const walkMusicBox = (isGood: boolean, seed: number, seconds: number): Walk =>
  walkLand(
    MUSICBOX,
    {
      isGood,
      fight: (game) => humBot(asHum(game)),
      clever(game, target) {
        const { top } = game.world;
        const rows = boxOf(game.world).rows.filter((row) => row.rest <= 0 && !row.isLast);
        const row = rows.find((each) => {
          const ends = [each.bars[0]!, each.bars[each.bars.length - 1]!];
          const [near, far] = ends.sort(
            (a, b) => Math.hypot(a.x - top.x, a.y - top.y) - Math.hypot(b.x - top.x, b.y - top.y),
          );
          return (
            Math.hypot(far!.x - target.x, far!.y - target.y) < CHIME.reach * 0.8 &&
            Math.hypot(near!.x - top.x, near!.y - top.y) < 420
          );
        });
        const playing = boxOf(game.world).rows.find((each) => each.count > 0);
        return playing ? alongRow(game, playing) : row && alongRow(game, row);
      },
    },
    seed,
    seconds,
  );
