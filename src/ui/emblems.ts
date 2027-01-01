import { EnvironmentId, Theme } from '../render/theme';
import { MiniId } from '../sim/mini';
import { INK, eyes, lines, plain, shine, smile, spiky, svg } from './icons';

/*
 * The pictures on the course wheel and the mini game slot machine, in the same
 * style as the upgrades: flat colours, an ink outline and googly eyes, on a 64
 * by 64 grid.
 */

/** The colourings of candyland look so different that each has a picture of its own. */
const CANDY = ['Bubblegum Bay', 'Tangerine Heights', 'Grape Soda Falls', 'Limeade Loop', 'TPC Clouds'] as const;
/** [slice colour, drawing] */
const PLACES: Record<Exclude<EnvironmentId, 'candy'> | 'kitchen' | (typeof CANDY)[number], [color: string, art: string]> = {
  'Bubblegum Bay': ['#ff8fcb', `
    <path d="M22 45H42L47 62H17Z" fill="#ff3b4f"/><path d="M27 52H37V62H27Z" fill="${INK}"/>
    <circle cx="32" cy="25" r="22" fill="#e6f8ff"/>
    <g stroke-width="2"><circle cx="20" cy="37" r="5.500" fill="#ffd23f"/><circle cx="32" cy="40.500" r="5.500" fill="#2bb8ff"/><circle cx="44" cy="37" r="5.500" fill="#ff4f9a"/><circle cx="26" cy="31.500" r="5" fill="#5ee0b0"/><circle cx="38" cy="31.500" r="5" fill="#ff8a3d"/></g>
    <circle cx="32" cy="25" r="22" fill="none"/><path d="M22 5C23 -1 41 -1 42 5Z" fill="#ff3b4f"/>
    ${eyes(32, 16, 5, 13)}${smile(32, 23, 8, 2)}`],
  'Tangerine Heights': ['#ffb03d', `
    <circle cx="32" cy="36" r="25" fill="#ff8a1f"/>
    <path d="M32 12V5" fill="none" stroke-width="5"/><path d="M33 10C38 -1 52 0 57 6C51 15 40 16 33 10Z" fill="#3fbf4a"/>
    ${lines('M14 30C15 26 17 23 20 21', '#ffd08a', 4)}${plain('M18 47H20.500V49.500H18ZM25 53H27.500V55.500H25ZM43 50H45.500V52.500H43ZM50 42H52.500V44.500H50Z', '#d9660a')}
    ${eyes(32, 33, 6, 16)}${smile(32, 43, 10, 3)}`],
  'Grape Soda Falls': ['#c79bff', `
    <path d="M37 13L43 1L51 3" fill="none" stroke-width="7"/><path d="M37 13L43 1L51 3" fill="none" stroke="#ff4f9a" stroke-width="2.500"/>
    <path d="M12 15H52L47 62H17Z" fill="#8a3ff0"/><path d="M12 15H52L51 24C46 28 42 21 37 25S28 28 24 24S16 27 13 24Z" fill="#fff"/>
    <rect x="8" y="10" width="48" height="8" rx="4" fill="#ffe14d"/>
    ${eyes(32, 36, 5.5, 15)}${smile(32, 45, 9, 3)}
    <circle cx="22" cy="54" r="2.500" fill="#e3ccff" stroke="none"/><circle cx="42" cy="55" r="2" fill="#e3ccff" stroke="none"/><circle cx="44" cy="48" r="1.500" fill="#e3ccff" stroke="none"/>`],
  'Limeade Loop': ['#7fe04a', `
    <circle cx="32" cy="32" r="28" fill="#2fa83a"/><circle cx="32" cy="32" r="22" fill="#f3ffd0" stroke="none"/>
    ${[0, 60, 120, 180, 240, 300].map((a) => `<path d="M32 28L25 15.500Q32 11.500 39 15.500Z" fill="#a4e635" stroke="#a4e635" stroke-width="2" transform="rotate(${a} 32 32)"/>`).join('')}
    ${eyes(32, 29, 6, 16)}<path d="M24 38H40C39 49 25 49 24 38Z" fill="${INK}" stroke-width="2"/><path d="M28.500 44Q32 41 35.500 44Q32 47 28.500 44Z" fill="#ff7aa8" stroke="none"/>`],
  'TPC Clouds': ['#f05cf0', `
    <path d="M15 53C2 53 -1 37 10 33C8 19 22 13 29 20C34 8 53 11 51 27C64 28 65 50 50 53Z" fill="#fff"/>
    ${lines('M16 47C11 47 8 44 8 40', '#d9d4e6', 3.5)}
    ${eyes(32, 33, 6, 16)}${smile(32, 42, 10, 3)}
    <ellipse cx="17" cy="42" rx="4" ry="2.500" fill="#f782f7" stroke="none"/><ellipse cx="47" cy="42" rx="4" ry="2.500" fill="#f782f7" stroke="none"/>`],
  jungle: ['#37b84f', `
    <circle cx="10" cy="31" r="8" fill="#e8b27a"/><circle cx="54" cy="31" r="8" fill="#e8b27a"/>
    <path d="M32 8L27 2M32 8L36 1" fill="none"/>
    <circle cx="32" cy="32" r="24" fill="#8a4a1c"/>
    <path d="M32 22C38 13 52 19 48 30C52 36 50 51 32 52C14 51 12 36 16 30C12 19 26 13 32 22Z" fill="#f4c98f" stroke-width="2.500"/>
    ${eyes(32, 27, 5, 14)}<path d="M23 39C27 47 37 47 41 39Z" fill="${INK}" stroke-width="2"/>`],
  desert: ['#ffb84d', `
    <path d="M24 42H12C7 42 6 38 6 34V26C6 19 15 19 15 26V32H24M40 36H52C57 36 58 32 58 28V20C58 13 49 13 49 20V26H40" fill="#2fae4a"/>
    <path d="M22 62V18C22 0 42 0 42 18V62Z" fill="#2fae4a"/>
    ${plain('M23.500 34H25V41H23.500ZM39 28H40.500V35H39Z', '#2fae4a')}
    ${lines('M27 48V54M36 46V52M11 28V32M53 21V25', '#a4f07a', 2.5)}
    <circle cx="38" cy="5" r="5" fill="#ff4f9a" stroke-width="2.500"/>${eyes(32, 20, 4.5, 11)}${smile(32, 29, 8, 3)}`],
  city: ['#6d4be8', `
    <path d="M4 62V28H22V62ZM42 62V20H60V62Z" fill="#2b2f6b"/>
    ${lines('M10 36V40M16 36V40M10 48V52M49 28V32M55 28V32M55 42V46', '#ffe14d', 3)}
    <path d="M32 12V2" fill="none"/><path d="M17 62V22L24 12H40L47 22V62Z" fill="#ff5fa8"/>
    ${eyes(32, 27, 5, 13)}${smile(32, 36, 9, 3)}<path d="M27 62V50H37V62Z" fill="#ffe14d"/>`],
  atlantis: ['#1fc3d6', `
    <path d="M44 32L61 16C58 27 58 37 61 48Z" fill="#ffd21f"/>
    <path d="M22 16C26 4 38 6 40 18Z" fill="#ffd21f"/>
    <path d="M3 32C10 12 36 8 50 32C36 56 10 52 3 32Z" fill="#ff7a1a"/>
    ${plain('M29 15C36 17 42 22 46 28C44 38 38 45 30 48.500C36 38 36 26 29 15Z', '#fff')}
    <path d="M3 32C10 12 36 8 50 32C36 56 10 52 3 32Z" fill="none"/>
    ${eyes(17, 27, 5, 11, [-1, 0.5])}<path d="M8 38Q14 42 19 37" fill="none"/>
    <circle cx="6" cy="10" r="4" fill="#fff" stroke-width="2"/>`],
  frost: ['#a9dcff', `
    <path d="M14 34C4 40 4 48 8 52M50 34C60 40 60 48 56 52" fill="none" stroke-width="7"/>
    <path d="M22 60H12M42 60H52" fill="none" stroke-width="8"/><path d="M22 60H13M42 60H51" fill="none" stroke="#ff9a1f" stroke-width="3.500"/>
    <path d="M32 3C48 3 52 18 52 36C52 54 44 60 32 60S12 54 12 36C12 18 16 3 32 3Z" fill="#2c3f9c"/>
    <path d="M32 17C38 9 47 15 45 26C49 44 44 57 32 57S15 44 19 26C17 15 26 9 32 17Z" fill="#fff" stroke="none"/>
    ${eyes(32, 22, 4.5, 12)}<path d="M26 29H38L32 37Z" fill="#ff9a1f" stroke-width="2.500"/>`],
  volcano: ['#ff5a36', `
    <path d="M22 12C16 10 18 2 25 4C28 -2 38 -1 39 4C47 2 49 11 42 13" fill="#fff"/>
    <path d="M22 18H42L61 60H3Z" fill="#6a3f58"/>
    <path d="M22 18H42L49 33C45 40 43 30 39 30S36 42 32 42S29 30 25 30S19 39 15 33Z" fill="#ffc21f"/>
    ${eyes(32, 45, 5, 14, [0, -1])}<path d="M25 53H39C38 59 26 59 25 53Z" fill="${INK}" stroke-width="2"/>`],
  suburb: ['#8fd94f', `
    <path d="M44 14V5H52V22" fill="#d8344f"/>
    <path d="M10 30V60H54V30L32 12Z" fill="#fff3cf"/><path d="M32 4L62 31L56 37L32 16L8 37L2 31Z" fill="#ff4b3c"/>
    ${eyes(32, 34, 5.5, 18)}<path d="M26 60V48C26 42 38 42 38 48V60Z" fill="#1a7bff"/><circle cx="35" cy="52" r="1.500" fill="#ffe14d" stroke="none"/>`],
  house: ['#ff9f3d', `
    <path d="M32 40V58" fill="none" stroke-width="8"/><path d="M32 40V56" fill="none" stroke="#c98a4a" stroke-width="3.500"/>
    <path d="M17 62C17 54 47 54 47 62Z" fill="#8a4a1c"/>
    ${lines('M9 44L4 49M55 44L60 49M48 45V52', '#fff6a8')}
    <path d="M21 4H43L57 40H7Z" fill="#ffe14d"/>${eyes(32, 21, 5, 13)}${smile(32, 30, 9, 3)}`],
  kitchen: ['#3fc9b4', `
    <path d="M44 44L60 60" fill="none" stroke-width="11"/><path d="M46 46L59 59" fill="none" stroke="#ff4b3c" stroke-width="5"/>
    <circle cx="27" cy="27" r="25" fill="#3a3f66"/>
    <path d="M13 21C16 10 28 14 33 10C41 9 44 18 42 24C49 31 39 41 32 39C26 47 13 43 14 35C6 32 8 23 13 21Z" fill="#fff" stroke-width="2.500"/>
    <circle cx="27" cy="26" r="10" fill="#ffc21f" stroke-width="2.500"/>${eyes(27, 24, 3.4, 8)}${smile(27, 29.500, 6, 2)}`],
  haunted: ['#9a78e8', `
    <path d="M10 60V28C10 -4 54 -4 54 28V60L46.500 53L39 60L32 53L25 60L17.500 53Z" fill="#fff"/>
    <path d="M10 38C2 38 2 30 5 28M54 38C62 38 62 30 59 28" fill="none"/>
    ${eyes(32, 24, 6, 16)}<ellipse cx="32" cy="39" rx="6" ry="7.500" fill="${INK}"/><path d="M29 43Q32 39 35 43Z" fill="#ff5a8a" stroke="none"/>
    ${plain('M15 33H21V36H15ZM43 33H49V36H43Z', '#ffb3d9')}`],
  moon: ['#c9ceff', `
    ${plain('M18 44H46L56 64H8Z', '#ffe14d')}
    <path d="M14 30C14 0 50 0 50 30Z" fill="#a8f0ff"/>
    <path d="M22 32C20 12 44 12 42 32Z" fill="#5fdc4a" stroke-width="2.500"/>${eyes(32, 23, 4.5, 11)}
    <path d="M2 36C2 26 62 26 62 36C62 48 2 48 2 36Z" fill="#ff5fd0"/>
    <circle cx="14" cy="37" r="3" fill="#ffe14d" stroke-width="2"/><circle cx="32" cy="39" r="3" fill="#ffe14d" stroke-width="2"/><circle cx="50" cy="37" r="3" fill="#ffe14d" stroke-width="2"/>`],
  funfair: ['#ffdf3d', `
    <path d="M32 14V1" fill="none"/><path d="M33 1L46 5L33 9Z" fill="#1a7bff" stroke-width="2.500"/>
    <path d="M8 34H56V61H8Z" fill="#fff"/>${plain('M9.500 34H18V59.500H9.500ZM46 34H54.500V59.500H46Z', '#ff3b4f')}
    <path d="M32 11C36 21 48 26 61 30L58 37H6L3 30C16 26 28 21 32 11Z" fill="#fff"/>
    ${plain('M32 13C34 22 40 28 42 35.500H22C24 28 30 22 32 13ZM5 30.500C10 29 14 27.500 18 25.500L14 35.500H7ZM59 30.500C54 29 50 27.500 46 25.500L50 35.500H57Z', '#ff3b4f')}
    <path d="M32 11C36 21 48 26 61 30L58 37H6L3 30C16 26 28 21 32 11Z" fill="none"/>
    <path d="M24 61C24 47 28 42 32 40C36 42 40 47 40 61Z" fill="${INK}"/>${eyes(32, 52, 3.6, 8)}`],
};
const placeKey = (t: Theme) => (t.env === 'candy' ? CANDY.find((n) => n === t.name) ?? CANDY[0] : t.name.startsWith('Kitchen') ? 'kitchen' : t.env);
export const placeColor = (t: Theme) => PLACES[placeKey(t)][0];
export const placeArt = (t: Theme) => PLACES[placeKey(t)][1];

