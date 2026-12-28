import { UpgradeId } from '../sim/upgrades';
import { WeaponId } from '../sim/weapons';

/*
 * Every upgrade is a little character, drawn on a 64 by 64 grid in flat colours
 * with an ink outline. The same drawing is used from 16 px up to the draft page,
 * so shapes are few and large.
 */
export const INK = '#1a1030';
const f = (n: number) => +n.toFixed(1);

/** Two googly eyes centred on x, y. `look` shifts the pupils. */
export const eyes = (x: number, y: number, r = 4, gap = 11, look: [number, number] = [0.8, 0.5]) =>
  [x - gap / 2, x + gap / 2]
    .map((cx) => `<circle cx="${cx}" cy="${y}" r="${r}" fill="#fff" stroke-width="2"/><circle cx="${f(cx + look[0])}" cy="${f(y + look[1])}" r="${f(r * 0.5)}" fill="${INK}" stroke="none"/>`)
    .join('');
export const smile = (x: number, y: number, w = 8, h = 4) => `<path d="M${x - w / 2} ${y}Q${x} ${y + h * 2} ${x + w / 2} ${y}" fill="none" stroke-width="2.5"/>`;
/** A white glint. */
export const shine = (d: string, w = 3.5) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" opacity=".75"/>`;
/** Lines with no outline, for wind, sparks and shock waves. */
export const lines = (d: string, color: string, w = 4) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"/>`;
export const plain = (d: string, color: string) => `<path d="${d}" fill="${color}" stroke="none"/>`;
/** `n` points around x, y, alternating between two radii. */
export const spiky = (x: number, y: number, n: number, out: number, inn: number) =>
  `M${Array.from({ length: n * 2 }, (_, k) => {
    const a = (k * Math.PI) / n - Math.PI / 2;
    const r = k % 2 ? inn : out;
    return `${f(x + Math.cos(a) * r)} ${f(y + Math.sin(a) * r)}`;
  }).join('L')}Z`;

