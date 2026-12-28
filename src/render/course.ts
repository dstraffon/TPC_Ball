import * as THREE from 'three';
import type { Race } from '../sim/race';
import { LEVEL, Track, WALL_HEIGHT, holeAt } from '../sim/track';
import { Vec3, clamp } from '../sim/vec';
import { covers } from './covers';
import { discard } from './discard';
import { spread } from './fuse';
import { logoSign } from './logo';
import { Loot } from './loot';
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

export class Quads {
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

/** Where the ways of a fork overlap, how far each one is drawn to either side of its middle, by sample. */
function seams(track: Track): Map<number, [number, number]> {
  const S = track.samples;
  const out = new Map<number, [number, number]>();
  for (const f of track.forks) {
    const ways = [[f.i0, f.i1], ...f.ways.map((w) => [track.strips[w].i0, track.strips[w].i1 - 1])];
    for (const own of ways)
      for (const back of [false, true]) {
        const on = ([a, b]: number[], off: number) => S[back ? b - off : a + off];
        for (let off = 0; off < LEVEL; off++) {
          const s = on(own, off);
          const far = on(own, LEVEL);
          const lim: [number, number] = [-Infinity, Infinity];
          for (const other of ways) {
            if (other === own) continue;
            const o = on(other, LEVEL);
            const side = Math.sign((o.p.x - far.p.x) * far.r.x + (o.p.z - far.p.z) * far.r.z);
            let lat = 0;
            const mine = () => {
              const [x, , z] = at(s, side * lat, 0);
              for (let k = Math.max(0, off - 7); k < off + 8; k++) if (Math.hypot(on(other, k).p.x - x, on(other, k).p.z - z) < lat) return false;
              return off > 0;
            };
            while (lat < s.hw && mine()) lat += 0.1;
            if (lat >= s.hw) continue;
            if (side > 0) lim[1] = Math.min(lim[1], lat);
            else lim[0] = Math.max(lim[0], -lat);
          }
          out.set(back ? own[1] - off : own[0] + off, lim);
        }
      }
  }
  return out;
}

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
  private loot: Loot;

  constructor(private race: Race, theme: Theme, calm: boolean) {
    const { track } = race;
    this.road(track, theme);
    this.pads(track);
    this.checkpoints(track, theme);
    this.holes(track);
    this.walls(track, theme);
    this.bends(track);
    this.arches(track, theme);
    this.signposts(track);
    this.group.add(covers(track, theme));
    this.toys = new Toys(track, theme);
    this.group.add(this.toys.group);
    this.stage = scenery(track, theme);
    this.group.add(this.stage.group);
    this.loot = new Loot(calm);
    this.group.add(this.loot.group);
  }

  /** `clock` is the race's own time, which swinging and rolling things follow. */
  update(time: number, clock: number, eye: THREE.Vector3) {
    this.toys.update(clock);
    this.stage.update(time, eye);
    for (const t of this.padTextures) t.offset.y = -time * 1.6;
    // Only what is near enough to see, so a long course costs no more to draw.
    const { crates, samples } = this.race.track;
    const boxes = crates.flatMap((c, id) => (this.race.cratesTaken.has(id) || Math.hypot(c.p.x - eye.x, c.p.z - eye.z) > 260 ? [] : [{ id, p: c.p, n: samples[c.idx].n, t: 99 }]));
    this.loot.update(time, boxes, this.race.cherries);
  }

  blast(p: Vec3) {
    this.loot.blast(p);
  }

