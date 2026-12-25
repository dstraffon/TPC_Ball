import { look } from '../look';
import { RACERS, Racer } from '../racers';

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

const tyres = (y: number, w: number) => [5, 75 - w].map((x) => `<rect x="${x}" y="${y}" width="${w}" height="${108 - y}" rx="5" fill="#4a3d66"/>`).join('');
const glass = (d: string) => `<path d="${d}" fill="#8fe3ff"/>`;
/** The same cars from the front, up to the bumper. */
const CAR: Record<Racer['car'], (r: Racer) => string> = {
  racer: (r) => `<path d="M5 60H75V67H5Z" fill="${r.accent}"/>${tyres(84, 15)}<path d="M20 47H60L67 69H13Z" fill="${r.color}"/>${glass('M24 52H56L61 68H19Z')}
    <path d="M7 76Q7 67 17 67H63Q73 67 73 76V98H7Z" fill="${r.color}"/><path d="M36 67H44V98H36Z" fill="${r.accent}" stroke="none"/>`,
  van: (r) => `${tyres(86, 14)}<path d="M9 54Q9 46 17 46H63Q71 46 71 54V98H9Z" fill="${r.color}"/><path d="M11 85H69V96H11Z" fill="#fff3d6" stroke="none"/>${glass('M16 52H64V67H16Z')}`,
  bubble: (r) => `${tyres(86, 14)}${glass('M15 72C15 40 65 40 65 72Z')}<path d="M24 52C30 44 50 44 56 52Q40 56 24 52Z" fill="${r.color}"/>
    <path d="M6 82Q6 67 22 67H58Q74 67 74 82V98H6Z" fill="${r.color}"/><g fill="${r.accent}" stroke="none"><circle cx="40" cy="73" r="3.500"/><circle cx="12" cy="90" r="3"/><circle cx="68" cy="90" r="3"/></g>`,
  truck: (r) => `${tyres(74, 19)}<path d="M20 47H60L65 66H15Z" fill="${r.color}"/>${glass('M24 52H56L60 65H20Z')}
    <path d="M9 72Q9 65 16 65H64Q71 65 71 72V94H9Z" fill="${r.color}"/><path d="M11 89L18 85L25 89L32 85L40 89L48 85L55 89L62 85L69 89V93H11Z" fill="${r.accent}" stroke="none"/>`,
};
const eyes = (y: number) => `<g class="eyes"><circle cx="24" cy="${y}" r="8" fill="#fff" stroke-width="3"/><circle cx="56" cy="${y}" r="8" fill="#fff" stroke-width="3"/><circle cx="25.500" cy="${y}" r="3.800" fill="${INK}" stroke="none"/><circle cx="54.500" cy="${y}" r="3.800" fill="${INK}" stroke="none"/></g>`;

function car(r: Racer, mood: keyof typeof MOUTH) {
  return `<svg class="racer" viewBox="0 0 80 110" aria-hidden="true" stroke="${INK}" stroke-width="3.500" stroke-linejoin="round" stroke-linecap="round">
    ${CAR[r.car](r)}<rect x="9" y="95" width="62" height="7" rx="3.500" fill="#dfe6f5"/>
    ${HAT[r.hat]}${eyes(78)}<g transform="translate(12 24.500) scale(.7)">${MOUTH[mood]}</g></svg>`;
}

/** A ball or car with its hat on and a face, standing on y = 108 of an 80 by 110 box. */
export function racer(i: number, mood: keyof typeof MOUTH = 'calm') {
  const r = RACERS[i];
  if (look() === 'car') return car(r, mood);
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
