import * as THREE from 'three';
import { BASE_R, FLAG_POSTS, Flags } from '../sim/minis/flags';
import { BEACH_R } from '../sim/minis/beach';
import { SOCCER_GOAL, SOCCER_HALF, Soccer } from '../sim/minis/soccer';
import { GOOD, PERFECT, TUG_BEATS, TUG_WIN, Tug } from '../sim/minis/tug';
import { TEAMS } from '../teams';
import { Act, INK, TAU, Tag, flatPaint, painted, pillar, rail, shiny } from './miniKit';
import { box, canvasTexture, orb, part, prop, tube } from './scenery/kit';
import { Theme } from './theme';

/* ---- Soccer ---- */

export class SoccerAct implements Act {
  group = new THREE.Group();
  private ball: THREE.Mesh;
  private shade: THREE.Mesh;

  constructor(private game: Soccer, theme: Theme) {
    const lines = canvasTexture(512, 512, (c) => {
      c.strokeStyle = '#ffffff';
      c.lineWidth = 7;
      c.strokeRect(14, 14, 484, 484);
      c.beginPath();
      c.moveTo(256, 14);
      c.lineTo(256, 498);
      c.moveTo(326, 256);
      c.arc(256, 256, 70, 0, TAU);
      c.stroke();
      const g = (SOCCER_GOAL / SOCCER_HALF) * 256 + 20;
      c.strokeRect(14, 256 - g, 74, g * 2);
      c.strokeRect(424, 256 - g, 74, g * 2);
    });
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(SOCCER_HALF * 2, SOCCER_HALF * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: lines, transparent: true, depthWrite: false }));
    pitch.position.y = 0.04;
    this.group.add(pitch);
    const net = canvasTexture(64, 64, (c) => {
      c.strokeStyle = '#ffffff';
      c.lineWidth = 6;
      c.strokeRect(0, 0, 64, 64);
    });
    net.wrapS = net.wrapT = THREE.RepeatWrapping;
    net.repeat.set(12, 3);
    const long = SOCCER_HALF - SOCCER_GOAL;
    for (const side of [0, 1]) {
      const { color } = TEAMS[side];
      const end = new THREE.Group();
      end.position.x = -game.way(side) * (SOCCER_HALF + 0.45);
      end.rotation.y = side ? Math.PI / 2 : -Math.PI / 2;
      for (const s of [-1, 1]) {
        const wall = new THREE.Mesh(prop(...rail(long, theme.edge, theme.warn)), painted());
        wall.position.x = s * (SOCCER_GOAL + long / 2 + 0.3);
        end.add(wall);
      }
      end.add(new THREE.Mesh(prop(
        ...[-1, 1].map((s) => part(tube(0.34, 0.34, 3.4, 16), color, { at: [s * SOCCER_GOAL, 1.7, 0] })),
        part(new THREE.CylinderGeometry(0.34, 0.34, SOCCER_GOAL * 2, 16).rotateZ(Math.PI / 2), color, { at: [0, 3.4, 0] }),
        part(box(SOCCER_GOAL * 2, 0.6, 2.4), color, { at: [0, -0.32, 1.2] }),
      ), painted()));
      const webbing = new THREE.MeshBasicMaterial({ map: net, transparent: true, side: THREE.DoubleSide, alphaTest: 0.3 });
      const back = new THREE.Mesh(new THREE.PlaneGeometry(SOCCER_GOAL * 2, 4.1), webbing);
      back.position.set(0, 1.7, 1.2);
      back.rotation.x = -0.62;
      end.add(back);
      this.group.add(end);
      const along = new THREE.Mesh(prop(...rail(SOCCER_HALF * 2, theme.edge, theme.warn)), painted());
      along.position.z = (side ? 1 : -1) * (SOCCER_HALF + 0.45);
      this.group.add(along);
    }
    // Black patches where the corners of an icosahedron are.
    const at = new THREE.IcosahedronGeometry(1, 0).getAttribute('position');
    const spots = new Map<string, THREE.Vector3>();
    for (let i = 0; i < at.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(at, i);
      spots.set(p.toArray().map((v) => v.toFixed(2)).join(), p);
    }
    this.ball = new THREE.Mesh(prop(
      part(new THREE.SphereGeometry(BEACH_R, 32, 24), '#ffffff'),
      ...[...spots.values()].map((p) => {
        const g = new THREE.SphereGeometry(BEACH_R * 1.03, 5, 3, 0, TAU, 0, 0.42);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p));
        return part(g, INK);
      }),
    ), painted());
    this.shade = new THREE.Mesh(new THREE.CircleGeometry(BEACH_R, 28).rotateX(-Math.PI / 2), flatPaint('#14082e', 0.35));
    this.group.add(this.ball, this.shade);
  }

  update(_time: number, dt: number) {
    const { p, v, wait } = this.game;
    this.ball.position.set(p.x, BEACH_R + (Math.min(wait, 0.8) / 0.8) ** 2 * 18, p.z);
    this.ball.visible = this.shade.visible = wait < 0.8;
    this.shade.position.set(p.x, 0.07, p.z);
    const pace = Math.hypot(v.x, v.z);
    if (pace > 0.1) this.ball.rotateOnWorldAxis(new THREE.Vector3(v.z / pace, 0, -v.x / pace), (pace * dt) / BEACH_R);
  }
}

