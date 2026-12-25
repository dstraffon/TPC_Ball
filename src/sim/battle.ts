import { Arena, Block, DROPS, Touch, WARNING, extent, fits, hazardExtent, touchBlock, touchFloor } from './arena';
import { Ball, IN_BATTLE, Missile, Race, WEAPON_SLOT } from './race';
import { Rng } from './rng';
import { Hazard, bodyOf } from './toys';
import { Loadout, Stats } from './upgrades';
import { Vec3, addScaled, clamp, dot, len, v3, wrapAngle } from './vec';
import { WEAPONS } from './weapons';

/**
 * A round with no road: everyone on one platform, three lives each, last one
 * standing wins. It is a Race underneath, so bumping, abilities, prediction and
 * drawing all work as they do on the road, and only what differs is here.
 */
export const LIVES = 3;
/** Fight it out by then, or the most lives win. */
const TIME_LIMIT = 110;
/** Seconds between the last knock-out and the results. */
const VICTORY = 2.6;
const FALL_DEPTH = 6;
/** How much harder everything hits than in a race. */
const PUNCH = 1;

const BOX_EVERY = 3.5;
const BOX_LIMIT = 5;
const BOX_REACH = 1.2;
/** A box spends this long floating down. Until it lands, nobody can have it. */
export const BOX_FALL = 1.1;

export const GLOVE_REACH = 11;
const GLOVE_WIDTH = 2.4;
const BLAST = 8.5;
export const BOMB_RADIUS = 0.75;
const GRAVITY = 30;
const MEGA_TIME = 6;
const MEGA_SIZE = 1.9;

export interface Box {
  id: number;
  p: Vec3;
  /** Seconds since it appeared. */
  t: number;
}
export interface Bomb {
  id: number;
  owner: number;
  p: Vec3;
  prev: Vec3;
  v: Vec3;
  fuse: number;
}

/** A platform is a lot smaller than a course, so everything is slower and turns tighter. */
const battling = (s: Stats): Stats => ({ ...s, topSpeed: s.topSpeed * 0.6, accel: s.accel * 1.05, turn: s.turn * 1.3 });

export class Battle extends Race {
  boxes: Box[] = [];
  bombs: Bomb[] = [];
  private nextId = 0;
  private bases: Stats[];

  constructor(readonly arena: Arena, loadouts: Loadout[], private seed: number) {
    super(arena.track, loadouts, seed);
    this.grudge = 5;
    const turn = new Rng(seed).range(0, Math.PI * 2);
    this.bases = this.balls.map((b) => battling(b.stats));
    this.balls.forEach((b, i) => {
      b.stats = { ...this.bases[i] };
      b.lives = LIVES;
      b.idx = b.safeIdx = 0;
      b.s = b.lat = 0;
      const a = turn + (i * Math.PI * 2) / this.balls.length;
      this.put(b, v3(Math.sin(a) * 21, b.stats.radius, Math.cos(a) * 21));
      b.grounded = true;
    });
    for (let i = 0; i < 4; i++) this.dropBox(i);
  }

  /** How far out the floor still reaches. */
  get radius(): number {
    return this.arena.rings[this.ringsGone];
  }
  get ringsGone(): number {
    let n = 0;
    while (n < DROPS.length && this.time >= DROPS[n]) n++;
    return n;
  }
  /** The same, but leaving out a ring that is blinking. */
  get safeRadius(): number {
    const n = this.ringsGone;
    return this.arena.rings[n + (n < DROPS.length && this.time >= DROPS[n] - WARNING ? 1 : 0)];
  }
  /** Everyone still in it. */
  get alive(): Ball[] {
    return this.balls.filter((b) => b.state !== 'out' && b.lives > 0);
  }

