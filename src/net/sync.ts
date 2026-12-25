import { Input, Race, TICK, noInput } from '../sim/race';
import { Vec3, addScaled, clamp, v3 } from '../sim/vec';

/**
 * How a race stays in step across browsers. The host runs the real race. Each
 * guest runs the same code slightly ahead of it, so their own ball answers at
 * once, and re-runs the last few ticks whenever the host says what really
 * happened. No networking in here: it only makes and reads buffers.
 */

/** Ticks between the host's snapshots. */
export const SNAPSHOT_EVERY = 4;
/** How early a guest's input should reach the host, in ticks. */
const CUSHION = 6;
/** Ticks of input repeated in every packet, so a lost packet costs nothing. */
const REPEAT = 40;
/** After this many ticks without news from a guest, their ball coasts. */
const SILENCE = 60;
const MAX_REPLAY = 150;
const NO_INPUT_YET = -9999;

/** One keyboard input in one byte. */
const encode = (i: Input) => Math.sign(i.throttle) + 1 + (Math.sign(i.steer) + 1) * 3 + (i.jump ? 9 : 0) + (i.use + 1) * 18;
const decode = (c: number): Input => ({
  throttle: (c % 3) - 1,
  steer: (Math.floor(c / 3) % 3) - 1,
  jump: Math.floor(c / 9) % 2 === 1,
  use: Math.min(6, Math.floor(c / 18)) - 1,
});

/** Host side: the inputs of one guest. */
export class RemoteInput {
  private ahead = new Map<number, Input>();
  private missed = new Set<number>();
  private last = noInput();
  private lateUse = -1;
  private latest = NO_INPUT_YET;

  /** `now` is the tick the host is about to step. */
  receive(buf: ArrayBuffer, raceId: number, now: number) {
    if (buf.byteLength < 9 || buf.byteLength > 8 + REPEAT) return;
    const head = new DataView(buf);
    const newest = head.getInt32(4);
    if (head.getInt32(0) !== raceId || newest > now + 600) return;
    const codes = new Uint8Array(buf, 8);
    codes.forEach((code, k) => {
      const tick = newest - codes.length + 1 + k;
      if (tick >= now) this.ahead.set(tick, decode(code));
      else if (this.missed.delete(tick)) {
        // Too late to steer with, but a pressed ability should still fire.
        const { use } = decode(code);
        if (use >= 0) this.lateUse = use;
      }
    });
    this.latest = Math.max(this.latest, newest);
  }

  take(tick: number): Input {
    const fresh = this.ahead.get(tick);
    this.ahead.delete(tick);
    this.missed.delete(tick - SILENCE);
    if (fresh) this.last = fresh;
    else {
      this.missed.add(tick);
      this.last = tick - this.latest > SILENCE ? noInput() : { ...this.last, use: -1 };
    }
    const out = { ...this.last };
    if (out.use < 0) out.use = this.lateUse;
    this.lateUse = -1;
    return out;
  }

  /** How many ticks early the newest input is. */
  margin(now: number) {
    return this.latest === NO_INPUT_YET ? NO_INPUT_YET : this.latest - now;
  }
}

const HEAD = 2;
/** Host side: the whole race as one small buffer for one guest. */
export function snapshot(race: Race, raceId: number, inputs: Input[], margin: number): ArrayBuffer {
  return new Float32Array([
    raceId, margin,
    ...inputs.flatMap((i) => [i.throttle, i.steer, i.jump ? 1 : 0]),
    ...race.pack(),
  ]).buffer;
}

/** Guest side: predicts the race and folds in the host's snapshots. */
export class Predictor {
  /** Where to draw each ball relative to `race`, fading to zero. */
  readonly offsets: Vec3[];
  /** Clock speed that keeps our inputs arriving just in time. */
  rate = 1;
  private inputs: Input[];
  private mine = new Map<number, Input>();
  private newest = -1;
  private margin = CUSHION;
  private holdJumpsUntil = 0;

  constructor(readonly race: Race, private me: number, private raceId: number) {
    this.offsets = race.balls.map(() => v3());
    this.inputs = race.balls.map(noInput);
  }

  /** Moves one tick on with our own input. */
  advance(input: Input) {
    this.mine.set(this.race.tick, input);
    this.mine.delete(this.race.tick - MAX_REPLAY - REPEAT);
    this.step();
    for (const o of this.offsets) addScaled(o, o, -Math.min(1, TICK * 9));
  }

  private step() {
    const t = this.race.tick;
    this.race.step(this.inputs.map((i, id) => (id === this.me ? this.mine.get(t) ?? noInput() : i)));
  }

  /** Our recent inputs, ready to send. */
  packet(): ArrayBuffer {
    const newest = this.race.tick - 1;
    const n = Math.min(REPEAT, newest + 1);
    const buf = new ArrayBuffer(8 + n);
    const head = new DataView(buf);
    head.setInt32(0, this.raceId);
    head.setInt32(4, newest);
    const codes = new Uint8Array(buf, 8);
    for (let k = 0; k < n; k++) codes[k] = encode(this.mine.get(newest - n + 1 + k) ?? noInput());
    return buf;
  }

  receive(buf: ArrayBuffer) {
    const { race } = this;
    if (buf.byteLength % 4) return;
    const f = new Float32Array(buf);
    const n = race.balls.length;
    const state = f.subarray(HEAD + n * 3);
    const tick = state[0];
    // Snapshots can arrive out of order; only the newest counts.
    if (f[0] !== this.raceId || !(tick > this.newest)) return;
    this.newest = tick;
    this.inputs = race.balls.map((_, i) => ({ throttle: f[HEAD + i * 3], steer: f[HEAD + i * 3 + 1], jump: f[HEAD + i * 3 + 2] === 1, use: -1 }));

    const drawn = race.balls.map((b, i) => v3(b.p.x + this.offsets[i].x, b.p.y + this.offsets[i].y, b.p.z + this.offsets[i].z));
    const goal = this.schedule(tick, race.tick, f[1]);
    race.unpack(state);
    while (race.tick < goal) this.step();
    race.events = [];
    race.balls.forEach((b, i) => {
      const o = v3(drawn[i].x - b.p.x, drawn[i].y - b.p.y, drawn[i].z - b.p.z);
      // Far apart means a respawn or a long stall: jump there instead of gliding.
      this.offsets[i] = Math.hypot(o.x, o.y, o.z) > 7 ? v3() : o;
    });
  }

  /** Which tick we should be on, given the host's tick and how early our input got there. */
  private schedule(host: number, now: number, margin: number): number {
    if (margin === NO_INPUT_YET || now <= host || now > host + MAX_REPLAY) {
      this.holdJumpsUntil = host + 90;
      this.rate = 1;
      this.margin = CUSHION;
      return host + CUSHION * 2;
    }
    if (host < this.holdJumpsUntil) return now;
    if (Math.abs(CUSHION - margin) > 24) {
      this.holdJumpsUntil = host + 90;
      this.margin = CUSHION;
      return clamp(now + CUSHION - margin, host + 1, host + MAX_REPLAY);
    }
    this.margin += (margin - this.margin) * 0.1;
    this.rate = 1 + clamp((CUSHION - this.margin) * 0.01, -0.08, 0.08);
    return now;
  }
}