  dispose() {
    this.loot.dispose();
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
    const seam = seams(track);
    for (let i = 0; i < S.length - 1; i++) {
      const a = S[i];
      const b = S[i + 1];
      if (a.gap || b.gap) continue;
      // Stripes on the last few metres before a jump.
      const gap = track.gaps.find((g) => i >= g.i0 - 9 && i < g.i0 && (g.kind === 'hop' || g.kind === 'ramp'));
      const holes = track.holes.filter((h) => i >= h.i0 && i < h.i1);
      if (seam.has(i) || seam.has(i + 1)) {
        // Shared road: each way draws its own side of the seam.
        const open: [number, number] = [-Infinity, Infinity];
        const [la, lb] = [seam.get(i) ?? open, seam.get(i + 1) ?? open];
        const strip = (x0: number, x1: number, y0: number, y1: number, up: number, color: THREE.Color) => {
          const [a0, a1, b0, b1] = [clamp(x0, ...la), clamp(x1, ...la), clamp(y0, ...lb), clamp(y1, ...lb)];
          if (a1 - a0 > 0.01 || b1 - b0 > 0.01) q.quad(at(a, a0, up), at(b, b0, up), at(b, b1, up), at(a, a1, up), color);
        };
        strip(-a.hw, -a.hw + EDGE, -b.hw, -b.hw + EDGE, 0, edge);
        strip(a.hw - EDGE, a.hw, b.hw - EDGE, b.hw, 0, edge);
        const span = (w: number, k: number) => -w + EDGE + ((w - EDGE) * 2 * k) / COLS;
        for (let k = 0; k < COLS; k++) strip(span(a.hw, k), span(a.hw, k + 1), span(b.hw, k), span(b.hw, k + 1), 0, paved(theme, i, k) ? c0 : c1);
        strip(-a.hw + 0.5, a.hw - 0.5, -b.hw + 0.5, b.hw - 0.5, -THICK, side);
        if (la[0] < -a.hw) q.quad(at(a, -a.hw + 0.5, -THICK), at(b, -b.hw + 0.5, -THICK), at(b, -b.hw, 0), at(a, -a.hw, 0), side);
        if (la[1] > a.hw) q.quad(at(a, a.hw, 0), at(b, b.hw, 0), at(b, b.hw - 0.5, -THICK), at(a, a.hw - 0.5, -THICK), side);
        continue;
      }
      /** What is left of the road between x0 and x1 once the holes are cut out. */
      const around = (x0: number, x1: number) =>
        holes.reduce<[number, number][]>((left, h) => left.flatMap(([p, r]): [number, number][] => (h.l1 <= p || h.l0 >= r ? [[p, r]] : ([[p, h.l0], [h.l1, r]] as [number, number][]).filter(([u, v]) => v - u > 0.01))), [[x0, x1]]);
      const cell = (w: number, k: number) => -w + EDGE + ((w - EDGE) * 2 * k) / COLS;
      q.quad(at(a, -a.hw, 0), at(b, -b.hw, 0), at(b, -b.hw + EDGE, 0), at(a, -a.hw + EDGE, 0), edge);
      q.quad(at(a, a.hw - EDGE, 0), at(b, b.hw - EDGE, 0), at(b, b.hw, 0), at(a, a.hw, 0), edge);
      for (let k = 0; k < COLS; k++) {
        const base = paved(theme, i, k) ? c0 : c1;
        const color = gap && (gap.i0 - 1 - i) % 4 < 2 ? warn : base;
        if (holes.length) for (const [x0, x1] of around(cell(a.hw, k), cell(a.hw, k + 1))) q.quad(at(a, x0, 0), at(b, x0, 0), at(b, x1, 0), at(a, x1, 0), color);
        else q.quad(at(a, cell(a.hw, k), 0), at(b, cell(b.hw, k), 0), at(b, cell(b.hw, k + 1), 0), at(a, cell(a.hw, k + 1), 0), color);
      }
      const inA = a.hw - 0.5;
      const inB = b.hw - 0.5;
      q.quad(at(a, -inA, -THICK), at(b, -inB, -THICK), at(b, -b.hw, 0), at(a, -a.hw, 0), side);
      q.quad(at(a, a.hw, 0), at(b, b.hw, 0), at(b, inB, -THICK), at(a, inA, -THICK), side);
      if (holes.length) for (const [x0, x1] of around(-inA, inA)) q.quad(at(a, x1, -THICK), at(b, x1, -THICK), at(b, x0, -THICK), at(a, x0, -THICK), side);
      else q.quad(at(a, inA, -THICK), at(b, inB, -THICK), at(b, -inB, -THICK), at(a, -inA, -THICK), side);
      if (i === 0 || S[i - 1].gap) q.quad(at(a, -a.hw, 0), at(a, a.hw, 0), at(a, inA, -THICK), at(a, -inA, -THICK), side);
      if (i + 2 >= S.length || S[i + 2].gap) q.quad(at(b, b.hw, 0), at(b, -b.hw, 0), at(b, -inB, -THICK), at(b, inB, -THICK), side);
    }
    this.group.add(new THREE.Mesh(q.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));

    if (theme.paving === 'lanes') this.lanes(track, seam);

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
    this.group.add(...spread(mesh));
  }

