import { makeArena } from './arena';
import { Battle } from './battle';
import { Balloon } from './minis/balloon';
import { Beach } from './minis/beach';
import { Candy } from './minis/candy';
import { Cannons } from './minis/cannons';
import { CopyCat } from './minis/copycat';
import { Count } from './minis/count';
import { Crown } from './minis/crown';
import { Eggs } from './minis/eggs';
import { Flags } from './minis/flags';
import { Golf } from './minis/golf';
import { Ice } from './minis/ice';
import { Mash } from './minis/mash';
import { Mini } from './minis/base';
import { Owl } from './minis/owl';
import { Paint } from './minis/paint';
import { Panic } from './minis/panic';
import { Potato } from './minis/potato';
import { Quick } from './minis/quick';
import { Skip } from './minis/skip';
import { Snow } from './minis/snow';
import { Soccer } from './minis/soccer';
import { Trivia } from './minis/trivia';
import { Tug } from './minis/tug';
import { Rng } from './rng';
import { Loadout } from './upgrades';

export { TeamMini, sidesFor } from './minis/team';
export { INTRO, Mini, MiniBot, isMini } from './minis/base';

/**
 * The mini games that can come up between rounds. To add one, put its rules and
 * its bots in `minis/`, its looks in `render/minis.ts`, and a line in here.
 */
export interface MiniDef {
  name: string;
  /** The whole idea in a sentence or two, read during the countdown. */
  how: string;
  /** What the space bar does, when it is not a jump. Empty when it does nothing. */
  space?: string;
  /** What to say about the direction keys, when they do something out of the ordinary. */
  move?: string;
  /** Which of W, A, S and D matter, when not all do. */
  keys?: string;
  /** The direction keys do nothing. */
  still?: boolean;
  /** The keys are those of a race, abilities and all. */
  drive?: boolean;
  /** What is counted, for one and for more. Leave out when the last one left wins. */
  unit?: [string, string];
  /** Two teams. The winning side drafts first. */
  team?: boolean;
  /** One loadout for each racer. Only a battle has any use for what is in them. */
  make: (seed: number, loadouts: Loadout[]) => Mini | Battle;
}
export const MINIS = {
  battle: { name: 'Platform Battle', how: 'Knock everyone off with your abilities and the weapons in yellow boxes. The rim falls away. Three lives.', drive: true, make: (s, all) => new Battle(makeArena(s), all, s) },
  panic: { name: 'Color Panic', how: 'Get to the color that is called before every other tile drops. Three lives.', make: (s, all) => new Panic(s, all.length) },
  potato: { name: 'Hot Potato', move: 'to drive and turn', how: 'Whoever holds the bomb when it blows is out. Touch someone to hand it over. It cannot go straight back.', make: (s, all) => new Potato(s, all.length) },
  skip: { name: 'Bar Hop', how: 'Jump the sweeping bar. It speeds up and turns back without asking. Three lives.', make: (s, all) => new Skip(s, all.length) },
  paint: { name: 'Paint Party', how: 'Roll over tiles to paint them. Buckets make a big splash. Most tiles wins.', unit: ['tile', 'tiles'], make: (s, all) => new Paint(s, all.length) },
  candy: { name: 'Candy Rain', how: 'Grab the candy. Stars are worth three. A bomb costs you three.', unit: ['candy', 'candies'], make: (s, all) => new Candy(s, all.length) },
  eggs: { name: 'Egg Heist', move: 'to drive and turn', how: 'Bring eggs home, one at a time. Rob other nests, and ram whoever robs yours.', unit: ['point', 'points'], make: (s, all) => new Eggs(s, all.length) },
  ice: { name: 'Thin Ice', how: 'Keep moving! The ice breaks behind you, and takes longer and longer to freeze again. Three lives.', make: (s, all) => new Ice(s, all.length) },
  cannons: { name: 'Cannon Alley', how: 'A glowing cannon is about to fire straight across. Get out of the way. Three lives.', make: (s, all) => new Cannons(s, all.length) },
  snow: { name: 'Snowball Fight', move: 'to drive and turn', how: 'Throw snowballs the way you face. A hit earns a point, and getting hit costs you one. Snowballs can break each other.', space: 'Throw', unit: ['point', 'points'], make: (s, all) => new Snow(s, all.length) },
  crown: { name: 'Crown Thief', move: 'to drive and turn', how: 'A point for every second you wear the crown. Touch whoever has it to steal it, and jump up the platforms to get away.', unit: ['point', 'points'], make: (s, all) => new Crown(s, all.length) },
  beach: { name: 'Beach Bash', how: 'Keep beach balls out of the goal in your color. Knock them into the others.', unit: ['point', 'points'], make: (s, all) => new Beach(s, all.length) },
  balloon: { name: 'Balloon Bounce', how: 'Every pump is a point, unless your balloon bursts. It trembles when it is close. Nobody sees the others until the round ends.', space: 'Pump', still: true, unit: ['point', 'points'], make: (s, all) => new Balloon(s, all.length) },
  mash: { name: 'Button Basher', how: 'Hammer the space bar! Every press lifts your rocket. Three heats, and every press counts.', space: 'Hammer it', still: true, unit: ['press', 'presses'], make: (s, all) => new Mash(s, all.length) },
  count: { name: 'Critter Count', how: 'Count the animals you are asked for as they rush past. The closer your number, the more points.', space: 'Add one', keys: 'S', move: 'Take one back', unit: ['point', 'points'], make: (s, all) => new Count(s, all.length) },
  quick: { name: 'Quick Draw', how: 'Press Space as soon as the lamp turns green. Too early and you are out for that round. Other colors are a trick.', space: 'Draw', still: true, unit: ['point', 'points'], make: (s, all) => new Quick(s, all.length) },
  copycat: { name: 'Copy Cat', how: 'Watch the arrows light up, then repeat them in the same order. One mistake ends your turn.', space: '', unit: ['point', 'points'], make: (s, all) => new CopyCat(s, all.length) },
  owl: { name: 'Night Owl', how: 'Sneak across the floor and back while the owl sleeps. If it catches you touching a key, you go back to the start.', unit: ['crossing', 'crossings'], make: (s, all) => new Owl(s, all.length) },
  soccer: { name: 'Soccer', move: 'to drive and turn', how: 'Two teams. Push the ball into their goal, or kick it when you are close. First to five goals.', space: 'Kick', team: true, unit: ['point', 'points'], make: (s, all) => new Soccer(s, all.length) },
  flags: { name: 'Flag Heist', move: 'to drive and turn', how: 'Two teams. Grab their flag and bring it home. Touch whoever carries yours to get it back.', team: true, unit: ['point', 'points'], make: (s, all) => new Flags(s, all.length) },
  tug: { name: 'Tug of War', how: 'Two teams. Press Space on the beat of the drum. If your whole team hits it, you pull harder. Best of three.', space: 'Pull', still: true, team: true, unit: ['point', 'points'], make: (s, all) => new Tug(s, all.length) },
  golf: { name: 'Mini Golf', keys: 'AD', move: 'Aim', how: 'You are the golf ball! Three holes, all at once. The fewer strokes you need, the more points.', space: 'Hold, then let go', unit: ['point', 'points'], make: (s, all) => new Golf(s, all.length) },
  trivia: { name: 'Ancient Trivia', move: 'One for each answer', how: 'Six tricky questions about Dota 2. Pick the right answer, and be quick: fast answers pay up to five points.', space: '', unit: ['point', 'points'], make: (s, all) => new Trivia(s, all.length) },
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
