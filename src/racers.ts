/** Everything a racer can be made of. The first entry of each list is what a mangled choice falls back to. */
export const CARS = {
  racer: 'Hot rod',
  van: 'Bakery van',
  bubble: 'Wind-up',
  truck: 'Monster truck',
  shark: 'Shark',
  rocket: 'Rocket',
  hotdog: 'Hot dog',
  tub: 'Bathtub',
  tractor: 'Tractor',
  buggy: 'Dune buggy',
  ball: 'Just a ball',
} as const;
export const HATS = {
  party: 'Party hat',
  top: 'Top hat',
  propeller: 'Propeller',
  crown: 'Crown',
  cowboy: 'Cowboy',
  wizard: 'Wizard',
  viking: 'Viking',
  chef: 'Chef',
  duck: 'Rubber duck',
  cone: 'Traffic cone',
  none: 'No hat',
} as const;
export const SKINS = {
  star: 'Star',
  stripes: 'Stripes',
  dots: 'Dots',
  zigzag: 'Zigzag',
  flames: 'Flames',
  checks: 'Checks',
  hearts: 'Hearts',
  camo: 'Camo',
  plain: 'Plain',
} as const;
/** Far enough apart to tell five racers from each other at a glance. The accent paints the skin. */
export const COLORS = {
  red: { name: 'Red', color: '#ff3b2f', accent: '#ffffff' },
  amber: { name: 'Amber', color: '#ffb300', accent: '#7a2e00' },
  violet: { name: 'Violet', color: '#7b2ff2', accent: '#ffc6f4' },
  teal: { name: 'Teal', color: '#00b89c', accent: '#063f52' },
  pink: { name: 'Pink', color: '#ff5fb8', accent: '#fff3a8' },
  sky: { name: 'Sky', color: '#25b7ff', accent: '#ffffff' },
  lime: { name: 'Lime', color: '#8bd610', accent: '#14532d' },
  blue: { name: 'Blue', color: '#2450f0', accent: '#ffe14d' },
  cocoa: { name: 'Cocoa', color: '#8a4a26', accent: '#ffd9a0' },
  slate: { name: 'Slate', color: '#66748f', accent: '#ffd21f' },
} as const;

export type CarId = keyof typeof CARS;
export type HatId = keyof typeof HATS;
export type SkinId = keyof typeof SKINS;
export type ColorId = keyof typeof COLORS;
export const ids = <T extends object>(list: T) => Object.keys(list) as (keyof T)[];

/** What a player picks in the garage. It only changes the picture, never the race. */
export interface Style {
  car: CarId;
  hat: HatId;
  skin: SkinId;
  color: ColorId;
}
export interface Racer {
  name: string;
  color: string;
  accent: string;
  pattern: SkinId;
  car: CarId;
  hat: HatId;
}
export const painted = (name: string, s: Style): Racer => ({ name, color: COLORS[s.color].color, accent: COLORS[s.color].accent, pattern: s.skin, car: s.car, hat: s.hat });

/** What each seat looks like until someone chooses otherwise. */
export const USUAL: Style[] = [
  { car: 'racer', hat: 'party', skin: 'star', color: 'red' },
  { car: 'van', hat: 'top', skin: 'stripes', color: 'amber' },
  { car: 'bubble', hat: 'propeller', skin: 'dots', color: 'violet' },
  { car: 'truck', hat: 'crown', skin: 'zigzag', color: 'teal' },
  { car: 'shark', hat: 'cowboy', skin: 'checks', color: 'sky' },
];
/** Looks by seat for as many as can ever play, as they are right now: `dress` changes them. A human in a seat brings their own name; the names here are for bots. */
export const RACERS: Racer[] = ['You', 'Biscuit', 'Gumdrop', 'Wobbles', 'Noodle'].map((name, i) => painted(name, USUAL[i]));

/** A style from storage or another player, or null if it is not one. */
export function cleanStyle(s: unknown): Style | null {
  if (typeof s !== 'object' || !s) return null;
  const q = s as Record<string, unknown>;
  const one = <T extends object>(list: T, v: unknown) => (typeof v === 'string' && Object.hasOwn(list, v) ? v : ids(list)[0]) as keyof T;
  return { car: one(CARS, q.car), hat: one(HATS, q.hat), skin: one(SKINS, q.skin), color: one(COLORS, q.color) };
}

export interface Sitter {
  human: boolean;
  /** Null when they have not chosen anything. */
  style?: Style | null;
}
/**
 * Works out what everyone wears. Colors tell racers apart, so no two are the same: people
 * come first, in seat order, and bots make do with what is left. Every browser runs this
 * on the same seats and gets the same answer.
 */
export function settle(seats: readonly Sitter[]): Style[] {
  const wants = seats.map((s, i) => (s.human && s.style) || USUAL[i]);
  const out: Style[] = [];
  const used = <K extends keyof Style>(k: K) => out.flatMap((o) => (o ? [o[k]] : []));
  const free = <T>(all: T[], want: T, taken: T[], avoid: T[] = []) =>
    !taken.includes(want) ? want : all.find((v) => !taken.includes(v) && !avoid.includes(v)) ?? all.find((v) => !taken.includes(v)) ?? want;
  const wanted = wants.filter((_, i) => seats[i].human).map((w) => w.color);
  seats.forEach((s, i) => {
    if (s.human) out[i] = { ...wants[i], color: free(ids(COLORS), wants[i].color, used('color'), wanted) };
  });
  seats.forEach((s, i) => {
    if (s.human) return;
    const rolling = wants[0].car === 'ball' && seats[0].human;
    out[i] = {
      // Balls race balls.
      car: rolling ? 'ball' : free(ids(CARS).filter((c) => c !== 'ball'), wants[i].car, used('car')),
      hat: free(ids(HATS).filter((h) => h !== 'none'), wants[i].hat, used('hat')),
      skin: wants[i].skin,
      color: free(ids(COLORS), wants[i].color, used('color')),
    };
  });
  return out;
}
/** Puts everyone in what `settle` worked out. */
export function dress(seats: readonly Sitter[]) {
  settle(seats).forEach((s, i) => Object.assign(RACERS[i], painted(RACERS[i].name, s)));
}
