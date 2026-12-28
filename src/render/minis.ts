import * as THREE from 'three';
import { CALLS } from '../calls';
import { RACERS } from '../racers';
import { FLOOR_THICK } from '../sim/arena';
import { Mini } from '../sim/mini';
import { Balloon } from '../sim/minis/balloon';
import { Beach } from '../sim/minis/beach';
import { CANDY_BLAST, CANDY_FALL, CANDY_HIGH, CANDY_LIES, Candy, Falling } from '../sim/minis/candy';
import { Cannons } from '../sim/minis/cannons';
import { CopyCat } from '../sim/minis/copycat';
import { Count } from '../sim/minis/count';
import { Crown } from '../sim/minis/crown';
import { Eggs, HOME, NEST_R } from '../sim/minis/eggs';
import { Flags } from '../sim/minis/flags';
import { Ice } from '../sim/minis/ice';
import { Mash } from '../sim/minis/mash';
import { Owl } from '../sim/minis/owl';
import { Quick } from '../sim/minis/quick';
import { PAINT_GRID, PAINT_TILE, Paint } from '../sim/minis/paint';
import { PANIC_GRID, PANIC_TILE, Panic } from '../sim/minis/panic';
import { Potato } from '../sim/minis/potato';
import { BAR_R, BAR_Y, POST_R, SECOND_ARM, SKIP_RADIUS, Skip, barAt } from '../sim/minis/skip';
import { Snow } from '../sim/minis/snow';
import { Soccer } from '../sim/minis/soccer';
import { TeamMini } from '../sim/minis/team';
import { Tug } from '../sim/minis/tug';
import type { RaceEvent } from '../sim/race';
import { TEAMS } from '../teams';
import { discard } from './discard';
import { Act, INK, TAU, lambert, painted, pillar, shiny } from './miniKit';
import { BalloonAct, BeachAct, CannonsAct, CrownAct, IceAct, SnowAct } from './minisMore';
import { CopyCatAct, CountAct, MashAct, OwlAct, QuickAct } from './minisStand';
import { FlagsAct, SoccerAct, TugAct } from './minisTeam';
import { scenery } from './scenery';
import { paintSkin } from './skins';
import { box, canvasTexture, orb, part, prop, tube } from './scenery/kit';
import { Theme } from './theme';

/** Where the camera hangs: high, tilted, and far enough back for the whole floor to fit. */
export const MINI_FOV = 38;
export function miniEye(aspect: number, half = 12): { eye: THREE.Vector3; look: THREE.Vector3 } {
  const far = 45 * Math.max(1, half / 12.5) * Math.max(1, 1.22 / aspect);
  const tilt = 0.98;
  return { eye: new THREE.Vector3(0, Math.sin(tilt) * far, Math.cos(tilt) * far), look: new THREE.Vector3(0, 0, 0.6) };
}

export class MiniStage {
  group = new THREE.Group();
  private stage;
  private act: Act;
  private last = 0;
  private pops: { o: THREE.Sprite; t: number }[] = [];
  private mark: THREE.Mesh;
  /** In a team game, everyone sits on a disc in the color of their side. */
  private discs: THREE.Mesh[] = [];

