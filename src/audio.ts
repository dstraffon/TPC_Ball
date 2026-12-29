/** Tiny synth: every sound is generated, except for the sound bites of some players. */
export class Sound {
  muted = false;
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noise!: AudioBuffer;

  /** Sound bites that have been decoded, by data address, and the one that is on. */
  private clips = new Map<string, Promise<AudioBuffer>>();
  private clip: AudioBufferSourceNode | null = null;

  /** Plays a sound bite from a base64 data address. A new one cuts off the one before it. */
  async play(url: string) {
    const { ctx } = this;
    if (!ctx || this.muted) return;
    let clip = this.clips.get(url);
    if (!clip) {
      const bytes = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0));
      this.clips.set(url, (clip = ctx.decodeAudioData(bytes.buffer)));
    }
    try {
      const buffer = await clip;
      if (this.muted) return;
      this.clip?.stop();
      const s = (this.clip = ctx.createBufferSource());
      s.buffer = buffer;
      s.connect(ctx.destination);
      s.start();
    } catch {
      // The game goes on without it.
    }
  }

  /** Browsers only allow sound after a click or key press. */
  unlock() {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return;
      }
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.35;
      this.out.connect(this.ctx.destination);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    this.ctx.resume().catch(() => {});
  }

  private tone(type: OscillatorType, from: number, to: number, dur: number, vol: number, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + dur);
  }

  private hiss(freq: number, dur: number, vol: number, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(80, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.out);
    s.start(t);
    s.stop(t + dur);
  }

  count() { this.tone('square', 392, 392, 0.16, 0.3); }
  go() { this.tone('square', 784, 784, 0.45, 0.35); }
  jump() { this.tone('sine', 260, 620, 0.16, 0.5); }
  land() { this.tone('sine', 150, 60, 0.12, 0.5); }
  bounce() { this.tone('triangle', 180, 900, 0.4, 0.6); }
  boost() { this.hiss(3500, 0.6, 0.5); this.tone('sawtooth', 160, 520, 0.4, 0.2); }
  bump(power: number) { this.tone('triangle', 240, 70, 0.14, Math.min(0.9, 0.3 + power * 0.05)); this.hiss(1400, 0.08, 0.3); }
  boom() { this.hiss(1800, 0.7, 1); this.tone('sine', 120, 30, 0.5, 0.9); }
  missile() { this.hiss(5000, 0.5, 0.4); this.tone('sawtooth', 700, 240, 0.4, 0.2); }
  pulse() { this.tone('sine', 90, 500, 0.3, 0.8); this.hiss(900, 0.3, 0.5); }
  pull() { this.tone('sine', 420, 70, 0.9, 0.6); }
  reverse() { this.tone('square', 600, 200, 0.18, 0.25); this.tone('square', 200, 600, 0.18, 0.25, 0.18); }
  shield() { this.tone('sine', 300, 900, 0.35, 0.5); this.tone('sine', 450, 1350, 0.35, 0.3, 0.06); }
  freeze() { this.tone('triangle', 1800, 600, 0.35, 0.35); this.tone('triangle', 2400, 900, 0.3, 0.25, 0.08); }
  goo() { this.tone('sine', 300, 80, 0.18, 0.7); this.tone('sine', 220, 60, 0.2, 0.6, 0.12); }
  swap() { this.tone('sine', 300, 1200, 0.2, 0.5); this.tone('sine', 1200, 300, 0.2, 0.5, 0.16); }
  blocked() { this.tone('triangle', 1100, 880, 0.18, 0.5); }
  cannon() { this.tone('sine', 200, 420, 0.4, 0.4); setTimeout(() => { this.hiss(2400, 0.8, 1); this.tone('sine', 140, 28, 0.6, 1); }, 420); }
  pipe() { this.hiss(2600, 1.4, 0.45); this.tone('sine', 220, 1100, 0.8, 0.4); }
  loop() { this.tone('sine', 300, 900, 0.5, 0.4); this.tone('sine', 900, 400, 0.6, 0.35, 0.5); }
  bonk() { this.tone('triangle', 700, 180, 0.22, 0.8); this.tone('sine', 160, 60, 0.2, 0.7); }
  checkpoint() { this.tone('sine', 880, 880, 0.1, 0.3); this.tone('sine', 1175, 1175, 0.2, 0.3, 0.09); }
  box() { [660, 880, 1320].forEach((f, i) => this.tone('square', f, f, 0.1, 0.22, i * 0.06)); }
  punch() { this.tone('sawtooth', 180, 700, 0.1, 0.3); this.hiss(2600, 0.16, 0.7); this.tone('sine', 150, 50, 0.2, 0.8, 0.08); }
  toss() { this.tone('sine', 340, 760, 0.22, 0.4); }
  mega() { [130, 196, 262, 392].forEach((f, i) => this.tone('sawtooth', f, f * 1.5, 0.22, 0.25, i * 0.09)); }
  rumble() { this.hiss(500, 1.4, 1); this.tone('sine', 70, 25, 1.3, 0.9); }
  fall() { this.tone('sine', 700, 90, 0.8, 0.45); }
  drum() { this.tone('sine', 170, 55, 0.2, 0.9); this.hiss(700, 0.05, 0.3); }
  hoot() { this.tone('sine', 420, 340, 0.22, 0.6); this.tone('sine', 420, 300, 0.4, 0.6, 0.28); }
  tick() { this.tone('square', 1500, 900, 0.03, 0.16); }
  lever() { this.tone('triangle', 420, 110, 0.22, 0.6); this.hiss(1800, 0.12, 0.4, 0.2); }
  reel() { this.tone('triangle', 260, 120, 0.12, 0.8); this.hiss(1200, 0.08, 0.5); }
  /** The wheel stops. */
  landed() { [523, 784, 1047].forEach((f, i) => this.tone('square', f, f, i === 2 ? 0.4 : 0.1, 0.24, i * 0.08)); }
  /** Three in a row: bells, then coins. */
  jackpot() { this.reel(); for (let i = 0; i < 9; i++) this.tone('square', i % 2 ? 1319 : 1047, i % 2 ? 1319 : 1047, 0.09, 0.2, 0.05 + i * 0.075); }
  pick() { this.tone('triangle', 520, 780, 0.12, 0.5); }
  /** A blast, a run up to a big chord, and fireworks crackling out. */
  win() {
    this.hiss(2600, 1.1, 1);
    this.tone('sine', 130, 26, 0.8, 1);
    [392, 523, 659].forEach((f, i) => this.tone('square', f, f, 0.12, 0.26, 0.12 + i * 0.09));
    [523, 659, 784, 1047].forEach((f) => this.tone('square', f, f, 1.1, 0.16, 0.42));
    this.tone('sawtooth', 131, 131, 1.1, 0.22, 0.42);
    [0.75, 1, 1.15, 1.45].forEach((t, i) => this.hiss(5200 - i * 700, 0.3, 0.45, t));
  }
  /** Comes in just after `win`: a springy leap back up, then a cheeky chord. */
  nutback() {
    this.tone('sine', 110, 1300, 0.4, 0.8, 0.95);
    this.hiss(3000, 0.5, 0.8, 1.3);
    [[494, 1.32], [659, 1.46], [831, 1.6], [988, 1.74]].forEach(([f, t]) => this.tone('square', f, f * 1.02, 0.16, 0.26, t));
    [659, 831, 988, 1319].forEach((f) => this.tone('square', f, f, 0.9, 0.15, 1.92));
  }
  /** A course record falls: the clock ticks up, stops dead, and a bell rings it in. */
  record(wait: number) {
    for (let i = 0; i < 6; i++) this.tone('square', 1100 + i * 130, 900 + i * 130, 0.04, 0.22, wait + i * 0.06);
    this.hiss(3200, 0.4, 0.7, wait + 0.4);
    [784, 1175, 1568, 2349].forEach((f, i) => this.tone('triangle', f, f, 1.3 - i * 0.2, 0.4, wait + 0.4 + i * 0.05));
  }
  /** A pop and two bright notes for "Now that's KI!". */
  ki() { this.tone('sine', 240, 980, 0.14, 0.6); [784, 1175].forEach((f, i) => this.tone('square', f, f, i ? 0.4 : 0.1, 0.24, 0.14 + i * 0.11)); }
  /** Last place: two honks of an alarm, then a long snore and a little whistle. */
  ratbed(wait: number) {
    for (const t of [0, 0.3]) this.tone('square', 622, 466, 0.24, 0.24, wait + t);
    this.tone('sawtooth', 70, 125, 0.7, 0.4, wait + 0.8);
    this.hiss(900, 0.7, 0.5, wait + 0.8);
    this.tone('sine', 1250, 620, 0.7, 0.2, wait + 1.6);
  }
  fanfare() { [523, 659, 784, 1047].forEach((f, i) => this.tone('square', f, f, i === 3 ? 0.6 : 0.16, 0.3, i * 0.13)); }
}
