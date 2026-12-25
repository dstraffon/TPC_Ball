import * as THREE from 'three';
import { Rng } from '../sim/rng';
import { Track, project } from '../sim/track';
import { Vec3, clamp } from '../sim/vec';
import { Theme } from './theme';

const THICK = 0.9;
const at = (s: { p: Vec3; r: Vec3; n: Vec3 }, lat: number, up: number): [number, number, number] => [
  s.p.x + s.r.x * lat + s.n.x * up,
  s.p.y + s.r.y * lat + s.n.y * up,
  s.p.z + s.r.z * lat + s.n.z * up,
];

class Quads {
  pos: number[] = [];
  col: number[] = [];
  uv: number[] = [];
  quad(a: number[], b: number[], c: number[], d: number[], color?: THREE.Color, v0 = 0, v1 = 1) {
    this.pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    if (color) for (let i = 0; i < 6; i++) this.col.push(color.r, color.g, color.b);
    this.uv.push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    if (this.col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    return g;
  }
}

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Everything that stays put during a race. */
export class Course {
  group = new THREE.Group();
  private padTextures: THREE.Texture[] = [];

  constructor(track: Track, theme: Theme) {
    const rng = new Rng(track.seed ^ 0xbeef);
    this.road(track, theme);
    this.pads(track);
    this.signs(track, theme);
    this.arches(track, theme);
    this.supports(track, theme);
    this.surroundings(track, theme, rng);
  }

  update(time: number) {
    for (const t of this.padTextures) t.offset.y = -time * 1.6;
  }

  dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.MeshLambertMaterial | undefined;
      mat?.map?.dispose();
      mat?.dispose();
    });
  }

  private road(track: Track, theme: Theme) {
    const S = track.samples;
    const q = new Quads();
    const [c0, c1] = theme.road.map((c) => new THREE.Color(c));
    const edge = new THREE.Color(theme.edge);
    const side = new THREE.Color(theme.side);
    const warn = new THREE.Color(theme.warn);
    const EDGE = 0.45;
    const COLS = 4;
    for (let i = 0; i < S.length - 1; i++) {
      const a = S[i];
      const b = S[i + 1];
      if (a.gap || b.gap) continue;
      // Stripes on the last few metres before a jump.
      const gap = track.gaps.find((g) => i >= g.i0 - 9 && i < g.i0 && (g.kind === 'hop' || g.kind === 'ramp'));
      const cell = (w: number, k: number) => -w + EDGE + ((w - EDGE) * 2 * k) / COLS;
      q.quad(at(a, -a.hw, 0), at(b, -b.hw, 0), at(b, -b.hw + EDGE, 0), at(a, -a.hw + EDGE, 0), edge);
      q.quad(at(a, a.hw - EDGE, 0), at(b, b.hw - EDGE, 0), at(b, b.hw, 0), at(a, a.hw, 0), edge);
      for (let k = 0; k < COLS; k++) {
        // Shortcut roads stand out in the accent colours.
        const base = a.strip ? (Math.floor(i / 3) % 2 ? warn : edge) : (Math.floor(i / 3) + k) % 2 ? c0 : c1;
        const color = gap && (gap.i0 - 1 - i) % 4 < 2 ? warn : base;
        q.quad(at(a, cell(a.hw, k), 0), at(b, cell(b.hw, k), 0), at(b, cell(b.hw, k + 1), 0), at(a, cell(a.hw, k + 1), 0), color);
      }
      const inA = a.hw - 0.5;
      const inB = b.hw - 0.5;
      q.quad(at(a, -inA, -THICK), at(b, -inB, -THICK), at(b, -b.hw, 0), at(a, -a.hw, 0), side);
      q.quad(at(a, a.hw, 0), at(b, b.hw, 0), at(b, inB, -THICK), at(a, inA, -THICK), side);
      q.quad(at(a, inA, -THICK), at(b, inB, -THICK), at(b, -inB, -THICK), at(a, -inA, -THICK), side);
      if (i === 0 || S[i - 1].gap) q.quad(at(a, -a.hw, 0), at(a, a.hw, 0), at(a, inA, -THICK), at(a, -inA, -THICK), side);
      if (i + 2 >= S.length || S[i + 2].gap) q.quad(at(b, b.hw, 0), at(b, -b.hw, 0), at(b, -inB, -THICK), at(b, inB, -THICK), side);
    }
    this.group.add(new THREE.Mesh(q.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));

    // Rails are strings of beads.
    const beads: [number, number, number][] = [];
    for (let i = 0; i < S.length; i++) {
      if (S[i].railL) beads.push(at(S[i], -S[i].hw, 0.45));
      if (S[i].railR) beads.push(at(S[i], S[i].hw, 0.45));
    }
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.55, 12, 8), new THREE.MeshPhongMaterial({ shininess: 70 }), beads.length);
    const m = new THREE.Matrix4();
    beads.forEach((p, i) => {
      mesh.setMatrixAt(i, m.makeTranslation(...p));
      mesh.setColorAt(i, i % 2 ? edge : warn);
    });
    this.group.add(mesh);
  }

  private pads(track: Track) {
    const S = track.samples;
    const chevrons = (bg: string, fg: string) =>
      canvasTexture(64, 64, (c) => {
        c.fillStyle = bg;
        c.fillRect(0, 0, 64, 64);
        c.fillStyle = fg;
        c.beginPath();
        c.moveTo(6, 30); c.lineTo(32, 6); c.lineTo(58, 30); c.lineTo(58, 52); c.lineTo(32, 28); c.lineTo(6, 52);
        c.fill();
      });
    for (const kind of ['boost', 'bounce', 'launch'] as const) {
      const q = new Quads();
      for (const pad of track.pads.filter((p) => p.kind === kind)) {
        for (let i = pad.i0; i < pad.i1 && i < S.length - 1; i++) {
          const e = i + 1 < S.length && !S[i + 1].gap ? S[i + 1] : S[i];
          const w = Math.min(pad.halfWidth, S[i].hw - 0.5);
          const v = (i - pad.i0) / 2.5;
          q.quad(at(S[i], pad.lat + w, 0.05), at(S[i], pad.lat - w, 0.05), at(e, pad.lat - w, 0.05), at(e, pad.lat + w, 0.05), undefined, v, v + 0.4);
        }
      }
      if (!q.pos.length) continue;
      const map = { boost: () => chevrons('#12d8ff', '#ffffff'), bounce: () => chevrons('#ff2f7d', '#ffe94a'), launch: () => chevrons('#7b2ff2', '#ffffff') }[kind]();
      map.wrapT = THREE.RepeatWrapping;
      this.padTextures.push(map);
      this.group.add(new THREE.Mesh(q.geometry(), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide })));
    }
  }

  /** Marks each shortcut: arrows on the road leading to it, and rings along the flight. */
  private signs(track: Track, theme: Theme) {
    const q = new Quads();
    const warn = new THREE.Color(theme.warn);
    const spots: { p: Vec3; to: Vec3 }[] = [];
    for (const c of track.shortcuts) {
      const D = Math.hypot(c.b.x - c.a.x, c.b.z - c.a.z);
      const [dx, dz] = [(c.b.x - c.a.x) / D, (c.b.z - c.a.z) / D];
      const pad = track.pads.some((o) => o.kind === 'launch' && o.i1 === c.off);
      // `project` only searches a few metres either way.
      const base = pad ? c.off : project(track, c.off - 12, c.a).idx;
      /** A point on the road, `d` metres along the line and `side` metres to its right. */
      const on = (d: number, side: number) => {
        const p = { x: c.a.x + dx * d - dz * side, y: c.a.y, z: c.a.z + dz * d + dx * side };
        const pr = project(track, base + Math.round(d), p);
        const s = track.samples[pr.idx];
        const along = (p.x - s.p.x) * Math.sin(s.heading) + (p.z - s.p.z) * Math.cos(s.heading);
        const [x, y, z] = at(s, clamp(pr.lat, 0.3 - s.hw, s.hw - 0.3), 0.06);
        return [x + s.t.x * along, y + s.t.y * along, z + s.t.z * along];
      };
      for (const d of pad ? [-29, -22, -15, -8.5] : [-22, -15, -8, -1, 6]) {
        for (const side of [-1, 1]) q.quad(on(d + 1.6, 0), on(d, side * 1.5), on(d + 0.9, side * 1.5), on(d + 2.5, 0), warn);
      }
      for (const k of [2, 5]) if (c.arc[k + 1]) spots.push({ p: c.arc[k], to: c.arc[k + 1] });
    }
    this.group.add(new THREE.Mesh(q.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    const rings = new THREE.InstancedMesh(new THREE.TorusGeometry(3.4, 0.32, 10, 36), new THREE.MeshPhongMaterial({ shininess: 80 }), spots.length);
    const o = new THREE.Object3D();
    spots.forEach(({ p, to }, i) => {
      o.position.set(p.x, p.y, p.z);
      o.lookAt(to.x, to.y, to.z);
      o.updateMatrix();
      rings.setMatrixAt(i, o.matrix);
      rings.setColorAt(i, i % 2 ? new THREE.Color(theme.edge) : warn);
    });
    rings.frustumCulled = false;
    this.group.add(rings);
  }

  private arches(track: Track, theme: Theme) {
    const banner = (text: string) =>
      canvasTexture(1024, 160, (c) => {
        for (let x = 0; x < 32; x++)
          for (let y = 0; y < 5; y++) {
            c.fillStyle = (x + y) % 2 ? '#1a1030' : '#ffffff';
            c.fillRect(x * 32, y * 32, 32, 32);
          }
        c.fillStyle = '#ff3b2f';
        c.fillRect(230, 0, 564, 160);
        c.fillStyle = '#ffffff';
        c.font = '96px Chango, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(text, 512, 88);
      });
    for (const [idx, text] of [[track.startIdx + 3, 'START'], [track.finishIdx, 'FINISH']] as const) {
      const s = track.samples[idx];
      const arch = new THREE.Group();
      const w = s.hw + 0.8;
      const postMat = new THREE.MeshPhongMaterial({ color: theme.edge });
      for (const x of [-w, w]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 9, 12), postMat);
        post.position.set(x, 3.6, 0);
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 12), new THREE.MeshPhongMaterial({ color: theme.warn, shininess: 80 }));
        ball.position.set(x, 8.5, 0);
        arch.add(post, ball);
      }
      const map = banner(text);
      const geo = new THREE.PlaneGeometry(w * 2, (w * 2 * 160) / 1024);
      const front = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map }));
      front.position.y = 7;
      front.rotation.y = Math.PI;
      const back = new THREE.Mesh(geo.clone(), new THREE.MeshBasicMaterial({ map }));
      back.position.set(0, 7, 0.02);
      arch.add(front, back);
      arch.position.set(s.p.x, s.p.y, s.p.z);
      arch.rotation.y = s.heading;
      this.group.add(arch);
    }
    // Chequered line on the road itself.
    const q = new Quads();
    const dark = new THREE.Color('#1a1030');
    const light = new THREE.Color('#ffffff');
    for (let row = 0; row < 3; row++) {
      const a = track.samples[track.finishIdx + row];
      const b = track.samples[track.finishIdx + row + 1];
      for (let k = 0; k < 10; k++) {
        const x0 = -a.hw + (a.hw * 2 * k) / 10;
        const x1 = -a.hw + (a.hw * 2 * (k + 1)) / 10;
        q.quad(at(a, x0, 0.04), at(b, x0, 0.04), at(b, x1, 0.04), at(a, x1, 0.04), (k + row) % 2 ? dark : light);
      }
    }
    this.group.add(new THREE.Mesh(q.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  }

  private supports(track: Track, theme: Theme) {
    const S = track.samples;
    const spots: Vec3[] = [];
    for (let i = 10; i < S.length; i += 26) {
      const s = S[i];
      if (s.gap) continue;
      const blocked = S.some((o, j) => Math.abs(j - i) > 20 && o.p.y < s.p.y - 3 && Math.hypot(o.p.x - s.p.x, o.p.z - s.p.z) < 9);
      if (!blocked) spots.push({ x: s.p.x, y: s.p.y - THICK - 0.1, z: s.p.z });
    }
    const map = canvasTexture(32, 64, (c) => {
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, 32, 64);
      c.fillStyle = theme.side;
      for (const y of [-32, 0, 32, 64]) {
        c.beginPath();
        c.moveTo(0, y); c.lineTo(32, y - 32); c.lineTo(32, y - 16); c.lineTo(0, y + 16);
        c.fill();
      }
    });
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3, 9);
    const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.8, 0.8, 30, 14, 1, true), new THREE.MeshLambertMaterial({ map }), spots.length);
    const m = new THREE.Matrix4();
    spots.forEach((p, i) => mesh.setMatrixAt(i, m.makeTranslation(p.x, p.y - 15, p.z)));
    this.group.add(mesh);
  }

  /** A ball pit under the whole course, with lollipops and clouds around it. */
  private surroundings(track: Track, theme: Theme, rng: Rng) {
    const S = track.samples;
    const G = 9;
    const REACH = 9;
    const low = new Map<string, { x: number; z: number; y: number; d: number }>();
    for (let i = 0; i < S.length; i += 4) {
      const p = S[i].p;
      const cx = Math.round(p.x / G);
      const cz = Math.round(p.z / G);
      for (let a = -REACH; a <= REACH; a++)
        for (let b = -REACH; b <= REACH; b++) {
          const d = Math.hypot(a, b);
          if (d > REACH) continue;
          const key = `${cx + a},${cz + b}`;
          const cur = low.get(key);
          // The pit follows the lowest road nearby, so a fall always lands in it.
          const y = p.y + d * 0.5;
          if (!cur) low.set(key, { x: (cx + a) * G, z: (cz + b) * G, y, d });
          else {
            cur.y = Math.min(cur.y, y);
            cur.d = Math.min(cur.d, d);
          }
        }
    }
    const cells = [...low.values()];
    const pit = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshPhongMaterial({ shininess: 60, specular: 0x666666 }), cells.length);
    // Washed towards the sky colour, so the road and the racers stand out.
    const haze = new THREE.Color(theme.skyLow);
    const colors = theme.pit.map((c) => new THREE.Color(c).lerp(haze, 0.38));
    const m = new THREE.Matrix4();
    cells.forEach((c, i) => {
      const r = rng.range(5.6, 7.4);
      m.makeScale(r, r, r).setPosition(c.x + rng.range(-2, 2), c.y - 24 + rng.range(-1.5, 1.5), c.z + rng.range(-2, 2));
      pit.setMatrixAt(i, m);
      pit.setColorAt(i, rng.pick(colors));
    });
    this.group.add(pit);

    const clear = (x: number, z: number, r: number) => !S.some((s, i) => i % 3 === 0 && Math.hypot(s.p.x - x, s.p.z - z) < r);
    const candy = canvasTexture(256, 256, (c) => {
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, 256, 256);
      c.fillStyle = '#ffffff';
      c.translate(128, 128);
      for (let k = 0; k < 6; k++) {
        c.rotate(Math.PI / 3);
        c.beginPath();
        c.moveTo(0, 0);
        for (let r = 0; r <= 128; r += 8) c.lineTo(Math.cos(r / 70) * r, Math.sin(r / 70) * r);
        for (let r = 128; r >= 0; r -= 8) c.lineTo(Math.cos(r / 70 + 0.52) * r, Math.sin(r / 70 + 0.52) * r);
        c.fillStyle = '#ffb3c8';
        c.fill();
      }
    });
    const pops: { x: number; y: number; z: number; r: number; h: number; yaw: number }[] = [];
    for (let i = 20; i < S.length; i += 14) {
      const s = S[i];
      const lat = rng.sign() * rng.range(20, 58);
      const x = s.p.x + s.r.x * lat;
      const z = s.p.z + s.r.z * lat;
      if (!clear(x, z, 17)) continue;
      pops.push({ x, y: s.p.y - 22, z, r: rng.range(3.5, 6.5), h: rng.range(22, 38), yaw: s.heading + rng.range(-0.5, 0.5) });
    }
    const disc = new THREE.CylinderGeometry(1, 1, 0.35, 28).rotateX(Math.PI / 2);
    const discs = new THREE.InstancedMesh(disc, new THREE.MeshLambertMaterial({ map: candy }), pops.length);
    const sticks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45, 0.45, 1, 10), new THREE.MeshLambertMaterial({ color: '#ffffff' }), pops.length);
    const quat = new THREE.Quaternion();
    const Y = new THREE.Vector3(0, 1, 0);
    pops.forEach((p, i) => {
      quat.setFromAxisAngle(Y, p.yaw);
      discs.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y + p.h, p.z), quat, new THREE.Vector3(p.r, p.r, p.r)));
      discs.setColorAt(i, new THREE.Color(rng.pick(theme.pit)));
      sticks.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y + p.h / 2, p.z), quat, new THREE.Vector3(1, p.h, 1)));
    });
    this.group.add(discs, sticks);

    const puffs: [number, number, number, number][] = [];
    for (let i = 0; i < S.length; i += 30) {
      const s = S[i];
      const lat = rng.sign() * rng.range(35, 110);
      const x = s.p.x + s.r.x * lat;
      const z = s.p.z + s.r.z * lat;
      const y = s.p.y + rng.range(6, 40);
      if (!clear(x, z, 26)) continue;
      for (let k = 0; k < 5; k++) puffs.push([x + (k - 2) * 4.2, y + rng.range(-1, 1), z + rng.range(-3, 3), 5 - Math.abs(k - 2) * 1.2 + rng.range(-0.5, 0.5)]);
    }
    const clouds = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#8f9bb5' }), puffs.length);
    puffs.forEach(([x, y, z, r], i) => clouds.setMatrixAt(i, m.makeScale(r, r * 0.8, r).setPosition(x, y, z)));
    this.group.add(clouds);
    for (const o of [pit, discs, sticks, clouds]) o.frustumCulled = false;
  }
}

export const sky = (theme: Theme) =>
  new THREE.Mesh(
    new THREE.SphereGeometry(600, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: new THREE.Color(theme.skyTop) }, low: { value: new THREE.Color(theme.skyLow) } },
      vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader:
        'uniform vec3 top; uniform vec3 low; varying float h; void main(){ gl_FragColor = vec4(mix(low, top, smoothstep(-0.02, 0.55, h)), 1.0);\n #include <colorspace_fragment>\n }',
    }),
  );