  constructor(game: Mini, theme: Theme, private me: number, private calm: boolean, private at: (ball: number) => THREE.Vector3) {
    this.stage = scenery(game.track, theme);
    this.group.add(this.stage.group);
    // Mist under the floor, so the scenery does not fight with the game.
    const mist = new THREE.Mesh(new THREE.CircleGeometry(400, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: theme.skyLow, transparent: true, opacity: 0.55, depthWrite: false, fog: false }));
    mist.position.y = -3.5;
    this.group.add(mist);
    // A ring around our own ball, since everyone shares one view.
    this.mark = new THREE.Mesh(new THREE.RingGeometry(game instanceof TeamMini ? 1.5 : 1.35, game instanceof TeamMini ? 1.8 : 1.62, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }));
    this.group.add(this.mark);
    if (game instanceof TeamMini) {
      this.discs = game.sides.map((s) => new THREE.Mesh(new THREE.CircleGeometry(1.4, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: TEAMS[s].color, depthWrite: false, transparent: true })));
      this.group.add(...this.discs);
    }
    if (!(game instanceof Panic || game instanceof Paint || game instanceof Ice))
      this.group.add(slab(game, theme, game instanceof Snow ? ['#d6e8ff', '#c3dbfb'] : game instanceof Soccer ? ['#58c463', '#4bb457'] : game instanceof Beach ? ['#ffe3a3', '#fbd68a'] : theme.road));
    if (game.area.walls && !(game instanceof Beach || game instanceof Soccer)) this.group.add(fence(game.area.half, theme));
    const act: Act = game instanceof Panic ? new PanicAct(game, theme, calm)
      : game instanceof Paint ? new PaintAct(game, theme)
      : game instanceof Potato ? new PotatoAct(game, theme, me, calm)
      : game instanceof Skip ? new SkipAct(game, theme, calm)
      : game instanceof Candy ? new CandyAct(game)
      : game instanceof Ice ? new IceAct(game, calm)
      : game instanceof Cannons ? new CannonsAct(game, theme, calm)
      : game instanceof Snow ? new SnowAct(game, me)
      : game instanceof Crown ? new CrownAct(game, theme, me, calm)
      : game instanceof Beach ? new BeachAct(game, theme)
      : game instanceof Balloon ? new BalloonAct(game, me, calm)
      : game instanceof Soccer ? new SoccerAct(game, theme)
      : game instanceof Flags ? new FlagsAct(game, theme, calm)
      : game instanceof Tug ? new TugAct(game)
      : game instanceof Mash ? new MashAct(game)
      : game instanceof Count ? new CountAct(game, theme, me, calm)
      : game instanceof Quick ? new QuickAct(game, theme)
      : game instanceof CopyCat ? new CopyCatAct(game, me)
      : game instanceof Owl ? new OwlAct(game, theme, me, calm)
      : new EggsAct(game as Eggs);
    this.act = act;
    this.group.add(act.group);
  }

  onEvent(e: RaceEvent) {
    if (e.type !== 'gain') return;
    const good = e.n > 0;
    const map = canvasTexture(192, 96, (c) => {
      c.font = '72px Chango, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      c.lineWidth = 16;
      c.strokeStyle = INK;
      const s = `${good ? '+' : '−'}${Math.abs(e.n)}`;
      c.strokeText(s, 96, 52);
      c.fillStyle = good ? RACERS[e.ball].color : '#ffffff';
      c.fillText(s, 96, 52);
    });
    const o = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, fog: false }));
    o.renderOrder = 6;
    o.position.set(e.p.x, e.p.y + 2, e.p.z);
    const size = e.ball === this.me ? 1.5 : 1;
    o.scale.set(3.2 * size, 1.6 * size, 1);
    this.group.add(o);
    this.pops.push({ o, t: 0 });
  }

  update(time: number, clock: number, eye: THREE.Vector3) {
    const dt = Math.min(0.1, Math.max(0, time - this.last));
    this.last = time;
    this.stage.update(time, eye);
    this.act.update(clock, dt, this.at);
    const p = this.at(this.me);
    this.mark.position.set(p.x, 0.09, p.z);
    this.mark.visible = p.y > 0;
    this.mark.scale.setScalar(clock < 0 && !this.calm ? 1.15 + 0.2 * Math.sin(time * 6) : 1);
    this.discs.forEach((o, i) => {
      const q = this.at(i);
      o.position.set(q.x, 0.08, q.z);
    });
    this.pops = this.pops.filter((q) => {
      q.t += dt;
      q.o.position.y += dt * 3;
      q.o.material.opacity = Math.min(1, (0.9 - q.t) * 4);
      if (q.t < 0.9) return true;
      this.group.remove(q.o);
      discard(q.o);
      return false;
    });
  }

  dispose() {
    discard(this.group);
  }
}

