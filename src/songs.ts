import type { MiniId } from './sim/mini';

/**
 * Every song in the game, all made by Dylan, and what each one is played for. To give a
 * place or a game another song, change its line in `RACE_SONGS` or `GAME_SONGS`. A new song
 * goes in `public/music` as an mp3 with its id for a name, and in `SONGS` with its title.
 */
export const SONGS = {
  'd-tt-b': 'D TT B',
  'garden-song': 'garden song rmx (phoebe)',
  'last-light': 'last light',
  lightning: 'Lightning',
  'loading-screen': 'Stuck on the loading Screen',

  '100-acre-woods': '100 Acre Woods',
  'breathe-me': 'Breathe Me',
  'casks-and-lassos': 'casks and lassos',
  'cloud-surfer': 'Cloud Surfer v2',
  'cool-about-it': 'cool about it',
  'eyes-like-hope': 'eyes like hope',
  'free-embargo': 'Free Embargo',
  heartstrings: 'Heartstrings',
  'postal-service': 'Postal Service',
  rustcoast: 'Rustcoast2',
  'sleepy-boy': 'Sleepy Boy',
  'summer-heat': 'Summer Heat',
  syphotenic: 'syphotenic',
  tireswing: 'Tireswing',
  'two-thousand-seventeen': 'two thousand seventeen',
  'under-the-sea': 'under the sea 2',
  'wing-formula': 'Wing Formula',

  '10th-wonder': '10th wonder',
  'true-alchemy': 'asheville10 - true alchemy',
  'born-from-fire': 'Born from Fire',
  duracell: 'Duracell',
  'euro-step': 'Euro Step2',
  'flower-fight-club': 'flower fight club',
  'get-me-outside': 'get me the fuck outside',
  'ghost-dream': 'ghost dream',
  'gus-insta-demo': 'Gus Insta Demo',
  'last-call': 'Last Call',
  lloyd: 'Lloyd',
  lnana: 'Lnana',
  portugal: 'portugal',
  pribiotics: 'Pribiotics',
  'push-jam': 'push jam',
  'rolling-stones': 'Rolling Stones',
  sampler: 'sampler',
  summit: 'Summit',
  sunrise: 'Sunrise',
  'washed-out': 'Washed Out',
  'when-it-was-me': 'when it was me v3',
} as const satisfies Record<string, string>;
export type SongId = keyof typeof SONGS;

/** Played in the menus and the lobby, in a new order every time. */
export const MENU_SONGS: SongId[] = ['d-tt-b', 'garden-song', 'last-light', 'lightning', 'loading-screen'];

/** By the name of the look in `render/theme.ts`. */
export const RACE_SONGS: Record<string, SongId> = {
  'Bubblegum Bay': 'heartstrings',
  'Tangerine Heights': 'summer-heat',
  'Grape Soda Falls': 'cool-about-it',
  'Limeade Loop': 'wing-formula',
  'TPC Clouds': 'cloud-surfer',
  'Lost Jungle': '100-acre-woods',
  'Sunbaked Dunes': 'casks-and-lassos',
  'Neon City': 'syphotenic',
  'Sunken Atlantis': 'under-the-sea',
  'Frostbite Peaks': 'two-thousand-seventeen',
  'Molten Mountain': 'rustcoast',
  'Sunny Suburbs': 'tireswing',
  'Living Room Rally': 'sleepy-boy',
  'Kitchen Chaos': 'postal-service',
  'Haunted Hollow': 'eyes-like-hope',
  'Moonbase Boing': 'breathe-me',
  'Funfair Frenzy': 'free-embargo',
};

export const GAME_SONGS: Record<MiniId, SongId> = {
  battle: 'flower-fight-club',
  panic: 'get-me-outside',
  potato: 'born-from-fire',
  skip: 'last-call',
  paint: 'washed-out',
  candy: '10th-wonder',
  eggs: 'lnana',
  ice: 'sunrise',
  cannons: 'rolling-stones',
  snow: 'summit',
  crown: 'when-it-was-me',
  beach: 'portugal',
  balloon: 'pribiotics',
  mash: 'push-jam',
  count: 'lloyd',
  quick: 'gus-insta-demo',
  copycat: 'sampler',
  owl: 'ghost-dream',
  soccer: 'euro-step',
  flags: 'true-alchemy',
  tug: 'duracell',
  // These two came after the songs, and share one with another game.
  golf: 'portugal',
  trivia: 'lloyd',
};
