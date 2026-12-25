/**
 * What racers look like: rolling balls or little cars. It only changes the picture.
 * Both race by exactly the same rules, so the two can meet in one online match.
 */
export type Look = 'ball' | 'car';

const KEY = 'tpc-ball-look';
const isLook = (s: unknown): s is Look => s === 'ball' || s === 'car';

function saved(): Look {
  // `VITE_LOOK=car npm run build` makes a copy that starts with cars.
  const usual = import.meta.env.VITE_LOOK === 'car' ? 'car' : 'ball';
  try {
    const s = localStorage.getItem(KEY);
    return isLook(s) ? s : usual;
  } catch {
    return usual;
  }
}

let current = saved();
export const look = () => current;
export function setLook(l: string) {
  if (!isLook(l)) return;
  current = l;
  try { localStorage.setItem(KEY, l); } catch { /* Private windows may refuse. */ }
}

/** Rules text is written for balls. */
export const worded = (s: string) => (current === 'car' ? s.replace(/(?<!beach )\bball(?=s?\b)/g, 'car').replace(/\bBall(?=s?\b)/g, 'Car') : s);