  /** A dashed white line down the middle. */
  private lanes(track: Track, seam: Map<number, [number, number]>) {
    const S = track.samples;
    const q = new Quads();
    for (let i = 0; i < S.length - 1; i++) {
      if (i % 8 > 3 || S[i].gap || S[i + 1].gap || holeAt(track, i, 0) || Math.min(...(seam.get(i) ?? [9]).map(Math.abs)) < 1) continue;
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

  /** Glowing rims: green where a hole is the way on, red where it is not. */
  private holes(track: Track) {
    const S = track.samples;
    const q = new Quads();
    for (const h of track.holes) {
      const color = new THREE.Color(h.ride >= 0 ? '#3dffb0' : '#ff2f4a');
      const dark = color.clone().multiplyScalar(0.45);
      const w = 0.4;
      for (let i = h.i0; i < h.i1; i++) {
        const [a, b] = [S[i], S[i + 1]];
        for (const [x, d] of [[h.l0, -w], [h.l1, w]]) {
          q.quad(at(a, x, 0.05), at(b, x, 0.05), at(b, x + d, 0.05), at(a, x + d, 0.05), color);
          q.quad(at(a, x, 0.05), at(b, x, 0.05), at(b, x, -THICK), at(a, x, -THICK), dark);
        }
      }
      for (const [i, j] of [[h.i0, h.i0 - w], [h.i1, h.i1 + w]]) {
        const s = S[i];
        const [t0, t1] = [i, j].map((k) => k - i);
        const on = (x: number, t: number, up: number) => at(s, x, up).map((v, k) => v + [s.t.x, s.t.y, s.t.z][k] * t);
        q.quad(on(h.l0 - w, t0, 0.05), on(h.l1 + w, t0, 0.05), on(h.l1 + w, t1, 0.05), on(h.l0 - w, t1, 0.05), color);
        q.quad(at(s, h.l0, 0.05), at(s, h.l1, 0.05), at(s, h.l1, -THICK), at(s, h.l0, -THICK), dark);
      }
    }
    if (q.pos.length) this.group.add(new THREE.Mesh(q.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  }

  private walls(track: Track, theme: Theme) {
    if (!track.walls.length) return;
    const bricks = canvasTexture(128, 128, (c) => {
      c.fillStyle = theme.warn;
      c.fillRect(0, 0, 128, 128);
      c.fillStyle = theme.edge;
      for (let y = 0; y < 2; y++) for (const x of [0, 1, 2]) c.fillRect((x - (y ? 0.5 : 0)) * 64 + 4, y * 64 + 4, 56, 56);
    });
    bricks.wrapS = bricks.wrapT = THREE.RepeatWrapping;
    const face = new THREE.MeshLambertMaterial({ map: bricks });
    // Dead ends say which way to go.
    const down = new THREE.MeshBasicMaterial({
      map: canvasTexture(128, 128, (c) => {
        c.fillStyle = '#1a1030';
        c.fillRect(0, 0, 128, 128);
        c.fillStyle = '#3dffb0';
        c.beginPath();
        for (const [x, y] of [[46, 14], [82, 14], [82, 60], [112, 60], [64, 116], [16, 60], [46, 60]]) c.lineTo(x, y);
        c.fill();
      }),
    });
    for (const w of track.walls) {
      const s = track.samples[w.i];
      const o = new THREE.Group();
      const open = w.l0 < w.l1;
      for (const [x0, x1] of open ? [[-s.hw, w.l0], [w.l1, s.hw]] : [[-s.hw, s.hw]]) {
        if (x1 - x0 < 0.2) continue;
        const g = new THREE.BoxGeometry(x1 - x0, WALL_HEIGHT, 0.6);
        const uv = g.getAttribute('uv');
        for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * (x1 - x0) * 0.4, uv.getY(k) * WALL_HEIGHT * 0.4);
        const m = new THREE.Mesh(g, face);
        // Local x points left of the road.
        m.position.set(-(x0 + x1) / 2, WALL_HEIGHT / 2, 0);
        o.add(m);
      }
      if (!open) {
        const hole = track.holes.find((h) => h.ride >= 0 && h.i1 <= w.i && h.i0 > w.i - 14);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), down);
        sign.position.set(hole ? -(hole.l0 + hole.l1) / 2 : 0, WALL_HEIGHT / 2 + 0.6, -0.36);
        sign.rotation.y = Math.PI;
        o.add(sign);
      }
      o.position.set(s.p.x, s.p.y, s.p.z);
      o.rotation.y = s.heading;
      this.group.add(o);
    }
  }

  /** Arrow boards round the outside of every bend too sharp to take flat out. */
  private bends(track: Track) {
    const S = track.samples;
    const spots: { i: number; dir: number }[] = [];
    for (let i = 1; i < track.mainLen; i++) {
      const dir = Math.sign(S[i].k);
      if (Math.abs(S[i].k) < 0.066 || S[i].gap) continue;
      const prev = spots[spots.length - 1];
      if (!prev || prev.dir !== dir || i - prev.i > 7) spots.push({ i, dir });
    }
    if (!spots.length) return;
    const map = canvasTexture(128, 96, (c) => {
      c.fillStyle = '#ff2f4a';
      c.fillRect(0, 0, 128, 96);
      c.fillStyle = '#ffffff';
      c.beginPath();
      for (const [x, y] of [[30, 10], [62, 10], [100, 48], [62, 86], [30, 86], [68, 48]]) c.lineTo(x, y);
      c.fill();
    });
    const boards = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.8, 2.1), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }), spots.length);
    const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.12, 3, 6), new THREE.MeshLambertMaterial({ color: '#ffffff' }), spots.length);
    const o = new THREE.Object3D();
    spots.forEach(({ i, dir }, k) => {
      const s = S[i];
      // Between walls they hang just inside.
      const shut = track.covers.some((c) => i >= c.i0 && i < c.i1);
      const [x, y, z] = at(s, -dir * (s.hw + (shut ? -0.5 : 1)), shut ? 1 : 0);
      // Face the middle of the bend and whoever is coming into it.
      o.position.set(x, y + 1.9, z);
      o.rotation.set(0, s.heading + Math.PI - dir * 0.75, 0);
      o.scale.set(dir, 1, 1);
      o.updateMatrix();
      boards.setMatrixAt(k, o.matrix);
      o.position.y = y;
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      posts.setMatrixAt(k, o.matrix);
    });
    boards.frustumCulled = posts.frustumCulled = false;
    this.group.add(boards, posts);
  }

  /** A board with an arrow for either side, on the post where a road splits. */
  private signposts(track: Track) {
    const S = track.samples;
    const map = canvasTexture(192, 96, (c) => {
      c.fillStyle = '#ffe14d';
      c.fillRect(0, 0, 192, 96);
      c.fillStyle = '#1a1030';
      for (const m of [1, -1]) {
        c.beginPath();
        for (const [x, y] of [[14, 48], [48, 14], [48, 34], [88, 34], [88, 62], [48, 62], [48, 82]]) c.lineTo(m > 0 ? x : 192 - x, y);
        c.fill();
      }
    });
    const face = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide });
    for (const h of track.hazards) {
      const s = S[h.idx];
      if (h.kind !== 'pillar' || Math.abs(h.lat) < s.hw) continue;
      const strip = track.strips[s.strip];
      const from = s.strip ? strip.i0 : track.forks.find((f) => h.idx >= f.i0 && h.idx <= f.i1)?.i0;
      if (from === undefined || h.idx - from > 40) continue;
      const board = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), face);
      const [x, y, z] = at(s, h.lat, 5.2);
      const h0 = S[from].heading;
      board.position.set(x - Math.sin(h0) * 1.25, y, z - Math.cos(h0) * 1.25);
      board.rotation.y = h0 + Math.PI;
      this.group.add(board);
    }
  }

  /** A glowing hoop over the road at every checkpoint. */
  private checkpoints(track: Track, theme: Theme) {
    const glow = new THREE.MeshBasicMaterial({ color: '#3dffb0' });
    const post = new THREE.MeshPhongMaterial({ color: theme.edge, shininess: 80 });
    for (const i of track.checkpoints) {
      const s = track.samples[i];
      const w = s.hw + 1;
      const o = new THREE.Group();
      o.add(new THREE.Mesh(new THREE.TorusGeometry(w, 0.32, 10, 40, Math.PI), glow));
      for (const x of [-w, w]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 2.6, 12), post);
        foot.position.set(x, -0.6, 0);
        o.add(foot);
      }
      o.position.set(s.p.x, s.p.y + 0.6, s.p.z);
      o.rotation.y = s.heading;
      this.group.add(o);
    }
  }

  private arches(track: Track, theme: Theme) {
    const banner = (text: string) =>
      canvasTexture(1024, 160, (c) => {
        for (let x = 0; x < 32; x++)
          for (let y = 0; y < 5; y++) {
            c.fillStyle = (x + y) % 2 ? '#1a1030' : '#ffffff';
            c.fillRect(x * 32, y * 32, 32, 32);
          }
        c.fillStyle = '#d81fdc';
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
        arch.add(post);
      }
      const map = banner(text);
      const geo = new THREE.PlaneGeometry(w * 2, (w * 2 * 160) / 1024);
      const front = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map }));
      front.position.y = 7;
      front.rotation.y = Math.PI;
      const back = new THREE.Mesh(geo.clone(), new THREE.MeshBasicMaterial({ map }));
      back.position.set(0, 7, 0.02);
      arch.add(front, back);
      // A cloud on each post, where the start line camera sees them, and a big one to race towards.
      const clouds = [[-w, 8.3, 3.6], [w, 8.3, 3.6]];
      if (text === 'FINISH') clouds.push([0, 10, w * 1.1]);
      for (const [x, y, size] of clouds)
        for (const side of [-1, 1]) {
          const logo = logoSign(size);
          logo.position.set(x, y, side * 0.45);
          if (side < 0) logo.rotation.y = Math.PI;
          arch.add(logo);
        }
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