  protected extras() {
    return IN_BATTLE;
  }
  protected packMore(): number[] {
    const out = [this.nextId, this.boxes.length, this.bombs.length];
    for (const b of this.boxes) out.push(b.id, b.p.x, b.p.y, b.p.z, b.t);
    for (const b of this.bombs) out.push(b.id, b.owner, b.p.x, b.p.y, b.p.z, b.v.x, b.v.y, b.v.z, b.fuse);
    return out;
  }
  protected unpackMore(next: () => number) {
    const vec = () => v3(next(), next(), next());
    this.nextId = next();
    const boxes = next();
    const bombs = next();
    this.boxes = Array.from({ length: boxes }, () => ({ id: next(), p: vec(), t: next() }));
    this.bombs = Array.from({ length: bombs }, () => {
      const [id, owner, p] = [next(), next(), vec()];
      return { id, owner, p, prev: { ...p }, v: vec(), fuse: next() };
    });
    for (const b of this.balls) this.resize(b);
  }

  /** Best first: whoever is left, by lives and then knock-outs, and after them the last to go out. */
  order(): number[] {
    const left = (b: Ball) => (b.lives > 0 ? Infinity : b.finishTime);
    return this.balls.slice().sort((a, b) => {
      if (left(a) !== left(b)) return left(b) - left(a);
      return b.lives - a.lives || b.kos - a.kos || b.health - a.health || a.id - b.id;
    }).map((b) => b.id);
  }

  /* ---- Ground ---- */

  /** Everything solid near a point. */
  private *touches(p: Vec3): Generator<Touch> {
    const R = this.radius;
    yield touchFloor(R, this.arena.hole, p);
    for (const b of this.arena.blocks) if (fits(extent(b), R)) yield touchBlock(b, p);
  }
  standing(h: Hazard): boolean {
    return fits(hazardExtent(this.track, h), this.radius);
  }
  /** Is there floor under this spot? */
  solid(x: number, z: number, margin = 0): boolean {
    const r = Math.hypot(x, z);
    return r < this.radius - margin && (!this.arena.hole || r > this.arena.hole + margin);
  }

  floor(p: Vec3, drop = Infinity): { n: Vec3; d: number } | null {
    let best: { n: Vec3; d: number } | null = this.solid(p.x, p.z) && p.y > -0.5 ? { n: v3(0, 1, 0), d: p.y } : null;
    for (const b of this.arena.blocks) {
      if (!fits(extent(b), this.radius)) continue;
      // Straight down onto its top.
      const { n } = b.pitch ? { n: v3(-Math.sin(b.yaw) * Math.sin(b.pitch), Math.cos(b.pitch), -Math.cos(b.yaw) * Math.sin(b.pitch)) } : { n: v3(0, 1, 0) };
      const top = v3(b.p.x + n.x * b.half.y, b.p.y + n.y * b.half.y, b.p.z + n.z * b.half.y);
      const y = top.y - (n.x * (p.x - top.x) + n.z * (p.z - top.z)) / n.y;
      const d = p.y - y;
      if (d > -0.5 && (!best || d < best.d) && touchBlock(b, v3(p.x, y, p.z)).d < 0.05) best = { n, d: d * n.y };
    }
    return best && best.d < drop ? best : null;
  }

  protected slope(b: Ball): Vec3 {
    let best = v3(0, 1, 0);
    let steep = 0;
    for (const t of this.touches(b.p))
      if (t.d < b.stats.radius + 0.2 && t.n.y > 0.6 && t.n.y > steep) {
        steep = t.n.y;
        best = t.n;
      }
    // Flat ground wins ties, but at the foot of a ramp the ramp is what matters.
    if (steep > 0.999)
      for (const t of this.touches(b.p)) if (t.d < b.stats.radius + 0.05 && t.n.y > 0.6 && t.n.y < 0.999 && dot(b.v, t.n) < 0) best = t.n;
    return best;
  }

  protected settle(b: Ball) {
    const R = b.stats.radius;
    const was = b.grounded;
    let ground = false;
    for (const { n, d } of this.touches(b.p)) {
      const vn = dot(b.v, n);
      const flat = n.y > 0.6;
      if (d >= R + (flat && was && vn < 3 ? 0.14 : 0)) continue;
      if (flat) {
        // Already on its way up from here.
        if (vn > 3) continue;
        const bounce = vn < -9 ? 0.22 : 0;
        addScaled(b.v, n, -vn * (1 + bounce));
        ground ||= !bounce;
        if (!was && vn < -5) this.events.push({ type: 'land', ball: b.id, speed: -vn });
      } else if (vn < 0) addScaled(b.v, n, -vn * 1.5);
      addScaled(b.p, n, R - d);
    }
    b.grounded = ground;
    if (b.boostT <= 0) b.boostPower = 0;
    if (b.p.y > -FALL_DEPTH) return;
    if (b.state === 'racing') this.fall(b);
  }

