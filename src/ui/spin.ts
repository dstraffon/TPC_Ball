import { Theme } from '../render/theme';
import { MiniDef, MiniId, miniDef } from '../sim/mini';
import { Rng } from '../sim/rng';
import { gameIcon, placeArt, placeColor } from './emblems';
import { INK } from './icons';

/**
 * What picks the next round: a wheel for the environment, and a slot machine for
 * the mini game. Both are only for show. The match has already decided, from a
 * seed that everyone shares, so all players see the same spin. Everything moves
 * by the time it is given, so it can be paused, skipped or joined halfway.
 */

/** Seconds until it stops, and until the round starts after that. */
export const ROLL = 3.4;
export const SPIN_TIME = ROLL + 1.9;

/** When each reel stops. */
const REELS = [2, 2.7, ROLL];
/** How many pictures go past on each reel. */
const TRAVEL = [16, 23, 31];
const COINS = 18;
/** Fewer than this many slices looks more like a pie than a wheel. */
const MIN_SLICES = 6;

export interface SpinSounds {
  tick: () => void;
  lever: () => void;
  reel: () => void;
  land: (slots: boolean) => void;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOut = (x: number) => 1 - (1 - clamp01(x)) ** 3;
/** The same, but it runs on a little and settles back, like a heavy reel. */
const settle = (x: number) => {
  const y = clamp01(x) - 1;
  return 1 + 1.5 * y ** 3 + 0.5 * y ** 2;
};
const point = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return `${(-Math.cos(a) * r).toFixed(2)} ${(-Math.sin(a) * r).toFixed(2)}`;
};

/** Repeats a short list until there is enough of it to go round. */
function fill<T>(xs: readonly T[], n: number): T[] {
  const out = xs.slice();
  while (out.length < n) out.push(...xs);
  return out;
}

