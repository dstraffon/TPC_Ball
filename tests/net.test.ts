import { describe, expect, it } from 'vitest';
import { checkSync, cleanName, Sync } from '../src/net/protocol';
import { Predictor, RemoteInput, SNAPSHOT_EVERY, snapshot } from '../src/net/sync';
import { makeArena } from '../src/sim/arena';
import { Battle } from '../src/sim/battle';
import { BattleBot } from '../src/sim/battleBot';
import { Bot } from '../src/sim/bot';
import { Level, Match } from '../src/sim/match';
import { Input, Race, TICK, noInput } from '../src/sim/race';
import { Rng } from '../src/sim/rng';
import { generateTrack } from '../src/sim/track';
import { ActiveId, applyUpgrade, emptyLoadout } from '../src/sim/upgrades';

function loadouts() {
  const all = Array.from({ length: 4 }, emptyLoadout);
  all.forEach((l, i) => ((i % 2 ? ['boost', 'missile', 'pulse', 'freeze', 'goo'] : ['shield', 'swap', 'missile', 'reverse', 'goo']) as ActiveId[]).forEach((id) => applyUpgrade(l, id)));
  return all;
}

/** A host with three bots and one guest whose keys a bot presses, over a bad connection. */
function play(seed: number, { delay, jitter, loss, seconds }: { delay: number; jitter: number; loss: number; seconds: number }, battle = false) {
  const rng = new Rng(seed);
  const track = battle ? null : generateTrack(seed);
  const make = () => (track ? new Race(track, loadouts(), seed) : new Battle(makeArena(seed), loadouts(), seed));
  const [host, guest] = [make(), make()];
  const brain = (i: number) => (battle ? new BattleBot(i, seed, 'normal') : new Bot(i, seed, 'normal'));
  const p = new Predictor(guest, 1, 7);
  const remote = new RemoteInput();
  const seats = [0, 2, 3];
  const bots = seats.map(brain);
  const driver = brain(1);
  const wire: { at: number; go: () => void }[] = [];
  const send = (now: number, go: () => void) => {
    if (!rng.chance(loss)) wire.push({ at: now + delay + rng.range(0, jitter), go });
  };
  const seen = new Map<number, { x: number; y: number; z: number }>();
  const errors: number[] = [];
  const used = { guest: 0, host: 0 };
  let acc = 0;
  for (let now = 0; now < seconds && !host.over; now += 1 / 60) {
    for (let i = wire.length - 1; i >= 0; i--) if (wire[i].at <= now) wire.splice(i, 1)[0].go();
    for (let k = 0; k < 2; k++) {
      const inputs: Input[] = host.balls.map(noInput);
      bots.forEach((b, i) => (inputs[seats[i]] = b.think(host, TICK)));
      inputs[1] = remote.take(host.tick);
      host.step(inputs);
      used.host += host.events.filter((e) => e.type === 'use' && e.ball === 1).length;
      host.events = [];
      const { p: q, state } = host.balls[1];
      const mine = seen.get(host.tick);
      if (mine && host.time > 2 && state === 'racing') errors.push(Math.hypot(mine.x - q.x, mine.y - q.y, mine.z - q.z));
      if (host.tick % SNAPSHOT_EVERY === 0) {
        const buf = snapshot(host, 7, inputs, remote.margin(host.tick));
        expect(buf.byteLength).toBeLessThan(1150);
        send(now, () => p.receive(buf));
      }
    }
    acc += p.rate / 60;
    while (acc >= TICK) {
      acc -= TICK;
      const i = driver.think(guest, TICK);
      p.advance({ throttle: Math.sign(i.throttle), steer: Math.abs(i.steer) > 0.3 ? Math.sign(i.steer) : 0, jump: i.jump, use: i.use });
      used.guest += guest.events.filter((e) => e.type === 'use' && e.ball === 1).length;
      guest.events = [];
      seen.set(guest.tick, { ...guest.balls[1].p });
    }
    const packet = p.packet();
    send(now, () => remote.receive(packet, 7, host.tick));
  }
  errors.sort((a, b) => a - b);
  return { host, guest, used, median: errors[errors.length >> 1], p90: errors[Math.floor(errors.length * 0.9)], lead: guest.tick - host.tick };
}