/** The floor itself: checks in the colors of the place, with a rim and some thickness. */
function slab(game: Mini, theme: Theme, checks: readonly string[]): THREE.Mesh {
  const { half, round, sides } = game.area;
  const map = canvasTexture(1024, 1024, (c) => {
    const n = 8;
    for (let x = 0; x < n; x++)
      for (let y = 0; y < n; y++) {
        c.fillStyle = checks[(x + y) % 2];
        c.fillRect((x * 1024) / n, (y * 1024) / n, 1024 / n, 1024 / n);
      }
    c.strokeStyle = theme.edge;
    c.lineWidth = 48;
    if (round) {
      c.beginPath();
      c.arc(512, 512, 488, 0, TAU);
      c.stroke();
    } else if (!sides) c.strokeRect(0, 0, 1024, 1024);
  });
  const top = new THREE.MeshLambertMaterial({ map });
  const side = lambert(theme.side);
  const o = sides
    // One flat side at the top of the screen, like `wallAt`.
    ? new THREE.Mesh(new THREE.CylinderGeometry(half / Math.cos(Math.PI / sides), half / Math.cos(Math.PI / sides), FLOOR_THICK, sides, 1, false, Math.PI + Math.PI / sides), [side, top, side])
    : round
    ? new THREE.Mesh(new THREE.CylinderGeometry(half, half - 0.8, FLOOR_THICK, 72), [side, top, side])
    : new THREE.Mesh(new THREE.BoxGeometry(half * 2, FLOOR_THICK, half * 2), [side, side, top, side, side, side]);
  o.position.y = -FLOOR_THICK / 2;
  return o;
}

/** A low padded wall. */
function fence(half: number, theme: Theme): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    const [s, c] = [Math.sin((k * TAU) / 4), Math.cos((k * TAU) / 4)];
    const at = half + 0.45;
    parts.push(part(new THREE.CapsuleGeometry(0.45, half * 2, 6, 12).rotateZ(Math.PI / 2), theme.edge, { at: [s * at, 0.45, c * at], turn: [0, (k * TAU) / 4, 0] }));
    parts.push(part(orb(0.8), theme.warn, { at: [(s + c) * at, 0.6, (c - s) * at] }));
  }
  return new THREE.Mesh(prop(...parts), painted());
}

/* ---- Color Panic ---- */

class PanicAct implements Act {
  group = new THREE.Group();
  private tiles: THREE.Mesh[] = [];
  private faces: THREE.Material[][];

  constructor(private game: Panic, theme: Theme, private calm: boolean) {
    const side = lambert(theme.side);
    this.faces = CALLS.map((k) => {
      const top = new THREE.MeshLambertMaterial({
        map: canvasTexture(128, 128, (c) => {
          c.fillStyle = k.color;
          c.fillRect(0, 0, 128, 128);
          c.strokeStyle = '#ffffff60';
          c.lineWidth = 8;
          c.strokeRect(4, 4, 120, 120);
          c.scale(2, 2);
          c.fillStyle = k.mark;
          c.globalAlpha = 0.85;
          c.fill(new Path2D(k.shape));
        }),
      });
      return [side, side, top, side, side, side];
    });
    const g = new THREE.BoxGeometry(PANIC_TILE - 0.1, 1, PANIC_TILE - 0.1).translate(0, -0.5, 0);
    for (let i = 0; i < PANIC_GRID ** 2; i++) {
      const o = new THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>(g, this.faces[0]);
      const p = game.middle(i);
      o.position.set(p.x, 0, p.z);
      this.tiles.push(o);
      this.group.add(o);
    }
  }

  update(time: number) {
    const c = this.game.now;
    const t = time - c.drop;
    this.tiles.forEach((o, i) => {
      o.material = this.faces[c.tiles[i]];
      const safe = c.tiles[i] === c.color;
      // They shiver before they go, and pop back up after.
      const nervous = !this.calm && !safe && time > c.call && t < 0 && t > -0.5;
      o.position.y = !safe && t > 0 ? -28 * t * t : nervous ? Math.sin(time * 70 + i * 2) * 0.09 : 0;
      o.visible = safe || t < 1;
      const pop = Math.min(1, (time - c.show) / 0.3);
      o.scale.setScalar(c.show > 0 ? Math.max(0.01, 0.6 + 0.4 * pop) : 1);
    });
  }
}

/* ---- Hot Potato ---- */

