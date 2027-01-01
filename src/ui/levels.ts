import { best } from '../records';
import { PLACES, Theme } from '../render/theme';
import { Level } from '../sim/match';
import { MINI_IDS, miniDef } from '../sim/mini';
import { gameIcon, placeIcon } from './emblems';

const $ = (id: string) => document.getElementById(id)!;

/** Moves the focus over a shelf of tiles with the arrow keys or WASD, or up to what is `above` it. Returns whether it did. */
export function moveOn(tiles: HTMLElement[], code: string, above: HTMLElement): boolean {
  const to = /^(?:Arrow(Up|Down|Left|Right)|Key([WASD]))$/.exec(code);
  if (!to) return false;
  const way = to[1] ?? { W: 'Up', A: 'Left', S: 'Down', D: 'Right' }[to[2]];
  const at = tiles.findIndex((t) => t === document.activeElement);
  if (at < 0) {
    // On the tabs, left and right switch between them as usual.
    if (way !== 'Down') return false;
    tiles[0].focus();
    return true;
  }
  const wide = tiles.filter((t) => t.offsetTop === tiles[0].offsetTop).length;
  const next = at + { Up: -wide, Down: wide, Left: -1, Right: 1 }[way as 'Up'];
  if (way === 'Up' && next < 0) above.focus();
  else tiles[Math.max(0, Math.min(tiles.length - 1, next))].focus();
  return true;
}

const NOTES = {
  races: 'One race, just for fun. Every time you pick a place, its road is new.',
  games: 'One mini game, just for fun.',
  free: 'Practice a course on your own. No rivals, no clock, and it never ends.',
};

/** Level select: every racecourse and every mini game on a shelf. Pick one to play it on its own. */
export class Levels {
  onPick: (level: Level) => void = () => {};
  onBack: () => void = () => {};
  /** What was picked last, to come back to. */
  private last = '';

  constructor() {
    $('levels').addEventListener('click', (e) => {
      const tile = (e.target as HTMLElement).closest<HTMLButtonElement>('.level');
      if (!tile) return;
      this.last = tile.dataset.id!;
      const [kind, id] = [this.last[0], this.last.slice(1)];
      const mini = kind === 'g' && MINI_IDS.find((m) => m === id);
      this.onPick(mini ? { mini } : kind === 'f' ? { place: id, free: true } : { place: id });
    });
    $('levels-tabs').addEventListener('change', () => this.tab());
    $('levels-back').addEventListener('click', () => this.onBack());
  }

  /** Fills the shelves, with the records as they are now, and highlights the last pick. A free drive is only for when we are on our own. */
  open(alone: boolean) {
    const [races, , free] = $('levels-tabs').querySelectorAll('input');
    free.parentElement!.hidden = !alone;
    if (!alone && free.checked) races.checked = true;
    const tile = (id: string, picture: string, name: string, under: string) =>
      `<button type="button" class="level" data-id="${id}">${picture}<b>${name}</b><small>${under}</small></button>`;
    const place = (t: Theme) => {
      const record = best(t.name);
      return tile(`r${t.name}`, placeIcon(t), t.name, record ? `Record ${record.time.toFixed(2)} s` : '');
    };
    $('level-races').innerHTML = PLACES.map(place).join('');
    $('level-free').innerHTML = PLACES.map((t) => tile(`f${t.name}`, placeIcon(t), t.name, '')).join('');
    $('level-games').innerHTML = MINI_IDS.map((id) => {
      const def = miniDef(id);
      return tile(`g${id}`, gameIcon(id), def.name, def.team ? 'Two teams' : '');
    }).join('');
    this.tab();
    (this.tiles().find((t) => t.dataset.id === this.last) ?? this.tiles()[0]).focus();
  }

  private tab() {
    const on = ($('levels-tabs').querySelector('input:checked') as HTMLInputElement).value as keyof typeof NOTES;
    for (const tab of ['races', 'games', 'free']) $(`level-${tab}`).hidden = tab !== on;
    $('levels-note').textContent = NOTES[on];
  }
  private tiles = () => [...document.querySelectorAll<HTMLButtonElement>('#levels .tiles:not([hidden]) .level')];

  /** Moves the highlight with the arrow keys or WASD. Returns whether it did. */
  key = (code: string) => moveOn(this.tiles(), code, $('levels-tabs').querySelector('input:checked') as HTMLElement);
}
