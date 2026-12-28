import * as THREE from 'three';
import { RACERS } from '../racers';
import { COUNT_EDGE, COUNT_LANES, Count } from '../sim/minis/count';
import { CopyCat } from '../sim/minis/copycat';
import { Mash } from '../sim/minis/mash';
import { OWL_LINE, OWL_POSTS, OWL_STIRS, Owl } from '../sim/minis/owl';
import { FOUL, Quick } from '../sim/minis/quick';
import { Act, INK, TAU, Tag, flatPaint, lambert, painted, pillar, shiny } from './miniKit';
import { box, canvasTexture, cone, orb, part, prop, tube } from './scenery/kit';
import { Theme } from './theme';

/* ---- Button Basher ---- */

const ROCKET_Z = -3.5;

export class MashAct implements Act {
  group = new THREE.Group();
  private sets: { rocket: THREE.Group; flame: THREE.Mesh; tag: Tag; button: THREE.Mesh; y: number }[];

  constructor(private game: Mash) {
    this.sets = game.balls.map((_, i) => {
      const r = RACERS[i];
      const { x, z } = game.spots[i];
      const pad = new THREE.Mesh(prop(
        part(tube(1.8, 2, 0.3, 28), '#ffffff', { at: [0, 0.15, 0] }),
        part(tube(1.5, 1.5, 0.34, 28), r.color, { at: [0, 0.19, 0] }),
        part(new THREE.CylinderGeometry(0.14, 0.14, z - ROCKET_Z - 1.6, 10).rotateX(Math.PI / 2), INK, { at: [0, 0.15, (z - ROCKET_Z) / 2] }),
        part(tube(1.7, 1.8, 0.1, 32), INK, { at: [0, 0.06, z - ROCKET_Z] }),
      ), painted());
      pad.position.set(x, 0, ROCKET_Z);
      const button = new THREE.Mesh(tube(1.4, 1.5, 0.4, 30), shiny('#ff2b1f'));
      button.position.set(x, 0.2, z);
      const rocket = new THREE.Group();
      const body = new THREE.Mesh(prop(
        part(new THREE.CapsuleGeometry(0.8, 1.6, 8, 24), '#ffffff', { at: [0, 1.9, 0] }),
        part(new THREE.SphereGeometry(0.82, 24, 12, 0, TAU, 0, Math.PI / 2), r.color, { at: [0, 2.75, 0], size: [1, 1.5, 1] }),
        part(tube(0.84, 0.84, 0.25, 24), r.color, { at: [0, 1.4, 0] }),
        part(orb(0.36), '#4fc8ff', { at: [0, 2.2, 0.62] }),
        ...[0, 1, 2].map((k) => part(box(0.16, 1.1, 0.9), r.color, { at: [Math.sin((k * TAU) / 3) * 0.95, 0.8, Math.cos((k * TAU) / 3) * 0.95], turn: [0, (k * TAU) / 3, 0] })),
      ), painted());
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.8, 14).rotateX(Math.PI).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: '#ff9a1f' }));
      rocket.add(body, flame);
      rocket.position.set(x, 0.3, ROCKET_Z);
      const tag = new Tag();
      this.group.add(pad, button, rocket, tag.sprite);
      return { rocket, flame, tag, button, y: 0 };
    });
  }

  update(time: number, dt: number, at: (ball: number) => THREE.Vector3) {
    this.sets.forEach((s, i) => {
      const to = this.game.presses[i] * 0.15;
      const climbs = Math.max(0, to - s.y);
      s.y += (to - s.y) * Math.min(1, dt * 9);
      s.rocket.position.y = 0.35 + s.y;
      s.flame.visible = climbs > 0.03;
      s.flame.scale.set(1, 0.7 + Math.min(1, climbs * 2) + 0.2 * Math.sin(time * 50 + i), 1);
      s.tag.set(String(this.game.presses[i]));
      s.tag.sprite.position.set(this.game.spots[i].x, 1.2 + s.y, ROCKET_Z + 1.6);
      s.button.scale.y = at(i).y > 1.03 ? 1 : 0.45;
    });
  }
}

