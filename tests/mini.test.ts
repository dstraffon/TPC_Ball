import { describe, expect, it } from 'vitest';
import { checkSync } from '../src/net/protocol';
import { Predictor, RemoteInput, SNAPSHOT_EVERY, snapshot } from '../src/net/sync';
import { Match } from '../src/sim/match';
import { INTRO, MINIS, MINI_IDS, Mini, MiniBot, miniFor } from '../src/sim/mini';
import { Eggs, NESTS } from '../src/sim/minis/eggs';
import { Paint } from '../src/sim/minis/paint';
import { Panic } from '../src/sim/minis/panic';
import { Potato } from '../src/sim/minis/potato';
import { Skip } from '../src/sim/minis/skip';
import { Input, TICK, noInput } from '../src/sim/race';
import { v3 } from '../src/sim/vec';

const idle = () => [0, 1, 2, 3].map(noInput);
const run = (m: Mini, until: number, inputs: () => Input[] = idle) => {
  while (m.time < until && !m.over) m.step(inputs());
};

describe('mini games', () => {
  it.each(MINI_IDS)('%s ends in about a minute with a full order', (id) => {
    for (const seed of [3, 4, 5]) {
      const m = MINIS[id].make(seed);
      const bots = m.balls.map((_, i) => new MiniBot(i, seed, 'normal'));
      run(m, 200, () => bots.map((b) => b.think(m, TICK)));
      expect(m.over).toBe(true);
      expect(m.time).toBeLessThan(85);
      expect(m.order().slice().sort()).toEqual([0, 1, 2, 3]);
      for (const b of m.balls) expect(Number.isFinite(b.p.x + b.p.y + b.p.z)).toBe(true);
      const top = m.order()[0];
      if (m.kind === 'score') expect(m.tally[top]).toBe(Math.max(...m.tally));
      else expect(m.balls[top].finishTime).toBe(Math.max(...m.balls.map((b) => b.finishTime)));
    }
  });

  it.each(MINI_IDS)('%s ends even if nobody touches a key', (id) => {
    const m = MINIS[id].make(9);
    run(m, 200);
    expect(m.over).toBe(true);
  });

  it.each(MINI_IDS)('%s survives a trip through a snapshot and stays in step', (id) => {
    const a = MINIS[id].make(8);
    const bots = a.balls.map((_, i) => new MiniBot(i, 8, 'wild'));
    run(a, 21, () => bots.map((b) => b.think(a, TICK)));
    const b = MINIS[id].make(8);
    b.unpack(a.pack());
    expect(b.pack()).toEqual(a.pack());
    for (let i = 0; i < 400; i++) for (const m of [a, b]) m.step(idle());
    expect(b.pack()).toEqual(a.pack());
  });

  it.each(MINI_IDS)('%s keeps a guest in step with the host', (id) => {
    const [host, guest] = [MINIS[id].make(5), MINIS[id].make(5)];
    const p = new Predictor(guest, 1, 7);
    const remote = new RemoteInput();
    const bots = host.balls.map((_, i) => new MiniBot(i, 5, 'normal'));
    const wire: { at: number; go: () => void }[] = [];
    const errors: number[] = [];
    const seen = new Map<number, { x: number; z: number }>();
    let acc = 0;
    for (let now = 0; now < INTRO + 28 && !host.over; now += 1 / 60) {
      for (let i = 0; i < wire.length; i++) if (wire[i].at <= now) wire.splice(i--, 1)[0].go();
      for (let k = 0; k < 2; k++) {
        const inputs = bots.map((b, i) => (i === 1 ? remote.take(host.tick) : b.think(host, TICK)));
        host.step(inputs);
        host.events = [];
        const mine = seen.get(host.tick);
        const b = host.balls[1];
        if (mine && host.time > 0 && b.state === 'racing') errors.push(Math.hypot(mine.x - b.p.x, mine.z - b.p.z));
        if (host.tick % SNAPSHOT_EVERY === 0) {
          const buf = snapshot(host, 7, inputs, remote.margin(host.tick));
          expect(buf.byteLength).toBeLessThan(1150);
          wire.push({ at: now + 0.05, go: () => p.receive(buf) });
        }
      }
      for (acc += p.rate / 60; acc >= TICK; acc -= TICK) {
        const i = bots[1].think(guest, TICK);
        const key = (x: number) => (Math.abs(x) > 0.3 ? Math.sign(x) : 0);
        p.advance({ throttle: key(i.throttle), steer: key(i.steer), jump: i.jump, use: -1 });
        guest.events = [];
        seen.set(guest.tick, { ...guest.balls[1].p });
      }
      const packet = p.packet();
      wire.push({ at: now + 0.05, go: () => remote.receive(packet, 7, host.tick) });
    }
    errors.sort((a, b) => a - b);
    expect(errors.length).toBeGreaterThan(100);
    expect(errors[errors.length >> 1]).toBeLessThan(0.5);
  });

  it('panic drops everyone who is on the wrong color', () => {
    const m = new Panic(2);
    run(m, m.now.call + 0.1);
    const { color, tiles, drop } = m.now;
    const on = (want: boolean) => m.middle(tiles.findIndex((t) => (t === color) === want));
    m.balls.forEach((b, i) => Object.assign(b, { p: { ...on(i === 0), y: 1 }, v: v3() }));
    m.balls[1].shieldT = m.balls[2].shieldT = m.balls[3].shieldT = 9;
    run(m, drop + 1);
    expect(m.balls.map((b) => b.lives)).toEqual([3, 2, 2, 2]);
  });

  it('the potato goes to whoever is touched, and takes out the holder', () => {
    const m = new Potato(3);
    run(m, 2);
    const from = m.holder;
    const to = (from + 1) % 4;
    Object.assign(m.balls[to], { p: { ...m.balls[from].p, x: m.balls[from].p.x + 2 }, v: v3() });
    m.step(idle());
    expect(m.holder).toBe(to);
    m.fuse = 0.01;
    run(m, m.time + 1);
    expect(m.balls[to].lives).toBe(0);
    expect(m.order()[3]).toBe(to);
  });

  it('the bar misses those who jump it', () => {
    const m = new Skip(1);
    let hit = 0;
    while (m.time < 9) {
      const i = idle();
      // Racer 0 jumps in time and the others never do.
      const b = m.balls[0];
      const gap = Math.atan2(b.p.x, b.p.z) - m.directions()[0];
      const ahead = ((gap % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      i[0].jump = m.time > 0 && ahead < 0.6;
      m.step(i);
      hit += m.events.filter((e) => e.type === 'bonk' && e.ball === 0).length;
      m.events = [];
    }
    expect(hit).toBe(0);
    expect(Math.min(...m.balls.slice(1).map((b) => b.lives))).toBeLessThan(3);
  });

  it('paint and eggs count for their owner', () => {
    const p = new Paint(1);
    run(p, 0.1);
    expect(p.tally).toEqual([1, 1, 1, 1]);
    const e = new Eggs(1);
    run(e, 0.1);
    const b = e.balls[2];
    b.p = v3(0, 1, 0);
    e.step(idle());
    expect(e.carried(b)).toBeTruthy();
    b.p = { ...NESTS[2], y: 1 };
    e.step(idle());
    expect(e.tally).toEqual([0, 0, 1, 0]);
    // A rival who drives in walks off with it.
    e.balls[0].p = { ...NESTS[2], y: 1 };
    b.p = v3(0, 1, 9);
    e.step(idle());
    expect(e.tally[2]).toBe(0);
    expect(e.carried(e.balls[0])).toBeTruthy();
  });
});

describe('draft order', () => {
  it('follows the mini game when there is one', () => {
    const m = new Match(4, 1, 'mix', 'mini');
    m.finishRace([0, 1, 2, 3]);
    expect(m.miniDue).toBe(true);
    m.startMini();
    expect(m.miniDue).toBe(false);
    m.finishMini([2, 0, 3, 1], [5, 1, 9, 2]);
    expect(Match.load(m.save()).startDraft().order).toEqual([2, 0, 3, 1]);
    m.nextRound();
    expect(m.mini).toBeNull();
    const plain = new Match(4, 1);
    plain.finishRace([0, 1, 2, 3]);
    expect(plain.miniDue).toBe(false);
    expect(plain.startDraft().order).toEqual([3, 2, 1, 0]);
  });
  it('is not played for once the match is decided', () => {
    const m = new Match(4, 1, 'mix', 'mini');
    for (let i = 0; i < 5; i++) m.finishRace([0, 1, 2, 3]);
    expect(m.miniDue).toBe(false);
  });
  it('visits every game before one comes back, and never twice in a row', () => {
    for (let seed = 0; seed < 200; seed++) {
      const list = Array.from({ length: 18 }, (_, i) => miniFor(seed, i + 1));
      for (const lap of [0, 6, 12]) expect(new Set(list.slice(lap, lap + 6)).size).toBe(6);
      list.forEach((id, i) => expect(id).not.toBe(list[i + 1]));
    }
  });
  it('from a host is checked', () => {
    const m = new Match(4, 1, 'mix', 'mini');
    m.startMini();
    const sync = () => ({ t: 'sync', phase: 'race', you: 1, difficulty: 'normal', rounds: 'mix', draftBy: 'mini', raceId: 1, times: [], pickLeft: 0, seats: Array.from({ length: 4 }, () => ({ name: 'A', human: true })), match: structuredClone(m.save()) }) as Parameters<typeof checkSync>[0];
    expect(checkSync(sync()).match.mini!.id).toBe(m.mini!.id);
    const bad = sync();
    bad.match.mini!.id = 'toString' as 'eggs';
    expect(() => checkSync(bad)).toThrow();
    const worse = sync();
    worse.match.mini!.order = [0, 0, 1, 2];
    expect(() => checkSync(worse)).toThrow();
  });
});
