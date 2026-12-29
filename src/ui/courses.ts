import { PLACES } from '../render/theme';
import { placeIcon } from './emblems';
import { moveOn } from './levels';

const $ = (id: string) => document.getElementById(id)!;

/** What a choice of places is called. None means all of them. */
export const coursesNamed = (maps: readonly string[]) =>
  !maps.length ? `All ${PLACES.length}` : maps.length === 1 ? maps[0] : `${maps.length} of ${PLACES.length}`;

/** Part of the game settings: which places a match may race in. */
export class Courses {
  /** With the names of the chosen places, or none for all of them. */
  onDone: (maps: string[]) => void = () => {};
  private on = new Set<string>();

  constructor() {
    $('course-tiles').innerHTML = PLACES.map((t) => `<button type="button" class="level" data-id="${t.name}">${placeIcon(t)}<b>${t.name}</b></button>`).join('');
    $('course-tiles').addEventListener('click', (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('.level')?.dataset.id;
      if (!id) return;
      if (!this.on.delete(id)) this.on.add(id);
      this.update();
    });
    $('courses-all').addEventListener('click', () => this.all());
    $('courses-none').addEventListener('click', () => {
      this.on.clear();
      this.update();
    });
    $('courses-done').addEventListener('click', () => this.done());
  }

  open(maps: readonly string[]) {
    if (maps.length) this.on = new Set(maps);
    else this.all();
    this.update();
    this.tiles()[0].focus();
  }
  /** Goes back with what is chosen, unless that is nothing. */
  done() {
    if (this.on.size) this.onDone(this.on.size === PLACES.length ? [] : PLACES.filter((t) => this.on.has(t.name)).map((t) => t.name));
  }
  key = (code: string) => moveOn(this.tiles(), code, $('courses-all'));

  private all() {
    this.on = new Set(PLACES.map((t) => t.name));
    this.update();
  }
  private tiles = () => [...document.querySelectorAll<HTMLButtonElement>('#course-tiles .level')];
  private update() {
    for (const t of this.tiles()) t.setAttribute('aria-pressed', String(this.on.has(t.dataset.id!)));
    $('courses-note').textContent = this.on.size ? `${this.on.size} of ${PLACES.length} can come up in races.` : 'Pick at least one.';
    ($('courses-done') as HTMLButtonElement).disabled = !this.on.size;
  }
}
