import { RACERS, Style, cleanStyle } from './racers';

/** Our own pick from the garage, remembered between visits. */
const KEY = 'tpc-ball-style';

export function loadStyle(): Style | null {
  try {
    const s = localStorage.getItem(KEY);
    if (s) return cleanStyle(JSON.parse(s));
    // Before there was a garage, there was a choice between balls and cars.
    if (localStorage.getItem('tpc-ball-look') === 'ball') return { car: 'ball', hat: 'party', skin: 'star', color: 'red' };
  } catch { /* Nothing saved, or nothing we can read. */ }
  return null;
}
export function saveStyle(s: Style) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* Private windows may refuse. */ }
}

let seat = 0;
/** Which seat is ours. */
export const sitIn = (i: number) => (seat = i);
/** Rules text is written for balls. */
export const worded = (s: string) => (RACERS[seat].car === 'ball' ? s : s.replace(/(?<!beach )\bball(?=s?\b)/g, 'car').replace(/\bBall(?=s?\b)/g, 'Car'));
