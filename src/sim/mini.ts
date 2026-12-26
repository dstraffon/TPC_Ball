import { makeArena } from './arena';
import { Battle } from './battle';
import { Balloon } from './minis/balloon';
import { Beach } from './minis/beach';
import { Candy } from './minis/candy';
import { Cannons } from './minis/cannons';
import { Crown } from './minis/crown';
import { Eggs } from './minis/eggs';
import { Ice } from './minis/ice';
import { Mini } from './minis/base';
import { Paint } from './minis/paint';
import { Panic } from './minis/panic';
import { Potato } from './minis/potato';
import { Skip } from './minis/skip';
import { Snow } from './minis/snow';
import { Rng } from './rng';
import { Loadout } from './upgrades';

export { INTRO, Mini, MiniBot, isMini } from './minis/base';

/**
 * The mini games that can come up between rounds. To add one, put its rules and
 * its bots in `minis/`, its looks in `render/minis.ts`, and a line in here.
 */
export interface MiniDef {
  name: string;
  /** The whole idea in a sentence or two, read during the countdown. */
  how: string;
  /** What the space bar does, when it is not a jump, and whether that is the only key. */
  space?: string;
  still?: boolean;
  /** The keys are those of a race, abilities and all. */
  drive?: boolean;
  /** What is counted, for one and for more. Leave out when the last one left wins. */
  unit?: [string, string];
  /** Only a battle has any use for what everyone has drafted. */
  make: (seed: number, loadouts: Loadout[]) => Mini | Battle;
}
export const MINIS = {
  battle: { name: 'Platform Battle', how: 'Knock everyone off with your abilities and the weapons in yellow boxes. The rim falls away. Three lives.', drive: true, make: (s, loadouts) => new Battle(makeArena(s), loadouts, s) },
  panic: { name: 'Color Panic', how: 'Get to the color that is called before every other tile drops. Three lives.', make: (s) => new Panic(s) },
  potato: { name: 'Hot Potato', how: 'Whoever holds the bomb when it blows is out. Touch someone to hand it over.', make: (s) => new Potato(s) },
  skip: { name: 'Bar Hop', how: 'Jump the sweeping bar. It speeds up and turns back without asking. Three lives.', make: (s) => new Skip(s) },
  paint: { name: 'Paint Party', how: 'Roll over tiles to paint them. Buckets make a big splash. Most tiles wins.', unit: ['tile', 'tiles'], make: (s) => new Paint(s) },
  candy: { name: 'Candy Rain', how: 'Grab the candy. Stars are worth three. A bomb costs you three.', unit: ['candy', 'candies'], make: (s) => new Candy(s) },
  eggs: { name: 'Egg Heist', how: 'Bring eggs home, one at a time. Rob other nests, and ram whoever robs yours.', unit: ['point', 'points'], make: (s) => new Eggs(s) },
  ice: { name: 'Thin Ice', how: 'Keep moving! The ice breaks behind you, and takes longer and longer to freeze again. Three lives.', make: (s) => new Ice(s) },
  cannons: { name: 'Cannon Alley', how: 'A glowing cannon is about to fire straight across. Get out of the way. Three lives.', make: (s) => new Cannons(s) },
  snow: { name: 'Snowball Fight', how: 'Throw snowballs the way you face. Every hit is a point. Hide behind the snowmen.', space: 'Throw', unit: ['hit', 'hits'], make: (s) => new Snow(s) },
  crown: { name: 'Crown Thief', how: 'A point for every second you wear the crown. Touch whoever has it to steal it.', unit: ['point', 'points'], make: (s) => new Crown(s) },
  beach: { name: 'Beach Bash', how: 'Keep beach balls out of the goal in your color. Knock them into the others.', unit: ['point', 'points'], make: (s) => new Beach(s) },
  balloon: { name: 'Balloon Bounce', how: 'Every pump is a point, unless your balloon bursts. It trembles when it is close. Five rounds.', space: 'Pump', still: true, unit: ['point', 'points'], make: (s) => new Balloon(s) },
} as const satisfies Record<string, MiniDef>;
export type MiniId = keyof typeof MINIS;
export const MINI_IDS = Object.keys(MINIS) as MiniId[];
export const miniDef = (id: MiniId): MiniDef => MINIS[id];

/** Which game follows a round. A match plays each one before any comes back. */
export const miniFor = (seed: number, round: number): MiniId => comingUp(seed, round)[0];
/** Every game that could still have come up after this round, in no telling order. */
export function minisLeft(seed: number, round: number): MiniId[] {
  const left = comingUp(seed, round);
  return MINI_IDS.filter((id) => left.includes(id));
}
/** This round's game, then those of the rounds after it until everything has been played. */
function comingUp(seed: number, round: number): MiniId[] {
  const n = MINI_IDS.length;
  const lap = Math.floor((round - 1) / n);
  const bag = (k: number) => new Rng(seed + k * 5179 + 77).shuffle(MINI_IDS);
  const now = bag(lap);
  // A new lap must not open with the game the last one closed on. Only the very first bag is never touched, and one swap keeps its last game in place.
  if (lap > 0 && now[0] === bag(lap - 1)[n - 1]) [now[0], now[1]] = [now[1], now[0]];
  return now.slice((round - 1) % n);
}