class PotatoAct implements Act {
  group = new THREE.Group();
  private bomb = new THREE.Group();
  private shell = new THREE.MeshPhongMaterial({ color: '#2a2140', emissive: '#ff2f1f', emissiveIntensity: 0, shininess: 120 });
  private spark: THREE.Mesh;
  private ring: THREE.Mesh;
  private bubble: THREE.Mesh;
  private beat = 0;

  constructor(private game: Potato, theme: Theme, private me: number, private calm: boolean) {
    for (const o of game.area.posts!) this.group.add(pillar(o, theme));
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.35, 16), shiny('#8d86a8'));
    neck.position.y = 1.05;
    const cord = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.07, 8, 14, 1.9), lambert('#fff0c2'));
    cord.position.set(-0.42, 1.2, 0);
    this.spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.34), new THREE.MeshBasicMaterial({ color: '#ffe14d' }));
    this.spark.position.set(-0.55, 1.65, 0);
    this.bomb.add(new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), this.shell), neck, cord, this.spark);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1.75, 2.15, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff2f1f', transparent: true, opacity: 0.85, depthWrite: false }));
    // Around whoever just handed it over, for as long as it cannot come back.
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(1.7, 28, 18), new THREE.MeshPhongMaterial({ color: '#7fe0ff', transparent: true, opacity: 0.38, shininess: 160, depthWrite: false }));
    this.group.add(this.bomb, this.ring, this.bubble);
  }

  update(_time: number, dt: number, at: (ball: number) => THREE.Vector3) {
    const { holder, fuse, whole, safe } = this.game;
    this.bubble.visible = safe >= 0;
    if (safe >= 0) this.bubble.position.copy(at(safe));
    this.bomb.visible = this.ring.visible = holder >= 0;
    if (holder < 0) return;
    const p = at(holder);
    // It flies over to whoever has it now.
    this.bomb.position.lerp(new THREE.Vector3(p.x, p.y + (holder === this.me ? 2.3 : 2.7), p.z), Math.min(1, dt * 16));
    this.ring.position.set(p.x, 0.08, p.z);
    // Beats faster as it burns down, which is the only clue there is.
    const used = 1 - fuse / whole;
    this.beat += dt * (3 + 22 * used ** 3);
    const pulse = this.calm ? used : (Math.sin(this.beat) + 1) / 2;
    this.shell.emissiveIntensity = pulse * (0.25 + 0.75 * used);
    // Our own is smaller, or it would hide what is ahead.
    this.bomb.scale.setScalar((holder === this.me ? 0.6 : 1) * (0.95 + 0.3 * used + 0.1 * pulse));
    this.spark.rotation.y += dt * 14;
    this.spark.scale.setScalar(0.8 + 0.4 * pulse);
  }
}

/* ---- Bar Hop ---- */

class SkipAct implements Act {
  group = new THREE.Group();
  private arms: THREE.Group[] = [];
  private paint: THREE.MeshPhongMaterial;