  /* ---- Lives ---- */

  protected lost(b: Ball, by: number) {
    if (this.closing < Infinity) return;
    b.lives--;
    b.weapon = -1;
    b.megaT = 0;
    this.resize(b);
    if (by >= 0 && by !== b.id) this.balls[by].kos++;
    b.respawnT = b.lives > 0 ? 1.6 : 1;
    if (b.lives > 0) return;
    b.finishTime = this.time;
    const left = this.alive;
    this.events.push({ type: 'out', ball: b.id, place: left.length + 1 });
    if (left.length > 1) return;
    this.closing = VICTORY;
    if (!left.length) return;
    left[0].shieldT = VICTORY + 1;
    this.events.push({ type: 'finish', ball: left[0].id, place: 1 });
  }

  private put(b: Ball, p: Vec3) {
    b.p = p;
    b.prev = { ...p };
    b.yaw = b.prevYaw = Math.atan2(-p.x, -p.z);
  }

  protected respawn(b: Ball) {
    if (b.lives <= 0) {
      b.state = 'out';
      b.v = v3();
      return;
    }
    // As far from everyone else as it gets.
    const from = (this.radius + this.arena.hole) / 2;
    let best = v3();
    let bestD = -1;
    for (let k = 0; k < 16; k++) {
      const p = v3(Math.sin((k * Math.PI) / 8) * from, 0, Math.cos((k * Math.PI) / 8) * from);
      let d = 60;
      for (const o of this.balls) if (o !== b && o.state === 'racing') d = Math.min(d, Math.hypot(o.p.x - p.x, o.p.z - p.z));
      if (this.cluttered(p, 2.5)) d *= 0.2;
      if (d > bestD) {
        bestD = d;
        best = p;
      }
    }
    this.put(b, v3(best.x, 9, best.z));
    b.v = v3();
    b.grounded = false;
    b.coyote = 0;
    b.health = b.stats.maxHealth;
    b.state = 'racing';
    b.shieldT = 2.2;
    b.boostT = b.pullT = b.reversedT = b.slowT = b.bubbleT = b.reelT = 0;
    b.lastHitT = -99;
    this.events.push({ type: 'respawn', ball: b.id });
  }

  /** Is something standing here? `skip` is a kind of block that does not matter. */
  cluttered(p: Vec3, room: number, skip: Block['kind'] = 'deck'): boolean {
    const R = this.radius;
    if (this.arena.blocks.some((b) => b.kind !== skip && fits(extent(b), R) && touchBlock(b, v3(p.x, b.p.y, p.z)).d < room)) return true;
    return this.track.hazards.some((h) => {
      if (!this.standing(h)) return false;
      const s = this.track.samples[h.idx];
      const reach = h.kind === 'wrecker' ? 0 : h.kind === 'sweeper' ? 1 : 1.8;
      return Math.hypot(s.p.x + s.r.x * h.lat - p.x, s.p.z + s.r.z * h.lat - p.z) < room + reach;
    });
  }

  protected done(): boolean {
    return false;
  }

  protected stepMore(dt: number) {
    const gone = this.ringsGone;
    if (gone && this.time - dt < DROPS[gone - 1]) this.events.push({ type: 'crumble', ring: gone - 1 });
    if (this.time > TIME_LIMIT && this.closing === Infinity) {
      this.closing = 0;
      const [first] = this.order();
      this.events.push({ type: 'finish', ball: first, place: 1 });
    }
    for (const b of this.balls) {
      if (b.megaT > 0) {
        b.megaT = Math.max(0, b.megaT - dt);
        this.resize(b);
      }
    }
    this.stepBoxes(dt);
    this.stepBombs(dt);
  }

