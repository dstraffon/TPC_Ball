import { RACERS } from '../racers';

const INK = '#1a1030';
const PATTERN: Record<string, string> = {
  star: '<path d="M8 72H72V78H8Z"/><path d="M40 50L46 67L64 68L50 79L55 96L40 86L25 96L30 79L16 68L34 67Z"/>',
  stripes: '<path d="M12 40H22V110H12ZM35 40H45V110H35ZM58 40H68V110H58Z"/>',
  dots: '<circle cx="18" cy="60" r="6"/><circle cx="40" cy="50" r="6"/><circle cx="62" cy="60" r="6"/><circle cx="15" cy="83" r="6"/><circle cx="65" cy="83" r="6"/><circle cx="29" cy="98" r="6"/><circle cx="52" cy="98" r="6"/>',
  zigzag: '<path d="M4 84L16 74L28 84L40 74L52 84L64 74L76 84V94L64 84L52 94L40 84L28 94L16 84L4 94Z"/>',
};
/** The same hats the balls wear on the road. */
const HAT: Record<string, string> = {
  party: '<path d="M40 8L54 47Q40 53 26 47Z" fill="#ffe14d"/><path d="M34.500 24L46 26M31 35L49.500 38" fill="none" stroke="#2bb8ff" stroke-width="4"/><circle cx="40" cy="8" r="6" fill="#fff"/>',
  top: '<path d="M25 14H55L52 43H28Z" fill="#4a2a86"/><path d="M27.500 33H52.500L52 43H28Z" fill="#ff3b7f"/><rect x="17" y="41" width="46" height="7" rx="3.500" fill="#4a2a86"/>',
  propeller: '<path d="M22 48C22 24 58 24 58 48Q40 53 22 48Z" fill="#ff7ac8"/><path d="M40 30V20" fill="none"/><g class="blade"><rect x="14" y="13" width="52" height="8" rx="4" fill="#ffe14d"/></g>',
  crown: '<path d="M22 48L18 22L30 33L40 17L50 33L62 22L58 48Q40 53 22 48Z" fill="#ffd21f"/><circle cx="18" cy="21" r="4" fill="#ff3b7f"/><circle cx="40" cy="16" r="4" fill="#ff3b7f"/><circle cx="62" cy="21" r="4" fill="#ff3b7f"/>',
};
const MOUTH = {
  happy: `<path d="M31 83H49C48 95 32 95 31 83Z" fill="${INK}"/><path d="M35 89.500Q40 86 45 89.500Q40 93.500 35 89.500Z" fill="#ff7aa8" stroke="none"/>`,
  calm: '<path d="M33 85Q40 91 47 85" fill="none"/>',
};

/** A ball with its hat on and a face, standing on y = 108 of an 80 by 110 box. */
export function racer(i: number, mood: keyof typeof MOUTH = 'calm') {
  const r = RACERS[i];
  const clip = `racer-clip-${i}`;
  return `<svg class="racer" viewBox="0 0 80 110" aria-hidden="true" stroke="${INK}" stroke-width="3.500" stroke-linejoin="round" stroke-linecap="round">
    <clipPath id="${clip}"><circle cx="40" cy="76" r="31"/></clipPath>
    <circle cx="40" cy="76" r="31" fill="${r.color}"/>
    <g clip-path="url(#${clip})" stroke="none"><g fill="${r.accent}">${PATTERN[r.pattern]}</g><path d="M74 58A36 36 0 0114 98A40 40 0 0074 58Z" fill="${INK}" opacity=".2"/></g>
    <circle cx="40" cy="76" r="31" fill="none"/>
    ${HAT[r.hat]}
    <g class="eyes"><circle cx="30" cy="70" r="8.500" fill="#fff" stroke-width="3"/><circle cx="50" cy="70" r="8.500" fill="#fff" stroke-width="3"/><circle cx="31" cy="69" r="4" fill="${INK}" stroke="none"/><circle cx="49" cy="69" r="4" fill="${INK}" stroke="none"/></g>
    ${MOUTH[mood]}</svg>`;
}
