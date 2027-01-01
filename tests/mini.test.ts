import { describe, expect, it } from 'vitest';
import { checkSync } from '../src/net/protocol';
import { Predictor, RemoteInput, SNAPSHOT_EVERY, snapshot } from '../src/net/sync';
import { Match } from '../src/sim/match';
import { INTRO, MINIS, MINI_IDS, Mini, MiniBot, miniFor, minisLeft } from '../src/sim/mini';
import { BALLOON_ROUND, Balloon } from '../src/sim/minis/balloon';
import { Beach } from '../src/sim/minis/beach';
import { Cannons, HEADINGS, laneOffset } from '../src/sim/minis/cannons';
import { CROWN_BLOCKS, Crown } from '../src/sim/minis/crown';
import { bank } from '../src/sim/minis/dota';
import { GOLF_TIME, Golf } from '../src/sim/minis/golf';
import { TRIVIA_ANSWER, Trivia } from '../src/sim/minis/trivia';
import { Rng } from '../src/sim/rng';
import { Eggs } from '../src/sim/minis/eggs';
import { ICE_HOLDS, Ice } from '../src/sim/minis/ice';
import { Paint } from '../src/sim/minis/paint';
import { Panic } from '../src/sim/minis/panic';
import { Mash, MASH_ROUND } from '../src/sim/minis/mash';
import { CopyCat } from '../src/sim/minis/copycat';
import { COUNT_CLOSES, COUNT_EDGE, Count } from '../src/sim/minis/count';
import { Owl } from '../src/sim/minis/owl';
import { FOUL, QUICK_ROUND, Quick } from '../src/sim/minis/quick';
import { NO_RETURNS, Potato } from '../src/sim/minis/potato';
import { Skip } from '../src/sim/minis/skip';
import { Soccer } from '../src/sim/minis/soccer';
import { Flags } from '../src/sim/minis/flags';
import { TeamMini } from '../src/sim/minis/team';
import { TUG_BEATS, Tug } from '../src/sim/minis/tug';
import { Snow } from '../src/sim/minis/snow';
import { Input, TICK, noInput } from '../src/sim/race';
import { SIZES } from '../src/sim/match';
import { emptyLoadout } from '../src/sim/upgrades';
import { v3 } from '../src/sim/vec';

const idle = () => [0, 1, 2, 3].map(noInput);
const run = (m: Mini, until: number, inputs: () => Input[] = idle) => {
  while (m.time < until && !m.over) m.step(inputs());
};

/** All but the battle, which has its own rules, bots and tests. */
const GAMES = MINI_IDS.filter((id) => id !== 'battle');
const make = (id: (typeof GAMES)[number], seed: number, players = 4) => MINIS[id].make(seed, Array.from({ length: players }, emptyLoadout)) as Mini;