  private resize(b: Ball) {
    const base = this.bases[b.id];
    const big = b.megaT > 0;
    b.stats.radius = base.radius * (big ? MEGA_SIZE : 1);
    b.stats.mass = base.mass * (big ? 6 : 1);
    b.stats.topSpeed = base.topSpeed * (big ? 1.2 : 1);
  }

  /* ---- Hits ---- */

  /** The more damage a ball has taken, the further it flies. */
  protected flight(b: Ball): number {
    return PUNCH * (1 + 0.6 * (1 - b.health / b.stats.maxHealth));
  }
  protected knocked(b: Ball, speed: number) {
    if (speed < 6) return;
    b.reelT = Math.max(b.reelT, clamp(speed / 30, 0.2, 0.9));
  }
  /** Whoever does the ramming gets hurt a lot less. */
  protected bruises(a: Ball, b: Ball, d: Vec3, impact: number): [number, number] {
    const [byA, byB] = [Math.max(0, dot(a.v, d)), Math.max(0, -dot(b.v, d))];
    const share = byA / (byA + byB || 1);
    const hurt = Math.max(0, impact - 3) * 2.4;
    return [hurt * (0.15 + 0.85 * (1 - share)), hurt * (0.15 + 0.85 * share)];
  }
  /** Sends a ball flying along `d`, which need not be a unit vector. */
  private shove(b: Ball, d: Vec3, speed: number, up: number) {
    const flat = Math.hypot(d.x, d.z) || 1;
    const kick = (speed * this.flight(b)) / Math.sqrt(b.stats.mass);
    b.v.x += (d.x / flat) * kick;
    b.v.z += (d.z / flat) * kick;
    b.v.y = Math.max(b.v.y, up);
    b.grounded = false;
    this.knocked(b, kick);
  }

  /** The nearest rival, favouring whoever is in front. */
  targetFor(id: number, reach: number): number {
    const me = this.balls[id];
    let best = -1;
    let bestD = Infinity;
    for (const b of this.balls) {
      if (b === me || b.state !== 'racing' || b.shieldT > 0) continue;
      const d = Math.hypot(b.p.x - me.p.x, b.p.z - me.p.z);
      if (d > reach) continue;
      const score = d * (1.6 - 0.6 * Math.cos(this.angleTo(me, b.p)));
      if (score < bestD) {
        bestD = score;
        best = b.id;
      }
    }
    return best;
  }
  /** How far off this ball's nose a point is, in radians. */
  angleTo(b: Ball, p: Vec3): number {
    return wrapAngle(Math.atan2(p.x - b.p.x, p.z - b.p.z) - b.yaw);
  }
  protected worthSwapping(): boolean {
    return true;
  }
  inSlipstream(b: Ball): boolean {
    return b.stats.slipstream > 0 && this.balls.some((o) => {
      const d = Math.hypot(o.p.x - b.p.x, o.p.z - b.p.z);
      return o !== b && o.state === 'racing' && d < 14 && Math.abs(this.angleTo(b, o.p)) < 0.4;
    });
  }

  aim(id: number, slot: number): number[] {
    if (slot !== WEAPON_SLOT) return super.aim(id, slot);
    const me = this.balls[id];
    const w = WEAPONS[me.weapon];
    if (!w || me.state !== 'racing') return [];
    const ahead = (reach: number, wide: number) =>
      this.balls.filter((b) => b !== me && b.state === 'racing' && b.shieldT <= 0 && Math.hypot(b.p.x - me.p.x, b.p.z - me.p.z) < reach && Math.abs(this.angleTo(me, b.p)) < wide)
        .sort((a, b) => Math.abs(this.angleTo(me, a.p)) - Math.abs(this.angleTo(me, b.p))).map((b) => b.id);
    switch (w.id) {
      case 'rockets': return ahead(50, 0.45).slice(0, 1);
      case 'glove': return ahead(GLOVE_REACH, 0.6).slice(0, 1);
      case 'bomb': return ahead(20, 0.35).slice(0, 1);
      default: return [];
    }
  }

  /* ---- Weapon boxes ---- */