/** [background, drawing] */
const ART: Record<UpgradeId | WeaponId, [tint: string, art: string]> = {
  // A ball with a rocket booster strapped on.
  boost: ['#ffd21f', `
    ${lines('M2 12H12M4 22H10', '#fff')}
    <path d="M17 40C12 37 9 38 2 34C5 39 4 42 0 46C5 47 5 51 2 57C9 55 12 56 17 54Z" fill="#ff7a00"/>
    <path d="M17 43C13 42 11 43 8 42C9 45 8 47 7 48C9 49 9 50 9 52C12 51 14 52 17 51Z" fill="#fff3a0" stroke="none"/>
    <circle cx="40" cy="25" r="20" fill="#1a7bff"/>
    ${eyes(44, 18, 5.5, 13, [1.5, 0])}<path d="M37 27H53C52 37 38 37 37 27Z" fill="${INK}" stroke-width="2"/>
    ${shine('M25 25C25 18 28 13 33 11')}
    <path d="M20 39H47C55 39 60 44 62 47C60 50 55 56 47 56H20Z" fill="#fff"/>
    <path d="M47 39C55 39 60 44 62 47C60 50 55 56 47 56ZM29 39H37V56H29Z" fill="#ff2f3a"/>
    <path d="M14 37H21V58H14Z" fill="#8b93b8"/>`],
  // A frog on a very big spring.
  superjump: ['#ff8fd8', `
    <path d="M18 62L46 58L18 53L46 48L20 43" fill="none" stroke-width="9.500"/>
    <path d="M18 62L46 58L18 53L46 48L20 43" fill="none" stroke="#fff" stroke-width="4"/>
    <path d="M14 33C4 36 6 45 14 44M50 33C60 36 58 45 50 44" fill="none" stroke-width="9"/>
    <path d="M14 33C4 36 6 45 14 44M50 33C60 36 58 45 50 44" fill="none" stroke="#2fae3e" stroke-width="4"/>
    <circle cx="20" cy="10" r="9" fill="#4fd64a"/><circle cx="44" cy="10" r="9" fill="#4fd64a"/>
    <path d="M32 8C48 8 54 17 54 26C54 37 45 42 32 42S10 37 10 26C10 17 16 8 32 8Z" fill="#4fd64a"/>
    <path d="M32 40.500C25 40.500 20 39 18 37C24 33 40 33 46 37C44 39 39 40.500 32 40.500Z" fill="#d9ff9e" stroke="none"/>
    <circle cx="20" cy="10" r="5" fill="#fff" stroke-width="2"/><circle cx="44" cy="10" r="5" fill="#fff" stroke-width="2"/>
    <circle cx="20.500" cy="8" r="2.500" fill="${INK}" stroke="none"/><circle cx="43.500" cy="8" r="2.500" fill="${INK}" stroke="none"/>
    <path d="M19 23C25 31 39 31 45 23" fill="none"/>
    <circle cx="16" cy="26" r="2.500" fill="#ff7aa8" stroke="none"/><circle cx="48" cy="26" r="2.500" fill="#ff7aa8" stroke="none"/>`],
  // A rocket with a shark's grin.
  missile: ['#39c6ff', `
    <g transform="rotate(45 32 32)">
      <path d="M25 50C22 57 27 58 26 64C30 62 31 66 33 66C34 62 38 64 38 61C42 58 41 54 39 50Z" fill="#ffb300"/>
      <path d="M21 34L10 47L12 54L23 48ZM43 34L54 47L52 54L41 48Z" fill="#ff2f3a"/>
      <path d="M32 -2C42 6 46 17 46 29C46 39 43 46 40 51H24C21 46 18 39 18 29C18 17 22 6 32 -2Z" fill="#f4f1ff"/>
      <path d="M32 -2C37 2 40.500 7 43 13H21C23.500 7 27 2 32 -2Z" fill="#ff2f3a"/>
      <path d="M20 32H44C44 42 39 45 32 45S20 42 20 32Z" fill="${INK}" stroke-width="2"/>
      ${plain('M21 32L24.500 38L28 32L32 38L36 32L39.500 38L43 32Z', '#fff')}
      ${eyes(32, 23, 5, 13, [0, -1])}
      <path d="M20 16L30 20M44 16L34 20" fill="none" stroke-width="3.500"/>
    </g>`],
  // A cross-eyed magnet reeling in stars.
  pull: ['#6a35ff', `
    ${lines('M12 20C9 15 11 9 15 6M52 20C55 15 53 9 49 6', '#9ff4ff', 3.5)}
    <path d="${spiky(32, 14, 5, 9, 4)}" fill="#ffe14d" stroke-width="2.500"/>
    <path d="M9 24H23V38C23 50 41 50 41 38V24H55V38C55 68 9 68 9 38Z" fill="#ff2f5a"/>
    <path d="M9 24H23V32H9ZM41 24H55V32H41Z" fill="#f4f1ff"/>
    ${eyes(32, 48, 5, 13, [0, 0])}${shine('M14 39C14 45 16 49 19 52', 3)}`],
  // A speaker turned up far too loud.
  pulse: ['#ff5a2b', `
    ${lines('M10 18C3 26 3 40 10 48M54 18C61 26 61 40 54 48', '#ffe14d', 5)}
    <rect x="15" y="4" width="34" height="56" rx="8" fill="#7b2ff2"/>
    <path d="M20 5V59" fill="none" stroke="#a56bff" stroke-width="4"/>
    ${eyes(32, 16, 5.5, 14, [0, 0])}
    <circle cx="32" cy="41" r="14" fill="#ffc6f4"/><circle cx="32" cy="41" r="8" fill="${INK}"/>
    <path d="M27 43C29 49 35 49 37 43Z" fill="#ff5a8a" stroke="none"/>`],
  // You are getting very dizzy.
  reverse: ['#19d3b4', `
    <path d="M32 52V63" fill="none" stroke-width="10"/><path d="M32 54V62" fill="none" stroke="#ffe14d" stroke-width="4"/>
    <circle cx="32" cy="28" r="27" fill="#ffe14d"/>
    <path d="M32.4 28.0L32.8 28.2L33.0 28.7L33.0 29.3L32.6 29.9L32.0 30.4L31.1 30.7L30.1 30.6L29.0 30.2L28.1 29.3L27.5 28.0L27.3 26.5L27.7 24.9L28.6 23.4L30.1 22.2L32.0 21.5L34.1 21.4L36.3 22.1L38.3 23.4L39.8 25.5L40.6 28.0L40.5 30.8L39.6 33.5L37.8 35.9L35.2 37.7L32.0 38.6L28.6 38.5L25.3 37.2L22.4 35.0L20.4 31.8L19.3 28.0L19.6 24.0L21.1 20.1L23.8 16.8L27.6 14.4L32.0 13.3L36.7 13.6L41.1 15.5L44.9 18.6L47.5 23.0L48.7 28.0L48.3 33.3L46.2 38.3L42.6 42.5L37.7 45.5L32.0 46.8L26.1 46.2L20.5 43.9L15.8 39.8L12.6 34.3L11.2 28.0L11.8 21.4L14.5 15.3L19.0 10.2L25.1 6.6L32.0 5.1L39.2 5.9L45.9 8.8L51.5 13.8L55.3 20.4L56.9 28.0" fill="none" stroke="#ff4fd0" stroke-width="5"/>
    <circle cx="32" cy="28" r="27" fill="none"/>
    ${eyes(32, 23, 6.500, 17, [0, 0])}
    <path d="M22 38Q25.500 33 29 38T36 38T43 37" fill="none" stroke-width="3.500"/>`],
  // Snug in a soap bubble.
  shield: ['#ff9ad5', `
    <circle cx="32" cy="32" r="28" fill="#a8f0ff"/>
    <path d="M32 58.500A26.500 26.500 0 0058.500 32C53 47 44 53 25 57.500A26.500 26.500 0 0032 58.500Z" fill="#63d5ff" stroke="none"/>
    <circle cx="32" cy="34" r="18" fill="#ff3b2f"/>
    <path d="M21 33Q24.500 27 28 33M36 33Q39.500 27 43 33" fill="none"/>
    ${smile(32, 38, 12, 4)}
    ${shine('M12 27C14 19 19 14 26 11', 5)}<circle cx="50" cy="20" r="3" fill="#fff" stroke="none"/>`],
  // A ray gun with the shivers.
  freeze: ['#2456ff', `
    <path d="${spiky(55, 13, 6, 8.500, 3)}" fill="#fff" stroke-width="2"/>
    <path d="${spiky(57, 38, 6, 6, 2.200)}" fill="#fff" stroke-width="2"/>
    <path d="M14 38H30L27 60H11Z" fill="#48bdf0"/>
    <path d="M29 44H37C38 50 34 53 28 52" fill="none"/>
    <path d="M4 26C4 14 14 11 24 12L40 18V36L24 42C12 43 4 38 4 26Z" fill="#a8f0ff"/>
    <path d="M37 14H42V40H37ZM44 21H51V33H44Z" fill="#fff"/>
    <path d="M10 13L4 5L18 10" fill="#48bdf0"/>
    <path d="M37 40L39.500 47L42 40" fill="#e6fcff" stroke-width="2"/>
    ${eyes(21, 24, 5, 13)}<path d="M14 34L17 32L20 35L23 32L26 34" fill="none" stroke-width="2.500"/>`],
  // It is happy to see you.
  goo: ['#8d3bff', `
    <path d="M4 53C4 45 13 48 13 38C13 22 19 9 32 9S51 22 51 38C51 48 60 45 60 53S50 61 32 61S4 61 4 53Z" fill="#8ee61f"/>
    ${plain('M7 54C16 58 48 58 57 54C56 59 48 59.500 32 59.500S8 59.500 7 54Z', '#4fa80c')}
    <path d="M22 41C27 45 37 45 42 41C42 52 38 55 32 55S22 52 22 41Z" fill="#2c6b06" stroke-width="2.500"/>
    ${plain('M27 51C29 48.500 35 48.500 37 51C36 53.500 34 54 32 54S28 53.500 27 51Z', '#ff7aa8')}
    ${eyes(32, 30, 6.5, 16)}${shine('M20 24C21 19 24 16 27 15', 4)}
    <circle cx="54" cy="16" r="4.500" fill="#8ee61f" stroke-width="2.500"/><circle cx="9" cy="25" r="3" fill="#8ee61f" stroke-width="2.500"/>`],
  // Two balls trading spots through portals, one far happier about it.
  swap: ['#ffe14d', `
    <path d="M12 21C14 10 24 4 35 6L36 1L46 10L33 17L34 13C27 12 22 15 20 22Z" fill="#fff"/>
    <path d="M52 43C50 54 40 60 29 58L28 63L18 54L31 47L30 51C37 52 42 49 44 42Z" fill="#fff"/>
    <ellipse cx="17" cy="39" rx="16" ry="17" fill="#0b7fd6"/><ellipse cx="17" cy="39" rx="14.500" ry="15.500" fill="none" stroke="#5ff4ff" stroke-width="3"/>
    <ellipse cx="47" cy="25" rx="16" ry="17" fill="#a01ab8"/><ellipse cx="47" cy="25" rx="14.500" ry="15.500" fill="none" stroke="#ff8bf0" stroke-width="3"/>
    <circle cx="17" cy="39" r="10.500" fill="#00c9a7" stroke-width="2.500"/><circle cx="47" cy="25" r="10.500" fill="#ff7a1a" stroke-width="2.500"/>
    ${eyes(17, 37, 3.6, 8.5, [0.8, -0.8])}<circle cx="17" cy="44" r="2.200" fill="${INK}" stroke="none"/>
    ${eyes(47, 23, 3.6, 8.5, [-0.8, 0.8])}${smile(47, 28.5, 8, 3)}`],

  // A pig that flies after all.
  wings: ['#5fd0ff', `
    ${lines('M6 56H16M48 58H58', '#fff')}
    <path d="M20 40C10 42 4 36 2 28C4 29 6 29 7 28C3 24 1 18 2 11C5 14 7 14 9 13C8 9 9 6 11 3C16 14 24 18 28 28Z" fill="#fff"/>
    <path d="M44 40C54 42 60 36 62 28C60 29 58 29 57 28C61 24 63 18 62 11C59 14 57 14 55 13C56 9 55 6 53 3C48 14 40 18 36 28Z" fill="#fff"/>
    <path d="M24 53V61H30V53M34 53V61H40V53" fill="#ff6fae"/>
    <path d="M18 27L17 16L27 21ZM46 27L47 16L37 21Z" fill="#ff6fae"/>
    <circle cx="32" cy="38" r="18" fill="#ffa3cb"/>
    ${eyes(32, 32, 5, 14, [0, -1.5])}
    <ellipse cx="32" cy="43" rx="8.500" ry="6" fill="#ff6fae" stroke-width="2.500"/>
    <path d="M29 42V44M35 42V44" fill="none" stroke-width="3"/>
    ${shine('M18 38C18 34 20 30 22 28', 3)}`],
  // A winged sneaker.
  speed: ['#1fa2ff', `
    ${lines('M3 37H10M2 46H8M5 55H11', '#fff')}
    <path d="M27 23C18 22 10 16 7 5C15 5 21 7 25 12C27 7 32 4 37 5C40 13 35 21 30 25Z" fill="#fff"/>
    <path d="M14 13C18 15 22 17 25 21" fill="none" stroke-width="2.500"/>
    <path d="M16 27C21 31 29 29 33 23C37 32 43 36 53 37C60 38 61 44 61 49H14C12 42 13 33 16 27Z" fill="#ff2f3a"/>
    ${plain('M47 37.500L53 38.500C58.500 39.500 59.500 44 59.500 47.500H49C45 44 45 40 47 37.500Z', '#ffe14d')}
    <path d="M14 48H61C62 56 58 58 54 58H19C14 58 13 54 14 48Z" fill="#f4f1ff"/>
    <path d="M32 33L38 28M37 37L43 32" fill="none" stroke="#fff" stroke-width="3.500"/>
    ${plain('M19 44C24 44 32 42 37 38C35 45 26 47 19 46Z', '#ffe14d')}`],
  // Nobody shoves an elephant.
  size: ['#ffc21a', `
    <path d="M20 14C6 5 0 20 5 33C8 41 16 42 21 38ZM44 14C58 5 64 20 59 33C56 41 48 42 43 38Z" fill="#7f9bd1"/>
    <path d="M17 18C10 14 7 22 9.500 30C11 35 15 36 18 34ZM47 18C54 14 57 22 54.500 30C53 35 49 36 46 34Z" fill="#ff9ad5" stroke="none"/>
    <path d="M32 7C46 7 51 17 50 28C49 37 45 41 39 43C38 48 39 52 43 51C44 47 50 48 50 53C49 60 40 62 34 59C28 56 26 50 25 43C19 41 15 37 14 28C13 17 18 7 32 7Z" fill="#a9c1ee"/>
    <path d="M27 48L35 47M29 54L36 51" fill="none" stroke-width="2.500"/>
    <path d="M17 37C15 43 16 48 19 51C22 48 24 45 25 41ZM47 37C49 41 49 44 48 46C44 46 41 44 40 42Z" fill="#fff" stroke-width="2.500"/>
    ${eyes(32, 25, 5, 16, [0.6, 1])}${shine('M23 15C25 13 28 12 31 12')}`],
  // A bunny, ready to hop.
  jump: ['#19c98f', `
    <path d="M24 28C14 18 13 4 19 2C26 1 30 14 30 26ZM40 28C50 18 51 4 45 2C38 1 34 14 34 26Z" fill="#fff"/>
    <path d="M24.500 22C19 15 18.500 8 20 7C23 8 26 15 26.500 22ZM39.500 22C45 15 45.500 8 44 7C41 8 38 15 37.500 22Z" fill="#ff9ad5" stroke="none"/>
    <path d="M32 23C48 23 54 32 54 42C54 54 45 60 32 60S10 54 10 42C10 32 16 23 32 23Z" fill="#fff"/>
    ${eyes(32, 38, 5, 18, [0, -1.2])}
    <path d="M28 44H36L32 48Z" fill="#ff5a8a" stroke-width="2"/>
    <path d="M28 51H36V57H28Z" fill="#fff" stroke-width="2"/><path d="M32 48V57M24 49Q28 53 32 50Q36 53 40 49" fill="none" stroke-width="2"/>
    <circle cx="16.500" cy="47" r="3" fill="#ff9ad5" stroke="none"/><circle cx="47.500" cy="47" r="3" fill="#ff9ad5" stroke="none"/>`],
  // An alarm clock in a hurry.
  cooldown: ['#b38cff', `
    <path d="M20 52L13 61M44 52L51 61" fill="none" stroke-width="6"/>
    <path d="M7 20C4 10 15 3 23 9ZM57 20C60 10 49 3 41 9Z" fill="#ffb300"/>
    <path d="M32 9V4M27 4H37" fill="none" stroke-width="4"/>
    <circle cx="32" cy="34" r="24" fill="#ff3b2f"/><circle cx="32" cy="34" r="17.500" fill="#fff8e8" stroke-width="2.500"/>
    ${plain('M32 34V18A16 16 0 0148 34Z', '#5ff0b0')}
    ${eyes(32, 32, 4.500, 12, [1, -1])}
    <path d="M27 41H38C37 47 28 47 27 41Z" fill="${INK}" stroke-width="2"/>`],
  // Lightning, too cool to wait for green.
  accel: ['#ff3d8b', `
    ${lines('M5 22H13M3 32H12M6 42H14', '#ffd0e6')}
    <path d="M40 2L15 35H28L21 62L53 25H39L48 6Z" fill="#ffe14d"/>
    ${plain('M39 5L21 30H26L41 6Z', '#fff6b8')}
    <path d="M20 21H51L48 31C45 33 40 33 38 30L36 25H33L31 30C28 33 23 32 22 30Z" fill="${INK}" stroke-width="2"/>
    ${shine('M25 25L28 28M41 25L44 28', 2.5)}
    <path d="M30 38C33 40 36 39 38 36" fill="none" stroke-width="2.500"/>`],
  // Both hands on the wheel.
  turn: ['#ff8a1f', `
    <circle cx="32" cy="33" r="21" fill="none" stroke-width="13"/>
    <circle cx="32" cy="33" r="21" fill="none" stroke="#2456ff" stroke-width="7"/>
    <path d="M32 12A21 21 0 0142 14.500M32 54A21 21 0 0122 51.500" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="butt"/>
    <path d="M13 29H51V37H38L36 53H28L26 37H13Z" fill="#c9d4ff"/>
    <circle cx="32" cy="33" r="9" fill="#ffe14d"/>
    <path d="M28.500 32V31M35.500 32V31" fill="none"/>${smile(32, 35, 7, 2.5)}
    <path d="M4 22C2 14 10 11 15 15L19 23C20 28 12 31 8 28ZM60 22C62 14 54 11 49 15L45 23C44 28 52 31 56 28Z" fill="#fff"/>`],
  // A heart that has been through a few races.
  health: ['#ff9f43', `
    <path d="M32 60C12 46 4 35 4 22C4 5 25 1 32 16C39 1 60 5 60 22C60 35 52 46 32 60Z" fill="#ff2f5a"/>
    ${plain('M58 25C57 36 50 44 32 57.500C42 47 50 40 58 25Z', '#c9133f')}
    ${eyes(32, 28, 5.5, 16)}<path d="M25 38H39C38 47 26 47 25 38Z" fill="#fff" stroke-width="2.500"/>
    <g transform="rotate(-35 47 14)"><rect x="37" y="9" width="20" height="10" rx="5" fill="#ffd9a8" stroke-width="2.500"/><path d="M44 9V19M50 9V19" fill="none" stroke-width="1.500"/></g>
    ${shine('M11 24C11 18 14 14 18 13', 4)}`],
  // A tortoise in no rush at all.
  armor: ['#5fe0ff', `
    <path d="M14 50V58H24V50M36 50V58H46V50" fill="#ffd34a"/>
    <path d="M46 40C46 28 62 26 62 37C62 45 56 50 46 49Z" fill="#ffd34a"/>
    <path d="M4 48C4 24 14 12 27 12S50 24 50 48C50 54 4 54 4 48Z" fill="#17a85b"/>
    <path d="M27 20L37 27L34 39H20L17 27Z" fill="#7be86b" stroke-width="2.500"/>
    <path d="M27 20V13M37 27L45 24M34 39L38 51M20 39L16 51M17 27L9 24" fill="none" stroke-width="2.500"/>
    <circle cx="55" cy="36" r="3.500" fill="#fff" stroke-width="2"/><circle cx="56" cy="36.500" r="1.600" fill="${INK}" stroke="none"/>
    <path d="M52 44C55 45 58 44 60 42" fill="none" stroke-width="2.500"/>`],
  // Do not hug.
  spikes: ['#c8f03a', `
    <path d="${spiky(32, 32, 11, 31, 19)}" fill="#dfe4ff"/>
    <circle cx="32" cy="32" r="18" fill="#7b2ff2"/>
    ${eyes(32, 31, 5, 13, [0, 0.8])}
    <path d="M20 23L30 28M44 23L34 28" fill="none" stroke-width="4"/>
    <path d="M24 40H40V44H24Z" fill="#fff" stroke-width="2.500"/><path d="M29 40V44M35 40V44" fill="none" stroke-width="2"/>`],
  // A bottle of feeling better.
  regen: ['#ff6f91', `
    <circle cx="51" cy="13" r="4.500" fill="#7dffb2" stroke-width="2.500"/><circle cx="12" cy="17" r="3.500" fill="#7dffb2" stroke-width="2.500"/>
    <path d="M25 13V24C14 28 9 35 9 43C9 54 18 61 32 61S55 54 55 43C55 35 50 28 39 24V13Z" fill="#e6fcff"/>
    ${plain('M11 41C18 36 25 45 33 41S47 37 53 41C54 53 45 59.500 32 59.500S10 53 11 41Z', '#26d98a')}
    <path d="M24 3H40V13H24Z" fill="#b8702e"/>
    <path d="M32 58C24 52 21 48 22 44C24 40 30 41 32 45C34 41 40 40 42 44C43 48 40 52 32 58Z" fill="#ff2f5a" stroke-width="2.500"/>
    ${eyes(32, 33, 4, 11)}${shine('M16 38C17 34 19 32 21 31')}`],
  // A rubber duck riding the draught.
  slipstream: ['#1b3fd6', `
    ${lines('M2 13H22M5 24H16M2 57H20', '#6ff0ff')}
    <path d="M12 34C16 38 22 39 27 36C24 30 24 26 25 21C28 9 48 8 51 21C52 27 50 32 47 35C55 41 54 57 39 58H24C11 57 8 45 12 34Z" fill="#ffe14d"/>
    <path d="M22 44C28 41 36 43 38 48C34 54 25 53 22 44Z" fill="#ffb300" stroke-width="2.500"/>
    <path d="M50 23C56 21 61 23 62 26C60 30 54 31 49 29Z" fill="#ff7a1a"/>
    <path d="M24 20L52 18" fill="none" stroke-width="5"/>
    <circle cx="42" cy="20" r="6.500" fill="#a8f0ff"/><circle cx="43.500" cy="20" r="2.600" fill="${INK}" stroke="none"/>
    ${plain('M25 17C28 9 45 8 50 15Z', '#ff3b7f')}`],
  // A ball that grew wings.
  airjump: ['#ff7a5c', `
    <ellipse cx="32" cy="58" rx="13" ry="4" fill="#fff" stroke="none"/>
    ${lines('M26 50V46M38 50V46', '#fff')}
    <path d="M20 30C12 33 3 28 2 13C8 15 9 13 11 9C16 12 21 17 23 23ZM44 30C52 33 61 28 62 13C56 15 55 13 53 9C48 12 43 17 41 23Z" fill="#fff"/>
    <path d="M9 19C12 22 15 24 18 25M55 19C52 22 49 24 46 25" fill="none" stroke-width="2.500"/>
    <circle cx="32" cy="28" r="15" fill="#1fc4ff"/>
    ${eyes(32, 25, 4.5, 11, [0, -1])}<path d="M27 32H37C36 38 28 38 27 32Z" fill="${INK}" stroke-width="2"/>`],
  // Three firework rockets, ready to go.
  rockets: ['#ffd21f', `
    ${[[13, 8], [51, 8], [32, 0]].map(([x, y]) => `<g transform="translate(${x} ${y})">
      <path d="M-6 44L0 60L6 44Z" fill="#ff7a00"/><path d="M-7 34L-12 46H12L7 34Z" fill="#1a7bff"/>
      <path d="M-7 16H7V44H-7Z" fill="#fff"/><path d="M-9 17C-7 8 -3 4 0 2C3 4 7 8 9 17Z" fill="#ff2f3a"/><path d="M-7 27H7V34H-7Z" fill="#ff2f3a" stroke-width="2"/></g>`).join('')}
    ${eyes(32, 21, 3, 7, [0, -0.5])}`],
  // A boxing glove that looks forward to this.
  glove: ['#39c6ff', `
    <path d="M4 50L12 40L10 54L20 44L18 58L26 48" fill="none" stroke-width="8"/><path d="M4 50L12 40L10 54L20 44L18 58L26 48" fill="none" stroke="#dfe6f5" stroke-width="3.500"/>
    <path d="M22 34L38 52L30 60L14 42Z" fill="#fff"/>
    <path d="M22 34C14 22 22 4 40 4C56 4 62 18 58 30C55 40 46 46 38 52Z" fill="#ff2f3a"/>
    <path d="M24 36C20 28 24 20 31 22C38 24 40 32 34 38" fill="#ff2f3a"/>
    ${eyes(44, 18, 4.5, 12, [1, -0.5])}<path d="M41 27Q47 32 52 26" fill="none"/>${shine('M30 13C32 10 35 8 38 8')}`],
  // Two cherries with one short fuse.
  bomb: ['#b6f05a', `
    <path d="M18 38C20 22 30 12 44 8M46 40C46 26 45 16 44 8" fill="none" stroke-width="7"/><path d="M18 38C20 22 30 12 44 8M46 40C46 26 45 16 44 8" fill="none" stroke="#2f8f3a" stroke-width="3"/>
    <path d="M44 9C34 -1 22 2 18 8C26 14 36 14 44 9Z" fill="#3cc24a"/>
    ${plain(spiky(52, 8, 7, 10, 5), '#ffb300')}
    <circle cx="18" cy="45" r="15" fill="#e0182f"/><circle cx="46" cy="47" r="15" fill="#e0182f"/>
    ${eyes(18, 43, 4, 11)}<path d="M13 52L23 51" fill="none"/>${eyes(46, 45, 4, 11)}${smile(46, 52, 9, 3)}`],
  // A very small ball feeling very big.
  mega: ['#ff8fd8', `
    ${lines('M6 16L12 22M58 16L52 22M4 38H10M60 38H54', '#fff')}
    <circle cx="32" cy="34" r="24" fill="#7b2ff2"/>
    ${plain('M32 12L42 23H36.500V28H27.500V23H22Z', '#ffe14d')}
    ${eyes(32, 36, 5.5, 16, [0, -1])}<path d="M22 45H42C40 55 24 55 22 45Z" fill="#fff" stroke-width="2.500"/><path d="M27 45V51M32 45V52M37 45V51" fill="none" stroke-width="2"/>
    ${shine('M13 32C14 25 17 20 21 17')}`],
  // A bottle of something fizzy that wants out.
  turbo: ['#ff5a36', `
    ${lines('M4 20H16M2 32H12M4 44H16', '#ffe14d')}
    <path d="M20 50L8 58L16 44L4 46L18 34Z" fill="#ffe14d"/>
    <path d="M18 24C18 18 24 16 30 18L52 24V44L30 50C24 52 18 50 18 44Z" fill="#1fc4ff"/>
    <path d="M52 27H60V41H52Z" fill="#dfe6f5"/>
    ${plain('M40 22L31 35H37L33 46L46 32H39.500Z', '#ffe14d')}
    ${eyes(26, 32, 3.8, 8, [1, 0])}`],
};

export const svg = (cls: string, body: string) =>
  `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true" stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;

/** The background colour that goes with an upgrade's drawing. */
export const tint = (id: UpgradeId | WeaponId) => ART[id][0];
/** The drawing on its own, with nothing behind it. */
export const figure = (id: UpgradeId | WeaponId) => svg('figure', ART[id][1]);
/** The drawing on its own coloured tile. */
export const icon = (id: UpgradeId | WeaponId) =>
  svg('icon', `<rect width="64" height="64" rx="15" fill="${ART[id][0]}" stroke="none"/><g transform="translate(5.8 5.8) scale(.82)">${ART[id][1]}</g>`);
