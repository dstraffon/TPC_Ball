import * as THREE from 'three';
import { DROPS, FLOOR_THICK, WARNING, axes, dropTime, extent, hazardExtent } from '../sim/arena';
import { Battle } from '../sim/battle';
import { Vec3 } from '../sim/vec';
import { Quads } from './course';
import { discard } from './discard';
import { logoCloud } from './logo';
import { Loot } from './loot';
import { scenery } from './scenery';
import { canvasTexture } from './scenery/kit';
import { Theme } from './theme';
import { Toys } from './toys';

const TAU = Math.PI * 2;
const SEGMENTS = 120;
const shiny = (color: string, shininess = 90) => new THREE.MeshPhongMaterial({ color, shininess });

/** Everything on and around a battle platform, in place of a race course. */
export class ArenaStage {
  group = new THREE.Group();
  private toys: Toys;
  private stage;
  /** Parts that drop away, and when. */
  private falling: { o: THREE.Object3D; at: number }[] = [];
  private floors: THREE.MeshLambertMaterial[] = [];
  private loot: Loot;
  private logo = logoCloud(10);

  constructor(private battle: Battle, private theme: Theme, private calm: boolean) {
    const { arena, track } = battle;
    arena.rings.forEach((outer, i) => this.ring(i, outer, arena.rings[i + 1] ?? arena.hole));
    this.blocks();
    this.toys = new Toys(track, theme);
    for (const { h, o } of this.toys.homes) this.falling.push({ o, at: dropTime(hazardExtent(track, h)) });
    this.group.add(this.toys.group);
    this.stage = scenery(track, theme);
    this.group.add(this.stage.group);
    this.loot = new Loot(calm);
    this.group.add(this.loot.group, this.logo);
  }

  private ring(i: number, outer: number, inner: number) {
    const q = new Quads();
    const at = (r: number, a: number, y: number) => [Math.sin(a) * r, y, Math.cos(a) * r];
    const [c0, c1] = this.theme.road.map((c) => new THREE.Color(c));
    const edge = new THREE.Color(this.theme.edge);
    const side = new THREE.Color(this.theme.side);
    const rim = 0.6;
    const bands: [number, number, number][] = [];
    const n = Math.max(1, Math.round((outer - rim - inner) / 2.6));
    for (let k = 0; k < n; k++) bands.push([inner + ((outer - rim - inner) * k) / n, inner + ((outer - rim - inner) * (k + 1)) / n, k]);
    for (let s = 0; s < SEGMENTS; s++) {
      const [a, b] = [(s * TAU) / SEGMENTS, ((s + 1) * TAU) / SEGMENTS];
      const flat = (r0: number, r1: number, y: number, c: THREE.Color) => q.quad(at(r0, a, y), at(r0, b, y), at(r1, b, y), at(r1, a, y), c);
      const wide = i === 3 ? 10 : i === 2 ? 5 : 3;
      for (const [r0, r1, k] of bands) flat(r0, r1, 0, (Math.floor(s / wide) + k) % 2 ? c0 : c1);
      flat(outer - rim, outer, 0, edge);
      flat(inner, outer - 0.6, -FLOOR_THICK, side);
      for (const [top, foot] of inner ? [[outer, outer - 0.6], [inner, inner]] : [[outer, outer - 0.6]]) q.quad(at(top, a, 0), at(top, b, 0), at(foot, b, -FLOOR_THICK), at(foot, a, -FLOOR_THICK), side);
    }
    const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: this.theme.warn, emissiveIntensity: 0 });
    const o = new THREE.Mesh(q.geometry(), material);
    this.floors.push(material);
    this.falling.push({ o, at: DROPS[i] ?? Infinity });
    this.group.add(o);
  }

  private blocks() {
    const { theme } = this;
    const stripes = canvasTexture(256, 64, (c) => {
      c.fillStyle = theme.edge;
      c.fillRect(0, 0, 256, 64);
      c.fillStyle = theme.warn;
      for (let x = -64; x < 256; x += 64) {
        c.beginPath();
        c.moveTo(x, 64); c.lineTo(x + 64, 0); c.lineTo(x + 96, 0); c.lineTo(x + 32, 64);
        c.fill();
      }
    });
    const checks = canvasTexture(128, 128, (c) => {
      for (let x = 0; x < 4; x++)
        for (let y = 0; y < 4; y++) {
          c.fillStyle = theme.road[(x + y) % 2];
          c.fillRect(x * 32, y * 32, 32, 32);
        }
      c.strokeStyle = theme.edge;
      c.lineWidth = 8;
      c.strokeRect(4, 4, 120, 120);
    });
    const arrows = canvasTexture(64, 128, (c) => {
      c.fillStyle = theme.edge;
      c.fillRect(0, 0, 64, 128);
      c.fillStyle = theme.warn;
      for (const y of [0, 42, 84]) {
        c.beginPath();
        c.moveTo(8, y + 30); c.lineTo(32, y + 8); c.lineTo(56, y + 30); c.lineTo(56, y + 42); c.lineTo(32, y + 20); c.lineTo(8, y + 42);
        c.fill();
      }
    });
    // So that the arrows point uphill.
    arrows.center.set(0.5, 0.5);
    arrows.rotation = Math.PI;
    for (const b of this.battle.arena.blocks) {
      const { r, n, t } = axes(b);
      const plain = new THREE.MeshLambertMaterial({ color: theme.side });
      const top = new THREE.MeshLambertMaterial(b.kind === 'wall' ? { color: theme.edge } : { map: b.kind === 'deck' ? checks : arrows });
      const face = b.kind === 'wall' ? new THREE.MeshLambertMaterial({ map: stripes }) : plain;
      const o = new THREE.Mesh(new THREE.BoxGeometry(b.half.x * 2, b.half.y * 2, b.half.z * 2), [plain, plain, top, plain, face, face]);
      o.position.set(b.p.x, b.p.y, b.p.z);
      const v = (a: Vec3, k = 1) => new THREE.Vector3(a.x * k, a.y * k, a.z * k);
      o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(v(r, -1), v(n), v(t)));
      const home = new THREE.Group();
      home.add(o);
      this.falling.push({ o: home, at: dropTime(extent(b)) });
      this.group.add(home);
    }
  }

  blast(p: Vec3) {
    this.loot.blast(p);
  }

  update(time: number, clock: number, eye: THREE.Vector3) {
    this.toys.update(clock);
    this.stage.update(time, eye);
    for (const { o, at } of this.falling) {
      const t = clock - at;
      o.visible = t < 2.5;
      o.position.y = t > 0 ? -16 * t * t : 0;
    }
    this.floors.forEach((m, i) => {
      const left = (DROPS[i] ?? Infinity) - clock;
      // Faster and faster, but steady for anyone who would rather not have flashing.
      m.emissiveIntensity = left > WARNING || left < 0 ? 0 : this.calm ? 0.6 : 0.35 + 0.35 * Math.sin((WARNING - left) ** 1.6 * 4.5);
    });
    this.loot.update(time, this.battle.boxes, this.battle.cherries);
    // High over the middle, out of the way of the fight.
    this.logo.position.set(0, 10.5 + (this.calm ? 0 : Math.sin(time * 0.8) * 0.4), 0);
  }

  dispose() {
    discard(this.group);
    this.loot.dispose();
  }
}

