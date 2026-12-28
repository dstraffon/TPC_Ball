/** Numbers for finding out why the game is slow. Shown with `?fps` in the address. */
export class Meter {
  private box = Object.assign(document.createElement('pre'), { id: 'meter' });
  private gaps: number[] = [];
  private work = 0;
  private due = 0;

  constructor(private about: () => string) {
    document.body.append(this.box);
  }

  /** `gap` is the time since the last frame and `work` how much of it the game itself needed, in milliseconds. */
  note(gap: number, work: number) {
    this.gaps.push(gap);
    this.work += work;
    this.due += gap;
    if (this.due < 1000) return;
    const n = this.gaps.length;
    this.box.textContent = `${Math.round((n * 1000) / this.due)} frames a second, slowest ${Math.max(...this.gaps).toFixed(0)} ms\n${(this.work / n).toFixed(1)} ms of work each\n${this.about()}`;
    this.gaps = [];
    this.work = this.due = 0;
  }
}
