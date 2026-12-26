import { MiniId, miniFor } from './mini';
import { Rng } from './rng';
import {
  ACTIVE_IDS, DraftEffect, Loadout, PASSIVE_IDS, UpgradeId, applyUpgrade, emptyLoadout,
} from './upgrades';

/** What each finishing place earns, first place first. */
export const POINTS = [10, 7, 4, 2];
/** The same for a mini game: a little extra, never enough to outweigh a race. */
export const MINI_POINTS = [3, 2, 1, 0];
/** The Nutback Bonus: extra points for winning a race or battle from this far or further behind the leader. */
export const NUTBACK = { gap: 10, points: 5 };
/** The match ends after the race, battle or mini game in which someone gets this far. The host or solo player picks one. */
export const TARGETS = [30, 50, 70, 100, 150] as const;
export type Target = (typeof TARGETS)[number];
export const USUAL_TARGET: Target = 70;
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
  target: Target;
  /** The finishing order of every race and battle so far. Scores follow from it, and from `minis`. */
  history: number[][];
  /** The finishing order of the mini game after each round, if they are on. */
  minis: number[][];
  loadouts: Loadout[];
  draft: Draft | null;
  mini: MiniRound | null;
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
  private rng: Rng;

  constructor(public players: number, public seed: number, public rounds: Rounds = 'mix', public draftBy: DraftBy = 'place', public target: Target = USUAL_TARGET) {
    this.rng = new Rng(seed);
    this.loadouts = Array.from({ length: players }, emptyLoadout);
  }

  save(): MatchData {
    const { seed, round, rounds, draftBy, target, history, minis, loadouts, draft, mini } = this;
    return { seed, round, rounds, draftBy, target, history, minis, loadouts, draft, mini };
  }

  static load(d: MatchData): Match {
    const m = new Match(d.loadouts.length, d.seed, d.rounds, d.draftBy, d.target);
    m.round = d.round;
    m.history = d.history;
    m.minis = d.minis;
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

  /** Total points by racer id, and who earned the Nutback Bonus in each round, or -1. */
  private tally() {
    const scores = this.loadouts.map(() => 0);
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
    const scores = this.scores();
    return Math.max(...scores) - scores[id] >= NUTBACK.gap;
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
    return this.scores()[first] >= this.target ? first : -1;
  }

  /** A round has just ended: is there a mini game to play before the draft? */
  get miniDue(): boolean {
    return this.draftBy === 'mini' && !this.mini && this.champion() < 0;
  }
  startMini() {
    this.mini = { id: miniFor(this.seed, this.round), order: null, tally: [] };
  }
  finishMini(order: number[], tally: number[]) {
    if (!this.mini) return;
    Object.assign(this.mini, { order, tally });
    this.minis[this.history.length - 1] = order;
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