describe('online races', () => {
  it('survive a trip through a packed snapshot', () => {
    const track = generateTrack(3);
    const a = new Race(track, loadouts(), 3);
    const bots = a.balls.map((_, i) => new Bot(i, 3, 'wild'));
    for (let i = 0; i < 2500; i++) a.step(bots.map((b) => b.think(a, TICK)));
    const b = new Race(track, loadouts(), 3);
    b.unpack(a.pack());
    expect(b.pack()).toEqual(a.pack());
    for (let i = 0; i < 600; i++) for (const r of [a, b]) r.step(r.balls.map(noInput));
    expect(b.pack()).toEqual(a.pack());
  });

  it.each([
    ['good', { delay: 0.02, jitter: 0.005, loss: 0 }, 0.05],
    ['typical', { delay: 0.05, jitter: 0.02, loss: 0.02 }, 0.3],
    ['poor', { delay: 0.12, jitter: 0.04, loss: 0.08 }, 1],
  ])('keep a guest in step with the host over a %s connection', (_, net, limit) => {
    for (const seed of [5, 21, 99]) {
      const r = play(seed, { ...net, seconds: 45 });
      expect(r.median).toBeLessThan(limit);
      expect(r.host.balls[1].s).toBeGreaterThan(200);
      expect(r.used.host).toBeGreaterThan(0);
      expect(Math.abs(r.used.host - r.used.guest)).toBeLessThanOrEqual(2);
    }
  });

  it('keep up in a battle too, lives and all', () => {
    for (const seed of [5, 21, 99, 7]) {
      const r = play(seed, { delay: 0.05, jitter: 0.02, loss: 0.02, seconds: 45 }, true);
      expect(r.median).toBeLessThan(0.5);
      // The guest runs a little ahead, so it may see one fall sooner.
      r.guest.balls.forEach((b, i) => expect(Math.abs(b.lives - r.host.balls[i].lives)).toBeLessThanOrEqual(1));
    }
  });

  it('let the ball of a silent guest coast', () => {
    const r = new RemoteInput();
    const race = new Race(generateTrack(1), loadouts(), 1);
    const p = new Predictor(race, 0, 1);
    for (let i = 0; i < 10; i++) p.advance({ throttle: 1, steer: -1, jump: false, use: 2 });
    r.receive(p.packet(), 1, 0);
    expect(r.take(0)).toEqual({ throttle: 1, steer: -1, jump: false, use: 2 });
    for (let t = 1; t < 40; t++) r.take(t);
    expect(r.take(40)).toEqual({ throttle: 1, steer: -1, jump: false, use: -1 });
    for (let t = 41; t < 100; t++) r.take(t);
    expect(r.take(100)).toEqual(noInput());
  });
});

describe('messages from other players', () => {
  const sync = (): Sync => ({
    t: 'sync', phase: 'draft', you: 1, difficulty: 'normal', play: 'both', target: 70, maps: [], fill: true, raceId: 1, times: [1, null, null, 2], pickLeft: 3, spun: 0, record: null,
    seats: Array.from({ length: 4 }, () => ({ name: 'A', human: true })),
    match: { ...new Match(4, 5).save(), draft: { options: ['boost', 'size'], order: [3, 1, 2, 0], picks: ['boost'] } },
  });
  it('are only accepted when well formed', () => {
    expect(checkSync(sync()).you).toBe(1);
    const bad = sync();
    bad.match.draft!.options[0] = '<img>' as 'boost';
    expect(() => checkSync(bad)).toThrow();
    expect(() => checkSync({ ...sync(), you: 9 })).toThrow();
    expect(() => checkSync({ ...sync(), target: 7 as 70 })).toThrow();
    expect(() => checkSync({ ...sync(), spun: NaN })).toThrow();
    expect(checkSync({ ...sync(), maps: ['Neon City'] }).maps).toEqual(['Neon City']);
    expect(() => checkSync({ ...sync(), maps: ['<b>'] })).toThrow();
    expect(() => checkSync({ ...sync(), match: { ...sync().match, maps: ['Nowhere'] } })).toThrow();
    const best = { time: 80, name: 'Sam \n' };
    expect(checkSync({ ...sync(), record: { best, old: null, fresh: true } }).record).toEqual({ best: { time: 80, name: 'Sam' }, old: null, fresh: true });
    expect(() => checkSync({ ...sync(), record: { best: { time: -1, name: '' }, old: null, fresh: true } })).toThrow();
    const scores = sync();
    scores.match.history = [[0, 1, 2, 3]];
    expect(checkSync(scores).match.history).toHaveLength(1);
    scores.match.minis = [[3, 3, 1, 0]];
    expect(() => checkSync(scores)).toThrow();
    scores.match.minis = [];
    scores.match.history = [[0, 1, 1, 3]];
    expect(() => checkSync(scores)).toThrow();
    expect(() => checkSync({ ...sync(), play: 'naps' as 'both' })).toThrow();
    const picked = (level: Level) => checkSync({ ...sync(), match: Match.single(4, 5, level).save() }).match.level;
    expect(picked({ place: 'Neon City' })).toEqual({ place: 'Neon City' });
    expect(picked({ mini: 'eggs' })).toEqual({ mini: 'eggs' });
    expect(() => picked({ place: '<img>' })).toThrow();
  });
  it('have tidy names', () => {
    expect(cleanName('  Sam \n the   Great and Powerful')).toBe('Sam the Grea');
    expect(cleanName('')).toBe('Player');
  });
});