  constructor(private game: Skip, theme: Theme, private calm: boolean) {
    const post = new THREE.Mesh(prop(
      part(tube(POST_R, POST_R + 0.2, 1.8, 32), theme.edge, { at: [0, 0.9, 0] }),
      part(tube(POST_R + 0.15, POST_R + 0.15, 0.35, 32), theme.warn, { at: [0, 1.5, 0] }),
      part(new THREE.SphereGeometry(POST_R, 28, 12, 0, TAU, 0, Math.PI / 2), '#ff3b2f', { at: [0, 1.8, 0], size: [1, 0.7, 1] }),
    ), painted());
    this.group.add(post);
    const long = SKIP_RADIUS + 0.3;
    this.paint = new THREE.MeshPhongMaterial({
      shininess: 90, emissive: '#ffffff', emissiveIntensity: 0,
      map: canvasTexture(64, 512, (c) => {
        c.fillStyle = '#ffffff';
        c.fillRect(0, 0, 64, 512);
        c.fillStyle = '#ee1c3a';
        for (let y = -64; y < 512; y += 64) {
          c.beginPath();
          c.moveTo(0, y + 64); c.lineTo(64, y); c.lineTo(64, y + 32); c.lineTo(0, y + 96);
          c.fill();
        }
      }),
    });
    for (let k = 0; k < 2; k++) {
      const arm = new THREE.Group();
      const o = new THREE.Mesh(new THREE.CapsuleGeometry(BAR_R, long, 6, 16).rotateX(Math.PI / 2), this.paint);
      o.position.z = long / 2;
      const shade = new THREE.Mesh(new THREE.PlaneGeometry(BAR_R * 2.4, long).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#14082e', transparent: true, opacity: 0.35, depthWrite: false }));
      shade.position.set(0, 0.06 - BAR_Y, SKIP_RADIUS / 2);
      arm.add(o, shade);
      this.arms.push(arm);
      this.group.add(arm);
    }
  }

  update(time: number) {
    const { angle, speed } = barAt(Math.max(0, time));
    this.arms.forEach((a, k) => {
      a.rotation.y = angle + k * Math.PI;
      const up = k ? Math.min(1, Math.max(0, (time - SECOND_ARM) / 0.8)) : 1;
      a.visible = up > 0;
      a.position.y = BAR_Y - (1 - up) * 3;
    });
    // Flashes while it makes up its mind to turn back.
    this.paint.emissiveIntensity = time > 0 && !speed && !this.game.over ? (this.calm ? 0.4 : 0.35 + 0.35 * Math.sin(time * 28)) : 0;
  }
}

/* ---- Paint Party ---- */

/** Each racer's paint has their own pattern in it. */
function paintFace(i: number) {
  const r = RACERS[i];
  return canvasTexture(96, 96, (c) => {
    c.fillStyle = r.color;
    c.fillRect(0, 0, 96, 96);
    c.fillStyle = '#ffffff';
    const skin = document.createElement('canvas');
    skin.width = skin.height = 96;
    const k = skin.getContext('2d')!;
    k.translate(48, 48);
    k.scale(62, -62);
    k.fillStyle = '#ffffff';
    paintSkin[r.pattern](k, 'top');
    // One layer, so that parts of a skin that overlap do not show.
    c.globalAlpha = 0.45;
    c.drawImage(skin, 12, 12, 72, 72, 12, 12, 72, 72);
  });
}

class PaintAct implements Act {
  group = new THREE.Group();
  private tiles: { o: THREE.Mesh<THREE.BufferGeometry, THREE.Material[]>; owner: number; t: number }[] = [];
  private faces: THREE.Material[][];
  private buckets = new Map<number, THREE.Object3D>();

  constructor(private game: Paint, theme: Theme) {
    const face = (top: THREE.Material, side: THREE.Material) => [side, side, top, side, side, side];
    this.faces = [face(lambert('#fffaf0'), lambert(theme.side)), ...RACERS.map((r, i) => face(new THREE.MeshPhongMaterial({ map: paintFace(i), shininess: 60 }), lambert(r.color)))];
    const g = new THREE.BoxGeometry(PAINT_TILE - 0.08, 0.8, PAINT_TILE - 0.08).translate(0, -0.4, 0);
    for (let i = 0; i < PAINT_GRID ** 2; i++) {
      const o = new THREE.Mesh(g, this.faces[0]);
      const p = game.middle(i);
      o.position.set(p.x, 0, p.z);
      this.tiles.push({ o, owner: -1, t: 1 });
      this.group.add(o);
    }
    const bed = new THREE.Mesh(new THREE.BoxGeometry(PAINT_GRID * PAINT_TILE, 0.8, PAINT_GRID * PAINT_TILE), lambert(theme.side));
    bed.position.y = -0.9;
    this.group.add(bed);
  }

