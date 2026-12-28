import * as THREE from 'three';
import { RACERS } from '../racers';
import { BALLOON_OPEN, Balloon, PUMP_Z } from '../sim/minis/balloon';
import { BEACH_R, Beach, GOAL_HALF } from '../sim/minis/beach';
import { AIMING, Cannons, HEADINGS, LANES, LANE_GAP, MUZZLE, SHOT_R, Shot, laneOffset, shotAt } from '../sim/minis/cannons';
import { CROWN_POSTS, Crown } from '../sim/minis/crown';
import { ICE_GRID, ICE_HOLDS, ICE_TILE, Ice } from '../sim/minis/ice';
import { SNOW_POSTS, SNOW_R, Snow } from '../sim/minis/snow';
import { discard } from './discard';
import { Act, INK, TAU, Tag, flatPaint, lambert, painted, pillar, rail, shiny } from './miniKit';
import { box, canvasTexture, cone, orb, part, prop, tube } from './scenery/kit';
import { Theme } from './theme';

/* ---- Thin Ice ---- */

/** Ice that is whole, cracked, and about to go. */
function iceFace(cracks: number) {
  return canvasTexture(128, 128, (c) => {
    c.fillStyle = ['#c9f1ff', '#9fdcf7', '#ffd7e2'][cracks];
    c.fillRect(0, 0, 128, 128);
    c.strokeStyle = '#ffffff';
    c.lineWidth = 7;
    c.strokeRect(4, 4, 120, 120);
    c.lineCap = 'round';
    c.lineWidth = 5;
    c.globalAlpha = 0.8;
    for (const [x, y, n] of [[24, 46, 22], [34, 54, 14]]) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + n, y - n);
      c.stroke();
    }
    c.globalAlpha = 1;
    c.strokeStyle = cracks === 2 ? '#e0244f' : '#1f6f9e';
    c.lineWidth = 3 + cracks * 1.5;
    for (let k = 0; k < cracks * 4; k++) {
      const a = (k * TAU) / (cracks * 4) + 0.4;
      c.beginPath();
      c.moveTo(64, 64);
      c.lineTo(64 + Math.sin(a) * 26, 64 + Math.cos(a) * 26);
      c.lineTo(64 + Math.sin(a + 0.35) * 54, 64 + Math.cos(a + 0.35) * 54);
      c.stroke();
    }
  });
}

export class IceAct implements Act {
  group = new THREE.Group();
  private tiles: THREE.Mesh<THREE.BufferGeometry, THREE.Material[]>[] = [];
  private faces: THREE.Material[][];

  constructor(private game: Ice, private calm: boolean) {
    const side = shiny('#5fb9e6');
    this.faces = [0, 1, 2].map((n) => [side, side, new THREE.MeshPhongMaterial({ map: iceFace(n), shininess: 140 }), side, side, side]);
    const g = new THREE.BoxGeometry(ICE_TILE - 0.1, 0.9, ICE_TILE - 0.1).translate(0, -0.45, 0);
    for (let i = 0; i < ICE_GRID ** 2; i++) {
      const o = new THREE.Mesh(g, this.faces[0]);
      const p = game.middle(i);
      o.position.set(p.x, 0, p.z);
      this.tiles.push(o);
      this.group.add(o);
    }
  }

  update(time: number) {
    this.tiles.forEach((o, i) => {
      const t = this.game.broken(i);
      const holds = t === null || t < 0;
      // Comes back small first, a sign that it will soon hold again.
      const back = holds ? 1 : t - this.game.thaw + 0.7;
      o.visible = holds || t < 0.8 || back > 0;
      o.material = this.faces[t === null || back < 1 && back > 0 ? 0 : t < -ICE_HOLDS / 2 ? 1 : 2];
      o.scale.setScalar(!holds && back > 0 ? 0.15 + 0.7 * back : 1);
      o.position.y = t === null || back > 0 && !holds ? 0 : t < 0 ? (this.calm ? 0 : Math.sin(time * 60 + i) * 0.05) - 0.05 : -30 * t * t;
      o.rotation.x = holds || back > 0 ? 0 : t * ((i % 3) - 1);
    });
  }
}

/* ---- Cannon Alley ---- */

export class CannonsAct implements Act {
  group = new THREE.Group();
  private guns: { barrel: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhongMaterial>; lane: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> }[] = [];
  private balls = new Map<Shot, THREE.Mesh>();
  private iron = shiny('#2a2140', 130);