describe('mini games', () => {
  it.each(GAMES)('%s ends in about a minute with a full order', (id) => {
    for (const seed of [3, 4, 5]) {
      const m = make(id, seed);
      const bots = m.balls.map((_, i) => new MiniBot(i, seed, 'normal'));
      run(m, 200, () => bots.map((b) => b.think(m, TICK)));
      expect(m.over).toBe(true);
      expect(m.time).toBeLessThan(85);
      expect(m.order().slice().sort()).toEqual([0, 1, 2, 3]);
      for (const b of m.balls) expect(Number.isFinite(b.p.x + b.p.y + b.p.z)).toBe(true);
      const top = m.order()[0];
      if (m instanceof TeamMini) {
        // The winning side takes the first two places, the busier one ahead.
        const [a, b, c, d] = m.order();
        expect(m.mates(a).map((o) => o.id)).toEqual([b]);
        expect(m.goals[m.sides[a]]).toBeGreaterThanOrEqual(m.goals[m.sides[c]]);
        expect(m.tally[a]).toBeGreaterThanOrEqual(m.tally[b]);
        expect(m.tally[c]).toBeGreaterThanOrEqual(m.tally[d]);
      } else if (m.kind === 'score') expect(m.tally[top]).toBe(Math.max(...m.tally));
      else expect(m.balls[top].finishTime).toBe(Math.max(...m.balls.map((b) => b.finishTime)));
    }
  });

  it.each(GAMES)('%s ends even if nobody touches a key', (id) => {
    const m = make(id, 9);
    run(m, 200);
    expect(m.over).toBe(true);
  });

  it.each(GAMES)('%s works for two, three and five', (id) => {
    for (const n of SIZES.filter((k) => k !== 4)) {
      const m = make(id, 6, n);
      expect(m.balls).toHaveLength(n);
      // Everyone starts on the floor, clear of each other and of the posts.
      for (const b of m.balls) {
        expect(m.solid(b.p.x, b.p.z)).toBe(true);
        for (const o of m.balls) if (o !== b) expect(Math.hypot(o.p.x - b.p.x, o.p.z - b.p.z)).toBeGreaterThan(2.1);
        expect(m.ground(b.p.x, b.p.z)).toBe(0);
        for (const o of m.area.posts ?? []) expect(Math.hypot(o.x - b.p.x, o.z - b.p.z)).toBeGreaterThan(o.r + 1);
      }
      const bots = m.balls.map((_, i) => new MiniBot(i, 6, 'normal'));
      const think = () => bots.map((b) => b.think(m, TICK));
      run(m, 20, think);
      const copy = make(id, 6, n);
      copy.unpack(m.pack());
      expect(copy.pack()).toEqual(m.pack());
      run(m, 200, think);
      expect(m.over).toBe(true);
      expect(m.time).toBeLessThan(95);
      expect(m.order().slice().sort()).toEqual(m.balls.map((b) => b.id));
    }
  });

  it.each(GAMES)('%s survives a trip through a snapshot and stays in step', (id) => {
    const a = make(id, 8);
    const bots = a.balls.map((_, i) => new MiniBot(i, 8, 'wild'));
    run(a, 21, () => bots.map((b) => b.think(a, TICK)));
    const b = make(id, 8);
    b.unpack(a.pack());
    expect(b.pack()).toEqual(a.pack());
    for (let i = 0; i < 400; i++) for (const m of [a, b]) m.step(idle());
    expect(b.pack()).toEqual(a.pack());
  });

  it.each(GAMES)('%s keeps a guest in step with the host', (id) => {
    const [host, guest] = [make(id, 5), make(id, 5)];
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
    // Still touching, but it cannot go straight back.
    const touch = () => Object.assign(m.balls[from], { p: { ...m.balls[to].p, x: m.balls[to].p.x + 2 }, v: v3(), state: 'racing' });
    m.fuse = 9;
    for (const until = m.time + NO_RETURNS - 0.1; m.time < until; ) {
      m.balls.forEach((b, i) => i !== to && i !== from && Object.assign(b, { p: v3(11, 1, i * 3 - 9), v: v3() }));
      touch();
      m.step(idle());
      expect(m.holder).toBe(to);
    }
    run(m, m.time + 0.2, () => (touch(), idle()));
    expect(m.holder).toBe(from);
    Object.assign(m, { holder: to, fuse: 0.01 });
    run(m, m.time + 1);
    expect(m.balls[to].lives).toBe(0);
    expect(m.order()[3]).toBe(to);
  });

  it('pairs differ from game to game, two on each side', () => {
    const mates = new Set<number>();
    for (let seed = 1; seed < 30; seed++) {
      const m = new Soccer(seed);
      expect(m.sides.filter((s) => s === 0)).toHaveLength(2);
      mates.add(m.mates(0)[0].id);
    }
    expect([...mates].sort()).toEqual([1, 2, 3]);
  });

  it('a goal counts for the side that plays that way, even an own goal', () => {
    const m = new Soccer(3);
    run(m, 0.5);
    for (const side of [0, 1]) {
      m.balls.forEach((b, i) => Object.assign(b, { p: v3(i * 3 - 5, 1, 11), v: v3() }));
      Object.assign(m, { p: v3(m.way(side) * 13, 2, 0), v: v3(m.way(side) * 20, 0, 0) });
      run(m, m.time + 0.3);
      expect(m.goals[side]).toBe(1);
      run(m, m.time + 2);
    }
    expect(m.goals).toEqual([1, 1]);
  });

  it('a flag is brought home for a point, and a touch sends it back', () => {
    const m = new Flags(4);
    run(m, 0.5);
    const thief = m.sides.indexOf(0);
    const guard = m.sides.indexOf(1);
    const to = (id: number, x: number, z: number) => Object.assign(m.balls[id], { p: v3(x, m.balls[id].stats.radius, z), v: v3() });
    to(thief, m.base(1).x, 0);
    m.step(idle());
    expect(m.carrier[1]).toBe(thief);
    to(thief, m.base(0).x, 0);
    m.step(idle());
    expect(m.goals).toEqual([1, 0]);
    expect(m.carrier[1]).toBe(-1);
    run(m, m.time + 2);
    to(thief, m.base(1).x, 0);
    m.step(idle());
    expect(m.carrier[1]).toBe(thief);
    to(thief, 0, 0);
    run(m, m.time + 1);
    to(thief, 0, 0);
    to(guard, 1.5, 0);
    m.step(idle());
    expect(m.carrier[1]).toBe(-1);
    expect(m.goals).toEqual([1, 0]);
  });

  it('pulling on the beat beats hammering the key', () => {
    const m = new Tug(2);
    const steady = m.sides[0];
    let n = 0;
    while (m.goals[0] + m.goals[1] === 0 && m.time < 30) {
      const on = TUG_BEATS.some((b) => m.into >= b && m.into < b + 0.05);
      n++;
      m.step(idle().map((i, id) => ({ ...i, jump: m.sides[id] === steady ? on : n % 12 < 6 })));
    }
    expect(m.goals[steady]).toBe(1);
  });

  it('games seen from behind steer like a race', () => {
    const m = new Snow(1);
    expect(m.behind).toBe(true);
    const b = m.balls[0];
    const still = () => Object.assign(b, { p: v3(0, 1, 11), v: v3(), yaw: Math.PI });
    const keys = (k: Partial<Input>) => () => idle().map((x, i) => (i === 0 ? { ...x, ...k } : x));
    run(m, 0.1);
    still();
    run(m, m.time + 0.4, keys({ throttle: 1 }));
    expect(b.p.z).toBeLessThan(10);
    expect(Math.abs(b.p.x)).toBeLessThan(0.1);
    // Facing up the floor, D turns to the right and moves nowhere by itself.
    still();
    run(m, m.time + 0.3, keys({ steer: 1 }));
    expect(Math.sin(b.yaw)).toBeGreaterThan(0.5);
    expect(Math.hypot(b.p.x, b.p.z - 11)).toBeLessThan(0.1);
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
    b.p = { ...e.nests[2], y: 1 };
    e.step(idle());
    expect(e.tally).toEqual([0, 0, 1, 0]);
    // A rival who drives in walks off with it.
    e.balls[0].p = { ...e.nests[2], y: 1 };
    b.p = v3(0, 1, 9);
    e.step(idle());
    expect(e.tally[2]).toBe(0);
    expect(e.carried(e.balls[0])).toBeTruthy();
  });

  it('ice breaks a moment after it is touched, then freezes over', () => {
    const m = new Ice(1);
    const t = m.tileAt(m.balls[0].p.x, m.balls[0].p.z);
    const { x, z } = m.middle(t);
    run(m, 0.5);
    expect(m.solid(x, z)).toBe(true);
    run(m, ICE_HOLDS + 0.1);
    expect(m.solid(x, z)).toBe(false);
    run(m, 2);
    expect(m.balls[0].lives).toBe(2);
    run(m, 6);
    expect(m.broken(t) ?? -1).toBeLessThan(0);
  });

  it('a cannon knocks away whoever stands in its lane', () => {
    const m = new Cannons(1);
    const s = m.shots[0];
    const h = HEADINGS[s.side];
    const o = laneOffset(s.lane);
    run(m, s.at - 0.1);
    m.balls.forEach((b) => Object.assign(b, { p: v3(b.id * 30, 1, 99), v: v3(), shieldT: 9 }));
    Object.assign(m.balls[0], { p: v3(h.z * o, 1, h.x * o), shieldT: 0 });
    while (m.time < s.at + 1.5 && !m.events.some((e) => e.type === 'bonk')) m.step(idle());
    expect(m.events.some((e) => e.type === 'bonk' && e.ball === 0)).toBe(true);
    expect(m.balls[0].v.x * h.x + m.balls[0].v.z * h.z).toBeGreaterThan(10);
  });

  it('a snowball that lands is a point for whoever threw it, and costs whoever it hits', () => {
    const m = new Snow(1);
    run(m, 0.1);
    Object.assign(m.balls[0], { p: v3(-3, 1, 9), v: v3(), yaw: Math.PI / 2 });
    Object.assign(m.balls[1], { p: v3(3, 1, 9), v: v3() });
    const i = idle();
    i[0].jump = true;
    m.tally[1] = 3;
    run(m, 1, () => i);
    // Holding the key throws once.
    expect(m.tally).toEqual([1, 2, 0, 0]);
    expect(m.events.filter((e) => e.type === 'mini' && e.what === 'throw').length).toBe(1);
  });

  it('snowballs that meet in the air break each other', () => {
    const m = new Snow(1);
    run(m, 0.1);
    Object.assign(m.balls[0], { p: v3(-5, 1, 13), v: v3(), yaw: Math.PI / 2 });
    Object.assign(m.balls[1], { p: v3(5, 1, 13), v: v3(), yaw: -Math.PI / 2 });
    m.step(idle().map((k, i) => ({ ...k, jump: i < 2 })));
    expect(m.flying).toHaveLength(2);
    run(m, 1);
    expect(m.flying).toHaveLength(0);
    expect(m.tally).toEqual([0, 0, 0, 0]);
  });

  it('the crown pays its wearer and goes to whoever touches them', () => {
    const m = new Crown(1);
    run(m, 0.1);
    m.balls[2].p = v3(0, 2.7, 0);
    run(m, 2.5);
    expect(m.holder).toBe(2);
    expect(m.tally).toEqual([0, 0, 2, 0]);
    Object.assign(m.balls[1], { p: { ...m.balls[2].p, x: m.balls[2].p.x + 2 }, v: v3() });
    m.step(idle());
    expect(m.holder).toBe(1);
  });

  it('platforms carry a ball, stop one that rolls into them, and take two jumps to the top', () => {
    const m = new Crown(1);
    run(m, 0.1);
    const b = m.balls[0];
    const high = CROWN_BLOCKS.find((o) => o.h > 3 && o.x > 0)!;
    const low = CROWN_BLOCKS.find((o) => o.x > 0 && o.z > 0 && o.h < 2)!;
    const top = () => b.p.y - b.stats.radius;
    Object.assign(b, { p: v3(low.x, 9, low.z), v: v3() });
    run(m, 1.6);
    expect(top()).toBeCloseTo(low.h);
    expect(b.grounded).toBe(true);
    expect(m.floor(b.p)!.d).toBeCloseTo(b.stats.radius);
    // Up from there, towards the high one.
    b.yaw = Math.PI;
    run(m, 2.5, () => [{ ...noInput(), jump: m.time < 1.7, throttle: 1 }, ...idle().slice(1)]);
    expect(m.ground(b.p.x, b.p.z)).toBe(high.h);
    expect(top()).toBeCloseTo(high.h);
    // From the floor, it is a wall.
    Object.assign(b, { p: v3(high.x + high.w / 2 + 3, b.stats.radius, high.z), v: v3(), yaw: -Math.PI / 2 });
    run(m, 4, () => [{ ...noInput(), throttle: 1 }, ...idle().slice(1)]);
    expect(b.p.x).toBeGreaterThan(high.x + high.w / 2 + b.stats.radius - 0.1);
    expect(top()).toBeCloseTo(0);
  });

  it('golf counts a stroke when the button comes up, and pays more for fewer', () => {
    const m = new Golf(4);
    run(m, 0.05);
    const press = (jump: boolean) => () => [{ ...noInput(), jump }, ...idle().slice(1)];
    run(m, 0.5, press(true));
    expect(m.strokes[0]).toBe(0);
    expect(m.power(0)).toBeCloseTo(0.45, 1);
    m.step(press(false)());
    expect(m.strokes[0]).toBe(1);
    expect(m.balls[0].v.z).toBeLessThan(-10);
    for (const [i, strokes] of [1, 2, 9].entries()) {
      Object.assign(m.balls[i], { p: { ...m.cup, y: 1 }, v: v3() });
      m.strokes[i] = strokes;
      m.step(idle());
    }
    expect(m.sunk).toEqual([true, true, true, false]);
    expect(m.tally).toEqual([6, 4, 1, 0]);
    // The last one runs out of time, and everyone tees off again.
    run(m, GOLF_TIME + 3);
    expect(m.hole).toBe(1);
    expect(m.sunk).toEqual([false, false, false, false]);
    expect(m.strokes).toEqual([0, 0, 0, 0]);
  });

  it('trivia pays for the right answer, more for a quick one, and does not take a second answer', () => {
    const m = new Trivia(3);
    const key = (k: number): Input => ({ ...noInput(), steer: k === 2 ? 1 : k === 4 ? -1 : 0, throttle: k === 1 ? 1 : k === 3 ? -1 : 0 });
    const right = m.now.right + 1;
    const wrong = (right % 4) + 1;
    run(m, 0.5);
    m.step([key(right), key(wrong), noInput(), noInput()]);
    m.step(idle());
    m.step([key(wrong), key(right), noInput(), noInput()]);
    run(m, TRIVIA_ANSWER - 0.5);
    m.step([noInput(), noInput(), key(right), noInput()]);
    run(m, TRIVIA_ANSWER + 0.1);
    expect(m.open).toBe(false);
    expect(m.tally).toEqual([5, 0, 2, 0]);
  });

  it('every trivia question has four different answers, and no quiz asks one twice or gives one away', () => {
    for (const [ask, ...answers] of bank(new Rng(1)).flat(2)) expect(new Set(answers).size, ask).toBe(4);
    for (let seed = 0; seed < 300; seed++) {
      const { questions } = new Trivia(seed);
      questions.forEach((q, i) => {
        expect(new Set(q.answers).size).toBe(4);
        for (const p of questions.slice(0, i)) {
          expect(q.answers[q.right]).not.toBe(p.answers[p.right]);
          expect(q.ask).not.toContain(p.answers[p.right]);
        }
      });
    }
  });

  it('a beach ball costs the goal it enters and pays who sent it', () => {
    const m = new Beach(1);
    run(m, 0.5);
    m.balls[1].p = v3(0, 1, 6);
    Object.assign(m.beach[0], { p: v3(9, 1.5, 0), v: v3(15, 0, 0), by: 3 });
    run(m, 1);
    expect(m.tally).toEqual([5, 4, 5, 6]);
    expect(m.beach[0].wait).toBeGreaterThan(0);
  });

  it('balloons pay for pumps, unless they burst', () => {
    const m = new Balloon(1);
    const greedy = new Set([1]);
    run(m, BALLOON_ROUND - 0.5, () => idle().map((k, i) => ({ ...k, jump: m.tick % 4 < 2 && (greedy.has(i) || (i === 0 && m.pumps[0] < 3)) })));
    expect(m.pumps[1]).toBe(-1);
    // The bang gave nothing away to the others.
    const bang = m.events.find((e) => e.type === 'mini' && e.what === 'burst')!;
    const during = new Balloon(1);
    run(during, 3);
    expect([during.secret(bang, 0), during.secret(bang, 1), m.secret(bang, 0)]).toEqual([true, false, false]);
    expect(m.tally).toEqual([3, 0, 0, 0]);
  });

  it('hammering counts presses, not holding', () => {
    const m = new Mash(1);
    run(m, MASH_ROUND - 0.5, () => idle().map((k, i) => ({ ...k, jump: i === 0 || (i === 1 && m.tick % 12 < 6) })));
    expect(m.tally[0]).toBe(1);
    expect(m.tally[1]).toBeGreaterThan(60);
  });

  it('the closer the count, the more it pays', () => {
    const m = new Count(4);
    const { answer, kind, critters } = m.now;
    expect(critters.filter((c) => c.kind === kind)).toHaveLength(answer);
    // Everything has gone by before time is up.
    for (const p of m.parades) for (const c of p.critters) expect(c.at + (COUNT_EDGE * 2) / c.speed).toBeLessThan(COUNT_CLOSES);
    const want = [answer, answer - 1, answer + 2, 0];
    run(m, COUNT_CLOSES + 0.1, () => idle().map((k, i) => ({ ...k, jump: m.tick % 4 < 2 && m.counts[i] < want[i] })));
    expect(m.tally).toEqual([5, 3, 2, 0]);
  });

  it('the fastest after green wins, and pressing early does not', () => {
    const m = new Quick(2);
    let green = Infinity;
    run(m, QUICK_ROUND - 0.2, () => {
      if (m.lamp === 'green') green = Math.min(green, m.time);
      return idle().map((k, i) => ({ ...k, jump: i === 0 ? m.time > 1 : i === 1 ? m.time > green + 0.3 : i === 2 && m.time > green + 0.2 }));
    });
    expect(m.react[0]).toBe(FOUL);
    expect(m.tally).toEqual([0, 2, 4, 0]);
  });

  it('repeating the arrows pays until the first mistake', () => {
    const m = new CopyCat(3);
    const { steps, ask, to } = m.now;
    const press = (key: number): Input => ({ ...noInput(), steer: key === 2 ? 1 : key === 4 ? -1 : 0, throttle: key === 1 ? 1 : key === 3 ? -1 : 0 });
    run(m, to - 0.1, () => {
      const k = Math.floor((m.time - ask - 0.1) / 0.2);
      const on = k >= 0 && k < steps.length && m.time - ask - 0.1 - k * 0.2 < 0.1;
      return idle().map((none, i) => (!on || i > 1 ? none : press(i === 1 && k === 1 ? (steps[k] % 4) + 1 : steps[k])));
    });
    expect(m.tally).toEqual([steps.length + 2, 1, 0, 0]);
  });

  it('the owl only sends back those who touch a key while it looks', () => {
    const m = new Owl(1);
    run(m, m.looks[0].at - 0.5);
    run(m, m.looks[0].at + 0.3, () => idle().map((k, i) => ({ ...k, throttle: i < 2 ? 1 : 0 })));
    const z = m.balls[1].p.z;
    expect(z).toBeLessThan(9);
    run(m, m.looks[0].to, () => idle().map((k, i) => ({ ...k, throttle: i === 0 ? 1 : 0 })));
    expect(m.balls[0].p.z).toBeGreaterThan(9);
    expect(m.balls[1].p.z).toBeLessThan(z + 0.1);
  });
});

