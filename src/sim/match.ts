import { MiniId, miniDef, miniFor, sidesFor } from './mini';
import { Rng } from './rng';
import {
  ACTIVE_IDS, DraftEffect, Loadout, PASSIVE_IDS, UpgradeId, applyUpgrade, emptyLoadout,
} from './upgrades';

/** What each finishing place earns, first place first. */
export const POINTS = [10, 7, 4, 2, 1];
/** The same for a mini game between races: a little extra, never enough to outweigh a race. */
export const MINI_POINTS = [3, 2, 1, 0, 0];
/** The Nutback Bonus: extra points for winning a race from this far or further behind the leader. */
export const NUTBACK = { gap: 10, points: 5 };
/** The match ends after a race with one player this far. Mini games only end it when there are no races, and two or more at once settle it in a sudden death race. The host or solo player picks one. */
export const TARGETS = [30, 50, 70, 100, 150] as const;
export type Target = (typeof TARGETS)[number];
export const USUAL_TARGET: Target = 70;
/** How many can race, bots included. */
export const SIZES = [2, 3, 4, 5] as const;
export type Size = (typeof SIZES)[number];
export const USUAL_SIZE: Size = 4;
/**
 * What a match is made of. 'both': races, each followed by a mini game that decides who drafts first.
 * 'races': whoever came last drafts first. 'minis': one mini game after another, paid like races, and no drafts.
 */
export const PLAYS = ['both', 'races', 'minis'] as const;
export type Play = (typeof PLAYS)[number];

/** Different upgrades, about half of each type: one for each player, so whoever picks last gets what is left. */
export function rollDraft(rng: Rng, players: number): UpgradeId[] {
  const actives = rng.chance(0.5) ? Math.ceil(players / 2) : Math.floor(players / 2);
  return rng.shuffle<UpgradeId>([
    ...rng.shuffle(ACTIVE_IDS).slice(0, actives),
    ...rng.shuffle(PASSIVE_IDS).slice(0, players - actives),
  ]);
}

/** One thing picked from the level select, to play on its own: a race in a place, by its name, or a mini game. `free` is a drive there without rivals, to practice. */
export type Level = { place: string; free?: true } | { mini: MiniId };

/** The mini game of a round. */
export interface MiniRound {
  id: MiniId;
  /** Racer ids from first to last, once it has been played. */
  order: number[] | null;
  /** Points, or the second in which each went out, with -1 for never. */
  tally: number[];
}

/** The race between everyone who got to the target together. Whoever wins it wins the match, whatever the points say. */
export interface Sudden {
  /** Who is in it. The others watch. */
  racers: number[];
  /** The same racers from first to last, once it has been run. */
  order: number[] | null;
}

export interface Draft {
  options: UpgradeId[];
  /** Racer ids in picking order. */
  order: number[];
  /** picks[i] is what order[i] took. */
  picks: UpgradeId[];
}

/** A match as plain data, for sending to other players. */
export interface MatchData {
  seed: number;
  round: number;
  play: Play;
  target: Target;
  /** The names of the places to race in, or none for all of them. */
  maps: string[];
  /** The finishing order of every race so far. Scores follow from it, and from `minis`. */
  history: number[][];
  /** The finishing order of the mini game of each round, if they are on. */
  minis: number[][];
  loadouts: Loadout[];
  draft: Draft | null;
  mini: MiniRound | null;
  level: Level | null;
  sudden: Sudden | null;
}

/** Everything that carries over between races. */
export class Match {
  history: number[][] = [];
  minis: number[][] = [];
  loadouts: Loadout[];
  round = 1;
  draft: Draft | null = null;
  /** Set from the start of a mini game until the next round. */
  mini: MiniRound | null = null;
  /** Set when this is no match at all, but a single race or mini game from the level select. Then there are no points. */
  level: Level | null = null;
  /** Set from the start of a sudden death race, which is always the last round. */
  sudden: Sudden | null = null;
  private rng: Rng;

  constructor(public players: number, public seed: number, public play: Play = 'races', public target: Target = USUAL_TARGET, public maps: string[] = []) {
    this.rng = new Rng(seed);
    this.loadouts = Array.from({ length: players }, emptyLoadout);
    if (play === 'minis') this.startMini();
  }

  /** A single race or mini game. The same seed gives the same road. */
  static single(players: number, seed: number, level: Level): Match {
    const m = new Match(players, seed, 'mini' in level ? 'minis' : 'races');
    m.level = level;
    if (m.mini && 'mini' in level) m.mini.id = level.mini;
    return m;
  }

  save(): MatchData {
    const { seed, round, play, target, maps, history, minis, loadouts, draft, mini, level, sudden } = this;
    return { seed, round, play, target, maps, history, minis, loadouts, draft, mini, level, sudden };
  }

  static load(d: MatchData): Match {
    const m = new Match(d.loadouts.length, d.seed, d.play, d.target, d.maps);
    m.round = d.round;
    m.history = d.history;
    m.minis = d.minis;
    m.loadouts = d.loadouts;
    m.draft = d.draft;
    m.mini = d.mini;
    m.level = d.level;
    m.sudden = d.sudden;
    return m;
  }

  trackSeed(): number {
    return (this.seed * 1000003 + this.round * 7907) >>> 0;
  }

  /** Records a finishing order. Returns the champion's id, or -1. */
  finishRace(order: number[]): number {
    // Sudden death pays no points.
    if (this.sudden) this.sudden.order = order.filter((i) => this.sudden!.racers.includes(i));
    else this.history.push(order);
    return this.champion();
  }

