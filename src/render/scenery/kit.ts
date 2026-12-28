import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rng } from '../../sim/rng';
import { Track } from '../../sim/track';
import { Vec3, clamp, lerp, smooth } from '../../sim/vec';
import { spread } from '../fuse';
import { Theme } from '../theme';

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export interface Look {
  at?: [number, number, number];
  turn?: [number, number, number];
  size?: number | [number, number, number];
}
/** One painted shape in a prop. Props are merged into a single mesh and stamped out many times. */
export function part(geo: THREE.BufferGeometry, color: string, { at = [0, 0, 0], turn = [0, 0, 0], size = 1 }: Look = {}): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const s = typeof size === 'number' ? ([size, size, size] as const) : size;
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...s)));
  const c = new THREE.Color(color);
  const n = g.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  return g;
}
export const prop = (...parts: THREE.BufferGeometry[]) => mergeGeometries(parts)!;

export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const tube = (top: number, bottom: number, h: number, sides = 8) => new THREE.CylinderGeometry(top, bottom, h, sides);
export const cone = (r: number, h: number, sides = 8) => new THREE.ConeGeometry(r, h, sides);
export const orb = (r = 1) => new THREE.SphereGeometry(r, 12, 8);
/** A chunky boulder or leaf clump. */
export const lump = (r = 1, detail = 1) => new THREE.IcosahedronGeometry(r, detail);

export interface Spot {
  x: number;
  y: number;
  z: number;
  /** Distance to the nearest road, seen from above. */
  d: number;
}
/** A solid box: x0, y0, z0, x1, y1, z1. */
export type Solid = [number, number, number, number, number, number];
export interface Stamp {
  x: number;
  y: number;
  z: number;
  yaw?: number;
  s?: number;
  /** Extra height scale. */
  tall?: number;
  tint?: string;
}

/** How far below the road the ground lies. Balls fall about this far. */
export const DROP = 24;

/** What an environment builds on: where the road is, where the ground is, and helpers to fill it. */
export class Stage {
  group = new THREE.Group();
  rng: Rng;
  /** Every fourth metre of road. */
  road: Vec3[];
  box = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  /** Set for a level floor, such as indoors, instead of ground that follows the road up and down. */
  level: number | null = null;
  /** Bumps added to the ground, given the distance to the road. Keep them under 8 near it. */
  relief: (x: number, z: number, d: number) => number = () => 0;
  /** Extra room to leave between the road and big things, on top of the usual. */
  gap = 0;
  private updates: ((time: number, eye: THREE.Vector3) => void)[] = [];
  /** Everywhere racers go, rides and shortcuts included, with the half width to keep free. */
  private lanes: { x: number; y: number; z: number; r: number }[];
  private taken: { x: number; z: number; r: number }[] = [];

  constructor(public track: Track, public theme: Theme) {
    this.rng = new Rng(track.seed ^ 0xbeef);
    this.road = track.samples.filter((_, i) => i % 4 === 0).map((s) => s.p);
    // Caves and buildings beside the road need room of their own.
    const { covers } = track;
    this.lanes = [
      ...track.samples.map((s, i) => ({ ...s.p, r: s.hw + (covers.some((c) => i >= c.i0 && i < c.i1) ? 14 : 4) })).filter((_, i) => i % 3 === 0),
      ...track.rides.flatMap((r) => r.pts.filter((_, i) => i % 4 === 0).map((p) => ({ x: p.x, y: p.y, z: p.z, r: 8 }))),
    ];
    for (const p of this.road) {
      this.box.x0 = Math.min(this.box.x0, p.x);
      this.box.x1 = Math.max(this.box.x1, p.x);
      this.box.z0 = Math.min(this.box.z0, p.z);
      this.box.z1 = Math.max(this.box.z1, p.z);
    }
  }

  onUpdate(f: (time: number, eye: THREE.Vector3) => void) {
    this.updates.push(f);
  }
  update(time: number, eye: THREE.Vector3) {
    for (const f of this.updates) f(time, eye);
  }

  dist(x: number, z: number) {
    let best = Infinity;
    for (const p of this.road) best = Math.min(best, (p.x - x) ** 2 + (p.z - z) ** 2);
    return Math.sqrt(best);
  }

  /** Ground height without the bumps. It dips under low road, so a fall always lands on it. */
  base(x: number, z: number) {
    if (this.level !== null) return { y: this.level, d: this.dist(x, z) };
    let low = Infinity;
    let near = Infinity;
    let sum = 0;
    let weight = 0;
    for (const p of this.road) {
      const q = (p.x - x) ** 2 + (p.z - z) ** 2;
      const d = Math.sqrt(q);
      near = Math.min(near, d);
      low = Math.min(low, p.y + Math.max(0, d - 8) * 0.32);
      const w = 1 / (q + 900) ** 2;
      sum += p.y * w;
      weight += w;
    }
    return { y: Math.min(low, sum / weight) - DROP, d: near };
  }
  ground(x: number, z: number) {
    const { y, d } = this.base(x, z);
    return y + this.relief(x, z, d);
  }