  update(time: number, dt: number) {
    this.tiles.forEach((t, i) => {
      const owner = this.game.owner[i];
      if (owner !== t.owner) {
        t.owner = owner;
        t.t = 0;
        t.o.material = this.faces[owner + 1];
      }
      t.t = Math.min(1, t.t + dt / 0.25);
      t.o.position.y = 0.06 + 0.2 * Math.sin(t.t * Math.PI);
    });
    const live = new Set(this.game.buckets.map((b) => b.id));
    for (const [id, o] of this.buckets)
      if (!live.has(id)) {
        this.group.remove(o);
        discard(o);
        this.buckets.delete(id);
      }
    for (const b of this.game.buckets) {
      let o = this.buckets.get(b.id);
      if (!o) {
        o = new THREE.Mesh(prop(
          part(tube(0.85, 0.65, 1.3, 24), '#e8ecf6', { at: [0, 0.65, 0] }),
          part(tube(0.92, 0.92, 0.18, 24), '#8d95ad', { at: [0, 1.3, 0] }),
          part(tube(0.78, 0.78, 0.12, 24), '#ff4fd0', { at: [0, 1.4, 0] }),
          part(tube(0.86, 0.72, 0.4, 24), '#ff4fd0', { at: [0, 0.95, 0], size: [1.01, 1, 1.01] }),
          part(new THREE.TorusGeometry(0.85, 0.06, 6, 20, Math.PI), '#8d95ad', { at: [0, 1.35, 0], turn: [-0.5, 0, 0] }),
        ), painted());
        this.buckets.set(b.id, o);
        this.group.add(o);
      }
      o.position.set(b.p.x, 0.25 + 0.2 * Math.sin(time * 4 + b.id), b.p.z);
      o.rotation.y = time * 1.5;
      o.scale.setScalar(1.15);
    }
  }
}

/* ---- Candy Rain ---- */

function starShape() {
  const s = new THREE.Shape();
  for (let k = 0; k <= 10; k++) {
    const r = k % 2 ? 0.48 : 1.05;
    s[k ? 'lineTo' : 'moveTo'](Math.sin((k * Math.PI) / 5) * r, Math.cos((k * Math.PI) / 5) * r);
  }
  return s;
}

class CandyAct implements Act {
  group = new THREE.Group();
  private shown = new Map<number, { o: THREE.Group; body: THREE.Mesh; spot: THREE.Mesh }>();

  constructor(private game: Candy) {}

  private make(f: Falling, i: number) {
    const wrap = ['#ff4f9a', '#1fb6ff', '#7bd62f', '#b05bff', '#ff8a1f'][i % 5];
    const body = f.kind === 'star'
      ? new THREE.Mesh(new THREE.ExtrudeGeometry(starShape(), { depth: 0.3, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 3 }).translate(0, 0, -0.15), new THREE.MeshPhongMaterial({ color: '#ffd21f', emissive: '#7a4a00', shininess: 120 }))
      : f.kind === 'bomb'
        ? new THREE.Mesh(prop(part(orb(0.95), '#2a2140'), part(tube(0.3, 0.3, 0.35, 12), '#8d86a8', { at: [0, 1, 0] }), part(orb(0.26), '#ff5a1f', { at: [0, 1.35, 0] })), painted())
        : new THREE.Mesh(prop(
          part(orb(0.72), wrap),
          part(new THREE.TorusGeometry(0.66, 0.14, 8, 20).rotateY(Math.PI / 2), '#ffffff'),
          part(new THREE.ConeGeometry(0.5, 0.65, 8), wrap, { at: [0.95, 0, 0], turn: [0, 0, Math.PI / 2] }),
          part(new THREE.ConeGeometry(0.5, 0.65, 8), wrap, { at: [-0.95, 0, 0], turn: [0, 0, -Math.PI / 2] }),
        ), painted());
    const bomb = f.kind === 'bomb';
    const spot = new THREE.Mesh(
      bomb ? new THREE.RingGeometry(CANDY_BLAST - 0.35, CANDY_BLAST, 40).rotateX(-Math.PI / 2) : new THREE.CircleGeometry(0.95, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: bomb ? '#ff1f2f' : '#14082e', transparent: true, opacity: 0.4, depthWrite: false }),
    );
    if (bomb) {
      const fill = new THREE.Mesh(new THREE.CircleGeometry(CANDY_BLAST, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff1f2f', transparent: true, opacity: 0.3, depthWrite: false }));
      fill.name = 'fill';
      spot.add(fill);
    }
    const o = new THREE.Group();
    o.add(body, spot);
    o.position.set(f.x, 0, f.z);
    this.group.add(o);
    return { o, body, spot };
  }

  update(time: number) {
    const live = new Set(this.game.shown);
    for (const [i, { o }] of this.shown)
      if (!live.has(i)) {
        this.group.remove(o);
        discard(o);
        this.shown.delete(i);
      }
    for (const i of live) {
      const f = this.game.falling[i];
      let s = this.shown.get(i);
      if (!s) this.shown.set(i, (s = this.make(f, i)));
      const left = Math.max(0, (f.at - time) / CANDY_FALL);
      s.body.position.y = 0.8 + left * CANDY_HIGH + (left ? 0 : 0.12 * Math.sin(time * 5 + i));
      s.body.rotation.y = time * (f.kind === 'star' ? 3 : 1.5) + i;
      s.body.rotation.z = f.kind === 'candy' ? left * 5 : 0;
      s.spot.position.y = 0.07;
      const near = 1 - left;
      (s.spot.material as THREE.MeshBasicMaterial).opacity = f.kind === 'bomb' ? 0.9 : 0.12 + 0.28 * near;
      if (f.kind === 'bomb') s.spot.getObjectByName('fill')!.scale.setScalar(Math.max(0.01, near));
      // About to vanish.
      const age = time - f.at;
      s.body.visible = age < CANDY_LIES - 1 || Math.sin(age * 22) > -0.2;
    }
  }
}

/* ---- Egg Heist ---- */

class EggsAct implements Act {
  group = new THREE.Group();
  private eggs: THREE.Mesh[];

