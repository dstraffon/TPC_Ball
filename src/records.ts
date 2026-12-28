/**
 * The best time anyone has set on each course, kept in this browser. Roads are
 * new every race, so a course is an environment. Only people set records, not
 * bots. In a lobby the host's records count, and guests keep a copy of what
 * they see.
 */

export interface Best {
  /** Seconds. */
  time: number;
  /** Who set it, or empty for whoever plays here alone and never gave a name. */
  name: string;
}
/** What a race did to the record of its course. */
export interface RecordNews {
  /** The record as it stands now. */
  best: Best;
  /** The record from before, if this race broke or set it and there was one. */
  old: Best | null;
  /** This race set it. */
  fresh: boolean;
}

/** Change this when courses get clearly longer, shorter, faster or slower, so that old times stop counting. */
const KEY = 'tpc-ball-records-1';

/** Compares a race with the record. `runs` are the people who finished. Null while there is no record at all. */
export function judge(old: Best | null, runs: readonly Best[]): RecordNews | null {
  const fastest = runs.reduce<Best | null>((a, b) => (a && a.time <= b.time ? a : b), null);
  if (fastest && (!old || fastest.time < old.time)) return { best: fastest, old, fresh: true };
  return old && { best: old, old: null, fresh: false };
}

export const isBest = (b: unknown): b is Best => {
  const { time, name } = (b ?? {}) as Partial<Best>;
  return typeof time === 'number' && Number.isFinite(time) && time > 0 && typeof name === 'string';
};

function load(): Map<string, Best> {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return new Map(Object.entries(all ?? {}).filter((e): e is [string, Best] => isBest(e[1])));
  } catch {
    return new Map();
  }
}

/** The record of a course, if there is one. */
export const best = (course: string): Best | null => load().get(course) ?? null;

/** Compares a race with the record of its course, and keeps the record if it was broken. */
export function enter(course: string, runs: readonly Best[]): RecordNews | null {
  const all = load();
  const news = judge(all.get(course) ?? null, runs);
  if (news?.fresh) {
    all.set(course, news.best);
    try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(all))); } catch { /* Private windows may refuse. */ }
  }
  return news;
}
