import { Style, cleanStyle } from '../racers';
import { Best, RecordNews, isBest } from '../records';
import { Difficulty } from '../sim/bot';
import { themeNamed } from '../render/theme';
import { MatchData, PLAYS, Play, SIZES, TARGETS, Target } from '../sim/match';
import { MINIS } from '../sim/mini';
import { RaceEvent } from '../sim/race';
import { UPGRADES } from '../sim/upgrades';

/** Raise this whenever the messages or the race rules change, so mismatched copies refuse to mix. */
export const VERSION = 36;
export const NAME_LENGTH = 12;

export type Phase = 'lobby' | 'spin' | 'race' | 'results' | 'draft' | 'champion';
export interface Seat {
  name: string;
  human: boolean;
  /** What they picked in the garage, or null for the seat's usual look. */
  style?: Style | null;
}

/** Everything a guest needs to show the right screen, whenever they arrive. */
export interface Sync {
  t: 'sync';
  phase: Phase;
  you: number;
  seats: Seat[];
  difficulty: Difficulty;
  /** The rules of the next match. */
  play: Play;
  target: Target;
  maps: string[];
  /** Whether bots take the seats that nobody sits in. If not, a match is only for whoever is there. */
  fill: boolean;
  raceId: number;
  match: MatchData;
  /** Finishing times, or null for did not finish. */
  times: (number | null)[];
  /** The course record after the latest race, or null if there is none or it was no race. */
  record: RecordNews | null;
  /** Seconds left for the current pick. */
  pickLeft: number;
  /** Seconds since the wheel or the slot machine started, while it is on. */
  spun: number;
}
export type FromHost = Sync | { t: 'events'; raceId: number; events: RaceEvent[] } | { t: 'note'; text: string } | { t: 'refused'; why: string };
export type FromGuest = { t: 'hello'; version: number; name: string; style: Style | null } | { t: 'style'; style: Style } | { t: 'pick'; id: string };

export const cleanName = (s: unknown) =>
  String(s ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, NAME_LENGTH).trim() || 'Player';

/** Throws unless a sync only holds values the screens can safely show. */
export function checkSync(s: Sync): Sync {
  const m = s.match;
  // In the lobby, the match is still the last one, which others may have played.
  const n = m.loadouts.length;
  const sized = (k: number) => SIZES.some((x) => x === k);
  const seat = (i: unknown) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < n;
  const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
  const upgrade = (id: string) => Object.hasOwn(UPGRADES, id);
  const distinct = (o: number[]) => o.every(seat) && new Set(o).size === o.length;
  const everyone = (o: number[]) => o.length === n && distinct(o);
  const places = (names: string[]) => new Set(names).size === names.length && names.every(themeNamed);
  // In order, as later checks count on earlier ones. The names are for the log.
  const checks: [string, () => boolean][] = [
    ['size', () => sized(n) && sized(s.seats.length) && (s.phase === 'lobby' || s.seats.length === n)],
    ['seat', () => !!s.seats[s.you]],
    ['numbers', () => num(s.raceId) && num(s.pickLeft) && num(s.spun)],
    ['rules', () => PLAYS.includes(s.play) && TARGETS.includes(s.target) && places(s.maps)],
    ['match rules', () => num(m.seed) && num(m.round) && PLAYS.includes(m.play) && TARGETS.includes(m.target) && places(m.maps)],
    ['history', () => m.history.length <= 50 && m.history.every(everyone)],
    ['mini game history', () => m.minis.length <= (m.play === 'minis' ? 50 : m.history.length) && m.minis.every(everyone)],
    ['mini game', () => !m.mini || (Object.hasOwn(MINIS, m.mini.id) && (!m.mini.order || everyone(m.mini.order)) && m.mini.tally.length <= n && m.mini.tally.every(num))],
    ['times', () => s.times.every((t) => t === null || num(t))],
    ['record', () => s.record === null || (isBest(s.record.best) && (s.record.old === null || isBest(s.record.old)))],
    ['upgrades', () => m.loadouts.every((l) => l.actives.length <= 5 && l.actives.every((a) => upgrade(a.id) && num(a.level)) && Object.entries(l.passives).every(([k, n]) => upgrade(k) && num(n)))],
    ['level', () => m.level === null || ('mini' in m.level ? Object.hasOwn(MINIS, m.level.mini) : !!themeNamed(m.level.place))],
    ['sudden death', () => !m.sudden || (m.sudden.racers.length > 1 && distinct(m.sudden.racers) && (!m.sudden.order || (m.sudden.order.length === m.sudden.racers.length && distinct(m.sudden.order) && m.sudden.order.every((i) => m.sudden!.racers.includes(i)))))],
    ['draft', () => !m.draft || (m.draft.options.every(upgrade) && m.draft.picks.every(upgrade) && m.draft.order.every(seat))],
  ];
  const bad = checks.find(([, fine]) => !fine());
  if (bad) throw new Error(`Bad message from host: ${bad[0]}`);
  s.fill = !!s.fill;
  s.seats = s.seats.map((q) => ({ name: cleanName(q.name), human: !!q.human, style: cleanStyle(q.style) }));
  if (s.record) {
    const tidy = (b: Best): Best => ({ time: b.time, name: b.name && cleanName(b.name) });
    s.record = { best: tidy(s.record.best), old: s.record.old && tidy(s.record.old), fresh: !!s.record.fresh };
  }
  return s;
}
