import { Rng } from '../sim/rng';

export type EnvironmentId = 'candy' | 'jungle' | 'desert' | 'city' | 'atlantis' | 'frost' | 'volcano';

/** Colours and light for one environment. The scenery itself is in `scenery/`. */
export interface Theme {
  env: EnvironmentId;
  name: string;
  skyTop: string;
  /** Also the colour distant things fade into. */
  skyLow: string;
  /** Bright spot in the sky, plus optional night extras. */
  glow: string;
  stars?: boolean;
  aurora?: boolean;
  /** Direct light, then light from above and below. */
  sun: [string, number];
  fill: [string, string, number];
  /** Distances at which things start and finish fading into the haze. */
  haze: [number, number];
  road: [string, string];
  /** How the two road colours are laid out. */
  paving: 'checks' | 'planks' | 'lanes';
  rail: 'beads' | 'posts' | 'cones' | 'spikes';
  edge: string;
  side: string;
  warn: string;
  /** Main scenery colours. */
  pit: string[];
}

type Shared = 'env' | 'glow' | 'sun' | 'fill' | 'haze' | 'paving' | 'rail';
const candy = (look: Omit<Theme, Shared>): Theme => ({
  env: 'candy', glow: '#ffffff', sun: ['#fff4dd', 2.3], fill: ['#ffffff', '#b58ad6', 1.7], haze: [90, 420], paving: 'checks', rail: 'beads', ...look,
});

/** Each environment comes in one or more colourings. */
export const ENVIRONMENTS: Theme[][] = [
  [
    candy({
      name: 'Bubblegum Bay', skyTop: '#149cf5', skyLow: '#c4f1ff', road: ['#ff7fbf', '#ff9bcf'], edge: '#ffffff', side: '#c93a86',
      warn: '#fff04a', pit: ['#ffd23f', '#2bb8ff', '#ff8ac6', '#ffffff', '#5ee0b0'],
    }),
    candy({
      name: 'Tangerine Heights', skyTop: '#ff6a3d', skyLow: '#ffe3a1', road: ['#3a2bc4', '#4b3ce0'], edge: '#ffe14d', side: '#23178a',
      warn: '#ff5fa8', pit: ['#ff8a3d', '#ffc83d', '#ff5f7e', '#fff0c2', '#8a5cf0'],
    }),
    candy({
      name: 'Grape Soda Falls', skyTop: '#5b2be0', skyLow: '#ffb3e2', road: ['#fff0b8', '#ffdf7a'], edge: '#ff4f9a', side: '#d99a1f',
      warn: '#00c8e0', pit: ['#8f5bff', '#ff7ac8', '#c9a2ff', '#4bd1ff', '#ffffff'],
    }),
    candy({
      name: 'Limeade Loop', skyTop: '#4fce5d', skyLow: '#f1ffb8', road: ['#1560f0', '#2f7bff'], edge: '#ffffff', side: '#0a3aa0',
      warn: '#ffd400', pit: ['#b7ef3f', '#ffe34d', '#38c77a', '#ffffff', '#ff9a4d'],
    }),
  ],
  [{
    env: 'jungle', name: 'Lost Jungle', skyTop: '#1c9fd0', skyLow: '#d9f5c4', glow: '#fff6c0',
    sun: ['#fff0c0', 2.5], fill: ['#f0ffe8', '#7fa860', 2.0], haze: [80, 380],
    road: ['#d99a55', '#c58443'], paving: 'planks', rail: 'posts', edge: '#fff0c4', side: '#7a4720', warn: '#ff4f5e',
    pit: ['#1f9a48', '#36b84f', '#6fd046', '#118060', '#a5dc3c'],
  }],
  [{
    env: 'desert', name: 'Sunbaked Dunes', skyTop: '#2388e6', skyLow: '#ffe0ae', glow: '#fff3c4',
    sun: ['#ffe9c0', 2.7], fill: ['#fff3dc', '#d9793a', 1.4], haze: [110, 440],
    road: ['#fff4da', '#f6dfb4'], paving: 'checks', rail: 'beads', edge: '#1f5fd6', side: '#b8653a', warn: '#ff3f6e',
    pit: ['#f7b255', '#ee9440', '#d8643a', '#b84a3a'],
  }],
  [{
    env: 'city', name: 'Neon City', skyTop: '#130a45', skyLow: '#b34aa8', glow: '#ff9ad0', stars: true,
    sun: ['#ffc4ea', 1.7], fill: ['#b9a8ff', '#ff4fa0', 1.7], haze: [80, 400],
    road: ['#585f82', '#636b90'], paving: 'lanes', rail: 'cones', edge: '#ffe14d', side: '#2a2c4c', warn: '#ff3b7f',
    pit: ['#4a3aa8', '#6a3fc0', '#2f58b8', '#a03a98', '#2b7f9e'],
  }],
  [{
    env: 'atlantis', name: 'Sunken Atlantis', skyTop: '#6fe8f0', skyLow: '#0f77b0', glow: '#ffffff',
    sun: ['#fff4e4', 2.2], fill: ['#d4f2ff', '#5a86c0', 1.8], haze: [45, 300],
    road: ['#fbf4e2', '#d5e9ea'], paving: 'checks', rail: 'beads', edge: '#ffbf2e', side: '#4b93a8', warn: '#ff5f86',
    pit: ['#ff6f91', '#ff9a4d', '#b76cf0', '#ffd23f', '#ff5fc0'],
  }],
  [{
    env: 'frost', name: 'Frostbite Peaks', skyTop: '#28268c', skyLow: '#b8e2ff', glow: '#ffd9f0', stars: true, aurora: true,
    sun: ['#fff0f4', 2.0], fill: ['#dcecff', '#8a9ae0', 1.8], haze: [80, 400],
    road: ['#2a68d8', '#3d80ee'], paving: 'checks', rail: 'spikes', edge: '#ffffff', side: '#183a8c', warn: '#ff8a1f',
    pit: ['#ffffff', '#dff2ff', '#a9d8ff', '#1f7f78', '#2c9a86'],
  }],
  [{
    env: 'volcano', name: 'Molten Mountain', skyTop: '#2a0c34', skyLow: '#e8683f', glow: '#ffd070',
    sun: ['#ffd9b0', 1.9], fill: ['#ffc0a8', '#ff5a1f', 1.7], haze: [80, 380],
    road: ['#8b84a6', '#9c96b8'], paving: 'checks', rail: 'spikes', edge: '#ffe14d', side: '#3a2f4c', warn: '#ffffff',
    pit: ['#3a2a40', '#4c3348', '#5d3a48'],
  }],
];

/**
 * Picks the look for one race. Everyone in a match works it out from the same
 * seed and round, so nothing has to be sent. A match visits every environment
 * once before any comes back.
 */
export function pickTheme(matchSeed: number, round: number): Theme {
  const n = ENVIRONMENTS.length;
  const lap = Math.floor((round - 1) / n);
  const order = (k: number) => new Rng(matchSeed + k * 7919 + 31).shuffle(ENVIRONMENTS.map((_, i) => i));
  const now = order(lap);
  // A new lap must not open with the environment the last one closed on.
  if (lap > 0 && now[0] === lastOf(order, lap - 1)) now.push(now.shift()!);
  const looks = ENVIRONMENTS[now[(round - 1) % n]];
  return looks[(matchSeed + lap) % looks.length];
}

function lastOf(order: (k: number) => number[], lap: number): number {
  const o = order(lap);
  return lap > 0 && o[0] === lastOf(order, lap - 1) ? o[0] : o[o.length - 1];
}