/* ---- Critter Count ---- */

const eye = (x: number, y: number, z: number, r: number) => [part(orb(r), '#ffffff', { at: [x, y, z] }), part(orb(r * 0.55), INK, { at: [x + r * 0.65, y, z] })];
/** Ducks, pigs and frogs, all walking towards +x. */
const critters = () => [
  prop(
    part(orb(1), '#ffd21f', { at: [0, 0.75, 0], size: [1, 0.72, 0.8] }),
    part(cone(0.4, 0.8, 10), '#ffd21f', { at: [-0.95, 1.05, 0], turn: [0, 0, 0.9] }),
    part(orb(0.55), '#ffd21f', { at: [0.7, 1.65, 0] }),
    part(orb(0.36), '#ff7a1f', { at: [1.25, 1.55, 0], size: [1.1, 0.42, 1] }),
    ...eye(0.98, 1.85, 0.3, 0.17), ...eye(0.98, 1.85, -0.3, 0.17),
    ...[1, -1].map((s) => part(orb(0.5), '#ffb300', { at: [-0.1, 0.85, s * 0.68], size: [1.1, 0.7, 0.35] })),
  ),
  prop(
    part(orb(1), '#ff8fb8', { at: [0, 0.95, 0], size: [1.15, 0.8, 0.85] }),
    part(orb(0.62), '#ff8fb8', { at: [0.95, 1.2, 0] }),
    part(new THREE.CylinderGeometry(0.32, 0.32, 0.35, 16).rotateZ(Math.PI / 2), '#e0558a', { at: [1.6, 1.12, 0] }),
    ...[1, -1].flatMap((s) => [
      part(cone(0.24, 0.45, 6), '#e0558a', { at: [0.85, 1.85, s * 0.35] }),
      ...eye(1.35, 1.42, s * 0.28, 0.15),
      part(tube(0.17, 0.17, 0.5, 10), '#e0558a', { at: [0.55, 0.25, s * 0.42] }),
      part(tube(0.17, 0.17, 0.5, 10), '#e0558a', { at: [-0.55, 0.25, s * 0.42] }),
    ]),
    part(new THREE.TorusGeometry(0.2, 0.07, 6, 12), '#e0558a', { at: [-1.2, 1.15, 0] }),
  ),
  prop(
    part(orb(1), '#2fae4a', { at: [0, 0.65, 0], size: [1.1, 0.62, 0.95] }),
    part(orb(0.7), '#c9f79a', { at: [0.42, 0.5, 0], size: [1.05, 0.55, 1] }),
    ...[1, -1].flatMap((s) => [
      part(orb(0.36), '#2fae4a', { at: [0.55, 1.25, s * 0.45] }),
      ...eye(0.78, 1.32, s * 0.45, 0.24),
      part(orb(0.45), '#23893a', { at: [-0.55, 0.42, s * 0.85], size: [1.3, 0.7, 0.6] }),
    ]),
  ),
];

export class CountAct implements Act {
  group = new THREE.Group();
  private kinds = critters();
  private paint = painted();
  private shown = new Map<object, THREE.Mesh>();
  private tags: Tag[];

  constructor(private game: Count, theme: Theme, private me: number, private calm: boolean) {
    // Hedges at both ends, for the critters to come out of.
    const deep = COUNT_LANES.at(-1)! - COUNT_LANES[0] + 3.4;
    const mid = (COUNT_LANES.at(-1)! + COUNT_LANES[0]) / 2;
    for (const s of [-1, 1]) {
      const hedge = new THREE.Mesh(prop(
        part(box(2.6, 2.9, deep), '#2c9a45', { at: [0, 1.45, 0] }),
        ...Array.from({ length: 9 }, (_, k) => part(orb(1.05), k % 2 ? '#37b84f' : '#2c9a45', { at: [0, 2.8, (k / 8 - 0.5) * (deep - 1)] })),
        ...COUNT_LANES.map((z) => part(box(0.1, 2.3, 2), INK, { at: [-s * 1.3, 1.15, z - mid] })),
      ), painted());
      hedge.position.set(s * (COUNT_EDGE - 0.1), 0, mid);
      this.group.add(hedge);
    }
    for (const z of COUNT_LANES) {
      const lane = new THREE.Mesh(new THREE.PlaneGeometry(game.area.half * 2 - 1, 2.1).rotateX(-Math.PI / 2), flatPaint(theme.side, 0.35));
      lane.position.set(0, 0.05, z);
      this.group.add(lane);
    }
    this.tags = game.balls.map(() => new Tag());
    for (const t of this.tags) this.group.add(t.sprite);
  }