export class Spinner {
  sounds: SpinSounds = { tick: () => {}, lever: () => {}, reel: () => {}, land: () => {} };
  private draw: (t: number) => void = () => {};
  private landed = false;
  private slots = false;
  private background = '';
  private answer: [name: string, detail: string] = ['', ''];
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private box: HTMLElement, private stage: HTMLElement, private title: HTMLElement, private detail: HTMLElement) {}

  private start(slots: boolean, question: string, name: string, detail: string, background = '') {
    this.slots = slots;
    this.landed = false;
    this.answer = [name, detail];
    this.background = background;
    this.box.classList.remove('landed');
    this.box.classList.toggle('slots', slots);
    this.box.style.backgroundColor = '';
    this.title.textContent = question;
    this.detail.textContent = '';
  }

  /** `places` are the slices, and one of them is `to`. The pointer is on the left, where the winning name reads level. */
  wheel(places: readonly Theme[], to: Theme, seed: number, question: string, detail: string) {
    // The title is yellow, and the sky indoors is too pale for that.
    this.start(false, question, to.name, detail, to.env === 'house' ? to.side : to.skyTop);
    const slices = fill(places, MIN_SLICES);
    const step = 360 / slices.length;
    const win = slices.indexOf(to);
    const edge = `M0 0L${point(-step / 2, 96)}A96 96 0 0 1 ${point(step / 2, 96)}Z`;
    // Many slices are narrow ones, so what is on them has to shrink.
    const size = Math.min(1, 12.5 / slices.length);
    const slice = (t: Theme, i: number) => {
      const words = t.name.split(' ');
      // Two lines, as even as they can be.
      const [a, b] = words.length > 2 ? [`${words[0]} ${words[1]}`, words.slice(2).join(' ')] : [words[0], words[1] ?? ''];
      return `<g class="slice ${i === win ? 'won' : ''}" transform="rotate(${i * step})"><path d="${edge}" fill="${placeColor(t)}"/>
        <g transform="translate(-91 0) scale(${(0.39 * Math.max(size, 0.86)).toFixed(3)}) translate(0 -32)" stroke-width="3"><g class="emblem">${placeArt(t)}</g></g>
        <g transform="translate(${(-91 + 29 * Math.max(size, 0.86)).toFixed(1)} 0) scale(${size.toFixed(3)})"><text y="${b ? -1 : 2.5}">${a}</text><text y="7">${b}</text></g></g>`;
    };
    this.stage.innerHTML = `<svg class="wheel" viewBox="-116 -108 224 216" aria-hidden="true" stroke="${INK}" stroke-width="1.500" stroke-linejoin="round" stroke-linecap="round">
      <circle r="105" fill="var(--red)" stroke-width="2.500"/>
      <g class="turn"><circle r="96" fill="${INK}"/>${slices.map(slice).join('')}
        ${slices.map((_, i) => `<circle class="peg" r="2.600" transform="rotate(${(i + 0.5) * step}) translate(-96 0)" fill="#fff"/>`).join('')}</g>
      ${Array.from({ length: 24 }, (_, i) => `<circle class="bulb" r="2.300" transform="rotate(${i * 15 + 7.5}) translate(-101 0)" stroke-width="1"/>`).join('')}
      <circle r="15" fill="var(--yellow)" stroke-width="2.500"/><path d="M0 -9L2.600 -3.300L9 -2.700L4.300 1.500L5.600 7.800L0 4.500L-5.600 7.800L-4.300 1.500L-9 -2.700L-2.600 -3.300Z" fill="var(--red)" stroke-width="1.200"/>
      <g class="pointer"><path d="M-114 -9L-88 0L-114 9Z" fill="var(--yellow)" stroke-width="2.500"/></g></svg>`;
    const turn = this.stage.querySelector('.turn')!;
    const pointer = this.stage.querySelector('.pointer')!;
    // Stops anywhere inside the slice, sometimes nail-bitingly close to the edge.
    const rest = new Rng(seed ^ 0x5b1e).range(-0.4, 0.4) * step - win * step;
    const total = 360 * 4 + (((rest % 360) + 360) % 360);
    let kicked = -9;
    let pegs = 0;
    this.draw = (t) => {
      const angle = total * easeOut(t / ROLL);
      const passed = Math.floor(angle / step + 0.5);
      if (passed !== pegs) {
        pegs = passed;
        kicked = t;
        if (t < ROLL) this.sounds.tick();
      }
      turn.setAttribute('transform', `rotate(${angle.toFixed(2)})`);
      // The rim moves up past the pointer, and every peg flicks it.
      pointer.setAttribute('transform', `rotate(${(-16 * Math.exp((kicked - t) * 13)).toFixed(2)} -112 0)`);
    };
  }

  /** `games` are the pictures on the reels, and all three stop at `to`. */
  machine(games: readonly MiniId[], to: MiniId, seed: number, question: string, detail: string) {
    const def: MiniDef = miniDef(to);
    this.start(true, question, def.name, detail);
    const rng = new Rng(seed ^ 0x510f);
    const reel = (cells: number) => {
      // Two spares above the winner, for when the reel runs on.
      const bag = rng.shuffle(games);
      const strip = Array.from({ length: cells + 4 }, (_, k) => (k === 2 ? to : bag[k % bag.length]));
      return `<div class="reel"><div class="strip">${strip.map((id, k) => `<span class="${k === 2 ? 'won' : ''}">${gameIcon(id)}</span>`).join('')}</div></div>`;
    };
    this.stage.innerHTML = `<div class="machine" aria-hidden="true">
      <div class="lever"><b></b><i></i></div>
      <div class="cabinet"><div class="marquee">${'<i class="bulb"></i>'.repeat(9)}</div>
        <div class="window">${TRAVEL.map(reel).join('')}<div class="payline"></div></div>
        <div class="tray"></div>${Array.from({ length: COINS }, (_, i) => `<i class="coin" style="--x:${((i * 37) % 70) - 35}em;--up:${-18 - ((i * 23) % 26)}em;--wait:${i * 45}ms"></i>`).join('')}</div></div>`;
    const strips = [...this.stage.querySelectorAll<HTMLElement>('.strip')];
    const arm = this.stage.querySelector<HTMLElement>('.lever b')!;
    const knob = this.stage.querySelector<HTMLElement>('.lever i')!;
    const seen = TRAVEL.map(() => 0);
    const stopped = REELS.map(() => false);
    let pulled = false;
    this.draw = (t) => {
      if (!pulled && t < ROLL) this.sounds.lever();
      pulled = true;
      // Down quickly, back up slowly.
      const pull = t < 0.25 ? t / 0.25 : 1 - easeOut((t - 0.25) / 0.6);
      arm.style.transform = `scaleY(${(1 - pull * 1.7).toFixed(3)})`;
      knob.style.transform = `translateY(${(pull * 1.7 * 26).toFixed(2)}em)`;
      strips.forEach((s, i) => {
        const left = TRAVEL[i] * (1 - settle((t - 0.2) / (REELS[i] - 0.2)));
        // Cell 2 sits in the middle of a window two cells tall.
        s.style.transform = `translateY(${((-1.5 - left) * 100) / (TRAVEL[i] + 4)}%)`;
        const cell = Math.floor(left);
        if (cell !== seen[i]) {
          seen[i] = cell;
          if (t < ROLL && i === stopped.indexOf(false)) this.sounds.tick();
        }
        if (!stopped[i] && t >= REELS[i]) {
          stopped[i] = true;
          s.parentElement!.classList.add('stopped');
          if (i < REELS.length - 1 && t < ROLL) this.sounds.reel();
        }
      });
    };
  }

  /** Shows the moment `t` seconds in. */
  at(t: number) {
    // Without motion there is nothing to wait for, so the answer is there at once.
    const now = this.calm ? Math.max(t, ROLL) : t;
    this.draw(now);
    if (this.landed || now < ROLL) return;
    this.landed = true;
    this.box.classList.add('landed');
    this.box.style.backgroundColor = this.background;
    [this.title.textContent, this.detail.textContent] = this.answer;
    this.sounds.land(this.slots);
  }

  /** Empties it, so nothing keeps moving out of sight. */
  clear() {
    this.stage.replaceChildren();
    this.draw = () => {};
  }
}