describe('draft order', () => {
  it('follows the mini game when there is one', () => {
    const m = new Match(4, 1, 'both');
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
  it('comes with a few points, which count towards the bonus and the end of the match', () => {
    const m = new Match(4, 1, 'both', 50);
    const round = (race: number[], mini: number[]) => {
      m.finishRace(race);
      m.startMini();
      m.finishMini(mini, []);
      m.nextRound();
    };
    round([0, 1, 2, 3], [0, 1, 2, 3]);
    expect(m.scores()).toEqual([13, 9, 5, 2]);
    expect(m.trailing(3)).toBe(true);
    round([3, 0, 1, 2], [3, 0, 1, 2]);
    expect(m.scores()).toEqual([22, 14, 7, 20]);
    round([0, 1, 2, 3], [1, 2, 3, 0]);
    round([0, 1, 2, 3], [1, 2, 3, 0]);
    expect(m.scores()[0]).toBe(42);
    m.finishRace([1, 0, 2, 3]);
    expect(m.scores()[0]).toBe(49);
    expect(m.miniDue).toBe(true);
    m.startMini();
    m.finishMini([2, 3, 0, 1], []);
    // At the target now, but a match is won on a race.
    expect(m.scores()[0]).toBe(50);
    expect([m.champion(), m.suddenDue]).toEqual([-1, false]);
    m.nextRound();
    expect(Match.load(structuredClone(m.save())).champion()).toBe(-1);
    m.finishRace([3, 2, 1, 0]);
    expect(m.scores()[0]).toBe(52);
    expect(m.champion()).toBe(0);
  });
  it('is not played for once the match is decided', () => {
    const m = new Match(4, 1, 'both', 50);
    for (let i = 0; i < 5; i++) m.finishRace([0, 1, 2, 3]);
    expect(m.miniDue).toBe(false);
  });
  it('visits every game before one comes back, and never twice in a row', () => {
    for (let seed = 0; seed < 200; seed++) {
      const n = MINI_IDS.length;
      const list = Array.from({ length: n * 3 }, (_, i) => miniFor(seed, i + 1));
      for (const lap of [0, n, n * 2]) expect(new Set(list.slice(lap, lap + n)).size).toBe(n);
      list.forEach((id, i) => expect(id).not.toBe(list[i + 1]));
    }
  });
  it('from a host is checked', () => {
    const m = new Match(4, 1, 'both');
    m.startMini();
    const sync = () => ({ t: 'sync', phase: 'race', you: 1, difficulty: 'normal', play: 'both', target: 70, maps: [], fill: true, raceId: 1, times: [], pickLeft: 0, spun: 0, record: null, seats: Array.from({ length: 4 }, () => ({ name: 'A', human: true })), match: structuredClone(m.save()) }) as Parameters<typeof checkSync>[0];
    expect(checkSync(sync()).match.mini!.id).toBe(m.mini!.id);
    const bad = sync();
    bad.match.mini!.id = 'toString' as 'eggs';
    expect(() => checkSync(bad)).toThrow();
    const worse = sync();
    worse.match.mini!.order = [0, 0, 1, 2];
    expect(() => checkSync(worse)).toThrow();
  });
});

describe('a match of just mini games', () => {
  it('has one each round, paid like a race, and nothing else', () => {
    let m = new Match(4, 9, 'minis', 30);
    const played = [];
    for (let r = 1; m.champion() < 0; r++) {
      expect(m.round).toBe(r);
      played.push(m.mini!.id);
      m.finishMini([2, 0, 3, 1], []);
      m = Match.load(structuredClone(m.save()));
      expect(m.miniDue).toBe(false);
      expect(m.lastOrder).toEqual([2, 0, 3, 1]);
      if (m.champion() < 0) m.nextRound();
    }
    expect(played).toEqual([1, 2, 3].map((r) => miniFor(9, r)));
    expect(m.scores()).toEqual([21, 6, 30, 12]);
    expect(m.standings()).toEqual([2, 0, 3, 1]);
    expect(m.history).toEqual([]);
    expect(m.nutbacks()).toEqual([]);
  });
  it('ends in a sudden death race if two get there together', () => {
    const m = new Match(4, 9, 'minis', 30);
    for (const order of [[0, 1, 2, 3], [1, 0, 2, 3], [0, 1, 2, 3], [1, 0, 2, 3]]) {
      expect(m.suddenDue).toBe(false);
      m.finishMini(order, []);
      if (!m.suddenDue) m.nextRound();
    }
    expect([m.suddenDue, m.champion()]).toEqual([true, -1]);
    m.startSudden();
    expect(m.mini).toBeNull();
    m.finishRace([0, 1, 2, 3]);
    expect(m.champion()).toBe(0);
  });
  it('settles a tie by wins', () => {
    const m = new Match(4, 1, 'minis');
    m.minis = [[0, 1, 2, 3], [2, 3, 1, 0], [3, 1, 0, 2]];
    expect(m.scores()).toEqual([16, 18, 16, 19]);
    m.minis = [[0, 2, 1, 3], [1, 2, 3, 0], [2, 3, 0, 1], [1, 0, 3, 2]];
    expect(m.scores().slice(1, 3)).toEqual([26, 26]);
    expect(m.standings()[0]).toBe(1);
  });
});

describe('a level picked on its own', () => {
  it('is that mini game or a race, and never leads to a draft or a champion', () => {
    for (const mini of MINI_IDS) {
      const m = Match.load(structuredClone(Match.single(4, 8, { mini }).save()));
      expect(m.mini!.id).toBe(mini);
      expect(m.level).toEqual({ mini });
      m.finishMini([1, 0, 2, 3], []);
      expect([m.miniDue, m.champion()]).toEqual([false, -1]);
    }
    const race = Match.single(4, 8, { place: 'Neon City' });
    expect(race.mini).toBeNull();
    race.finishRace([1, 0, 2, 3]);
    expect([race.miniDue, race.champion()]).toEqual([false, -1]);
    expect(Match.single(4, 8, { place: 'Neon City' }).trackSeed()).toBe(race.trackSeed());
  });
});

describe('the slot machine', () => {
  it('shows the game that comes up, among those that still could', () => {
    for (let seed = 1; seed < 200; seed += 9) for (let round = 1; round <= MINI_IDS.length * 2; round++) {
      const left = minisLeft(seed, round);
      expect(left).toContain(miniFor(seed, round));
      expect(left).toHaveLength(MINI_IDS.length - ((round - 1) % MINI_IDS.length));
    }
  });
});
