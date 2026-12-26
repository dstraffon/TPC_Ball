import { describe, expect, it } from 'vitest';
import { ARENAS, DROPS, RINGS, makeArena } from '../src/sim/arena';
import { BOX_FALL, Battle, LIVES } from '../src/sim/battle';
import { BattleBot } from '../src/sim/battleBot';
import { Match } from '../src/sim/match';
import { INTRO, MINIS, miniFor } from '../src/sim/mini';
import { Input, TICK, WEAPON_SLOT, noInput } from '../src/sim/race';
import { ActiveId, applyUpgrade, emptyLoadout } from '../src/sim/upgrades';
import { v3 } from '../src/sim/vec';
import { WEAPONS, WeaponId } from '../src/sim/weapons';

/** Ball 0 faces ball 1, `gap` metres off, on a platform with nothing else on it. */
function duel(gap = 6, ability?: ActiveId) {
  const [a, b] = [emptyLoadout(), emptyLoadout()];
  if (ability) applyUpgrade(a, ability);
  const arena = { ...makeArena(1, 0), blocks: [] };
  arena.track.hazards = [];
  const battle = new Battle(arena, [a, b], 1);
  const [me, foe] = battle.balls;
  const wait = (s: number, input: Partial<Input> = {}) => {
    for (let i = 0; i < s / TICK; i++) battle.step([{ ...noInput(), ...input }, noInput()]);
  };
  wait(INTRO + 0.1);
  battle.boxes = [];
  me.p = v3(0, 1, 0);
  foe.p = v3(0, 1, gap);
  me.yaw = foe.yaw = 0;
  battle.events = [];
  const arm = (id: WeaponId) => {
    me.weapon = WEAPONS.findIndex((w) => w.id === id);
    me.ammo = WEAPONS[me.weapon].ammo;
  };
  const fire = () => battle.step([{ ...noInput(), use: WEAPON_SLOT }, noInput()]);
  const hits = () => battle.events.flatMap((e) => (e.type === 'hit' ? [e.with] : []));
  return { battle, me, foe, wait, arm, fire, hits };
}

