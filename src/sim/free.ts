import { Ball, Race, TICK } from './race';
import { Track } from './track';
import { Loadout } from './upgrades';

/** How long we roll on after the finish before the course starts over. */
const ROLL_OUT = 3;
/** Going back again this soon goes one checkpoint further, in seconds. */
const AGAIN = 2;

/** One ball alone on a course, for practice: no countdown, no clock and no end. */
export class FreeDrive extends Race {
  /** Seconds until the next lap, once we are through the finish. */
  private lapT = 0;
  private backAt = -Infinity;

  constructor(track: Track, loadout: Loadout, seed: number) {
    super(track, [loadout], seed);
    this.time = -TICK / 2;
    // Whoever practices a tricky bit wants to stay there, not be carried past it.
    this.mercy = Infinity;
  }

  /** Back to the last checkpoint, or to the one before if we have only just done this. */
  back() {
    const again = this.time - this.backAt < AGAIN;
    this.backAt = this.time;
    this.go(this.balls[0].marks - (again ? 1 : 0));
  }
  /** On to the next checkpoint. */
  skip() {
    this.go(this.balls[0].marks + 1);
  }
  restart() {
    this.go(0);
  }

  /** Puts the ball at a checkpoint, counted from 1, or at the start for 0. */
  private go(marks: number) {
    const b = this.balls[0];
    b.marks = Math.max(0, Math.min(this.track.checkpoints.length, marks));
    this.lost(b, -1);
    this.respawn(b);
    b.health = b.stats.maxHealth;
  }

  protected arrive(b: Ball) {
    b.state = 'finished';
    this.lapT = ROLL_OUT;
    this.events.push({ type: 'lap', ball: b.id });
  }
  protected stepMore(dt: number) {
    super.stepMore(dt);
    if (this.balls[0].state === 'finished' && (this.lapT -= dt) <= 0) this.restart();
  }
  protected done() {
    return false;
  }
}
