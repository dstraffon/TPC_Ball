/** How much of the full sharpness to draw with, best first. */
const STEPS = [1, 0.8, 0.64, 0.5];
/** Frames to judge by, and how many of the slowest are put down to bad luck. */
const LOOK = 60;
const LUCK = 4;
/** Slower than this many milliseconds a frame is worth doing something about. */
const SLOW = 20;
/** Drawing fewer pixels has to win at least this much time, or they were not the problem. */
const HELPED = 0.92;
const TRIES = 2;
/** More than this and even a good graphics card is mostly smoothing edges nobody can see. */
const MAX_PIXELS = 5.5e6;

/** The sharpness to start from: at most two pixels for each one on the page. */
export const fullRatio = (width: number, height: number, dpr: number) => Math.min(dpr, 2, Math.max(1, Math.sqrt(MAX_PIXELS / Math.max(1, width * height))));

/**
 * Trades sharpness for speed on computers that cannot keep up. It only watches how long
 * frames take. If fewer pixels do not help, something else is slow, or the browser is
 * holding back to save power, so it puts the sharpness back.
 */
export class Pace {
  private step = 0;
  private times: number[] = [];
  /** How long frames took before the latest step down, while that is being judged. */
  private before = 0;
  private useless = 0;
  /** The step to go back to if the latest one down turns out useless. */
  private from = 0;
  /** Steps that turned out to be too sharp, and how often. */
  private failed = STEPS.map(() => 0);

  get scale() {
    return STEPS[this.step];
  }

  /** Call for every frame with the time since the one before. Says whether `scale` changed. */
  note(ms: number): boolean {
    // Away in another tab, or building the next course.
    if (ms > 250) {
      this.times = [];
      return false;
    }
    this.times.push(ms);
    if (this.times.length < LOOK) return false;
    const kept = this.times.sort((a, b) => a - b).slice(0, LOOK - LUCK);
    const usual = kept.reduce((a, b) => a + b) / kept.length;
    this.times = [];
    if (this.before && usual > this.before * HELPED) {
      this.before = 0;
      this.useless++;
      this.step = this.from;
      return true;
    }
    this.before = 0;
    if (usual <= SLOW || this.useless >= TRIES || this.step === STEPS.length - 1) return false;
    this.before = usual;
    this.failed[this.step]++;
    this.from = this.step;
    // Screens show a frame at every beat or every other one, so a small gain may not show at all. Then only a big one tells.
    this.step = this.useless ? STEPS.length - 1 : this.step + 1;
    return true;
  }

  /** A new round, which may be lighter than the last: try being sharper again. Says whether `scale` changed. */
  fresh(): boolean {
    this.times = [];
    this.before = 0;
    if (!this.step || this.failed[this.step - 1] >= TRIES) return false;
    this.step--;
    return true;
  }
}