  constructor(private game: Cannons, theme: Theme, private calm: boolean) {
    const { half } = game.area;
    HEADINGS.forEach((h, side) => {
      const turn = Math.atan2(h.x, h.z);
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(LANES * LANE_GAP + 1, 1, 2.6), lambert(theme.side));
      ledge.position.set(-h.x * (MUZZLE + 0.2), -0.6, -h.z * (MUZZLE + 0.2));
      ledge.rotation.y = turn;
      this.group.add(ledge);
      for (let l = 0; l < LANES; l++) {
        const at = shotAt({ side, lane: l, at: 0, speed: 0 }, 0);
        const barrel = new THREE.Mesh(prop(
          part(new THREE.CylinderGeometry(1.05, 1.25, 2.4, 20).rotateX(Math.PI / 2), theme.edge, { at: [0, 0, -0.2] }),
          part(new THREE.TorusGeometry(1.08, 0.2, 8, 24), theme.warn, { at: [0, 0, 1] }),
          part(new THREE.SphereGeometry(1.25, 18, 12), theme.edge, { at: [0, 0, -1.4], size: [1, 1, 0.6] }),
          part(new THREE.CircleGeometry(0.95, 20), '#1a1030', { at: [0, 0, 1.03] }),
        ), new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 80, emissive: '#ff2a1a', emissiveIntensity: 0 }));
        barrel.position.set(at.x, at.y, at.z);
        barrel.rotation.y = turn;
        const lane = new THREE.Mesh(new THREE.PlaneGeometry(SHOT_R * 2, half * 2).rotateX(-Math.PI / 2), flatPaint('#ff1f2f', 0));
        const o = laneOffset(l);
        lane.position.set(h.z * o, 0.05 + side * 0.01, h.x * o);
        lane.rotation.y = turn;
        this.guns.push({ barrel, lane });
        this.group.add(barrel, lane);
      }
    });
  }

  update(time: number) {
    const live = this.game.live;
    for (const g of this.guns) {
      g.barrel.material.emissiveIntensity = g.lane.material.opacity = 0;
      g.barrel.scale.setScalar(1);
    }
    for (const [s, o] of this.balls)
      if (!live.includes(s)) {
        this.group.remove(o);
        o.geometry.dispose();
        this.balls.delete(s);
      }
    for (const s of live) {
      const g = this.guns[s.side * LANES + s.lane];
      const t = time - s.at;
      if (t < 0) {
        const near = 1 + t / AIMING;
        const blink = this.calm ? 0.7 : 0.55 + 0.45 * Math.sin(t * 30);
        g.barrel.material.emissiveIntensity = 0.3 + near * 0.6 * blink;
        g.barrel.scale.setScalar(1 + near * 0.18);
        g.lane.material.opacity = 0.18 + near * 0.32;
        continue;
      }
      // Kicks back as it goes off.
      if (t < 0.25) g.barrel.scale.set(1.2 - t * 0.8, 1.2 - t * 0.8, 0.7 + t * 1.2);
      let o = this.balls.get(s);
      if (!o) {
        o = new THREE.Mesh(new THREE.SphereGeometry(SHOT_R, 22, 16), this.iron);
        this.balls.set(s, o);
        this.group.add(o);
      }
      const d = t * s.speed;
      const p = shotAt(s, d);
      // Past the far cannons it drops out of sight.
      const over = Math.max(0, d - MUZZLE - this.game.area.half);
      o.position.set(p.x, p.y - over * over * 0.35, p.z);
    }
  }
}

/* ---- Snowball Fight ---- */

export class SnowAct implements Act {
  group = new THREE.Group();
  private balls = new Map<number, THREE.Group>();
  private arrow: THREE.Mesh;