  constructor(private game: Eggs) {
    game.nests.forEach((n, i) => {
      const r = RACERS[i];
      const parts = [
        part(tube(NEST_R - 0.1, NEST_R - 0.1, 0.1, 40), r.color, { at: [0, 0.06, 0] }),
        part(tube(NEST_R - 0.75, NEST_R - 0.75, 0.1, 40), '#f6d58a', { at: [0, 0.1, 0] }),
      ];
      // Straw, tied up in the owner's color.
      for (let k = 0; k < 26; k++) {
        const a = (k * TAU) / 26;
        parts.push(part(box(0.24, 0.26, 1.3), k % 4 ? ['#e0a63f', '#c98a2b', '#f0c060'][k % 3] : r.color, { at: [Math.sin(a) * (NEST_R - 0.3), 0.18 + (k % 2) * 0.12, Math.cos(a) * (NEST_R - 0.3)], turn: [0.12, a + Math.PI / 2 + (k % 3) * 0.2 - 0.2, 0] }));
      }
      const nest = new THREE.Mesh(prop(...parts), painted());
      nest.position.set(n.x, 0, n.z);
      this.group.add(nest);
    });
    this.eggs = game.eggs.map((e, i) => {
      const spots = ['#ff6fae', '#33b7ff', '#7bd62f', '#b05bff', '#ff9a1f'][i % 5];
      const dots = e.gold ? [] : Array.from({ length: 9 }, (_, k) => {
        const [a, h] = [k * 2.4, (k / 8) * 1.5 - 0.75];
        const w = Math.sqrt(1 - h * h);
        return part(orb(0.17), spots, { at: [Math.sin(a) * w * 0.57, h * 0.76, Math.cos(a) * w * 0.57] });
      });
      const size = e.gold ? 1.35 : 1.1;
      const o = new THREE.Mesh(prop(part(orb(1), e.gold ? '#ffc61a' : '#fffaf0', { size: [0.6, 0.8, 0.6] }), ...dots), painted());
      o.scale.setScalar(size);
      if (e.gold) (o.material as THREE.MeshPhongMaterial).emissive.set('#6a4300');
      this.group.add(o);
      return o;
    });
  }

  update(time: number, dt: number, at: (ball: number) => THREE.Vector3) {
    this.game.eggs.forEach((e, i) => {
      const o = this.eggs[i];
      const fresh = !o.visible;
      o.visible = e.at !== -2;
      if (!o.visible) return;
      const to = e.at >= HOME ? at(e.at - HOME).clone().add(new THREE.Vector3(0, 2.6, 0)) : new THREE.Vector3(e.p.x, 0.85, e.p.z);
      if (fresh) o.position.copy(to).setY(18);
      o.position.lerp(to, Math.min(1, dt * (fresh ? 0 : 13)));
      o.rotation.y = e.gold ? time * 2 : i;
      o.rotation.z = e.at >= HOME ? Math.sin(time * 9 + i) * 0.18 : 0;
    });
  }
}
