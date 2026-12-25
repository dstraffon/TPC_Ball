import { Difficulty } from '../sim/bot';
import { MatchData, ROUNDS, Rounds } from '../sim/match';
import { RaceEvent } from '../sim/race';
import { UPGRADES } from '../sim/upgrades';

/** Raise this whenever the messages or the race rules change, so mismatched copies refuse to mix. */
export const VERSION = 10;
export const NAME_LENGTH = 12;

export type Phase = 'lobby' | 'race' | 'results' | 'draft' | 'champion';
export interface Seat {
  name: string;
  human: boolean;
}

/** Everything a guest needs to show the right screen, whenever they arrive. */
export interface Sync {
  t: 'sync';
  phase: Phase;
  you: number;
  seats: Seat[];
  difficulty: Difficulty;
  /** What the next match will be made of. */
  rounds: Rounds;
  raceId: number;
  match: MatchData;
  /** Finishing times, or null for did not finish. */
  times: (number | null)[];
  /** Seconds left for the current pick. */
  pickLeft: number;
}
export type FromHost = Sync | { t: 'events'; raceId: number; events: RaceEvent[] } | { t: 'note'; text: string } | { t: 'refused'; why: string };
export type FromGuest = { t: 'hello'; version: number; name: string } | { t: 'pick'; id: string };

export const cleanName = (s: unknown) =>
  String(s ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, NAME_LENGTH).trim() || 'Player';

/** Throws unless a sync only holds values the screens can safely show. */
export function checkSync(s: Sync): Sync {
  const seat = (i: unknown) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < s.seats.length;
  const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
  const upgrade = (id: string) => Object.hasOwn(UPGRADES, id);
  const m = s.match;
  const ok =
    s.seats.length === 4 && seat(s.you) && num(s.raceId) && num(s.pickLeft) && ROUNDS.includes(s.rounds) &&
    num(m.seed) && num(m.round) && ROUNDS.includes(m.rounds) && m.history.length <= 50 && m.history.every((o) => o.length === 4 && o.every(seat) && new Set(o).size === 4) &&
    s.times.every((t) => t === null || num(t)) && m.loadouts.length === 4 &&
    m.loadouts.every((l) => l.actives.length <= 5 && l.actives.every((a) => upgrade(a.id) && num(a.level)) && Object.entries(l.passives).every(([k, n]) => upgrade(k) && num(n))) &&
    (!m.draft || (m.draft.options.every(upgrade) && m.draft.picks.every(upgrade) && m.draft.order.every(seat)));
  if (!ok) throw new Error('Bad message from host');
  s.seats = s.seats.map((q) => ({ name: cleanName(q.name), human: !!q.human }));
  return s;
}