  constructor(private game: Snow, private me: number) {
    SNOW_POSTS.forEach((o, i) => {
      const man = new THREE.Mesh(prop(
        part(new THREE.SphereGeometry(o.r, 24, 16), '#ffffff', { at: [0, o.r * 0.75, 0] }),
        part(new THREE.SphereGeometry(o.r * 0.7, 22, 14), '#ffffff', { at: [0, o.r * 1.95, 0] }),
        part(new THREE.TorusGeometry(o.r * 0.62, o.r * 0.14, 8, 22).rotateX(Math.PI / 2), RACERS[i % RACERS.length].color, { at: [0, o.r * 1.5, 0] }),
        part(cone(o.r * 0.13, o.r * 0.7, 10), '#ff7a1f', { at: [0, o.r * 2, o.r * 0.95], turn: [Math.PI / 2, 0, 0] }),
        ...[-1, 1].map((s) => part(orb(o.r * 0.1), INK, { at: [s * o.r * 0.26, o.r * 2.2, o.r * 0.62] })),
        part(tube(o.r * 0.75, o.r * 0.75, o.r * 0.1, 20), INK, { at: [0, o.r * 2.5, 0] }),
        part(tube(o.r * 0.45, o.r * 0.5, o.r * 0.6, 20), INK, { at: [0, o.r * 2.8, 0] }),
      ), painted());
      man.position.set(o.x, 0, o.z);
      this.group.add(man);
    });
    // Shows which way we would throw.
    const s = new THREE.Shape([[-0.55, 0], [0, 1.1], [0.55, 0], [0, 0.3]].map(([x, y]) => new THREE.Vector2(x, y)));
    this.arrow = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(Math.PI / 2).translate(0, 0, 1.75), new THREE.MeshBasicMaterial({ color: RACERS[me].color, side: THREE.DoubleSide, transparent: true, depthWrite: false }));
    this.group.add(this.arrow);
  }

  update(time: number, _dt: number, at: (ball: number) => THREE.Vector3) {
    const p = at(this.me);
    this.arrow.position.set(p.x, 0.1, p.z);
    this.arrow.rotation.y = this.game.balls[this.me].yaw;
    this.arrow.visible = this.game.balls[this.me].state === 'racing';
    (this.arrow.material as THREE.MeshBasicMaterial).opacity = this.game.reload[this.me] > 0 ? 0.3 : 1;
    const live = new Set(this.game.flying.map((s) => s.id));
    for (const [id, o] of this.balls)
      if (!live.has(id)) {
        this.group.remove(o);
        discard(o);
        this.balls.delete(id);
      }
    for (const s of this.game.flying) {
      let o = this.balls.get(s.id);
      if (!o) {
        o = new THREE.Group();
        // A band in the thrower's color.
        const body = new THREE.Mesh(prop(part(new THREE.IcosahedronGeometry(SNOW_R * 1.15, 2), '#ffffff'), part(new THREE.TorusGeometry(SNOW_R * 1.1, 0.13, 6, 18), RACERS[s.owner].color)), painted());
        const shade = new THREE.Mesh(new THREE.CircleGeometry(SNOW_R * 1.2, 18).rotateX(-Math.PI / 2), flatPaint('#1b2c66', 0.35));
        shade.position.y = 0.06 - s.p.y;
        o.add(body, shade);
        this.balls.set(s.id, o);
        this.group.add(o);
      }
      o.position.set(s.p.x, s.p.y, s.p.z);
      o.children[0].rotation.set(time * 14, s.id, 0);
    }
  }
}

/* ---- Crown Thief ---- */

export class CrownAct implements Act {
  group = new THREE.Group();
  private crown: THREE.Mesh;
  private ring: THREE.Mesh;

  constructor(private game: Crown, theme: Theme, private me: number, private calm: boolean) {
    for (const o of CROWN_POSTS) this.group.add(pillar(o, theme));
    const gems = ['#ff3b5c', '#1fb6ff', '#7bd62f', '#b05bff', '#ff8a1f'];
    this.crown = new THREE.Mesh(prop(
      part(tube(1, 0.9, 0.55, 30), '#ffc61a', { at: [0, 0.27, 0] }),
      ...gems.flatMap((g, k) => {
        const [x, z] = [Math.sin((k * TAU) / 5), Math.cos((k * TAU) / 5)];
        return [
          part(cone(0.36, 0.95, 4), '#ffc61a', { at: [x * 0.82, 0.95, z * 0.82] }),
          part(orb(0.17), '#fff3b0', { at: [x * 0.82, 1.45, z * 0.82] }),
          part(orb(0.2), g, { at: [x * 0.95, 0.28, z * 0.95] }),
        ];
      }),
    ), new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 140, emissive: '#5a3a00' }));
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1.75, 2.2, 40).rotateX(-Math.PI / 2), flatPaint('#ffc61a', 0.9));
    this.group.add(this.crown, this.ring);
  }

  update(time: number, dt: number, at: (ball: number) => THREE.Vector3) {
    const { holder } = this.game;
    const p = holder < 0 ? new THREE.Vector3(0, -1.6, 0) : at(holder);
    // It hops over to whoever stole it.
    this.crown.position.lerp(new THREE.Vector3(p.x, p.y + 2.4 + (this.calm ? 0 : 0.15 * Math.sin(time * 5)), p.z), Math.min(1, dt * 15));
    this.crown.rotation.y = time * 1.6;
    this.crown.scale.setScalar(holder === this.me ? 0.8 : 1.25);
    this.ring.position.set(p.x, 0.08, p.z);
  }
}

