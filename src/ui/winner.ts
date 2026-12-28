import { racer } from './racer';

/**
 * The loudest thing in the game, on purpose: whoever wins a round gets their
 * name in an explosion. Everything else on the race screen stays small so that
 * this stands out. It takes any round, so new kinds need nothing here.
 */

export interface Win {
  /** Seat of the winner, which sets the colour and the face. */
  seat: number;
  name: string;
  mine: boolean;
  /** Their partner, when two won it together. */
  mates: { seat: number; name: string }[];
  /** What they won, such as "the race" or a mini game's name. */
  prize: string;
  /** Points from the Nutback Bonus, if they earned it. */
  nutback?: number;
}

const CONFETTI = ['#ff3b2f', '#ffe14d', '#2bb8ff', '#ff7ac8', '#5ee0b0', '#ffffff'];
const PIECES = 80;

/** A jagged comic-book blast, 200 wide and 150 tall around the middle. */
function blast(size: number, spikes: number) {
  const pts = Array.from({ length: spikes * 2 }, (_, k) => {
    const a = (k / spikes) * Math.PI;
    const r = size * (k % 2 ? 0.74 : 1 - 0.13 * ((k * 5) % 3) * 0.5);
    return `${(Math.cos(a) * r * 100).toFixed(1)} ${(Math.sin(a) * r * 75).toFixed(1)}`;
  });
  return `M${pts.join('L')}Z`;
}
const BLAST = `<svg class="blast" viewBox="-104 -79 208 158" aria-hidden="true">
  <path d="${blast(1, 17)}" fill="#fff8e8" stroke="#1a1030" stroke-width="3" stroke-linejoin="round"/>
  <path d="${blast(0.87, 17)}" fill="var(--who)"/></svg>`;

/** An acorn with a grudge, and an arrow for the way back up. */
export const NUT = `<svg class="nut" viewBox="-52 -56 104 112" aria-hidden="true"><g stroke="#1a1030" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
  <path d="M2 -34Q4 -48 14 -52" fill="none" stroke-width="9"/>
  <path d="M-30 -8Q-32 30 0 50Q32 30 30 -8Z" fill="#f59a2e"/>
  <path d="M-38 -8Q-38 -36 0 -37Q38 -36 38 -8Q0 4 -38 -8Z" fill="#8a4a1c"/>
  <path d="M-18 4L-5 10M18 4L5 10" fill="none"/>
  <path d="M-13 26Q2 36 15 22" fill="#fff"/></g>
  <circle cx="-10" cy="15" r="4.5" fill="#1a1030"/><circle cx="10" cy="15" r="4.5" fill="#1a1030"/></svg>`;
const PLATE = `<svg class="plate" viewBox="-100 -34 200 68" preserveAspectRatio="none" aria-hidden="true">
  <path d="M-97 -14L-86 -20L-92 -30L-30 -25L-24 -33L10 -26L70 -32L74 -24L96 -26L88 -12L98 -2L89 8L96 24L60 23L54 32L20 25L-40 33L-46 25L-90 29L-84 14L-98 4Z" fill="#2fae4a" stroke="#1a1030" stroke-width="3" stroke-linejoin="round"/></svg>`;

export const el = (tag: string, cls: string, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });

const ruler = document.createElement('canvas').getContext('2d')!;
/** How wide a text is in the display font, in em. */
function width(text: string) {
  ruler.font = '100px Chango';
  return ruler.measureText(text).width / 100;
}

/** Names in a row: "You, Ann & Bob". */
export const listed = (names: readonly string[], and = '&') => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${and} ${names[names.length - 1]}`);

/** A line whose letters land one after another. `most` is the tallest it may be; long names shrink to fit `room`. */
export function line(text: string, most: number, from: number, room = 84) {
  const row = el('span', 'row');
  const letters = [...text];
  row.style.fontSize = `${Math.min(most, room / width(text)).toFixed(2)}em`;
  row.append(...letters.map((c, k) => {
    const b = el('b', '', c);
    b.style.setProperty('--k', String(from + k));
    return b;
  }));
  return row;
}

export class WinnerBanner {
  /** Seconds left on the race screen. */
  private left = 0;
  /** The full-size version is up. */
  private loud = false;
  constructor(private box: HTMLElement) {}

  /** Full size over everything, or `aside` in a corner for someone who is still driving. */
  show(w: Win, seconds: number, aside = false) {
    this.left = seconds;
    this.loud = !aside;
    this.box.className = aside ? 'aside' : '';
    const badge = el('div', 'badge');
    badge.style.setProperty('--who', `var(--p${w.seat})`);
    badge.innerHTML = `<div class="rays"></div><div class="pop">${BLAST}${racer(w.seat)}${w.mates.map((m) => racer(m.seat)).join('')}</div>`;
    badge.classList.toggle('duo', w.mates.length === 1);
    badge.classList.toggle('trio', w.mates.length > 1);
    const who = listed([w.mine ? 'You' : w.name, ...w.mates.map((m) => m.name)]);
    const many = w.mine || w.mates.length > 0;
    const verb = many ? 'win!' : 'wins!';
    const words = el('p', 'words');
    words.setAttribute('aria-hidden', 'true');
    words.append(line(who, 21, 0), line(verb, 21, [...who].length), el('span', 'prize', w.prize));
    // Read out as one sentence instead of letter by letter.
    badge.append(words, el('span', 'spoken', `${who} ${many ? 'win' : 'wins'} ${w.prize}!`));
    if (w.nutback) {
      badge.classList.add('bonus');
      const nut = el('div', 'nutback');
      nut.setAttribute('aria-hidden', 'true');
      nut.innerHTML = PLATE + NUT;
      const text = el('p', 'shout');
      text.append(line('Nutback', 19, 0), line(`Bonus +${w.nutback}`, 12, 7));
      nut.append(text);
      badge.append(nut);
      badge.querySelector('.spoken')!.append(` Nutback Bonus: ${w.nutback} extra points.`);
    }
    if (!aside) {
      for (let i = 0; i < PIECES; i++) {
        const bit = el('i', 'bit');
        const a = Math.random() * Math.PI * 2;
        const far = 0.35 + Math.random() * 0.65;
        const set = (k: string, v: string) => bit.style.setProperty(k, v);
        set('--x', `${(Math.cos(a) * far * 52).toFixed(1)}vw`);
        set('--y', `${(Math.sin(a) * far * 52 - 12).toFixed(1)}vh`);
        set('--turn', `${Math.round(Math.random() * 1400 - 700)}deg`);
        set('--time', `${(1.5 + Math.random() * 1.1).toFixed(2)}s`);
        bit.style.background = CONFETTI[i % CONFETTI.length];
        badge.append(bit);
      }
    }
    this.box.replaceChildren(...(aside ? [] : [el('div', 'flash')]), badge);
  }

  /** Hangs something below the winner, until the next `show` or `clear`. */
  below(e: HTMLElement) {
    this.box.append(e);
  }

  /** Whether the full-size version is already up. */
  get up() {
    return this.loud && this.box.childElementCount > 0;
  }

  /** Counts down while a round is on. On the results screen it stays. */
  tick(dt: number) {
    if (this.left <= 0) return;
    this.left -= dt;
    if (this.left <= 0) this.clear();
    else if (this.left < 0.2 && !this.box.classList.contains('bye')) this.box.classList.add('bye');
  }
  /** Keeps it up until the next `clear`. */
  hold() {
    this.left = 0;
    this.box.classList.remove('bye');
  }
  /** Empties it too: a hidden drawing would break the same drawing elsewhere on the page. */
  clear() {
    this.left = 0;
    this.box.replaceChildren();
  }
}