/** The boxing glove on a spring. Lives inside a ball's gadget group, which faces the way it is going. */
export class Punch {
  group = new THREE.Group();
  private t = 0;
  private fist = new THREE.Group();
  private coil: THREE.Mesh;

  /** `reach` in metres. */
  constructor(private reach: number) {
    class Helix extends THREE.Curve<THREE.Vector3> {
      getPoint(k: number, out = new THREE.Vector3()) {
        const a = k * TAU * 9;
        return out.set(Math.cos(a) * 0.4, Math.sin(a) * 0.4, k);
      }
    }
    this.coil = new THREE.Mesh(new THREE.TubeGeometry(new Helix(), 140, 0.06, 6), shiny('#dfe6f5', 120));
    const red = shiny('#ff2f3a', 110);
    const palm = new THREE.Mesh(new THREE.SphereGeometry(1.25, 24, 16).scale(1, 0.95, 1.15), red);
    palm.position.z = 0.9;
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.7, 6, 12).rotateX(1.2), red);
    thumb.position.set(1.05, 0.35, 0.75);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.7, 20).rotateX(Math.PI / 2), shiny('#ffffff'));
    cuff.position.z = -0.35;
    this.fist.add(palm, thumb, cuff);
    this.group.add(this.coil, this.fist);
  }

  /** Returns false once it is back in. `size` is the ball's radius. */
  update(dt: number, size: number): boolean {
    this.t += dt;
    const { t } = this;
    const out = t < 0.1 ? t / 0.1 : t < 0.2 ? 1 : 1 - (t - 0.2) / 0.22;
    const far = (Math.max(0.02, out) * this.reach) / size;
    this.coil.scale.set(1, 1, far);
    this.fist.position.z = far;
    this.fist.scale.setScalar(0.35 + 0.65 * Math.min(1, out * 2));
    return t < 0.42;
  }
}