  update(time: number, _dt: number, at: (ball: number) => THREE.Vector3) {
    const { into, open, counts, now } = this.game;
    const live = new Set<object>();
    if (time > 0)
      now.critters.forEach((c, i) => {
        const x = (into - c.at) * c.speed - COUNT_EDGE;
        if (x < -COUNT_EDGE || x > COUNT_EDGE) return;
        live.add(c);
        let o = this.shown.get(c);
        if (!o) {
          o = new THREE.Mesh(this.kinds[c.kind], this.paint);
          o.rotation.y = c.way > 0 ? 0 : Math.PI;
          this.shown.set(c, o);
          this.group.add(o);
        }
        const step = time * 11 + i;
        o.position.set(x * c.way, this.calm ? 0.05 : Math.abs(Math.sin(step)) * 0.5, COUNT_LANES[c.lane]);
        o.rotation.z = this.calm ? 0 : Math.sin(step) * 0.12;
      });
    for (const [c, o] of this.shown)
      if (!live.has(c)) {
        this.group.remove(o);
        this.shown.delete(c);
      }
    this.tags.forEach((t, i) => {
      // Rivals keep their numbers to themselves until time is up.
      t.set(i === this.me || (time > 0 && !open) ? String(counts[i]) : '?');
      const p = at(i);
      t.sprite.position.set(p.x, p.y + 0.4, p.z + 2.1);
    });
  }
}

/* ---- Quick Draw ---- */

const LAMP = { red: '#ff2b1f', green: '#1fe04f', off: '#3a3357' };
const FAKES = ['#ffc61a', '#2f8bff', '#ff4fd0'];

export class QuickAct implements Act {
  group = new THREE.Group();
  private bulb = new THREE.MeshPhongMaterial({ shininess: 120, emissiveIntensity: 0.75 });
  private glow = flatPaint('#ffffff', 0.3);
  private tags: Tag[];

  constructor(private game: Quick, theme: Theme) {
    const post = new THREE.Mesh(prop(
      part(tube(1.6, 2, 0.6, 28), theme.warn, { at: [0, 0.3, 0] }),
      part(tube(0.45, 0.45, 3, 16), INK, { at: [0, 1.6, 0] }),
      part(new THREE.CylinderGeometry(3, 3, 1.2, 40).rotateX(Math.PI / 2), INK, { at: [0, 5, -0.6] }),
      part(new THREE.TorusGeometry(2.9, 0.35, 10, 40), theme.edge, { at: [0, 5, 0] }),
    ), painted());
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(2.6, 36, 24).scale(1, 1, 0.55), this.bulb);
    bulb.position.set(0, 5, 0.1);
    const lamp = new THREE.Group();
    lamp.add(post, bulb);
    lamp.position.set(0, 0, -5.5);
    lamp.rotation.x = -0.25;
    const glow = new THREE.Mesh(new THREE.CircleGeometry(8.5, 48).rotateX(-Math.PI / 2), this.glow);
    glow.position.set(0, 0.06, -1.5);
    this.group.add(lamp, glow);
    this.tags = game.spots.map(({ x, z }, i) => {
      const spot = new THREE.Mesh(new THREE.CircleGeometry(1.9, 36).rotateX(-Math.PI / 2), flatPaint(RACERS[i].color, 0.85));
      spot.position.set(x, 0.05, z);
      const tag = new Tag();
      tag.sprite.position.set(x, 0.6, z + 2.7);
      this.group.add(spot, tag.sprite);
      return tag;
    });
  }

  update() {
    const { lamp, react, round } = this.game;
    const color = lamp === 'fake' ? FAKES[round % FAKES.length] : LAMP[lamp];
    this.bulb.color.set(color);
    this.bulb.emissive.set(lamp === 'off' ? '#000000' : color);
    this.glow.color.set(color);
    this.glow.opacity = lamp === 'off' ? 0 : lamp === 'green' ? 0.6 : 0.3;
    this.tags.forEach((t, i) => t.set(react[i] === FOUL ? 'Early!' : react[i] >= 0 ? react[i].toFixed(2) : ''));
  }
}