  /** A height that is slow to work out, for things that go up and down a street: `f` is only asked every few metres. */
  street(f: (along: number) => number): (along: number) => number {
    const known = new Map<number, number>();
    const at = (k: number) => {
      const old = known.get(k);
      if (old !== undefined) return old;
      const y = f(k * 4);
      known.set(k, y);
      return y;
    };
    return (along) => {
      const k = Math.floor(along / 4);
      return lerp(at(k), at(k + 1), along / 4 - k);
    };
  }

  /** Smooth random bumps between -1 and 1, about `scale` metres across. */
  noise(x: number, z: number, scale: number, salt = 0) {
    const h = (a: number, b: number) => {
      let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(this.track.seed + salt, 1274126177);
      n = Math.imul(n ^ (n >>> 13), 1103515245);
      return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1;
    };
    const u = x / scale;
    const v = z / scale;
    const a = Math.floor(u);
    const b = Math.floor(v);
    const f = smooth(u - a);
    const g = smooth(v - b);
    return lerp(lerp(h(a, b), h(a + 1, b), f), lerp(h(a, b + 1), h(a + 1, b + 1), f), g);
  }

  /** Ground that runs out into the haze. `paint` colours each corner; `lift` moves the whole sheet. */
  terrain(paint: (y: number, x: number, z: number, d: number) => THREE.Color, material: THREE.Material, { cell = 11, lift = 0, bumpy = true, tile = 60 } = {}) {
    const reach = 360;
    const nx = Math.ceil((this.box.x1 - this.box.x0 + reach * 2) / cell);
    const nz = Math.ceil((this.box.z1 - this.box.z0 + reach * 2) / cell);
    const pos: number[] = [];
    const col: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) {
        const x = this.box.x0 - reach + i * cell;
        const z = this.box.z0 - reach + j * cell;
        const { y, d } = this.base(x, z);
        const bump = this.relief(x, z, d);
        pos.push(x, y + lift + (bumpy ? bump : 0), z);
        const c = paint(bump, x, z, d);
        col.push(c.r, c.g, c.b);
        uv.push(x / tile, z / tile);
        if (i < nx && j < nz) {
          const k = j * (nx + 1) + i;
          idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material);
    this.group.add(mesh);
    return mesh;
  }