/** The same picture on a tile, over the sky and the road of that place. */
export const placeIcon = (t: Theme) => {
  const sky = `sky-${t.name.replace(/\W/g, '')}`;
  return svg('icon', `<linearGradient id="${sky}" x2="0" y2="1"><stop stop-color="${t.skyTop}"/><stop offset=".75" stop-color="${t.skyLow}"/></linearGradient>
    <clipPath id="${sky}-c"><rect width="64" height="64" rx="15"/></clipPath><g clip-path="url(#${sky}-c)" stroke="none"><rect width="64" height="64" fill="url(#${sky})"/><path d="M0 50H64V64H0Z" fill="${t.road[0]}"/><path d="M0 48H64V51H0Z" fill="${t.edge}"/></g>
    <g transform="translate(8.300 6) scale(.74)">${placeArt(t)}</g>`);
};

/** [background, drawing] */
const GAMES: Record<MiniId, [tint: string, art: string]> = {
  panic: ['#ffffff', `
    <rect x="4" y="4" width="27" height="27" rx="6" fill="#ee3127"/><rect x="33" y="4" width="27" height="27" rx="6" fill="#1f6fff"/>
    <rect x="4" y="33" width="27" height="27" rx="6" fill="#18a957"/><rect x="35" y="37" width="27" height="27" rx="6" fill="#ffd21f" transform="rotate(12 48 50)"/>
    ${eyes(17.5, 15, 4, 10)}${smile(17.5, 22, 7, 2.5)}${eyes(48, 48, 4, 10, [0, -1])}<circle cx="48" cy="57" r="2.500" fill="${INK}" stroke="none"/>`],
  potato: ['#ff8a3d', `
    <path d="M40 12C42 4 50 8 53 2" fill="none"/><path d="${spiky(54, 7, 7, 9, 4)}" fill="#ffe14d" stroke-width="2.500"/>
    <path d="M12 26C18 10 38 6 50 16C62 28 58 48 46 56C32 66 10 58 7 44C5 37 9 33 12 26Z" fill="#c98a4a"/>
    ${plain('M17 24H21V27H17ZM47 46H51V49H47ZM16 47H19V50H16Z', '#8a5626')}
    ${eyes(31, 29, 6, 16, [0, -1])}<path d="M23 44L27 41L31 45L35 41L39 44" fill="none"/>${lines('M12 40C10 43 10 45 12 46', '#7fe0ff')}`],
  skip: ['#6fd0ff', `
    ${lines('M14 8V16M50 8V16M32 40V45', '#fff')}
    <circle cx="32" cy="20" r="17" fill="#ff3b2f"/>${eyes(32, 17, 5, 13, [0, 1.5])}<path d="M26 26H38C37 32 27 32 26 26Z" fill="${INK}" stroke-width="2"/>
    <rect x="2" y="48" width="60" height="12" rx="6" fill="#fff"/>${plain('M12 49.500H20L15 58.500H7ZM30 49.500H38L33 58.500H25ZM48 49.500H56L51 58.500H43Z', '#7b2ff2')}
    <rect x="2" y="48" width="60" height="12" rx="6" fill="none"/>`],
  paint: ['#ffe14d', `
    <path d="M10 22C10 -6 54 -6 54 22" fill="none"/>
    <path d="M8 22H56L51 60H13Z" fill="#cfd6ee"/>
    <ellipse cx="32" cy="22" rx="24" ry="8" fill="#ff3b8d"/>
    <path d="M8 22C14 32 14 44 19 44S22 32 27 31S33 52 38 52S41 32 46 30S54 28 56 22C50 32 14 32 8 22Z" fill="#ff3b8d"/>
    ${eyes(33, 22, 4.5, 12, [0, 0])}`],
  candy: ['#b98aff', `
    <path d="M18 32L3 20L6 32L3 46ZM46 32L61 20L58 32L61 46Z" fill="#ff8ac6"/>
    <circle cx="32" cy="32" r="18" fill="#ff4f9a"/>
    ${plain('M20 19.500A18 18 0 0 1 28 15.500C24 26 24 38 28 48.500A18 18 0 0 1 20 44.500C16 36 16 28 20 19.500ZM44 19.500A18 18 0 0 0 38 15.500C42 26 42 38 38 48.500A18 18 0 0 0 44 44.500C48 36 48 28 44 19.500Z', '#fff')}
    <circle cx="32" cy="32" r="18" fill="none"/>${eyes(32, 29, 5, 13)}${smile(32, 38, 9, 3)}`],
  eggs: ['#8fd94f', `
    <path d="M32 3C46 3 54 24 54 36C54 50 44 58 32 58S10 50 10 36C10 24 18 3 32 3Z" fill="#fff3d9"/>
    ${plain('M19 16A4 4 0 1 0 27 16A4 4 0 1 0 19 16ZM41 20A3 3 0 1 0 47 20A3 3 0 1 0 41 20Z', '#3fb8ff')}
    ${eyes(32, 30, 5.5, 14)}${smile(32, 39, 8, 2.5)}
    <path d="M3 44C12 52 52 52 61 44C60 58 50 63 32 63S4 58 3 44Z" fill="#b87a3a"/>${lines('M12 53L22 58M26 54L36 60M42 53L34 58M53 51L46 59', '#7a4a1c', 2.5)}`],
  ice: ['#3f7bff', `
    <path d="M6 18L32 6L58 18V46L32 60L6 46Z" fill="#bdf0ff"/><path d="M6 18L32 30L58 18L32 6Z" fill="#fff"/><path d="M32 30V60" fill="none"/>
    <path d="M38 9L33 16L41 19L36 28" fill="none" stroke-width="2.500"/>
    <circle cx="19" cy="37" r="5.500" fill="#fff" stroke-width="2"/><circle cx="45" cy="37" r="5.500" fill="#fff" stroke-width="2"/>
    <circle cx="20" cy="38" r="2.800" fill="${INK}" stroke="none"/><circle cx="44" cy="38" r="2.800" fill="${INK}" stroke="none"/>${lines('M10 24V34', '#fff', 3)}`],
  cannons: ['#ff6a5a', `
    <circle cx="54" cy="10" r="8" fill="#3a3f66"/>${lines('M40 4L45 8M60 24L56 20', '#ffe14d')}
    <path d="M8 40C4 30 12 24 18 24L40 12L52 32L30 46C22 52 12 50 8 40Z" fill="#4b55a0"/>
    <path d="M37 9L43 6L57 30L51 34Z" fill="#ffc21f"/>
    ${eyes(26, 29, 5, 13, [1.2, -1])}
    <circle cx="24" cy="51" r="11" fill="#c98a4a"/><circle cx="24" cy="51" r="3" fill="${INK}"/><path d="M24 41V61M14 51H34" fill="none" stroke-width="2"/>`],
  snow: ['#5fb8ff', `
    <path d="M12 42L2 32M52 42L62 32" fill="none"/>
    <circle cx="32" cy="46" r="17" fill="#fff"/><circle cx="32" cy="24" r="14" fill="#fff"/>
    <path d="M18 13H46M23 13V1H41V13Z" fill="#7b2ff2"/><path d="M17 13H47" fill="none" stroke-width="5"/>
    <path d="M20 34C27 39 37 39 44 34L45 40C37 45 27 45 19 40Z" fill="#ff3b2f"/>
    ${eyes(32, 21, 4, 11)}<path d="M31 26L45 29L31 31Z" fill="#ff9a1f" stroke-width="2"/><circle cx="32" cy="51" r="2" fill="${INK}" stroke="none"/><circle cx="32" cy="57" r="2" fill="${INK}" stroke="none"/>`],
  crown: ['#7b4cf0', `
    <path d="M7 54L3 18L19 32L32 8L45 32L61 18L57 54Z" fill="#ffd21f"/>
    <path d="M7 54L6 46H58L57 54C48 59 16 59 7 54Z" fill="#ff9f1c"/>
    <circle cx="4" cy="16" r="4.500" fill="#ff3b2f" stroke-width="2.500"/><circle cx="32" cy="7" r="5" fill="#1fc4ff" stroke-width="2.500"/><circle cx="60" cy="16" r="4.500" fill="#ff3b2f" stroke-width="2.500"/>
    ${eyes(32, 33, 5, 14)}${smile(32, 40, 8, 2.5)}`],
  beach: ['#ffd98a', `
    <circle cx="32" cy="32" r="27" fill="#fff"/>
    ${plain('M32 14C26 10 20 8 15 11A27 27 0 0 0 5.500 26C14 20 24 16 32 14Z', '#ff3b2f')}${plain('M32 14C38 24 40 42 36 58.500A27 27 0 0 0 53 48C52 34 44 20 32 14Z', '#1a7bff')}${plain('M32 14C22 22 13 34 11 48.500A27 27 0 0 1 5.500 27C14 20 24 16 32 14Z', '#ffd21f')}
    <circle cx="32" cy="32" r="27" fill="none"/><circle cx="32" cy="13" r="4" fill="#fff" stroke-width="2.500"/>
    ${eyes(29, 32, 6, 16)}${smile(29, 43, 10, 3)}`],
  balloon: ['#7fe3c4', `
    <path d="M32 50C24 56 40 58 32 64" fill="none"/>
    <path d="M32 2C48 2 54 14 54 24C54 36 42 46 36 48L39 53H25L28 48C22 46 10 36 10 24C10 14 16 2 32 2Z" fill="#ff3b2f"/>
    ${eyes(32, 22, 6, 16)}<path d="M20 36C24 30 28 34 32 34S40 30 44 36" fill="none"/>${shine('M16 21C17 15 19 12 23 9', 4)}`],
  battle: ['#b4f04a', `
    <path d="M4 48L12 62H52L60 48Z" fill="#7b2ff2"/><ellipse cx="32" cy="48" rx="28" ry="8" fill="#ffd21f"/>
    <path d="M54 26L64 18M57 34L67 34" fill="none"/>
    <path d="M10 26C6 6 38 -2 46 12C52 14 53 26 46 30C46 36 42 38 38 38H18C13 38 11 32 10 26Z" fill="#ff3b2f"/>
    <path d="M17 38H39V47H17Z" fill="#fff"/><path d="M46 14C38 13 34 19 38 24" fill="none"/>${eyes(24, 21, 5, 13, [1.2, 0])}`],
  mash: ['#ff5a4a', `
    <path d="M22 44L10 56V42ZM42 44L54 56V42Z" fill="#1a7bff"/><path d="M26 50C24 58 30 58 32 63C34 58 40 58 38 50Z" fill="#ffd21f"/>
    <path d="M32 2C44 10 46 24 44 48H20C18 24 20 10 32 2Z" fill="#fff"/><path d="M32 2C38 6 41 11 43 17H21C23 11 26 6 32 2Z" fill="#1a7bff"/>
    ${eyes(32, 28, 5.5, 14, [0, -1])}${smile(32, 37, 9, 3)}`],
  count: ['#8fdcff', `
    <circle cx="26" cy="20" r="15" fill="#ffd21f"/><path d="M4 44C4 32 20 34 30 34C44 34 50 32 58 24C62 46 50 60 30 60C14 60 4 56 4 44Z" fill="#ffd21f"/>
    <path d="M12 21C4 21 0 25 2 28C6 31 12 30 16 27Z" fill="#ff7a1f"/>${eyes(24, 16, 4.5, 11, [-1, 0])}<path d="M26 44C32 52 44 50 48 42" fill="none"/>`],
  quick: ['#ffd21f', `
    <path d="M32 50V63M22 63H42" fill="none"/><rect x="12" y="2" width="40" height="50" rx="14" fill="#3a3f66"/>
    <circle cx="32" cy="27" r="16" fill="#25d653"/>${eyes(32, 23, 5, 13)}<path d="M25 32H39C38 39 26 39 25 32Z" fill="${INK}" stroke-width="2"/>
    ${lines('M4 14L8 17M4 40L8 37M60 14L56 17M60 40L56 37', '#fff')}`],
  copycat: ['#c49bff', `
    <path d="M8 28L10 5L26 14H38L54 5L56 28C60 48 48 59 32 59S4 48 8 28Z" fill="#ff9a3d"/>
    ${eyes(32, 28, 6, 18)}<path d="M29 37H35L32 41Z" fill="#ff4f9a" stroke-width="2"/><path d="M24 43C26 48 32 47 32 41C32 47 38 48 40 43" fill="none"/>
    ${lines('M2 36L12 38M2 46L12 44M62 36L52 38M62 46L52 44', INK, 2)}`],
  owl: ['#35408f', `
    <path d="M10 6L22 14H42L54 6C58 26 58 62 32 62S6 26 10 6Z" fill="#9a6bea"/><path d="M20 46C20 38 44 38 44 46C44 58 20 58 20 46Z" fill="#e6d6ff" stroke-width="2.500"/>
    <circle cx="21" cy="27" r="10" fill="#fff"/><circle cx="43" cy="27" r="10" fill="#fff"/><circle cx="43" cy="28" r="5" fill="${INK}" stroke="none"/>
    <path d="M11 27A10 10 0 0 0 31 27Z" fill="#6b43b8"/><path d="M11 27A10 10 0 0 1 31 27Z" fill="#6b43b8"/><path d="M28 34H36L32 41Z" fill="#ffb300" stroke-width="2.500"/>`],
  soccer: ['#4fc05c', `
    <circle cx="32" cy="32" r="27" fill="#fff"/>
    ${plain('M22 6L32 12L42 6A27 27 0 0 0 22 6ZM5.500 27L13 33L10 45A27 27 0 0 1 5.500 27ZM58.500 27L51 33L54 45A27 27 0 0 0 58.500 27ZM24 57.500L28 50H36L40 57.500A27 27 0 0 1 24 57.500Z', INK)}
    <circle cx="32" cy="32" r="27" fill="none"/>${eyes(32, 27, 6, 16)}${smile(32, 37, 11, 4)}`],
  flags: ['#6a7bff', `
    <path d="M16 62V4" fill="none" stroke-width="8"/><path d="M16 61V5" fill="none" stroke="#fff" stroke-width="3.500"/>
    <path d="M18 6C30 0 38 14 58 6C54 16 56 28 60 36C42 44 32 30 18 38Z" fill="#ff7a1f"/>
    ${eyes(37, 18, 5, 13)}${smile(37, 26, 9, 3)}`],
  tug: ['#ffb44d', `
    ${lines('M1 40H63', INK, 13)}${lines('M1 40H63', '#e8c88a', 7)}${lines('M6 43L11 37M15 43L20 37M46 43L51 37M55 43L60 37', '#9a6426', 2.5)}
    <path d="M22 30H42V50L32 61L22 50Z" fill="#ff3b2f"/>${eyes(32, 38, 4, 10)}<path d="M27 47L30 45L32 47L34 45L37 47" fill="none" stroke-width="2.500"/>
    ${lines('M10 24L4 18M54 24L60 18M32 22V12', '#fff')}`],
  golf: ['#4fc05c', `
    <ellipse cx="42" cy="54" rx="20" ry="7" fill="#2a2140"/><path d="M42 54V6" fill="none" stroke-width="7"/><path d="M42 54V7" fill="none" stroke="#fff" stroke-width="3"/>
    <path d="M44 6L63 14L44 23Z" fill="#ff3b2f"/>
    <circle cx="19" cy="38" r="17" fill="#fff"/>${eyes(19, 35, 5, 12)}${smile(19, 43, 8, 3)}
    ${plain('M8 27A1.500 1.500 0 1 0 8 30A1.500 1.500 0 1 0 8 27ZM16 24A1.500 1.500 0 1 0 16 27A1.500 1.500 0 1 0 16 24ZM25 25A1.500 1.500 0 1 0 25 28A1.500 1.500 0 1 0 25 25Z', '#c3cbe0')}`],
  trivia: ['#c3282f', `
    <path d="M10 22C10 -4 56 -4 56 21C56 36 41 35 41 45H25C25 28 39 30 39 21C39 13 27 13 27 22Z" fill="#ffd21f"/>
    <circle cx="33" cy="55" r="7.500" fill="#ffd21f"/>${eyes(34, 9, 4, 11)}
    ${lines('M4 34L10 32M5 46L12 43M62 36L56 34M60 48L53 45', '#fff')}`],
};
/** A mini game's picture on its own coloured tile. */
export const gameIcon = (id: MiniId) =>
  svg('icon', `<rect width="64" height="64" rx="12" fill="${GAMES[id][0]}" stroke="none"/><g transform="translate(7 7) scale(.78)">${GAMES[id][1]}</g>`);