  /** The finishing orders of what the match is mainly about, one for each round. */
  get rounds(): number[][] {
    return this.play === 'minis' ? this.minis : this.history;
  }
  /** What each place in a mini game earns. */
  get miniPoints(): number[] {
    return this.play === 'minis' ? POINTS : MINI_POINTS;
  }

  get lastOrder(): number[] {
    return this.rounds.at(-1) ?? [];
  }

  /** Total points by racer id, and who earned the Nutback Bonus in each round, or -1. */
  private tally() {
    const scores = this.loadouts.map(() => 0);
    if (this.play === 'minis') for (const order of this.minis) order.forEach((id, place) => (scores[id] += POINTS[place]));
    const nutbacks = this.history.map((order, r) => {
      const [first] = order;
      const earned = Math.max(...scores) - scores[first] >= NUTBACK.gap;
      order.forEach((id, place) => (scores[id] += POINTS[place]));
      if (earned) scores[first] += NUTBACK.points;
      this.minis[r]?.forEach((id, place) => (scores[id] += MINI_POINTS[place]));
      return earned ? first : -1;
    });
    return { scores, nutbacks };
  }
  /** Total points, by racer id. */
  scores(): number[] {
    return this.tally().scores;
  }
  /** Who earned the Nutback Bonus in each round so far, or -1. */
  nutbacks(): number[] {
    return this.tally().nutbacks;
  }
  /** Far enough behind that winning the round now on earns the Nutback Bonus. */
  trailing(id: number): boolean {
    if (this.sudden) return false;
    const scores = this.scores();
    return Math.max(...scores) - scores[id] >= NUTBACK.gap;
  }

  /** Racer ids from first to last overall. Sudden death goes before points. Level on points, more wins counts, then more 2nd places and so on, then the latest round. */
  standings(): number[] {
    const scores = this.scores();
    const places = scores.map((_, id) => POINTS.map((_, place) => this.rounds.filter((order) => order[place] === id).length));
    const last = this.sudden?.order ?? [];
    const rank = (id: number) => (last.includes(id) ? last.indexOf(id) : last.length);
    return scores.map((_, id) => id).sort((a, b) => {
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      if (scores[a] !== scores[b]) return scores[b] - scores[a];
      const place = POINTS.findIndex((_, p) => places[a][p] !== places[b][p]);
      return place >= 0 ? places[b][place] - places[a][place] : this.lastOrder.indexOf(a) - this.lastOrder.indexOf(b);
    });
  }

  champion(): number {
    if (this.sudden) return this.sudden.order?.[0] ?? -1;
    const there = this.contenders();
    return there.length === 1 ? there[0] : -1;
  }
  /** Everyone at the target, best first. Nobody is right after a mini game that comes between races: a match is won on a race. */
  private contenders(): number[] {
    if (this.play !== 'minis' && this.minis.length >= this.history.length) return [];
    const scores = this.scores();
    return this.standings().filter((i) => scores[i] >= this.target);
  }
  /** More than one player got to the target, so a race between them comes next. */
  get suddenDue(): boolean {
    return !this.sudden && this.contenders().length > 1;
  }
  startSudden() {
    this.sudden = { racers: this.contenders(), order: null };
    this.draft = this.mini = null;
    this.round++;
  }

  /** A race has just ended: is there a mini game to play before the draft? */
  get miniDue(): boolean {
    return this.play === 'both' && !this.mini && this.champion() < 0 && !this.suddenDue;
  }
  startMini() {
    this.mini = { id: miniFor(this.seed, this.round), order: null, tally: [] };
  }
  finishMini(order: number[], tally: number[]) {
    if (!this.mini) return;
    Object.assign(this.mini, { order, tally });
    this.minis[this.round - 1] = order;
  }

  /** Everyone who shares the first place of the round's latest game: one racer, or a whole side of a team game. Best first. */
  get winners(): number[] {
    const [order, sides] = this.sided();
    return sides ? order.filter((i) => sides[i] === sides[order[0]]) : order.slice(0, 1);
  }
  /** The same for last place. */
  get losers(): number[] {
    const [order, sides] = this.sided();
    return sides ? order.filter((i) => sides[i] !== sides[order[0]]) : order.slice(-1);
  }
  private sided(): [number[], number[] | null] {
    if (!this.mini?.order) return [this.sudden?.order ?? this.lastOrder, null];
    return [this.mini.order, miniDef(this.mini.id).team ? sidesFor(this.trackSeed(), this.players) : null];
  }

  startDraft(): Draft {
    this.draft = { options: rollDraft(this.rng, this.players), order: this.mini?.order?.slice() ?? this.lastOrder.slice().reverse(), picks: [] };
    return this.draft;
  }

  /** Whose pick it is, or -1 when the draft is done. */
  picker(): number {
    const d = this.draft;
    return d && d.picks.length < d.order.length ? d.order[d.picks.length] : -1;
  }

  available(): UpgradeId[] {
    return this.draft ? this.draft.options.filter((o) => !this.draft!.picks.includes(o)) : [];
  }

  pick(id: UpgradeId): DraftEffect | null {
    const who = this.picker();
    if (who < 0 || !this.available().includes(id)) return null;
    this.draft!.picks.push(id);
    return applyUpgrade(this.loadouts[who], id);
  }

  nextRound() {
    this.draft = this.mini = null;
    this.round++;
    if (this.play === 'minis') this.startMini();
  }
}