  /** Random places between `min` and `max` metres from the road. `room` keeps big things apart. */
  spots(n: number, min: number, max: number, room = 0): Spot[] {
    const out: Spot[] = [];
    for (let tries = 0; tries < n * 6 && out.length < n; tries++) {
      const p = this.rng.pick(this.road);
      const a = this.rng.range(0, Math.PI * 2);
      const r = this.rng.range(min, max);
      const x = p.x + Math.cos(a) * r;
      const z = p.z + Math.sin(a) * r;
      const d = this.dist(x, z);
      if (d < min) continue;
      if (this.taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + room)) continue;
      if (room) this.taken.push({ x, z, r: room });
      out.push({ x, y: this.ground(x, z), z, d });
    }
    return out;
  }

  /**
   * Whether solid boxes, given around their own middle and turned by `yaw`, stay out of
   * everyone's way. `under` counts the places where a road runs beneath one of them.
   */
  fits(boxes: Solid[], x: number, y: number, z: number, yaw = 0, s = 1): { ok: boolean; under: number } {
    const c = Math.cos(yaw);
    const n = Math.sin(yaw);
    let under = 0;
    let reach = 0;
    for (const b of boxes) reach = Math.max(reach, Math.hypot(Math.max(-b[0], b[3]), Math.max(-b[2], b[5])) * s);
    for (const p of this.lanes) {
      const dx = p.x - x;
      const dz = p.z - z;
      const r = p.r + this.gap;
      if (dx * dx + dz * dz > (reach + r) ** 2) continue;
      const u = dx * c - dz * n;
      const v = dx * n + dz * c;
      const h = p.y - y;
      for (const b of boxes) {
        if (u < b[0] * s - r || u > b[3] * s + r || v < b[2] * s - r || v > b[5] * s + r) continue;
        // Head room above the road for a jump and the camera, and a little depth below it.
        if (b[1] * s < h + 11 && b[4] * s > h - 2.5) return { ok: false, under };
        if (b[1] * s > h) under++;
      }
    }
    return { ok: true, under };
  }

  /** Puts up to `n` big things near the road without blocking it. With `over`, as many as possible straddle a road. */
  furnish(boxes: Solid[], n: number, [min, max]: [number, number], { room = 0, over = false, turns = 0, s = [1, 1] as [number, number] } = {}): Stamp[] {
    const out: Stamp[] = [];
    for (const wanted of over ? [true, false] : [false])
      for (let tries = 0; tries < n * (wanted ? 60 : 14) && out.length < n; tries++) {
        const p = this.rng.pick(this.road);
        const a = this.rng.range(0, Math.PI * 2);
        const r = wanted ? this.rng.range(0, 40) : this.rng.range(min, max);
        const x = p.x + Math.cos(a) * r;
        const z = p.z + Math.sin(a) * r;
        const yaw = turns ? (this.rng.int(0, turns - 1) * Math.PI * 2) / turns : this.rng.range(0, Math.PI * 2);
        const size = this.rng.range(...s);
        if (this.taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + room * size)) continue;
        const y = this.ground(x, z);
        const fit = this.fits(boxes, x, y, z, yaw, size);
        if (!fit.ok || (wanted && !fit.under)) continue;
        this.taken.push({ x, z, r: room * size });
        out.push({ x, y, z, yaw, s: size });
      }
    return out;
  }

  /** Draws one shape at many places that never move. Those behind the camera are skipped. */
  scatter(geo: THREE.BufferGeometry, stamps: Stamp[], material?: THREE.Material) {
    this.group.add(...spread(this.stamp(geo, stamps, material)));
  }
  /** The same for stamps that move about: give them their places again with `setMatrixAt`. */
  swarm(geo: THREE.BufferGeometry, stamps: Stamp[], material?: THREE.Material) {
    const mesh = this.stamp(geo, stamps, material);
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return mesh;
  }
  private stamp(geo: THREE.BufferGeometry, stamps: Stamp[], material: THREE.Material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })) {
    const mesh = new THREE.InstancedMesh(geo, material, stamps.length);
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const tinted = stamps.some((s) => s.tint);
    stamps.forEach((t, i) => {
      const s = t.s ?? 1;
      mesh.setMatrixAt(i, m.compose(p.set(t.x, t.y, t.z), q.setFromAxisAngle(up, t.yaw ?? 0), v.set(s, s * (t.tall ?? 1), s)));
      if (tinted) mesh.setColorAt(i, new THREE.Color(t.tint ?? '#ffffff'));
    });
    return mesh;
  }
  /** `scatter` with random turns, sizes and tints. */
  sprinkle(geo: THREE.BufferGeometry, spots: Spot[], size: [number, number], { sink = 0, tints = [] as string[], tall = [1, 1] as [number, number], material = undefined as THREE.Material | undefined } = {}) {
    this.scatter(
      geo,
      spots.map((p) => ({
        x: p.x, y: p.y - sink, z: p.z, yaw: this.rng.range(0, 6.28), s: this.rng.range(...size), tall: this.rng.range(...tall),
        tint: tints.length ? this.rng.pick(tints) : undefined,
      })),
      material,
    );
  }

  /** Where the road needs holding up: spots that do not stand on lower road, with the height of the ground there. */
  posts(every = 26) {
    const S = this.track.samples;
    const out: { x: number; z: number; top: number; foot: number; yaw: number }[] = [];
    for (let i = 10; i < S.length; i += every) {
      const s = S[i];
      if (s.gap || S.some((o, j) => Math.abs(j - i) > 20 && o.p.y < s.p.y - 3 && Math.hypot(o.p.x - s.p.x, o.p.z - s.p.z) < 9)) continue;
      out.push({ x: s.p.x, z: s.p.z, top: s.p.y - 1, foot: this.ground(s.p.x, s.p.z), yaw: s.heading });
    }
    return out;
  }
  /** Columns from the road down to the ground. */
  pillars(geo: THREE.BufferGeometry, material?: THREE.Material, every = 26) {
    this.scatter(geo, this.posts(every).map(({ x, z, top, foot, yaw }) => ({ x, y: foot - 3, z, yaw, tall: top - foot + 3 })), material);
  }

  /** Things that circle slowly beside the course: fish, birds, blimps. The shape should face +z. */
  drifters(geo: THREE.BufferGeometry, list: { x: number; y: number; z: number; r: number; speed: number; phase: number; s: number; bob?: number; tint?: string }[], material?: THREE.Material) {
    const mesh = this.swarm(geo, list, material);
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    this.onUpdate((time) => {
      list.forEach((o, i) => {
        const a = o.phase + (time * o.speed) / Math.max(1, o.r);
        p.set(o.x + Math.cos(a) * o.r, o.y + Math.sin(time * 0.9 + o.phase * 5) * (o.bob ?? 0), o.z + Math.sin(a) * o.r);
        mesh.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(up, o.speed < 0 ? Math.PI - a : -a), v.setScalar(o.s)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
    return mesh;
  }

  /** Specks filling the air around the camera: snow, bubbles, embers. */
  motes(n: number, colors: [string, string], size: number, wind: [number, number, number], sway: number, opacity = 0.9) {
    const pos = new Float32Array(n * 3).map(() => this.rng.next());
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const uniforms = {
      time: { value: 0 }, eye: { value: new THREE.Vector3() }, px: { value: 1 }, size: { value: size }, sway: { value: sway }, opacity: { value: opacity },
      wind: { value: new THREE.Vector3(...wind) }, c0: { value: new THREE.Color(colors[0]) }, c1: { value: new THREE.Color(colors[1]) },
    };
    const material = new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: `
        uniform float time, px, size, sway; uniform vec3 eye, wind; varying float pick; varying float fade;
        const vec3 BOX = vec3(90.0, 60.0, 90.0);
        void main() {
          vec3 p = position * BOX + wind * time * (0.7 + 0.6 * position.zxy);
          p.xz += sway * sin(time * (0.6 + position.yx) + position.yz * 40.0);
          p = mod(p - eye + BOX * 0.5, BOX) - BOX * 0.5 + eye;
          pick = step(0.5, fract(position.x * 37.0));
          float d = distance(p, eye);
          fade = smoothstep(1.5, 6.0, d) * (1.0 - smoothstep(30.0, 45.0, d));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(size * (0.5 + position.y) * px / gl_Position.w, 1.0, 40.0);
        }`,
      fragmentShader: `
        uniform vec3 c0, c1; uniform float opacity; varying float pick; varying float fade;
        void main() {
          float r = length(gl_PointCoord - 0.5);
          if (r > 0.5) discard;
          gl_FragColor = vec4(mix(c0, c1, pick), fade * opacity * smoothstep(0.5, 0.35, r));
          #include <colorspace_fragment>
        }`,
    });
    const points = new THREE.Points(g, material);
    points.frustumCulled = false;
    // The sharpness can change along the way.
    points.onBeforeRender = (renderer) => (uniforms.px.value = renderer.domElement.height * 0.8);
    this.group.add(points);
    this.onUpdate((time, eye) => {
      uniforms.time.value = time;
      uniforms.eye.value.copy(eye);
    });
  }

  /** Puffy clouds high above the course. */
  clouds(color: string, glow: string, every = 30, height: [number, number] = [6, 40]) {
    const S = this.track.samples;
    const { rng } = this;
    const puffs: [number, number, number, number][] = [];
    for (let i = 0; i < S.length; i += every) {
      const s = S[i];
      const lat = rng.sign() * rng.range(35, 110);
      const x = s.p.x + s.r.x * lat;
      const z = s.p.z + s.r.z * lat;
      const y = s.p.y + rng.range(...height);
      if (this.dist(x, z) < 26) continue;
      for (let k = 0; k < 5; k++) puffs.push([x + (k - 2) * 4.2, y + rng.range(-1, 1), z + rng.range(-3, 3), 5 - Math.abs(k - 2) * 1.2 + rng.range(-0.5, 0.5)]);
    }
    this.scatter(new THREE.SphereGeometry(1, 14, 10), puffs.map(([x, y, z, s]) => ({ x, y, z, s, tall: 0.8 })), new THREE.MeshLambertMaterial({ color, emissive: glow }));
  }
}

const A = new THREE.Color();
const B = new THREE.Color();
/** Blends colours along a scale from 0 to 1. The result is reused, so copy it to keep it. */
export function ramp(stops: string[], t: number) {
  const u = clamp(t, 0, 1) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(u));
  return A.set(stops[i]).lerp(B.set(stops[i + 1]), u - i);
}

/** Makes tall soft things lean with the current or the breeze. */
export function swaying(stage: Stage, material: THREE.MeshLambertMaterial, amount: number, speed: number) {
  const time = { value: 0 };
  material.onBeforeCompile = (s) => {
    s.uniforms.time = time;
    s.vertexShader = `uniform float time;\n${s.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float lean = position.y * position.y * ${amount.toFixed(5)};
      transformed.x += lean * sin(time * ${speed.toFixed(2)} + instanceMatrix[3].x + position.y * 0.35);
      transformed.z += lean * cos(time * ${(speed * 0.8).toFixed(2)} + instanceMatrix[3].z + position.y * 0.3);`,
    );
  };
  stage.onUpdate((t) => (time.value = t));
  return material;
}
