import { UpgradeId } from '../sim/upgrades';

const paths: Record<UpgradeId, string> = {
  boost: '<path d="M4 6l10 10L4 26V6zm12 0l10 10-10 10V6z"/>',
  superjump: '<path d="M16 2l10 11h-6v8h-8v-8H6L16 2zM6 24h20v5H6z"/>',
  missile: '<path d="M29 3c-8 0-14 3-18 9l-6 1-3 6 6 0 5 5 0 6 6-3 1-6c6-4 9-10 9-18zM5 23l4 4-6 2 2-6z"/>',
  pull: '<path d="M5 3h7v13a4 4 0 008 0V3h7v13a11 11 0 01-22 0V3z"/><path d="M5 3h7v5H5zM20 3h7v5h-7z" opacity=".45"/>',
  pulse: '<circle cx="16" cy="16" r="5"/><path d="M16 1a15 15 0 100 30 15 15 0 000-30zm0 4a11 11 0 110 22 11 11 0 010-22z"/>',
  reverse: '<path d="M10 3v6h12v5H10v6L1 11.500 10 3zM22 12v6H10v5h12v6l9-8.500L22 12z"/>',
  speed: '<path d="M16 5A14 14 0 003 24h5a9 9 0 0114-9l3-4a14 14 0 00-9-6zM29 24a14 14 0 00-1.500-9L18 21a3 3 0 101 5l5-2h5z"/>',
  size: '<path d="M3 3h10v4H10l5 5-3 3-5-5v3H3V3zm26 26H19v-4h3l-5-5 3-3 5 5v-3h4v10z"/>',
  jump: '<path d="M16 3l9 9-3 3-4-4v9h-4v-9l-4 4-3-3 9-9zM4 25c8-4 16-4 24 0v4c-8-4-16-4-24 0v-4z"/>',
  cooldown: '<path d="M16 2a14 14 0 1014 14h-5a9 9 0 11-3-6.700L18 13h12V1l-4.500 4.500A14 14 0 0016 2z"/>',
  accel: '<path d="M18 1L5 18h8l-3 13 15-18h-9l2-12z"/>',
  turn: '<path d="M4 29V17A10 10 0 0114 7h6V1l10 8.500L20 18v-6h-6a5 5 0 00-5 5v12H4z"/>',
  health: '<path d="M16 29C6 22 2 16 2 11a7 7 0 0114-3 7 7 0 0114 3c0 5-4 11-14 18z"/>',
};
export const icon = (id: UpgradeId) => `<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">${paths[id]}</svg>`;
