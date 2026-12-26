import { beforeEach, describe, expect, it, vi } from 'vitest';
import { enter, judge } from '../src/records';
import { recordMarkup } from '../src/ui/record';

const run = (time: number, name = 'Sam') => ({ time, name });

describe('course records', () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  });
  it('go to the fastest person, and only for a faster time', () => {
    expect(judge(null, [])).toBeNull();
    expect(judge(null, [run(80), run(75, 'Kim')])).toEqual({ best: run(75, 'Kim'), old: null, fresh: true });
    expect(judge(run(75), [run(75, 'Kim')])).toEqual({ best: run(75), old: null, fresh: false });
    expect(judge(run(75), [])).toEqual({ best: run(75), old: null, fresh: false });
    expect(judge(run(75), [run(74, 'Kim')])).toEqual({ best: run(74, 'Kim'), old: run(75), fresh: true });
  });
  it('are kept for each course', () => {
    enter('Lost Jungle', [run(80)]);
    enter('Neon City', [run(70)]);
    expect(enter('Lost Jungle', [run(75, 'Kim')])).toEqual({ best: run(75, 'Kim'), old: run(80), fresh: true });
    expect(enter('Lost Jungle', [])!.best).toEqual(run(75, 'Kim'));
    expect(enter('Neon City', [])!.best).toEqual(run(70));
  });
  it('survive a browser that holds rubbish or refuses to store anything', () => {
    for (const junk of ['{', 'null', '{"Lost Jungle":{"time":"fast"}}']) {
      vi.stubGlobal('localStorage', { getItem: () => junk, setItem: () => { throw new Error('full'); } });
      expect(enter('Lost Jungle', [run(80)])).toEqual({ best: run(80), old: null, fresh: true });
    }
  });
  it('only get the plaque when an earlier one is beaten', () => {
    const show = (old: number | null, time: number) => recordMarkup(judge(old ? run(old) : null, [run(time, '')]), 'Lost Jungle', (s) => s, 'you');
    expect(show(null, 80)).toContain('First record');
    expect(show(70, 80)).toContain('70.00 s');
    expect(show(70, 80)).not.toContain('New course record!');
    expect(show(80, 70)).toContain('New course record!');
    expect(show(80, 70)).toContain('you in Lost Jungle');
  });
});
