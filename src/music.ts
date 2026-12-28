/** Seconds that a new song takes to come in, and the one before it to go. */
const CHANGE = 1.8;
/** How long before its end a song starts to make way for the next one, or for itself. */
const OVERLAP = 3;
/** Seconds to fade out when nothing follows. */
const REST = 2.2;
/** Seconds to turn down for a menu and back up. */
const DUCK = 0.6;
const STEP = 40;

/** Moves `from` towards `to` by at most `by`. */
export const towards = (from: number, to: number, by: number) => (from < to ? Math.min(to, from + by) : Math.max(to, from - by));
/** Turns how far a fade has come into loudness, so that two crossing songs add up to about one. */
export const curve = (fade: number) => Math.sin((fade * Math.PI) / 2);
/** Any order, but not opening with `last`, so that coming back to the menu does not mean the same song again. */
export function shuffled<T>(songs: readonly T[], last?: T, random = Math.random): T[] {
  const s = [...songs];
  for (let i = s.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [s[i], s[j]] = [s[j], s[i]];
  }
  if (s.length > 1 && s[0] === last) s.push(s.shift()!);
  return s;
}

/** One of the two players that songs cross between. */
interface Deck {
  el: HTMLAudioElement;
  id: string;
  /** 0 to 1, where it is and where it is going, and how long the whole way takes. */
  fade: number;
  goal: number;
  time: number;
  /** Its name has yet to be shown. */
  fresh: boolean;
}

/**
 * Plays the songs. They are streamed by the browser itself, away from the game's own work,
 * and nothing in here runs on every frame: a timer runs only while something fades.
 */
export class Music {
  /** A song can be heard for the first time since it was put on. */
  onSong: (id: string) => void = () => {};
  private decks: Deck[] = [];
  private now: Deck | null = null;
  private key = '';
  private queue: string[] = [];
  private at = 0;
  private volume = 0.5;
  private muted = false;
  private held = false;
  private duck = 1;
  private duckGoal = 1;
  private timer = 0;
  private stepped = 0;

  constructor(private url: (id: string) => string) {
    for (let i = 0; i < 2; i++) {
      const el = new Audio();
      const d: Deck = { el, id: '', fade: 0, goal: 0, time: CHANGE, fresh: false };
      el.preload = 'auto';
      el.addEventListener('playing', () => {
        this.run();
        if (d !== this.now || !d.fresh) return;
        d.fresh = false;
        this.onSong(d.id);
      });
      // A few times a second while it plays.
      el.addEventListener('timeupdate', () => {
        if (d === this.now && el.duration - el.currentTime < Math.min(OVERLAP, el.duration / 4)) this.next(OVERLAP, this.queue.length > 1);
      });
      el.addEventListener('ended', () => d === this.now && this.next(0.1, this.queue.length > 1));
      // A song that cannot be loaded is left out. A copy of the game without its music folder just stays quiet.
      el.addEventListener('error', () => {
        if (d !== this.now) return;
        this.queue = this.queue.filter((id) => id !== d.id);
        this.at--;
        this.now = null;
        this.send(d, 0, CHANGE);
        this.next(CHANGE);
      });
      this.decks.push(d);
    }
    // Browsers hold music back until the first click or key press.
    for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => this.now?.el.paused && this.sync(), { capture: true });
  }

  /** Plays these in turn, for ever. Does nothing if they are already on, going by `key`. */
  play(key: string, songs: string[]) {
    if (key === this.key) return;
    this.key = key;
    this.queue = songs;
    this.at = -1;
    this.next(CHANGE);
  }
  /** Fades to silence, and gets a song ready to come in quickly. */
  rest(upNext?: string) {
    this.key = '';
    this.queue = [];
    this.now = null;
    for (const d of this.decks) this.send(d, 0, REST);
    const d = upNext && this.free();
    if (d && d.id !== upNext) this.load(d, upNext);
    this.run();
  }
  /** What was on last, or is. */
  get last() {
    return this.now?.id;
  }
  /** Turns the music down behind something else. 1 is normal. */
  dim(to: number) {
    if (to === this.duckGoal) return;
    this.duckGoal = to;
    this.run();
  }
  /** From 0, which is off, to 1. */
  setVolume(v: number) {
    this.volume = v;
    this.sync();
  }
  mute(on: boolean) {
    this.muted = on;
    this.sync();
  }
  /** Stops where it is, for as long as nobody is there to listen. */
  hold(on: boolean) {
    this.held = on;
    this.sync();
  }

  /** The player that is not in use, or the quieter one. */
  private free() {
    const [a, b] = this.decks;
    return a === this.now ? b : b === this.now ? a : a.fade <= b.fade ? a : b;
  }
  private load(d: Deck, id: string) {
    d.id = id;
    d.fade = d.goal = 0;
    d.el.preload = this.silent ? 'none' : 'auto';
    d.el.src = this.url(id);
  }
  private send(d: Deck, goal: number, time: number) {
    d.goal = goal;
    d.time = time;
  }
  /** Moves on to the next song. The same one going round again needs no announcement. */
  private next(time: number, announce = true) {
    if (!this.queue.length) return;
    this.at = (this.at + 1) % this.queue.length;
    const id = this.queue[this.at];
    const old = this.now;
    // Only the player that `rest` made ready can be waiting with this song at its start.
    const d = this.decks.find((q) => q !== old && q.id === id && q.fade === 0 && !q.el.error) ?? this.free();
    if (d.id !== id || d.fade > 0 || d.el.error) this.load(d, id);
    else if (d.el.currentTime > 0) d.el.currentTime = 0;
    d.fresh = announce;
    this.now = d;
    for (const q of this.decks) if (q !== d) this.send(q, 0, time);
    // Beginnings are worth hearing, so they come in faster than endings go.
    this.send(d, 1, time / 2);
    this.sync();
  }

  /** Off, muted or held: nothing is played, and nothing downloaded. */
  private get silent() {
    return this.volume <= 0 || this.muted || this.held;
  }
  /** Starts and stops the players to match everything above. */
  private sync() {
    for (const d of this.decks) {
      if (this.silent) {
        d.el.pause();
        // Whatever was on its way out must not come back later.
        if (d.goal === 0) d.fade = 0;
      }
      // The browser may say no until the first click, which then comes back here.
      else if (d.goal > 0 || d.fade > 0) d.el.play().catch(() => {});
    }
    this.run();
  }
  /** Still loading, or held back by the browser: do not use up the fade before there is anything to hear. */
  private waiting = (d: Deck) => d.goal > d.fade && (d.el.paused || d.el.readyState < 3);
  /** Fades until everything is where it should be. */
  private run() {
    this.apply();
    if (this.timer || this.silent) return;
    this.stepped = performance.now();
    this.timer = window.setInterval(() => {
      const t = performance.now();
      const dt = (t - this.stepped) / 1000;
      this.stepped = t;
      this.duck = towards(this.duck, this.duckGoal, dt / DUCK);
      for (const d of this.decks) {
        if (this.waiting(d)) continue;
        d.fade = towards(d.fade, d.goal, dt / d.time);
        if (d.fade === 0 && d.goal === 0) d.el.pause();
      }
      this.apply();
      if (this.silent || (this.duck === this.duckGoal && this.decks.every((d) => d.fade === d.goal || this.waiting(d)))) {
        clearInterval(this.timer);
        this.timer = 0;
      }
    }, STEP);
  }
  private apply() {
    // Squared, because ears find half as loud much quieter than half the volume.
    for (const d of this.decks) d.el.volume = curve(d.fade) * this.duck * this.volume ** 2;
  }
}
