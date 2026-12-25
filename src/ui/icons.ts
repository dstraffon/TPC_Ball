import { UpgradeId } from '../sim/upgrades';

const paths: Record<UpgradeId, string> = {
  boost: '<path d="M4 6l10 10L4 26V6zm12 0l10 10-10 10V6z"/>',
  superjump: '<path d="M16 2l10 11h-6v8h-8v-8H6L16 2zM6 24h20v5H6z"/>',
  missile: '<path d="M29 3c-8 0-14 3-18 9l-6 1-3 6 6 0 5 5 0 6 6-3 1-6c6-4 9-10 9-18zM5 23l4 4-6 2 2-6z"/>',
  pull: '<path d="M5 3h7v13a4 4 0 008 0V3h7v13a11 11 0 01-22 0V3z"/><path d="M5 3h7v5H5zM20 3h7v5h-7z" opacity=".45"/>',
  pulse: '<circle cx="16" cy="16" r="5"/><path d="M16 1a15 15 0 100 30 15 15 0 000-30zm0 4a11 11 0 110 22 11 11 0 010-22z"/>',
  reverse: '<path d="M10 3v6h12v5H10v6L1 11.500 10 3zM22 12v6H10v5h12v6l9-8.500L22 12z"/>',
  shield: '<path d="M16 2l12 4v9c0 8-5 12.500-12 15C9 27.500 4 23 4 15V6l12-4zm0 5L9 9.300V15c0 5 2.700 7.800 7 9.700V7z"/>',
  freeze: '<path d="M14 1h4v6l4-3 2 3-6 4.500v1L25 9l0-6h4v5l3 1-1 4-3-1-7 4 7 4 3-1 1 4-3 1v5h-4v-6l-7-3.500v1L24 25l-2 3-4-3v6h-4v-6l-4 3-2-3 6-4.500v-1L7 23v6H3v-5l-3-1 1-4 3 1 7-4-7-4-3 1-1-4 3-1V3h4v6l7 3.500v-1L8 7l2-3 4 3V1z"/>',
  goo: '<path d="M16 2c4 6 7 9 7 13a7 7 0 01-14 0c0-4 3-7 7-13zM3 26c0-3 5-4 13-4s13 1 13 4-5 4.500-13 4.500S3 29 3 26z"/>',
  swap: '<circle cx="7" cy="23" r="6"/><circle cx="25" cy="9" r="6"/><path d="M5 14C5 7 9 3 14 3V0l6 5-6 5V7c-3 0-5 2-5 7H5zM27 18c0 7-4 11-9 11v3l-6-5 6-5v3c3 0 5-2 5-7h4z"/>',
  speed: '<path d="M16 5A14 14 0 003 24h5a9 9 0 0114-9l3-4a14 14 0 00-9-6zM29 24a14 14 0 00-1.500-9L18 21a3 3 0 101 5l5-2h5z"/>',
  size: '<path d="M3 3h10v4H10l5 5-3 3-5-5v3H3V3zm26 26H19v-4h3l-5-5 3-3 5 5v-3h4v10z"/>',
  jump: '<path d="M16 3l9 9-3 3-4-4v9h-4v-9l-4 4-3-3 9-9zM4 25c8-4 16-4 24 0v4c-8-4-16-4-24 0v-4z"/>',
  cooldown: '<path d="M16 2a14 14 0 1014 14h-5a9 9 0 11-3-6.700L18 13h12V1l-4.500 4.500A14 14 0 0016 2z"/>',
  accel: '<path d="M18 1L5 18h8l-3 13 15-18h-9l2-12z"/>',
  turn: '<path d="M4 29V17A10 10 0 0114 7h6V1l10 8.500L20 18v-6h-6a5 5 0 00-5 5v12H4z"/>',
  armor: '<path d="M16 2l12 4v9c0 8-5 12.500-12 15C9 27.500 4 23 4 15V6l12-4zm-2 7v5H9v4h5v5h4v-5h5v-4h-5V9h-4z" fill-rule="evenodd"/>',
  spikes: '<path d="M16 0l3.500 7.500L27 5l-2.500 7.500L32 16l-7.500 3.500L27 27l-7.500-2.500L16 32l-3.500-7.500L5 27l2.500-7.500L0 16l7.500-3.500L5 5l7.500 2.500L16 0z"/>',
  regen: '<path d="M12 3h8v9h9v8h-9v9h-8v-9H3v-8h9V3z"/>',
  slipstream: '<circle cx="24" cy="16" r="7"/><path d="M1 7h15v4H1zM5 14h9v4H5zM1 21h15v4H1z"/>',
  airjump: '<path d="M16 1l9 9-3 3-6-6-6 6-3-3 9-9zM16 11l9 9-3 3-6-6-6 6-3-3 9-9z"/><path d="M5 26h22v4H5z"/>',
  health: '<path d="M16 29C6 22 2 16 2 11a7 7 0 0114-3 7 7 0 0114 3c0 5-4 11-14 18z"/>',
};
export const icon = (id: UpgradeId) => `<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">${paths[id]}</svg>`;
