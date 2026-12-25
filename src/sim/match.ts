import { Rng } from './rng';
import {
  ACTIVE_IDS, DraftEffect, Loadout, PASSIVE_IDS, UpgradeId, applyUpgrade, emptyLoadout,
} from './upgrades';

export const WINS_NEEDED = 5;
export const DRAFT_SIZE = 5;

/** Five different upgrades with at least two of each type. */
export function rollDraft(rng: Rng): UpgradeId[] {
  const actives = rng.chance(0.5) ? 3 : 2;
  return rng.shuffle<UpgradeId>([
    ...rng.shuffle(ACTIVE_IDS).slice(0, actives),
    ...rng.shuffle(PASSIVE_IDS).slice(0, DRAFT_SIZE - actives),
  ]);
}

export interface Draft {
  options: UpgradeId[];
  /** Racer ids in picking order, last place first. */
  order: number[];
  /** picks[i] is what order[i] took. */
  picks: UpgradeId[];
}

/** A match as plain data, for sending to other players. */
export interface MatchData {
  seed: number;
  round: number;
  wins: number[];
  loadouts: Loadout[];
  lastOrder: number[];
  draft: Draft | null;
}

/** Everything that carries over between races. */
export class Match {
  wins: number[];
  loadouts: Loadout[];
  round = 1;
  lastOrder: number[] = [];
  draft: Draft | null = null;
  private rng: Rng;

  constructor(public players: number, public seed: number) {
    this.rng = new Rng(seed);
    this.wins = Array(players).fill(0);
    this.loadouts = Array.from({ length: players }, emptyLoadout);
  }

  save(): MatchData {
    const { seed, round, wins, loadouts, lastOrder, draft } = this;
    return { seed, round, wins, loadouts, lastOrder, draft };
  }

  static load(d: MatchData): Match {
    const m = new Match(d.wins.length, d.seed);
    m.round = d.round;
    m.wins = d.wins;
    m.loadouts = d.loadouts;
    m.lastOrder = d.lastOrder;
    m.draft = d.draft;
    return m;
  }

  trackSeed(): number {
    return (this.seed * 1000003 + this.round * 7907) >>> 0;
  }

  /** Records a finishing order. Returns the champion's id, or -1. */
  finishRace(order: number[]): number {
    this.lastOrder = order;
    this.wins[order[0]]++;
    return this.champion();
  }

  champion(): number {
    return this.wins.findIndex((w) => w >= WINS_NEEDED);
  }

  startDraft(): Draft {
    this.draft = { options: rollDraft(this.rng), order: this.lastOrder.slice().reverse(), picks: [] };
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
    this.draft = null;
    this.round++;
  }
}