/* ---- Beach Bash ---- */

export class BeachAct implements Act {
  group = new THREE.Group();
  private balls: { o: THREE.Mesh; shade: THREE.Mesh }[];

  constructor(private game: Beach, theme: Theme) {
    const { half } = game.area;
    const net = canvasTexture(64, 64, (c) => {
      c.strokeStyle = '#ffffff';
      c.lineWidth = 5;
      c.strokeRect(0, 0, 64, 64);
    });
    net.wrapS = net.wrapT = THREE.RepeatWrapping;
    net.repeat.set(10, 2);
    const wide = 2 * half * Math.tan(Math.PI / game.edges.length);
    game.edges.forEach((g, k) => {
      const i = game.goals.indexOf(k);
      const side = new THREE.Group();
      side.position.set(g.x * (half + 0.45), 0, g.z * (half + 0.45));
      side.rotation.y = Math.atan2(g.x, g.z);
      if (i < 0) {
        // Nobody's: a wall from corner to corner.
        side.add(new THREE.Mesh(prop(...rail(wide, theme.edge, theme.warn)), painted()));
        this.group.add(side);
        return;
      }
      const { color } = RACERS[i];
      const long = wide / 2 - GOAL_HALF;
      const wall = (s: number) => {
        const m = new THREE.Mesh(prop(...rail(long, theme.edge, theme.warn)), painted());
        m.position.x = s * (GOAL_HALF + long / 2 + 0.3);
        return m;
      };
      // Posts, a net and a doormat in the owner's color.
      const frame = new THREE.Mesh(prop(
        ...[-1, 1].map((s) => part(tube(0.38, 0.38, 2.4, 16), color, { at: [s * GOAL_HALF, 1.2, 0] })),
        ...[-1, 1].map((s) => part(orb(0.55), '#ffffff', { at: [s * GOAL_HALF, 2.5, 0] })),
        part(box(GOAL_HALF * 2, 0.6, 2.2), color, { at: [0, -0.32, 1.1] }),
      ), painted());
      const back = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_HALF * 2, 1.8), new THREE.MeshBasicMaterial({ map: net, color, transparent: true, side: THREE.DoubleSide, alphaTest: 0.3 }));
      back.position.set(0, 0.9, 2.2);
      const mat = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_HALF * 2, 2.2).rotateX(-Math.PI / 2), flatPaint(color, 0.75));
      mat.position.set(0, 0.04, -1.5);
      side.add(wall(-1), wall(1), frame, back, mat);
      this.group.add(side);
    });
    const wedges = ['#ff3b5c', '#ffffff', '#ffd21f', '#ffffff', '#1fa8ff', '#ffffff'];
    this.balls = game.beach.map(() => {
      const o = new THREE.Mesh(prop(
        ...wedges.map((w, k) => part(new THREE.SphereGeometry(BEACH_R, 8, 20, (k * TAU) / 6, TAU / 6), w)),
        ...[-1, 1].map((s) => part(tube(0.3, 0.3, 0.08, 16), '#ffffff', { at: [0, s * BEACH_R, 0] })),
      ), painted());
      const shade = new THREE.Mesh(new THREE.CircleGeometry(BEACH_R, 28).rotateX(-Math.PI / 2), flatPaint('#14082e', 0.3));
      this.group.add(o, shade);
      return { o, shade };
    });
  }

  update(_time: number, dt: number) {
    this.game.beach.forEach((b, i) => {
      const { o, shade } = this.balls[i];
      // Drops in from above just before it is in play.
      o.visible = shade.visible = b.wait < 0.7;
      o.position.set(b.p.x, BEACH_R + (Math.max(0, b.wait) / 0.7) ** 2 * 16, b.p.z);
      shade.position.set(b.p.x, 0.07, b.p.z);
      const pace = Math.hypot(b.v.x, b.v.z);
      if (pace > 0.1) o.rotateOnWorldAxis(new THREE.Vector3(b.v.z / pace, 0, -b.v.x / pace), (pace * dt) / BEACH_R);
    });
  }
}

/* ---- Balloon Bounce ---- */