  /** Every copy of a battle picks the same spots, so guests see boxes land at once. */
  private dropBox(salt: number) {
    const rng = new Rng((this.seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0);
    for (let tries = 0; tries < 12; tries++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(this.arena.hole + 2.5, this.radius - 3);
      const p = v3(Math.sin(a) * r, 0, Math.cos(a) * r);
      if (this.cluttered(p, 2) || this.boxes.some((b) => Math.hypot(b.p.x - p.x, b.p.z - p.z) < 6)) continue;
      p.y = 40;
      p.y = 40 - (this.floor(p)?.d ?? 40) + 1.1;
      this.boxes.push({ id: this.nextId++, p, t: 0 });
      return;
    }
  }

  private stepBoxes(dt: number) {
    const every = Math.round(BOX_EVERY / dt);
    if (this.tick % every === 0 && this.boxes.length < BOX_LIMIT && this.closing === Infinity) this.dropBox(this.tick);
    this.boxes = this.boxes.filter((x) => {
      x.t += dt;
      if (!this.solid(x.p.x, x.p.z)) return false;
      if (x.t < BOX_FALL) return true;
      const taker = this.balls.find((b) => b.state === 'racing' && b.weapon < 0 && b.megaT <= 0 && Math.hypot(b.p.x - x.p.x, b.p.y - x.p.y, b.p.z - x.p.z) < b.stats.radius + BOX_REACH);
      if (!taker) return true;
      taker.weapon = new Rng((this.seed ^ Math.imul(x.id + 7, 0x85ebca6b)) >>> 0).int(0, WEAPONS.length - 1);
      taker.ammo = WEAPONS[taker.weapon].ammo;
      this.events.push({ type: 'box', ball: taker.id, weapon: WEAPONS[taker.weapon].id, p: { ...x.p } });
      return false;
    });
  }

  protected useAbility(b: Ball, slot: number) {
    if (slot === WEAPON_SLOT) this.fire(b);
    else super.useAbility(b, slot);
  }

  private fire(b: Ball) {
    const w = WEAPONS[b.weapon];
    if (!w || b.ammo <= 0) return;
    const f = v3(Math.sin(b.yaw), 0, Math.cos(b.yaw));
    const [target = -1] = this.aim(b.id, WEAPON_SLOT);
    switch (w.id) {
      case 'rockets': {
        const p = { ...b.p };
        addScaled(p, f, b.stats.radius);
        p.y += 0.3;
        // `dir` tells a box rocket from the Missile Launch ability.
        this.missiles.push({ id: this.missileId++, owner: b.id, target, p, prev: { ...p }, v: v3(f.x * 62, 0, f.z * 62), idx: 0, dir: -1, ttl: 1.3, power: 1 });
        break;
      }
      case 'glove':
        for (const o of this.balls) {
          if (o === b || o.state !== 'racing') continue;
          const d = v3(o.p.x - b.p.x, o.p.y - b.p.y, o.p.z - b.p.z);
          const along = dot(d, f);
          const aside = Math.hypot(d.x - f.x * along, d.z - f.z * along);
          if (along < 0 || along > GLOVE_REACH + o.stats.radius || aside > GLOVE_WIDTH + o.stats.radius || Math.abs(d.y) > 3.5) continue;
          if (this.hit(o, b.id, 'glove', 18)) this.shove(o, f, 27, 7);
        }
        break;
      case 'bomb': {
        const p = { ...b.p };
        p.y += b.stats.radius + 0.6;
        const v = v3(f.x * 15 + b.v.x * 0.6, 9, f.z * 15 + b.v.z * 0.6);
        this.bombs.push({ id: this.nextId++, owner: b.id, p, prev: { ...p }, v, fuse: 1.5 });
        break;
      }
      case 'mega':
        b.megaT = MEGA_TIME;
        b.p.y += b.stats.radius * (MEGA_SIZE - 1);
        this.resize(b);
        break;
    }
    this.events.push({ type: 'weapon', ball: b.id, weapon: w.id });
    if (--b.ammo <= 0) b.weapon = -1;
  }

  private stepBombs(dt: number) {
    for (const o of this.bombs) {
      o.prev = { ...o.p };
      o.fuse -= dt;
      o.v.y -= GRAVITY * dt;
      addScaled(o.p, o.v, dt);
      for (const { n, d } of this.touches(o.p)) {
        if (d >= BOMB_RADIUS) continue;
        addScaled(o.p, n, BOMB_RADIUS - d);
        const vn = dot(o.v, n);
        if (vn < 0) addScaled(o.v, n, -vn * 1.45);
        if (n.y > 0.6) addScaled(o.v, o.v, -Math.min(1, dt * 1.5));
      }
      if (this.balls.some((b) => b.id !== o.owner && b.state === 'racing' && b.shieldT <= 0 && len(v3(b.p.x - o.p.x, b.p.y - o.p.y, b.p.z - o.p.z)) < b.stats.radius + BOMB_RADIUS)) o.fuse = 0;
      if (o.fuse > 0) continue;
      this.events.push({ type: 'blast', p: { ...o.p }, owner: o.owner });
      for (const b of this.balls) {
        if (b.state !== 'racing' || b.shieldT > 0) continue;
        const d = v3(b.p.x - o.p.x, b.p.y - o.p.y, b.p.z - o.p.z);
        const near = 1 - len(d) / (BLAST + b.stats.radius);
        if (near <= 0) continue;
        // Your own bomb throws you about too, but does not hurt.
        if (b.id === o.owner ? b.bubbleT > 0 : !this.hit(b, o.owner, 'bomb', 16 + 26 * near)) continue;
        if (b.state === 'racing') this.shove(b, d, (12 + 18 * near) * (b.id === o.owner ? 0.5 : 1), 9);
      }
    }
    this.bombs = this.bombs.filter((o) => o.fuse > 0 && o.p.y > -30);
  }

  /** Both the Missile Launch ability and box rockets: they steer after someone and stop at walls. */
  protected stepMissile(m: Missile, dt: number) {
    m.prev = { ...m.p };
    m.ttl -= dt;
    const mine = this.balls[m.owner];
    const box = m.dir < 0;
    const speed = box ? 62 : 40;
    const target = m.target >= 0 ? this.balls[m.target] : null;
    if (!len(m.v)) m.v = v3(Math.sin(mine.yaw) * speed, 0, Math.cos(mine.yaw) * speed);
    if (target?.state === 'racing') {
      const d = v3(target.p.x - m.p.x, target.p.y - m.p.y, target.p.z - m.p.z);
      const L = len(d) || 1;
      const k = Math.min(1, dt * (box ? 3 : 7));
      addScaled(m.v, m.v, -k);
      addScaled(m.v, d, (k * speed) / L);
    }
    addScaled(m.v, m.v, speed / (len(m.v) || 1) - 1);
    addScaled(m.p, m.v, dt);
    if (this.solid(m.p.x, m.p.z)) m.p.y = Math.max(m.p.y, 0.8);
    for (const b of this.balls) {
      if (b.id === m.owner || b.state !== 'racing' || b.shieldT > 0) continue;
      if (len(v3(b.p.x - m.p.x, b.p.y - m.p.y, b.p.z - m.p.z)) > b.stats.radius + 0.7) continue;
      m.ttl = 0;
      this.events.push({ type: 'boom', p: { ...m.p }, target: b.id, owner: m.owner });
      if (this.hit(b, m.owner, box ? 'rockets' : 'missile', box ? 16 : 32 * m.power) && b.state === 'racing') this.shove(b, m.v, box ? 12 : 18 * m.power, 6);
      return;
    }
    const wall = this.arena.blocks.some((b) => fits(extent(b), this.radius) && touchBlock(b, m.p).d < 0.3);
    const post = this.track.hazards.some((h) => {
      if (h.kind !== 'bumper' || !this.standing(h)) return false;
      const { a, r } = bodyOf(this.track.samples, h, this.time);
      return m.p.y < 2.5 && Math.hypot(a.x - m.p.x, a.z - m.p.z) < r;
    });
    if (wall || post) m.ttl = 0;
    if (m.ttl <= 0) this.events.push({ type: 'boom', p: { ...m.p }, target: -1, owner: m.owner });
  }
}

export const isBattle = (r: Race): r is Battle => r instanceof Battle;

