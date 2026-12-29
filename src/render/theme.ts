import { Rng } from '../sim/rng';

export type EnvironmentId = 'candy' | 'jungle' | 'desert' | 'city' | 'atlantis' | 'frost' | 'volcano' | 'suburb' | 'house' | 'haunted' | 'moon' | 'funfair';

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

/** The world of the TPC logo: white clouds and magenta road with a black outline. Also behind the menus. */
export const CLOUDS = candy({
  name: 'TPC Clouds', skyTop: '#1e8ff0', skyLow: '#cdeeff', road: ['#f05cf0', '#f782f7'], edge: '#1a1030', side: '#8f0d94',
  warn: '#ffffff', pit: ['#ffffff', '#ffffff', '#f3f1f7', '#e3e1ea'],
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
    CLOUDS,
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
  [{
    env: 'suburb', name: 'Sunny Suburbs', skyTop: '#2f9cf0', skyLow: '#d6f2ff', glow: '#fff8d8',
    sun: ['#fff4dc', 2.5], fill: ['#f4fbff', '#8fb87a', 1.7], haze: [110, 430],
    road: ['#5d6680', '#667089'], paving: 'lanes', rail: 'posts', edge: '#ffffff', side: '#3d4460', warn: '#ff5a3c',
    pit: ['#ffe9b8', '#ffc4b0', '#bfe3ff', '#ffffff', '#cdeccb', '#e4d0ff'],
  }],
  [
    {
      env: 'house', name: 'Living Room Rally', skyTop: '#f4e4cc', skyLow: '#e8dcc4', glow: '#fff6e0',
      sun: ['#fff0d8', 2.1], fill: ['#fff8ec', '#d8a878', 1.7], haze: [160, 720],
      road: ['#f4663f', '#fb7a52'], paving: 'checks', rail: 'beads', edge: '#fff4d8', side: '#a83a20', warn: '#ffd21f',
      pit: ['#ff4d4d', '#3f8bff', '#ffd21f', '#35c46a', '#a45cff'],
    },
    {
      env: 'house', name: 'Kitchen Chaos', skyTop: '#fff0d0', skyLow: '#f6e4bc', glow: '#fff6e0',
      sun: ['#fff4e0', 2.1], fill: ['#fffaf0', '#c8b898', 1.7], haze: [160, 720],
      road: ['#35a89a', '#42b8a8'], paving: 'checks', rail: 'beads', edge: '#fff8ec', side: '#1f6a68', warn: '#ff5a4d',
      pit: ['#ff6a6a', '#ffd21f', '#5aa8ff', '#5fd08a', '#ff9ad0'],
    },
  ],
  [{
    env: 'haunted', name: 'Haunted Hollow', skyTop: '#170c3c', skyLow: '#6a4a9c', glow: '#fff4c0', stars: true,
    sun: ['#e4dcff', 1.8], fill: ['#c4b4ff', '#4f9a6a', 1.9], haze: [70, 360],
    road: ['#8d9ac0', '#9caacf'], paving: 'checks', rail: 'spikes', edge: '#9dff5a', side: '#3a3066', warn: '#ff8a1f',
    pit: ['#5fae6a', '#4a8f86', '#8a6fd0', '#6a5ab0', '#7fd05a'],
  }],
  [{
    env: 'moon', name: 'Moonbase Boing', skyTop: '#0a0830', skyLow: '#4a3a9a', glow: '#ffffff', stars: true,
    sun: ['#fff8f0', 2.2], fill: ['#d0c8ff', '#7a5ad0', 1.7], haze: [110, 430],
    road: ['#eef0ff', '#d6dcf8'], paving: 'checks', rail: 'beads', edge: '#ff5fd0', side: '#5a5aa8', warn: '#ffd21f',
    pit: ['#b8aef0', '#ff5fd0', '#5fe0f0', '#ffd21f', '#9dff6a'],
  }],
  [{
    env: 'funfair', name: 'Funfair Frenzy', skyTop: '#2a8fe0', skyLow: '#ffe0d0', glow: '#fff4d0',
    sun: ['#fff0dc', 2.4], fill: ['#fff4f4', '#c8b088', 1.7], haze: [110, 430],
    road: ['#a4ecd0', '#bdf6e0'], paving: 'planks', rail: 'beads', edge: '#ff4d6f', side: '#d8344f', warn: '#ffd21f',
    pit: ['#ff4d5f', '#ffd21f', '#3fc8ff', '#5fe08a', '#ff8ae0'],
  }],
];

/**
 * Picks the look for one race. Everyone in a match works it out from the same
 * seed and round, so nothing has to be sent. A match visits every place
 * once before any comes back. `maps` names the places to choose from, or none for all.
 */
export function pickTheme(matchSeed: number, round: number, maps: readonly string[] = []): Theme {
  return comingUp(matchSeed, round, maps)[0];
}

/** Every place the match has not been to yet, this round's included, in no telling order. */
export function themesLeft(matchSeed: number, round: number, maps: readonly string[] = []): Theme[] {
  const left = comingUp(matchSeed, round, maps);
  return PLACES.filter((t) => left.includes(t));
}

/** Every racecourse by itself: each look counts, not just each environment. */
export const PLACES = ENVIRONMENTS.flat();

/** How often one lap is shuffled in search of a good order. All places together need about five tries. */
const TRIES = 200;

/** This round's place, then those of the rounds after it until everything has been visited. */
function comingUp(matchSeed: number, round: number, maps: readonly string[]): Theme[] {
  const chosen = PLACES.filter((t) => maps.includes(t.name));
  const pool = chosen.length ? chosen : PLACES;
  const lap = Math.floor((round - 1) / pool.length);
  let order: Theme[] = [];
  for (let k = 0; k <= lap; k++) {
    const rng = new Rng(matchSeed + k * 7919 + 31);
    const last = order.at(-1);
    // No two candylands, or both ends of the house, should follow each other. With few places
    // to choose from that can be impossible, so then the best order found has to do.
    let least = Infinity;
    for (let i = 0; i < TRIES && least > 0; i++) {
      const next = rng.shuffle(pool);
      const alike = next.reduce((sum, t, at) => {
        const before = at ? next[at - 1] : last;
        return sum + (t === before ? pool.length : t.env === before?.env ? 1 : 0);
      }, 0);
      if (alike < least) [order, least] = [next, alike];
    }
  }
  return order.slice((round - 1) % pool.length);
}

/** The look with exactly this name. */
export const themeNamed = (name: string): Theme | undefined => PLACES.find((t) => t.name === name);

/** Finds an environment by its id or part of its name, for trying one out with `?place=`. */
export const findTheme = (place: string): Theme | undefined =>
  place ? PLACES.find((t) => t.env === place.toLowerCase() || t.name.toLowerCase().includes(place.toLowerCase())) : undefined;
