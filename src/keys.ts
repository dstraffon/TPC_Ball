import { Input, WEAPON_SLOT } from './sim/race';

/** Keyboard state, turned into the same input a bot or a remote player would send. */
export class Keys {
  private down = new Set<string>();
  private queued = -1;
  private jumpT = 0;
  /** Space went down again so soon that the last press still counts. */
  private again = false;

  constructor(onKey: (code: string) => boolean) {
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLInputElement && e.target.type === 'text') return;
      // Holding Enter or Space from the last screen must not press a button on this one.
      if (e.repeat && /^(Space|Enter|NumpadEnter)$/.test(e.code)) e.preventDefault();
      if (!e.repeat && onKey(e.code)) {
        e.preventDefault();
        return;
      }
      if (document.body.dataset.screen !== 'hud') return;
      if (/^(Space|Arrow)/.test(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code);
      if (e.code === 'Space') {
        this.again = this.jumpT > 0;
        this.jumpT = 0.14;
      }
      const digit = /^(?:Digit|Numpad)([1-5])$/.exec(e.code);
      if (digit) this.queued = Number(digit[1]) - 1;
      if (e.code === 'KeyE') this.queued = WEAPON_SLOT;
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.clear());
  }
  clear() {
    this.down.clear();
    this.queued = -1;
    this.jumpT = 0;
  }
  /** With `hold`, Space counts for as long as it is down. Otherwise each press is one short tap. */
  read(dt: number, hold = false): Input {
    const on = (...c: string[]) => (c.some((k) => this.down.has(k)) ? 1 : 0);
    // A quick tap is remembered briefly, so jumping just before landing works.
    this.jumpT = Math.max(0, this.jumpT - dt);
    // Lets go for one tick, so that fast hammering counts as separate presses.
    const lift = this.again;
    this.again = false;
    const use = this.queued;
    this.queued = -1;
    return {
      throttle: on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown'),
      steer: on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'),
      jump: (hold ? this.down.has('Space') || this.jumpT > 0.11 : this.jumpT > 0) && !lift,
      use,
    };
  }
}
