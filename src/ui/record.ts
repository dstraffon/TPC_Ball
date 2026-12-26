import { Best, RecordNews } from '../records';

/** The course record under the race results: one calm line, or a big gold plaque when it has just been beaten. */

const seconds = (t: number) => `${t.toFixed(2)} s`;

/** A stopwatch that has seen it all, and never this fast. */
const WATCH = `<svg class="watch" viewBox="-52 -64 104 118" aria-hidden="true"><g stroke="#1a1030" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
  <path d="M-9 -60H9V-44H-9Z" fill="#ff3b2f"/><path d="M30 -46L41 -35L33 -27L22 -38Z" fill="#ff3b2f"/>
  <circle r="44" cy="6" fill="#ff3b2f"/><circle r="33" cy="6" fill="#fff"/>
  <path d="M-15 -4V3M15 -4V3" fill="none" stroke-width="8"/><path d="M-17 13Q0 40 17 13Z" fill="#1a1030"/></g></svg>`;
/** Spikes all round the plaque. */
const PLAQUE = (() => {
  const pts: string[] = [];
  const edge = (n: number, at: (f: number, out: number) => [number, number]) => {
    for (let k = 0; k < n; k++) pts.push(at(k / n, 0).join(' '), at((k + 0.5) / n, 7 + ((k * 5) % 3) * 2).join(' '));
  };
  edge(15, (f, o) => [-90 + f * 180, -28 - o]);
  edge(4, (f, o) => [90 + o, -28 + f * 56]);
  edge(15, (f, o) => [90 - f * 180, 28 + o]);
  edge(4, (f, o) => [-90 - o, 28 - f * 56]);
  return `<svg class="plaque" viewBox="-103 -41 206 82" preserveAspectRatio="none" aria-hidden="true"><path d="M${pts.join('L')}Z" fill="#ffc61a" stroke="#1a1030" stroke-width="4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
})();

/** `esc` makes a player's name safe, and `nobody` stands in for a missing one. */
export function recordMarkup(news: RecordNews | null, course: string, esc: (s: string) => string, nobody: string): string {
  if (!news) return '';
  const { best, old, fresh } = news;
  const who = (b: Best) => esc(b.name || nobody);
  if (!fresh || !old) return `<p class="calm"><span>${fresh ? 'First record' : 'Course record'} in ${course}</span><b>${seconds(best.time)}</b><span>by ${who(best)}</span></p>`;
  return `<div class="broken">${PLAQUE}${WATCH}<p><strong>New course record!</strong><b>${seconds(best.time)}</b><span>${who(best)} in ${course}</span><small>Was ${seconds(old.time)} by ${who(old)}</small></p></div>`;
}