/* ---- Copy Cat ---- */

/** Where each direction's plate lies, how far its arrow is turned, and its color. */
const PLATES = [
  { x: 0, z: -1, turn: 0, color: '#ff3b2f' },
  { x: 1, z: 0, turn: Math.PI / 2, color: '#2f7bff' },
  { x: 0, z: 1, turn: Math.PI, color: '#ffc61a' },
  { x: -1, z: 0, turn: -Math.PI / 2, color: '#18b45a' },
];

export class CopyCatAct implements Act {
  group = new THREE.Group();
  private plates: { o: THREE.Mesh; top: THREE.MeshPhongMaterial; color: THREE.Color }[];
  private tags: Tag[];

  constructor(private game: CopyCat, private me: number) {
    const base = new THREE.Mesh(tube(7.2, 7.4, 0.3, 56), lambert(INK));
    base.position.set(0, 0.1, -3.4);
    this.group.add(base);
    this.plates = PLATES.map((p) => {
      const map = canvasTexture(256, 256, (c) => {
        c.fillStyle = p.color;
        c.fillRect(0, 0, 256, 256);
        c.strokeStyle = '#ffffff';
        c.lineWidth = 14;
        c.strokeRect(7, 7, 242, 242);
        c.translate(128, 128);
        c.rotate(p.turn);
        c.fillStyle = '#ffffff';
        c.beginPath();
        for (const [x, y] of [[0, -84], [80, 4], [32, 4], [32, 78], [-32, 78], [-32, 4], [-80, 4]]) c.lineTo(x, y);
        c.fill();
      });
      const color = new THREE.Color(p.color);
      const top = new THREE.MeshPhongMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0, shininess: 60 });
      const side = lambert(p.color);
      const o = new THREE.Mesh(new THREE.BoxGeometry(4, 0.8, 4), [side, side, top, side, side, side]);
      o.position.set(p.x * 4.4, 0.6, p.z * 4.4 - 3.4);
      this.group.add(o);
      return { o, top, color };
    });
    this.tags = game.balls.map(() => new Tag());
    for (const t of this.tags) this.group.add(t.sprite);
  }

  update(time: number, dt: number, at: (ball: number) => THREE.Vector3) {
    const { game, me } = this;
    const { open, lit, now, right, slipped } = game;
    // Lights up for the dance, and then for our own presses. Nobody sees what the others press.
    const on = open ? (slipped[me] ? 0 : game.held[me]) : lit;
    this.plates.forEach((p, i) => {
      const bright = on === i + 1;
      const dim = open || time < 0 ? 0.75 : 0.35;
      p.top.color.setScalar(bright ? 1 : dim);
      p.top.emissiveIntensity = bright ? 0.7 : 0;
      p.o.position.y += ((bright ? 1.1 : 0.5) - p.o.position.y) * Math.min(1, dt * 22);
      p.o.scale.setScalar(bright ? 1.08 : 1);
    });
    this.tags.forEach((t, i) => {
      t.set(time < now.ask || time <= 0 ? '' : slipped[i] ? 'Oops!' : `${right[i]}/${now.steps.length}`);
      const p = at(i);
      t.sprite.position.set(p.x, p.y + 0.4, p.z + 2.1);
    });
  }
}