/* ---- Flag Heist ---- */

export class FlagsAct implements Act {
  group = new THREE.Group();
  private flags: { o: THREE.Group; cloth: THREE.Mesh }[];

  constructor(private game: Flags, theme: Theme, private calm: boolean) {
    for (const o of FLAG_POSTS) this.group.add(pillar(o, theme));
    this.flags = TEAMS.map(({ color }, side) => {
      const { x, z } = game.base(side);
      const base = new THREE.Mesh(prop(
        part(tube(BASE_R, BASE_R, 0.08, 48), '#ffffff', { at: [0, 0.05, 0] }),
        part(tube(BASE_R - 0.25, BASE_R - 0.25, 0.1, 48), color, { at: [0, 0.06, 0] }),
        part(tube(0.8, 0.8, 0.14, 32), '#ffffff', { at: [0, 0.07, 0] }),
      ), painted());
      base.position.set(x, 0, z);
      const o = new THREE.Group();
      const pole = new THREE.Mesh(prop(part(tube(0.11, 0.11, 3.8, 10), '#ffffff', { at: [0, 1.9, 0] }), part(orb(0.26), '#ffd21f', { at: [0, 3.9, 0] })), painted());
      const s = new THREE.Shape([[0, 0], [2.3, 0.75], [0, 1.5]].map(([a, b]) => new THREE.Vector2(a, b)));
      const cloth = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelSize: 0.05, bevelThickness: 0.05 }), shiny(color));
      cloth.position.y = 2.2;
      o.add(pole, cloth);
      o.scale.setScalar(1.2);
      o.position.set(x, 0, z);
      this.group.add(base, o);
      return { o, cloth };
    });
  }

  update(time: number, dt: number, at: (ball: number) => THREE.Vector3) {
    this.flags.forEach(({ o, cloth }, side) => {
      const c = this.game.carrier[side];
      const home = this.game.base(side);
      const p = c < 0 ? new THREE.Vector3(home.x, 0, home.z) : at(c).clone().add(new THREE.Vector3(0, 0.7, 0));
      o.position.lerp(p, Math.min(1, dt * (c < 0 ? 9 : 22)));
      cloth.rotation.y = this.calm ? 0 : Math.sin(time * (c < 0 ? 3 : 11) + side) * 0.35;
    });
  }
}

/* ---- Tug of War ---- */

const DRUM_Z = -5;
/** Size of the drum's rim, and how fast the rings close in on it. */
const RIM = 2.3;
const CLOSES = 5;

export class TugAct implements Act {
  group = new THREE.Group();
  private rope = new THREE.Group();
  private drum: THREE.Mesh;
  private rings: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[];
  private tags: Tag[];