describe('battles', () => {
  it('come up as a mini game, with what everyone has drafted', () => {
    const m = new Match(4, 1, 'mini');
    const seeds = Array.from({ length: 200 }, (_, i) => i);
    const seed = seeds.find((s) => miniFor(s, 1) === 'battle')!;
    m.seed = seed;
    applyUpgrade(m.loadouts[2], 'boost');
    m.finishRace([0, 1, 2, 3]);
    m.startMini();
    expect(m.mini!.id).toBe('battle');
    const b = MINIS.battle.make(m.trackSeed(), m.loadouts);
    expect(b.time).toBe(-INTRO);
    expect(b.balls[2].loadout.actives[0].id).toBe('boost');
    m.finishMini([3, 2, 1, 0], [12, 20, 31, -1]);
    expect(m.scores()).toEqual([10, 8, 6, 5]);
    expect(m.startDraft().order).toEqual([3, 2, 1, 0]);
  });
  it('leave time to read the rules, then count down from three', () => {
    const b = MINIS.battle.make(3, Array.from({ length: 4 }, emptyLoadout));
    while (b.time < 0.1) b.step(b.balls.map(noInput));
    expect(b.events.flatMap((e) => (e.type === 'count' ? [e.n] : []))).toEqual([3, 2, 1]);
  });

  it.each(ARENAS.map((name, i) => [name, i] as const))('on %s end with a full order and nobody through the floor', (_, which) => {
    for (const seed of [3, 4]) {
      const b = new Battle(makeArena(seed, which), Array.from({ length: 4 }, emptyLoadout), seed);
      const bots = b.balls.map((_, i) => new BattleBot(i, seed, 'normal'));
      const lost = [0, 0, 0, 0];
      while (!b.over && b.time < 200) {
        b.step(bots.map((x) => x.think(b, TICK)));
        for (const e of b.events) if ((e.type === 'fall' || e.type === 'pop') && b.closing === Infinity) lost[e.ball]++;
        b.events = [];
        for (const o of b.balls) {
          expect(Number.isFinite(o.p.x + o.p.y + o.p.z)).toBe(true);
          if (o.state === 'racing' && b.solid(o.p.x, o.p.z, 1) && b.solid(o.prev.x, o.prev.z, 1) && o.prev.y > 0) expect(o.p.y).toBeGreaterThan(-0.5);
        }
      }
      expect(b.over).toBe(true);
      expect(b.time).toBeLessThan(115);
      expect(b.order().slice().sort()).toEqual([0, 1, 2, 3]);
      const out = b.balls.filter((o) => o.lives <= 0);
      expect(out.length).toBeGreaterThanOrEqual(2);
      for (const o of out) expect(lost[o.id]).toBeGreaterThanOrEqual(LIVES - 1);
    }
  });

  it('cost a life for each fall and end when one is left', () => {
    const d = duel();
    d.battle.damage(d.foe, 1, 0);
    for (let life = LIVES - 1; life >= 0; life--) {
      d.foe.p = v3(60, 0, 0);
      d.wait(0.8);
      expect(d.foe.lives).toBe(life);
      if (life) d.wait(1.8);
    }
    expect(d.me.kos).toBe(1);
    d.wait(1.2);
    expect(d.foe.state).toBe('out');
    expect(d.battle.over).toBe(false);
    d.wait(2);
    expect(d.battle.over).toBe(true);
    expect(d.battle.order()).toEqual([0, 1]);
  });

  it('lose the rim ring by ring', () => {
    const d = duel();
    expect(d.battle.radius).toBe(RINGS[0]);
    d.wait(DROPS[0] - 1);
    d.foe.p = v3(RINGS[0] - 2, 1, 0);
    expect(d.battle.safeRadius).toBe(RINGS[1]);
    d.wait(2.5);
    expect(d.battle.radius).toBe(RINGS[1]);
    expect(d.foe.lives).toBe(LIVES - 1);
  });

  it('boxes hand out a weapon once they land', () => {
    const d = duel(20);
    d.battle.boxes = [{ id: 1, p: v3(0, 1.1, 0), t: 0 }];
    d.wait(BOX_FALL - 0.1);
    expect(d.me.weapon).toBe(-1);
    d.wait(0.2);
    expect(d.me.weapon).toBeGreaterThanOrEqual(0);
    expect(d.battle.boxes.some((b) => b.id === 1)).toBe(false);
  });

  it.each(['rockets', 'glove', 'bomb'] as const)('%s hit whoever is in front and run out', (id) => {
    const d = duel(id === 'bomb' ? 11 : 6);
    d.arm(id);
    expect(d.battle.aim(0, WEAPON_SLOT)).toEqual([1]);
    const { ammo } = d.me;
    d.fire();
    d.wait(1.6);
    expect(d.hits()).toContain(id);
    expect(d.foe.health).toBeLessThan(100);
    expect(d.foe.p.z).toBeGreaterThan(12);
    for (let i = 1; i < ammo; i++) d.fire();
    expect(d.me.weapon).toBe(-1);
  });

  it('mega makes a ball huge for a while', () => {
    const d = duel();
    d.arm('mega');
    d.fire();
    expect(d.me.stats.radius).toBeGreaterThan(1.8);
    const copy = new Battle(d.battle.arena, d.battle.balls.map((b) => b.loadout), 1);
    copy.unpack(d.battle.pack());
    expect(copy.balls[0].stats).toEqual(d.me.stats);
    expect(copy.pack()).toEqual(d.battle.pack());
    d.wait(6.5);
    expect(d.me.stats.radius).toBe(1);
  });

  it.each(['missile', 'pulse', 'pull', 'reverse', 'freeze', 'swap'] as const)('%s works without a road', (id) => {
    const d = duel(8, id);
    d.battle.step([{ ...noInput(), use: 0 }, noInput()]);
    d.wait(0.6);
    expect(d.hits()).toContain(id);
  });

  it('ramming hurts the one who was rammed', () => {
    const d = duel(12);
    d.wait(1, { throttle: 1 });
    expect(d.hits()).toContain('bump');
    expect(d.foe.health).toBeLessThan(d.me.health);
    expect(d.foe.p.z).toBeGreaterThan(14);
  });
});
