import { MiniId, miniFor } from './mini';
import { Rng } from './rng';
import {
  ACTIVE_IDS, DraftEffect, Loadout, PASSIVE_IDS, UpgradeId, applyUpgrade, emptyLoadout,
} from './upgrades';

/** What each finishing place earns, first place first. */
export const POINTS = [10, 7, 4, 2];
/** The match ends after the race in which someone gets this far. */
export const POINTS_TO_WIN = 50;
export const DRAFT_SIZE = 5;
/** What a match is made of. In a mix, every third round is a battle, starting with the second. */
export const ROUNDS = ['mix', 'races', 'battles'] as const;
export type Rounds = (typeof ROUNDS)[number];
/** Who drafts first: whoever came last, or whoever wins a mini game. */
export const DRAFT_BY = ['place', 'mini'] as const;
export type DraftBy = (typeof DRAFT_BY)[number];
export const battleIn = (rounds: Rounds, round: number) => rounds === 'battles' || (rounds === 'mix' && round % 3 === 2);

/** Five different upgrades with at least two of each type. */
export function rollDraft(rng: Rng): UpgradeId[] {
  const actives = rng.chance(0.5) ? 3 : 2;
  return rng.shuffle<UpgradeId>([
    ...rng.shuffle(ACTIVE_IDS).slice(0, actives),
    ...rng.shuffle(PASSIVE_IDS).slice(0, DRAFT_SIZE - actives),
  ]);
}

/** The mini game before a draft. */
export interface MiniRound {
  id: MiniId;
  /** Racer ids from first to last, once it has been played. */
  order: number[] | null;
  /** Points, or the second in which each went out, with -1 for never. */
  tally: number[];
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
  rounds: Rounds;
  draftBy: DraftBy;
  /** The finishing order of every race so far. Scores follow from it. */
  history: number[][];
  loadouts: Loadout[];
  draft: Draft | null;
  mini: MiniRound | null;
}

/** Everything that carries over between races. */
export class Match {
  history: number[][] = [];
  loadouts: Loadout[];
  round = 1;
  draft: Draft | null = null;
  /** Set from the start of a mini game until the next round. */
  mini: MiniRound | null = null;
  private rng: Rng;

  constructor(public players: number, public seed: number, public rounds: Rounds = 'mix', public draftBy: DraftBy = 'place') {
    this.rng = new Rng(seed);
    this.loadouts = Array.from({ length: players }, emptyLoadout);
  }

  save(): MatchData {
    const { seed, round, rounds, draftBy, history, loadouts, draft, mini } = this;
    return { seed, round, rounds, draftBy, history, loadouts, draft, mini };
  }

  static load(d: MatchData): Match {
    const m = new Match(d.loadouts.length, d.seed, d.rounds, d.draftBy);
    m.round = d.round;
    m.history = d.history;
    m.loadouts = d.loadouts;
    m.draft = d.draft;
    m.mini = d.mini;
    return m;
  }

  /** Whether this round, or another one, is a battle. */
  isBattle(round = this.round): boolean {
    return battleIn(this.rounds, round);
  }

  trackSeed(): number {
    return (this.seed * 1000003 + this.round * 7907) >>> 0;
  }

  /** Records a finishing order. Returns the champion's id, or -1. */
  finishRace(order: number[]): number {
    this.history.push(order);
    return this.champion();
  }

  get lastOrder(): number[] {
    return this.history.at(-1) ?? [];
  }

  /** Total points, by racer id. */
  scores(): number[] {
    return this.loadouts.map((_, id) => this.history.reduce((sum, order) => sum + POINTS[order.indexOf(id)], 0));
  }

  /** Racer ids from first to last overall. Level on points, more wins counts, then more 2nd places and so on, then the latest race. */
  standings(): number[] {
    const scores = this.scores();
    const places = scores.map((_, id) => POINTS.map((_, place) => this.history.filter((order) => order[place] === id).length));
    return scores.map((_, id) => id).sort((a, b) => {
      if (scores[a] !== scores[b]) return scores[b] - scores[a];
      const place = POINTS.findIndex((_, p) => places[a][p] !== places[b][p]);
      return place >= 0 ? places[b][place] - places[a][place] : this.lastOrder.indexOf(a) - this.lastOrder.indexOf(b);
    });
  }

  champion(): number {
    const [first] = this.standings();
    return this.scores()[first] >= POINTS_TO_WIN ? first : -1;
  }

  /** A round has just ended: is there a mini game to play before the draft? */
  get miniDue(): boolean {
    return this.draftBy === 'mini' && !this.mini && this.champion() < 0;
  }
  startMini() {
    this.mini = { id: miniFor(this.seed, this.round), order: null, tally: [] };
  }
  finishMini(order: number[], tally: number[]) {
    if (this.mini) Object.assign(this.mini, { order, tally });
  }

  startDraft(): Draft {
    this.draft = { options: rollDraft(this.rng), order: this.mini?.order?.slice() ?? this.lastOrder.slice().reverse(), picks: [] };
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
  }
}
