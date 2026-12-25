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
  /** What they won, such as "the race" or a mini game's name. */
  prize: string;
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

const el = (tag: string, cls: string, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });

const ruler = document.createElement('canvas').getContext('2d')!;
/** How wide a text is in the display font, in em. */
function width(text: string) {
  ruler.font = '100px Chango';
  return ruler.measureText(text).width / 100;
}

/** A line whose letters land one after another. `most` is the tallest it may be; long names shrink to fit. */
function line(text: string, most: number, from: number) {
  const row = el('span', 'row');
  const letters = [...text];
  row.style.fontSize = `${Math.min(most, 84 / width(text)).toFixed(2)}em`;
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
    badge.innerHTML = `<div class="rays"></div><div class="pop">${BLAST}${racer(w.seat, 'happy')}</div>`;
    const who = w.mine ? 'You' : w.name;
    const verb = w.mine ? 'win!' : 'wins!';
    const words = el('p', 'words');
    words.setAttribute('aria-hidden', 'true');
    words.append(line(who, 21, 0), line(verb, 21, [...who].length), el('span', 'prize', w.prize));
    // Read out as one sentence instead of letter by letter.
    badge.append(words, el('span', 'spoken', `${who} ${w.mine ? 'win' : 'wins'} ${w.prize}!`));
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

  /** Whether the full-size version is already up. */
  get up() {
    return this.loud && this.box.childElementCount > 0;
  }

  /** Counts down while a round is on. On the results screen it stays. */
  tick(dt: number) {
    if (this.left <= 0) return;
    this.left -= dt;
    if (this.left <= 0) this.clear();
    else if (this.left < 0.2) this.box.classList.add('bye');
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
