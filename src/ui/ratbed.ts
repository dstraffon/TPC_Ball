import { el, line, listed } from './winner';

/** The other end of the results: whoever came last gets a sign with a rat fast asleep in bed. */

export interface Last {
  /** Seats of whoever came last: one, or all of a losing team. The blanket is in the colours of the first two. */
  seats: number[];
  names: string[];
  mine: boolean;
}

/** Tucked in up to the chin, nightcap on, tail hanging out. */
const BED = `<svg class="bed" viewBox="0 0 220 150" aria-hidden="true"><g stroke="#1a1030" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
  <path d="M22 118V143M198 118V143" stroke-width="13"/>
  <path d="M9 126V42Q9 26 25 26Q41 26 41 42V126Z" fill="#a8622c"/>
  <path d="M30 104H194V130H30Z" fill="#8a4a1c"/>
  <path d="M30 92H194V114H30Z" fill="#fff8e8"/>
  <path d="M34 92Q26 70 44 70L92 67Q108 68 103 92Z" fill="#fff"/>
  <path d="M190 100Q210 92 205 74Q200 58 212 46" fill="none" stroke-width="13"/>
  <path d="M190 100Q210 92 205 74Q200 58 212 46" fill="none" stroke="#ff9db5" stroke-width="5"/>
  <g class="rat">
    <path d="M52 74Q48 40 78 36Q100 35 116 52Q130 62 138 66Q143 72 136 77Q122 88 100 90L64 90Q54 88 52 74Z" fill="#9a93a8"/>
    <path d="M104 78Q122 82 137 75Q134 82 118 88L96 90Q92 82 104 78Z" fill="#d6d0de" stroke="none"/>
    <circle cx="137" cy="69" r="6" fill="#ff7a9c"/>
    <path d="M96 62Q103 69 111 63" fill="none"/>
    <path d="M116 77Q121 81 127 77" fill="none" stroke-width="4"/>
    <path d="M118 71L142 88M122 68L149 80" fill="none" stroke-width="2.5"/>
    <path d="M52 56Q46 22 74 14Q30 0 18 34Q17 44 24 47Q32 28 44 36Q46 48 48 60Z" fill="#ff4f9a"/>
    <path d="M48 62Q58 34 90 34" fill="none" stroke-width="17"/><path d="M48 62Q58 34 90 34" fill="none" stroke="#fff" stroke-width="8"/>
    <circle cx="22" cy="48" r="9" fill="#fff"/>
    <circle cx="76" cy="52" r="15" fill="#9a93a8"/><circle cx="77" cy="53" r="7" fill="#ff9db5" stroke="none"/>
  </g>
  <g class="blanket">
    <path d="M88 120Q82 94 98 86Q134 66 168 76Q196 82 198 120Z" fill="var(--who)"/>
    <path d="M125 77Q120 98 124 118H142Q138 96 143 74ZM164 76Q168 96 166 118H182Q184 96 178 80Z" fill="var(--too)" stroke="none"/>
    <path d="M88 120Q82 94 98 86Q134 66 168 76Q196 82 198 120Z" fill="none"/>
    <path d="M88 120Q80 94 98 85Q108 80 113 84Q100 96 107 120Z" fill="#fff8e8"/>
    <ellipse cx="112" cy="88" rx="8" ry="6" fill="#ffb7c8" stroke-width="4"/>
  </g>
  <path d="M184 130V76Q184 64 195 64Q206 64 206 76V130Z" fill="#a8622c"/>
</g></svg>`;

/** The sign, which drops in after `wait` seconds. */
export function ratbed(last: Last, wait: number): HTMLElement {
  const sign = el('div', 'ratbed');
  const set = (k: string, v: string) => sign.style.setProperty(k, v);
  set('--wait', `${wait}s`);
  set('--who', `var(--p${last.seats[0]})`);
  set('--too', last.seats.length > 1 ? `var(--p${last.seats[1]})` : '#fff8e8');
  const art = el('div', 'nap');
  art.setAttribute('aria-hidden', 'true');
  art.innerHTML = `${BED}<i>z</i><i>z</i><i>Z</i>`;
  const who = `${listed(last.names)} came last`;
  const words = el('p', 'alarm');
  words.setAttribute('aria-hidden', 'true');
  words.append(line('Ratbed', 11, 0, 42), line('Alert', 11, 6, 42), el('span', 'who', who));
  sign.classList.toggle('mine', last.mine);
  sign.append(art, words, el('span', 'spoken', `Ratbed Alert: ${who}.`));
  return sign;
}
