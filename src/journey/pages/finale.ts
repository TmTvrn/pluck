// The very end of a journey, or of all the creatures: what each land brought, and all of it together.
import { charmOf, medalShare, rankFor } from '../../engine/sim/index.ts';
import { amount, clock } from '../../engine/ui/index.ts';
import { charmPictures } from '../../engine/view/index.ts';
import type { Verdict } from '../journey.ts';
import { sum } from '../journey.ts';
import { landOf } from '../places.ts';
import type { Stage } from '../save.ts';
import type { Shell } from '../shell.ts';
import { button, medal, toy } from './html.ts';

export function showFinale(shell: Shell, { before }: NonNullable<Verdict['whole']>): void {
  const { run } = shell.journey;
  const isJourney = run.what === 'journey';
  const pictures = run.charms.length ? charmPictures() : {};
  const { points, time } = sum(run.done);
  const best = !before || points > before.points ? 'your best yet' : `best ${amount(before.points)}`;
  const row = ({ land, points, time }: Stage, i: number): string => {
    const { name, creature } = landOf(land);
    const rank = rankFor(points, medalShare(landOf(land), isJourney ? 'plain' : 'creature'));
    return `<li style="--i:${i}">${medal(rank)}<span>${isJourney ? name : creature}</span><b>${amount(points)}</b><u>${clock(time)}</u></li>`;
  };
  shell.pages.show({
    name: 'finale',
    html: `<section>
      <h2>${isJourney ? 'All awake!' : 'All of them!'}</h2>
      <ol>${run.done.map(row).join('')}</ol>
      <p class="total" style="--i:${run.done.length}"><b>${amount(points)}</b><span>${clock(time)} · ${best}</span></p>
      <p class="row">${run.charms.map((id) => toy(pictures[id], charmOf(id)?.name ?? '')).join('')}</p>
      ${isJourney ? '<p class="thanks">Every colour is back where it belongs, and you put it there. Thank you for playing.</p>' : ''}
      <nav>${button('title', isJourney ? 'The end' : 'Title', { isMain: true })}</nav>
    </section>`,
    on: { title: () => shell.toTitle() },
    back: () => shell.toTitle(),
  });
}