/** Folds in the owner's color, with a question mark. */
function curtain(color: string) {
  const map = canvasTexture(256, 256, (c) => {
    c.fillStyle = color;
    c.fillRect(0, 0, 256, 256);
    c.fillStyle = '#1a103040';
    for (let x = 0; x < 256; x += 32) c.fillRect(x, 0, 12, 256);
    c.font = '150px Chango, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 22;
    c.lineJoin = 'round';
    c.strokeStyle = INK;
    c.strokeText('?', 128, 136);
    c.fillStyle = '#ffffff';
    c.fillText('?', 128, 136);
  });
  return new THREE.MeshLambertMaterial({ map });
}

export class BalloonAct implements Act {
  group = new THREE.Group();
  private sets: { balloon: THREE.Group; skin: THREE.MeshPhongMaterial; top: THREE.Mesh; tag: Tag; booth: THREE.Mesh | null; size: number }[];

  constructor(private game: Balloon, private me: number, private calm: boolean) {
    this.sets = game.balls.map((_, i) => {
      const r = RACERS[i];
      const x = game.spots[i];
      const base = new THREE.Mesh(prop(
        part(tube(1.7, 1.9, 0.12, 32), '#ffffff', { at: [0, 0.07, 0] }),
        part(tube(1.45, 1.45, 0.14, 32), r.color, { at: [0, 0.1, 0] }),
        // The hose to the balloon, and the stand it sits on.
        part(new THREE.CylinderGeometry(0.16, 0.16, 4.6, 10).rotateX(Math.PI / 2), INK, { at: [0, 0.16, -3.6] }),
        part(tube(0.5, 0.8, 0.7, 20), '#ffffff', { at: [0, 0.35, -6] }),
      ), painted());
      base.position.set(x, 0, PUMP_Z);
      const top = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.2, 10, 30).rotateX(Math.PI / 2), shiny(r.accent));
      top.position.set(x, 0.25, PUMP_Z);
      const skin = new THREE.MeshPhongMaterial({ color: r.color, shininess: 150, emissive: '#ff1010', emissiveIntensity: 0 });
      const balloon = new THREE.Group();
      const knot = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.3, 12), skin);
      knot.position.y = 0.05;
      const body = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24).scale(1, 1.12, 1).translate(0, 1.22, 0), skin);
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8).scale(1, 1.5, 0.5), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 }));
      shine.position.set(-0.42, 1.85, 0.68);
      balloon.add(knot, body, shine);
      const tag = new Tag();
      // A curtain around the rivals, which only drops once the round is over.
      const booth = i === me ? null : new THREE.Mesh(new THREE.BoxGeometry(5.3, 6.4, 10.4).translate(0, 3.2, 0), curtain(r.color));
      booth?.position.set(x, 0, PUMP_Z - 3);
      if (booth) this.group.add(booth);
      this.group.add(base, top, balloon, tag.sprite);
      return { balloon, skin, top, tag, booth, size: 0.6 };
    });
  }

  update(time: number, dt: number, at: (ball: number) => THREE.Vector3) {
    const { pumps, into } = this.game;
    this.sets.forEach((s, i) => {
      const n = pumps[i];
      const mine = i === this.me;
      const told = mine || (time > 0 && !this.game.open);
      if (s.tag.set(!told ? '' : n < 0 ? 'POP!' : String(n)) && n < 0) s.size = 0.3;
      s.size += (0.95 + Math.max(0, n) * 0.125 - s.size) * Math.min(1, dt * 14);
      const scared = this.game.trembling(i);
      const shake = scared && !this.calm ? Math.sin(time * 55 + i) * 0.1 : 0;
      // Whatever is still whole at the end of a round floats off.
      const gone = time > 0 && into > BALLOON_OPEN ? (into - BALLOON_OPEN) ** 2 * 7 : 0;
      s.balloon.visible = n >= 0;
      s.balloon.position.set(this.game.spots[i] + shake, 0.7 + gone, PUMP_Z - 6);
      s.balloon.scale.setScalar(s.size);
      s.skin.emissiveIntensity = scared ? (this.calm ? 0.5 : 0.35 + 0.3 * Math.sin(time * 25)) : 0;
      if (s.booth) {
        const to = this.game.open || time <= 0 ? 1 : 0.02;
        s.booth.scale.y += (to - s.booth.scale.y) * Math.min(1, dt * (to === 1 ? 30 : 9));
        s.booth.visible = s.booth.scale.y > 0.03;
      }
      s.tag.sprite.position.set(this.game.spots[i], 0.7 + s.size * 1.2, PUMP_Z - 6 + s.size);
      s.top.position.y = 0.25 + Math.min(0.9, Math.max(0, at(i).y - 1.05) * 0.8);
    });
  }
}
