import * as THREE from 'three';
import { Track, project } from '../sim/track';
import { Vec3, clamp } from '../sim/vec';
import { discard } from './discard';
import { canvasTexture } from './scenery/kit';
import { scenery } from './scenery';
import { Theme } from './theme';
import { Toys } from './toys';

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

const paved = (theme: Theme, i: number, k: number) =>
  theme.paving === 'planks' ? Math.floor(i / 2) % 2 : theme.paving === 'lanes' ? Math.floor(i / 12) % 2 : (Math.floor(i / 3) + k) % 2;

/** One link of the guard rail. They stand a metre apart. */
function railShape(theme: Theme): THREE.BufferGeometry {
  switch (theme.rail) {
    case 'posts': return new THREE.CylinderGeometry(0.34, 0.4, 1.5, 8);
    case 'cones': return new THREE.ConeGeometry(0.5, 1.4, 10).translate(0, 0.2, 0);
    case 'spikes': return new THREE.ConeGeometry(0.55, 1.7, 5).translate(0, 0.3, 0);
    default: return new THREE.SphereGeometry(0.55, 12, 8);
  }
}

/** The road and everything around it. */
export class Course {
  group = new THREE.Group();
  private padTextures: THREE.Texture[] = [];
  private stage;
  private toys;

  constructor(track: Track, theme: Theme) {
    this.road(track, theme);
    this.pads(track);
    this.signs(track, theme);
    this.arches(track, theme);
    this.toys = new Toys(track, theme);
    this.group.add(this.toys.group);
    this.stage = scenery(track, theme);
    this.group.add(this.stage.group);
  }

  /** `clock` is the race's own time, which swinging and rolling things follow. */
  update(time: number, clock: number, eye: THREE.Vector3) {
    this.toys.update(clock);
    this.stage.update(time, eye);
    for (const t of this.padTextures) t.offset.y = -time * 1.6;
  }

  dispose() {
    discard(this.group);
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
        const base = a.strip ? (Math.floor(i / 3) % 2 ? warn : edge) : paved(theme, i, k) ? c0 : c1;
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

    if (theme.paving === 'lanes') this.lanes(track);

    const beads: [number, number, number][] = [];
    for (let i = 0; i < S.length; i++) {
      if (S[i].railL) beads.push(at(S[i], -S[i].hw, 0.45));
      if (S[i].railR) beads.push(at(S[i], S[i].hw, 0.45));
    }
    const mesh = new THREE.InstancedMesh(railShape(theme), new THREE.MeshPhongMaterial({ shininess: 70 }), beads.length);
    const m = new THREE.Matrix4();
    beads.forEach((p, i) => {
      mesh.setMatrixAt(i, m.makeTranslation(...p));
      mesh.setColorAt(i, i % 2 ? edge : warn);
    });
    this.group.add(mesh);
  }

  /** A dashed white line down the middle. */
  private lanes(track: Track) {
    const S = track.samples;
    const q = new Quads();
    for (let i = 0; i < S.length - 1; i++) {
      if (i % 8 > 3 || S[i].gap || S[i + 1].gap) continue;
      q.quad(at(S[i], -0.16, 0.03), at(S[i + 1], -0.16, 0.03), at(S[i + 1], 0.16, 0.03), at(S[i], 0.16, 0.03));
    }
    this.group.add(new THREE.Mesh(q.geometry(), new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide })));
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
    const jelly = () =>
      canvasTexture(64, 64, (c) => {
        c.fillStyle = '#8dff5a';
        c.fillRect(0, 0, 64, 64);
        c.fillStyle = '#eaffd6';
        for (const [x, y, r] of [[14, 14, 7], [46, 30, 9], [20, 48, 6]]) {
          c.beginPath();
          c.arc(x, y, r, 0, 7);
          c.fill();
        }
      });
    for (const kind of ['boost', 'bounce', 'launch', 'jelly'] as const) {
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
      const map = { boost: () => chevrons('#12d8ff', '#ffffff'), bounce: () => chevrons('#ff2f7d', '#ffe94a'), launch: () => chevrons('#7b2ff2', '#ffffff'), jelly }[kind]();
      map.wrapT = THREE.RepeatWrapping;
      if (kind !== 'jelly') this.padTextures.push(map);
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
}