  constructor(private game: Tug) {
    this.tags = game.balls.map(() => new Tag());
    const twist = canvasTexture(256, 32, (c) => {
      c.fillStyle = '#e8b86a';
      c.fillRect(0, 0, 256, 32);
      c.strokeStyle = '#9a6426';
      c.lineWidth = 6;
      for (let x = -32; x < 288; x += 32) {
        c.beginPath();
        c.moveTo(x, 34);
        c.lineTo(x + 24, -2);
        c.stroke();
      }
    });
    twist.wrapS = twist.wrapT = THREE.RepeatWrapping;
    twist.repeat.set(7, 1);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(24, 0.6).rotateX(-0.6), new THREE.MeshLambertMaterial({ map: twist, side: THREE.DoubleSide }));
    line.position.y = 1.25;
    const flag = new THREE.Mesh(prop(part(tube(0.45, 0.45, 0.9, 16), '#ff2b1f', { turn: [0, 0, Math.PI / 2] }), part(new THREE.ConeGeometry(0.6, 1.3, 4), '#ff2b1f', { at: [0, -0.7, 0.3], turn: [Math.PI, 0, 0] })), painted());
    flag.position.y = 1.35;
    this.rope.add(line, flag);
    this.rope.position.z = 1.9;
    this.group.add(this.rope);
    // Pull the red flag over your own line to win.
    for (const s of [0, 1]) {
      const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 7).rotateX(-Math.PI / 2), flatPaint(TEAMS[s].color, 0.95));
      mark.position.set((s ? 1 : -1) * TUG_WIN, 0.05, 2.4);
      this.group.add(mark);
    }
    this.drum = new THREE.Mesh(prop(
      part(tube(RIM, RIM * 0.9, 1.5, 40), '#d3122e', { at: [0, 0.75, 0] }),
      part(tube(RIM + 0.12, RIM + 0.12, 0.3, 40), '#ffc61a', { at: [0, 1.4, 0] }),
      part(tube(RIM - 0.2, RIM - 0.2, 0.1, 40), '#fff3d9', { at: [0, 1.55, 0] }),
    ), painted());
    this.drum.position.z = DRUM_Z;
    this.group.add(this.drum);
    this.rings = [0, 1, 2].map(() => {
      const o = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false }));
      o.position.set(0, 1.65, DRUM_Z);
      o.renderOrder = 3;
      return o;
    });
    this.group.add(...this.rings, ...this.tags.map((t) => t.sprite));
  }

  update(_time: number, dt: number, at: (ball: number) => THREE.Vector3) {
    const { game } = this;
    this.rope.position.x = game.rope;
    const t = game.into;
    const coming = game.time > 0 && game.won < 0 ? TUG_BEATS.filter((b) => b > t - GOOD && b < t + 1.3) : [];
    this.rings.forEach((o, i) => {
      const b = coming[i];
      o.visible = b !== undefined;
      if (b === undefined) return;
      const left = b - t;
      o.scale.setScalar(RIM + Math.max(-0.12, left) * CLOSES);
      o.material.color.set(Math.abs(left) < PERFECT ? '#3dff6e' : Math.abs(left) < GOOD ? '#ffe14d' : '#ffffff');
      o.material.opacity = Math.min(1, (1.3 - left) * 2.5);
    });
    // The skin jumps with every beat.
    const since = Math.min(...TUG_BEATS.map((b) => (t >= b ? t - b : 9)));
    const size = 1 + 0.12 * Math.max(0, 1 - since / 0.16);
    this.drum.scale.x += (size - this.drum.scale.x) * Math.min(1, dt * 40);
    this.drum.scale.z = this.drum.scale.x;
    this.tags.forEach((tag, i) => {
      const age = game.beat[i] < 0 || !game.pulling ? 9 : t - TUG_BEATS[game.beat[i]];
      tag.set(age > 0.42 ? '' : ['Oops!', 'Good', 'Perfect!'][game.how[i]]);
      const p = at(i);
      tag.sprite.position.set(p.x, p.y + 0.4, p.z + 2.3);
    });
  }
}