/* ---- Night Owl ---- */

export class OwlAct implements Act {
  group = new THREE.Group();
  private owl = new THREE.Group();
  private lids: THREE.Mesh[] = [];
  private stare = flatPaint('#ff1f3a', 0);
  private goals: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
  private snore = new Tag();

  constructor(private game: Owl, theme: Theme, private me: number, private calm: boolean) {
    for (const o of OWL_POSTS.slice(1)) this.group.add(pillar(o, theme));
    const [coat, dark] = ['#7a4fd0', '#4d2f94'];
    this.owl.add(new THREE.Mesh(prop(
      part(new THREE.SphereGeometry(2.7, 30, 22), coat, { at: [0, 1.6, 0], size: [1.15, 1.05, 0.9] }),
      part(new THREE.SphereGeometry(1.7, 24, 16), '#e6d6ff', { at: [0, 0.7, 1.3], size: [1, 1, 0.7] }),
      ...[-1, 1].flatMap((s) => [
        part(cone(0.7, 1.7, 8), coat, { at: [s * 1.8, 4.2, 0], turn: [0, 0, -s * 0.35] }),
        part(new THREE.SphereGeometry(1.5, 20, 14), dark, { at: [s * 3, 1.3, -0.1], size: [0.45, 1.1, 0.8] }),
        part(new THREE.SphereGeometry(1.12, 24, 18), '#ffffff', { at: [s * 1.2, 2.6, 1.6] }),
        part(new THREE.SphereGeometry(0.56, 18, 14), INK, { at: [s * 1.15, 2.85, 2.35] }),
      ]),
      part(cone(0.42, 0.9, 6), '#ff9a1f', { at: [0, 1.75, 2.5], turn: [2.4, 0, 0] }),
    ), painted()));
    for (const s of [-1, 1]) {
      const lid = new THREE.Mesh(new THREE.SphereGeometry(1.22, 24, 12, 0, TAU, 0, Math.PI / 2), new THREE.MeshPhongMaterial({ color: dark, side: THREE.DoubleSide }));
      lid.position.set(s * 1.2, 2.6, 1.6);
      this.lids.push(lid);
      this.owl.add(lid);
    }
    this.owl.scale.setScalar(0.85);
    this.owl.rotation.x = -0.3;
    const { half } = game.area;
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 - 1, half * 2 - 1).rotateX(-Math.PI / 2), this.stare);
    beam.position.y = 0.05;
    // The end we are heading for lights up.
    this.goals = [-1, 1].map((s) => {
      const o = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 - 1, half - OWL_LINE - 0.4).rotateX(-Math.PI / 2), flatPaint(RACERS[me].color, 0));
      o.position.set(0, 0.07, s * (half + OWL_LINE - 0.4) * 0.5);
      return o;
    });
    this.snore.set('z z z');
    this.group.add(this.owl, beam, ...this.goals, this.snore.sprite);
  }

  update(time: number, dt: number) {
    const { look, watching, heading } = this.game;
    // 0 is fast asleep and 1 is wide awake.
    const open = !look ? 0 : watching ? 1 : 0.5 * Math.min(1, (time - look.at) / (OWL_STIRS * 0.4));
    for (const l of this.lids) l.rotation.x += (1.45 - open * 2.95 - l.rotation.x) * Math.min(1, dt * 24);
    this.owl.position.y = watching ? 0.6 : this.calm ? 0 : 0.18 * Math.sin(time * 2);
    this.stare.color.set(watching ? '#ff1f3a' : '#ffc61a');
    this.stare.opacity = watching ? 0.42 : look ? 0.28 : 0;
    this.goals.forEach((g, i) => (g.material.opacity = heading[this.me] === (i ? 1 : -1) ? (this.calm ? 0.7 : 0.6 + 0.2 * Math.sin(time * 6)) : 0.12));
    this.snore.sprite.visible = !look;
    this.snore.sprite.position.set(3.4, 4.6 + (this.calm ? 0 : 0.4 * Math.sin(time * 2)), 0);
  }
}
