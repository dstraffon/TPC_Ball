import * as THREE from 'three';
import { Body, GEYSER_HEIGHT, Hazard, Ride, WRECKER_LENGTH, bodyOf, turnOf } from '../sim/toys';
import { Sample, Track, Wind } from '../sim/track';
import { Vec3 } from '../sim/vec';
import { canvasTexture } from './scenery/kit';
import { Theme } from './theme';

const RAINBOW = ['#ff3b5c', '#ff9a1f', '#ffe14d', '#3ddc6a', '#19c8ff', '#9a5bff'];
const vec = (p: Vec3) => new THREE.Vector3(p.x, p.y, p.z);
const Z = new THREE.Vector3(0, 0, 1);
const Y = new THREE.Vector3(0, 1, 0);

/** Loops, cannons, pipes, and everything that swings, spins or rolls. */
export class Toys {
  group = new THREE.Group();
  /** Everything belonging to one hazard, its stand included. */
  readonly homes: { h: Hazard; o: THREE.Object3D }[] = [];
  private moving: { h: Hazard; o: THREE.Object3D }[] = [];

  private blades: THREE.Object3D[] = [];
  private streaks: { o: THREE.Object3D; from: THREE.Vector3; dir: THREE.Vector3; width: number; phase: number }[] = [];

  constructor(private track: Track, private theme: Theme) {
    const tubes: { ride: Ride; r: number; color: string }[] = [];
    for (const [k, g] of track.gates.entries()) {
      const mystery = g.rides.length > 1;
      const ride = track.rides[g.rides[g.slot % g.rides.length]];
      if (ride.kind === 'loop' || ride.kind === 'wall') this.loop(ride);
      this.hoops(ride);
      if (ride.kind === 'cannon') this.cannon(ride, g.halfWidth > 90 ? 3.6 : 1.5);
      if (ride.kind === 'jump') this.rings(ride, 4.6);
      if (g.halfWidth > 90 && ['cannon', 'jump', 'dive'].includes(ride.kind)) this.target(track.samples[ride.s1]);
      if (ride.kind === 'tube') tubes.push({ ride, r: 1.5, color: mystery ? '#ffe14d' : RAINBOW[k % RAINBOW.length] });
      if (mystery && g.slot === 0) this.mystery(track.samples[g.i0 + 2]);
      if (g.up !== undefined) {
        this.star(track.samples[Math.max(0, g.i0 - (g.up > 0 ? 14 : 24))], Math.sign(g.lat));
      }
    }
    this.tubes(tubes);
    for (const h of track.hazards) this.hazard(h);
    for (const w of track.winds) this.fans(w);
    this.update(0);
  }

  update(clock: number) {
    const S = this.track.samples;
    for (const f of this.blades) f.rotation.z = clock * 14;
    for (const { o, from, dir, width, phase } of this.streaks) {
      const u = (((clock * 1.1 + phase) % 1) + 1) % 1;
      o.position.copy(from).addScaledVector(dir, u * width);
      o.scale.x = Math.sin(u * Math.PI);
    }
    for (const m of this.moving) {
      const b: Body = bodyOf(S, m.h, clock);
      if (m.h.kind === 'wrecker') {
        const s = S[m.h.idx];
        const pivot = new THREE.Vector3(s.p.x, s.p.y + 2.3 + WRECKER_LENGTH, s.p.z);
        m.o.position.copy(pivot);
        m.o.quaternion.setFromUnitVectors(Y, pivot.sub(vec(b.a)).normalize());
      } else if (m.h.kind === 'sweeper') {
        m.o.position.copy(vec(b.a).add(vec(b.b)).multiplyScalar(0.5));
        m.o.quaternion.setFromUnitVectors(Z, vec(b.a).sub(vec(b.b)).normalize());
      } else if (m.h.kind === 'stomper') m.o.position.copy(vec(b.a));
      else if (m.h.kind === 'slider') {
        const s = S[m.h.idx];
        m.o.position.copy(vec(b.a).add(vec(b.b)).multiplyScalar(0.5));
        m.o.rotation.set(0, s.heading, 0);
        // Lean into each change of direction, like a bus full of people.
        m.o.rotateZ(0.12 * Math.sin(m.h.phase + clock * m.h.speed));
      } else if (m.h.kind === 'geyser') {
        // Bubbles just before it blows.
        const u = turnOf(m.h, clock);
        m.o.scale.y = u < 0.4 ? Math.min(1, u * 14, (0.4 - u) * 8) : u > 0.82 ? 0.05 + 0.04 * Math.sin(clock * 50) : 0.001;
      } else {
        m.o.position.copy(vec(b.a));
        m.o.scale.setScalar(b.r);
        const s = S[m.h.idx];
        m.o.quaternion.setFromAxisAngle(vec(s.r), (clock * m.h.speed) / 2.3);
      }
    }
  }

  /** A rainbow road that turns upside down. */
  private loop(ride: Ride) {
    const pos: number[] = [];
    const col: number[] = [];
    const side = vec(ride.side);
    const W = 3.9;
    const at = (i: number) => {
      const a = vec(ride.pts[Math.max(0, i - 1)]);
      const b = vec(ride.pts[Math.min(ride.pts.length - 1, i + 1)]);
      const n = side.clone().cross(b.sub(a)).normalize();
      return { c: vec(ride.pts[i]).sub(n), n };
    };
    const quad = (p: THREE.Vector3[], c: THREE.Color) => {
      for (const k of [0, 1, 2, 0, 2, 3]) {
        pos.push(p[k].x, p[k].y, p[k].z);
        col.push(c.r, c.g, c.b);
      }
    };
    const edge = new THREE.Color(this.theme.edge);
    const lanes = RAINBOW.map((c) => new THREE.Color(c));
    for (let i = 0; i < ride.pts.length - 1; i++) {
      const [a, b] = [at(i), at(i + 1)];
      const on = (o: typeof a, x: number, up: number) => o.c.clone().addScaledVector(side, x).addScaledVector(o.n, up);
      lanes.forEach((c, k) => {
        const [x0, x1] = [-W + (k * 2 * W) / 6, -W + ((k + 1) * 2 * W) / 6];
        quad([on(a, x0, 0), on(b, x0, 0), on(b, x1, 0), on(a, x1, 0)], c);
      });
      for (const s of [-1, 1]) quad([on(a, s * W, 0.5), on(b, s * W, 0.5), on(b, s * W, -0.6), on(a, s * W, -0.6)], edge);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    this.group.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#3a3040' })));
  }

  private cannon(ride: Ride, r: number) {
    const first = ride.pts.findIndex((p) => p.x !== ride.pts[0].x || p.z !== ride.pts[0].z);
    const dir = vec(ride.pts[first + 2]).sub(vec(ride.pts[first])).normalize();
    const L = r * 2.8;
    const profile = [[0.92, 0], [1.12, 0.02], [1.12, 0.12], [1, 0.14], [0.94, 0.8], [1.14, 0.84], [1.14, 1], [0.86, 1], [0.82, 0.1]].map(([x, y]) => new THREE.Vector2(x * r, y * L));
    const barrel = new THREE.Mesh(new THREE.LatheGeometry(profile, 24), new THREE.MeshPhongMaterial({ color: '#4a2bd6', shininess: 90, side: THREE.DoubleSide }));
    const o = new THREE.Group();
    o.add(barrel);
    for (const y of [0.07, 0.48, 0.92]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(r * 1.13, r * 0.09, 8, 28).rotateX(Math.PI / 2), new THREE.MeshPhongMaterial({ color: '#ffe14d', shininess: 90 }));
      band.position.y = y * L;
      o.add(band);
    }
    o.quaternion.setFromUnitVectors(Y, dir);
    o.position.copy(vec(ride.pts[0])).addScaledVector(dir, -r * 0.3);
    this.group.add(o);
    this.rings(ride, r > 3 ? 4.6 : 3, first + 14);
  }

  /** A few hoops along a flight. */
  private rings(ride: Ride, r: number, from = 6) {
    const ks: number[] = [];
    for (let k = from; k < ride.pts.length - 6; k += 13) ks.push(k);
    const mesh = new THREE.InstancedMesh(new THREE.TorusGeometry(r, 0.3, 8, 32), new THREE.MeshPhongMaterial({ shininess: 80, emissive: '#302030' }), ks.length);
    const m = new THREE.Matrix4();
    const one = new THREE.Vector3(1, 1, 1);
    ks.forEach((k, i) => {
      const d = vec(ride.pts[k + 1]).sub(vec(ride.pts[k])).normalize();
      mesh.setMatrixAt(i, m.compose(vec(ride.pts[k]), new THREE.Quaternion().setFromUnitVectors(Z, d), one));
      mesh.setColorAt(i, new THREE.Color(RAINBOW[i % RAINBOW.length]));
    });
    mesh.frustumCulled = false;
    this.group.add(mesh);
  }

  /** Boost hoops to steer through on the way. */
  private hoops(ride: Ride) {
    if (!ride.hoops.length) return;
    const mesh = new THREE.InstancedMesh(new THREE.TorusGeometry(2.6, 0.34, 10, 32), new THREE.MeshBasicMaterial({ color: '#12d8ff' }), ride.hoops.length);
    const m = new THREE.Matrix4();
    ride.hoops.forEach((h, i) => {
      const d = vec(ride.pts[h.k + 1]).sub(vec(ride.pts[h.k])).normalize();
      const p = vec(ride.pts[h.k]).addScaledVector(vec(ride.side), h.lat);
      mesh.setMatrixAt(i, m.compose(p, new THREE.Quaternion().setFromUnitVectors(Z, d), new THREE.Vector3(1, 1, 1)));
    });
    mesh.frustumCulled = false;
    this.group.add(mesh);
  }

  /** Big fans beside the road, and streaks of air that show which way they blow. */
  private fans(w: Wind) {
    const S = this.track.samples;
    const dir = Math.sign(w.push);
    const frame = new THREE.MeshPhongMaterial({ color: this.theme.edge, shininess: 80 });
    const blade = new THREE.MeshPhongMaterial({ color: this.theme.warn, shininess: 80, side: THREE.DoubleSide });
    const air = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
    for (let i = w.i0 + 4; i < w.i1; i += 10) {
      const s = S[i];
      const o = new THREE.Group();
      const spin = new THREE.Group();
      o.add(new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.35, 10, 32), frame), spin);
      for (let k = 0; k < 4; k++) {
        const b = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3).translate(0, 1.6, 0).rotateY(0.5), blade);
        b.rotation.z = (k * Math.PI) / 2;
        spin.add(b);
      }
      spin.add(new THREE.Mesh(new THREE.SphereGeometry(0.6, 14, 10), frame));
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 5, 10), frame);
      post.position.y = -5.4;
      o.add(post);
      o.position.copy(vec(s.p)).addScaledVector(vec(s.r), -dir * (s.hw + 3)).addScaledVector(Y, 2.9);
      // Its face points across the road.
      o.quaternion.setFromUnitVectors(Z, vec(s.r).multiplyScalar(dir).normalize());
      this.blades.push(spin);
      this.group.add(o);
    }
    for (let k = 0; k < 14; k++) {
      const s = S[w.i0 + 1 + ((k * 9) % (w.i1 - w.i0 - 2))];
      const o = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.14), air);
      const across = vec(s.r).multiplyScalar(dir);
      o.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), across.clone().normalize());
      const from = vec(s.p).addScaledVector(across, -s.hw - 1).addScaledVector(Y, 0.6 + ((k * 7) % 5) * 0.8);
      this.streaks.push({ o, from, dir: across, width: s.hw * 2 + 3, phase: (k * 0.37) % 1 });
      this.group.add(o);
    }
  }

  /** The only hint of a hidden way in: a little star on the edge where you should leave the road. */
  private star(s: Sample, side: number) {
    const shape = new THREE.Shape(Array.from({ length: 10 }, (_, i) => {
      const [a, r] = [(i * Math.PI) / 5, i % 2 ? 0.22 : 0.5];
      return new THREE.Vector2(Math.sin(a) * r, Math.cos(a) * r);
    }));
    const o = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false }), new THREE.MeshBasicMaterial({ color: '#ffe14d' }));
    o.position.copy(vec(s.p)).addScaledVector(vec(s.r), side * (s.hw - 0.1)).addScaledVector(vec(s.n), 0.7);
    o.rotation.y = s.heading;
    this.group.add(o);
  }

  /** Bullseye where a flight comes down. */
  private target(s: Sample) {
    const map = canvasTexture(128, 128, (c) => {
      ['#ff3b5c', '#ffffff', '#ff3b5c', '#ffffff', '#ff3b5c'].forEach((f, i) => {
        c.fillStyle = f;
        c.beginPath();
        c.arc(64, 64, 63 - i * 13, 0, 7);
        c.fill();
      });
    });
    const o = new THREE.Mesh(new THREE.CircleGeometry(3.7, 32), new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide }));
    o.position.copy(vec(s.p)).addScaledVector(vec(s.n), 0.07);
    o.quaternion.setFromUnitVectors(Z, vec(s.n));
    this.group.add(o);
  }

  private tubes(list: { ride: Ride; r: number; color: string }[]) {
    const hoops: { p: THREE.Vector3; d: THREE.Vector3; r: number; c: string }[] = [];
    for (const { ride, r, color } of list) {
      const pts = ride.pts.map(vec);
      const curve = new THREE.CatmullRomCurve3(pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1));
      const glass = new THREE.Mesh(
        new THREE.TubeGeometry(curve, Math.min(260, pts.length * 2), r, 12),
        new THREE.MeshPhongMaterial({ color, transparent: true, opacity: 0.3, shininess: 120, side: THREE.DoubleSide, depthWrite: false }),
      );
      this.group.add(glass);
      for (let i = 0; i < pts.length; i += 5) {
        const k = Math.min(i, pts.length - 2);
        hoops.push({ p: pts[i], d: pts[k + 1].clone().sub(pts[k]).normalize(), r: i ? r : r * 1.12, c: i % 10 ? '#ffffff' : color });
      }
    }
    const mesh = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.09, 8, 24), new THREE.MeshPhongMaterial({ shininess: 80 }), hoops.length);
    const m = new THREE.Matrix4();
    hoops.forEach((h, i) => {
      mesh.setMatrixAt(i, m.compose(h.p, new THREE.Quaternion().setFromUnitVectors(Z, h.d), new THREE.Vector3(h.r, h.r, h.r)));
      mesh.setColorAt(i, new THREE.Color(h.c));
    });
    mesh.frustumCulled = false;
    this.group.add(mesh);
  }

  /** The sign and wall around three mystery pipes. */
  private mystery(s: Sample) {
    const map = canvasTexture(768, 192, (c) => {
      c.fillStyle = '#7b2ff2';
      c.fillRect(0, 0, 768, 192);
      c.fillStyle = '#ffe14d';
      c.font = '170px Chango, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (const x of [128, 384, 640]) c.fillText('?', x, 104);
    });
    const o = new THREE.Group();
    const plain = new THREE.MeshLambertMaterial({ color: '#5a1fc0' });
    const board = new THREE.Mesh(new THREE.BoxGeometry(11, 2.75, 0.6), [plain, plain, plain, plain, new THREE.MeshBasicMaterial({ map }), new THREE.MeshBasicMaterial({ map })]);
    board.position.y = 4.6;
    o.add(board);
    for (const x of [-5.2, 5.2]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 7, 10), new THREE.MeshPhongMaterial({ color: '#ffe14d' }));
      post.position.set(x, 1.6, 0);
      o.add(post);
    }
    o.position.copy(vec(s.p));
    o.rotation.y = s.heading;
    this.group.add(o);
  }

  private hazard(h: Hazard) {
    const s = this.track.samples[h.idx];
    const home = new THREE.Group();
    this.homes.push({ h, o: home });
    this.group.add(home);
    const o = new THREE.Group();
    const shiny = (color: string) => new THREE.MeshPhongMaterial({ color, shininess: 90 });
    if (h.kind === 'bumper') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 2, 18), shiny('#ffffff'));
      base.position.y = 0.9;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.28, 10, 24).rotateX(Math.PI / 2), shiny('#19c8ff'));
      ring.position.y = 1.1;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(1.25, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), shiny(RAINBOW[h.idx % RAINBOW.length]));
      cap.position.y = 1.8;
      cap.scale.y = 0.6;
      o.add(base, ring, cap);
      o.position.copy(vec(s.p)).addScaledVector(vec(s.r), h.lat);
      o.quaternion.setFromUnitVectors(Y, vec(s.n));
      home.add(o);
      return;
    }
    if (h.kind === 'pillar') {
      const cover = this.track.covers.find((c) => h.idx >= c.i0 && h.idx < c.i1);
      // Posts that part two roads stand on a foot of their own.
      const foot = cover ? 0.5 : 5;
      const high = (cover?.high ?? 8) + foot;
      const color = [new THREE.Color(this.theme.edge), new THREE.Color(this.theme.warn)];
      const n = Math.round(high / 1.4);
      for (let k = 0; k < n; k++) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, high / n, 14), new THREE.MeshLambertMaterial({ color: color[k % 2] }));
        ring.position.y = ((k + 0.5) * high) / n - foot;
        o.add(ring);
      }
      o.position.copy(vec(s.p)).addScaledVector(vec(s.r), h.lat);
      o.quaternion.setFromUnitVectors(Y, vec(s.n));
      home.add(o);
      return;
    }
    if (h.kind === 'geyser') {
      const vent = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.35, 8, 24).rotateX(Math.PI / 2), shiny('#ffffff'));
      vent.position.copy(vec(s.p)).addScaledVector(vec(s.r), h.lat).addScaledVector(vec(s.n), 0.1);
      home.add(vent);
      const spray = new THREE.MeshBasicMaterial({ color: '#8ff0ff', transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
      const jet = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.1, GEYSER_HEIGHT, 14, 1, true), spray);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.7, GEYSER_HEIGHT, 10), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
      jet.position.y = core.position.y = GEYSER_HEIGHT / 2;
      o.add(jet, core);
      for (let k = 0; k < 7; k++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), new THREE.MeshLambertMaterial({ color: '#ffffff' }));
        puff.position.set(Math.sin(k * 0.9) * 1.7, GEYSER_HEIGHT + (k % 2) * 0.6, Math.cos(k * 0.9) * 1.7);
        o.add(puff);
      }
      o.position.copy(vent.position);
    } else if (h.kind === 'stomper') {
      const block = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 3.4, 20), shiny('#ff3b5c'));
      block.position.y = 0;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1.92, 0.24, 8, 28).rotateX(Math.PI / 2), shiny('#ffe14d'));
      rim.position.y = -1.4;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 12, 12), shiny('#ffffff'));
      rod.position.y = 7;
      o.add(block, rim, rod);
      const mark = new THREE.Mesh(new THREE.CircleGeometry(2, 28), new THREE.MeshBasicMaterial({ color: '#1a1030', transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
      mark.position.copy(vec(s.p)).addScaledVector(vec(s.r), h.lat).addScaledVector(vec(s.n), 0.07);
      mark.quaternion.setFromUnitVectors(Z, vec(s.n));
      home.add(mark);
      if (h.lat < 0) {
        const frame = new THREE.Group();
        const wide = s.hw + 1;
        const beam = new THREE.Mesh(new THREE.BoxGeometry(wide * 2 + 1, 1.8, 2.4), shiny('#4a2bd6'));
        beam.position.y = 16;
        frame.add(beam);
        for (const x of [-wide, wide]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.8, 20, 0.8), shiny(this.theme.edge));
          post.position.set(x, 6, 0);
          frame.add(post);
        }
        frame.position.copy(vec(s.p));
        frame.rotation.y = s.heading;
        home.add(frame);
      }
    } else if (h.kind === 'wrecker') {
      // Hangs from the pivot, which is the group's origin.
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, WRECKER_LENGTH, 6), shiny('#ffffff'));
      rope.position.y = -WRECKER_LENGTH / 2;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(2.1, 24, 16), shiny('#ff3b5c'));
      const band = new THREE.Mesh(new THREE.TorusGeometry(2.08, 0.25, 8, 32).rotateX(Math.PI / 2), shiny('#ffe14d'));
      ball.position.y = band.position.y = -WRECKER_LENGTH;
      o.add(rope, ball, band);
      const frame = new THREE.Group();
      const top = WRECKER_LENGTH + 2.6;
      const wide = s.hw + 3;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, wide * 2, 10).rotateZ(Math.PI / 2), shiny(this.theme.warn));
      beam.position.y = top;
      frame.add(beam);
      for (const x of [-wide, wide]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, top + 14, 10), shiny(this.theme.edge));
        post.position.set(x, top / 2 - 7, 0);
        frame.add(post);
      }
      frame.position.copy(vec(s.p));
      frame.rotation.y = s.heading;
      home.add(frame);
    } else if (h.kind === 'slider') {
      // A toy bus that shuttles from one side of the road to the other.
      const paint = RAINBOW[h.idx % RAINBOW.length];
      const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
        const p = new THREE.Mesh(g, m);
        p.position.set(x, y, z);
        o.add(p);
      };
      const glass = new THREE.MeshPhongMaterial({ color: '#bff4ff', emissive: '#20506a', shininess: 120 });
      add(new THREE.BoxGeometry(6, 1.7, 2.8), shiny(paint), 0, -0.1, 0);
      add(new THREE.BoxGeometry(5.4, 0.9, 2.84), glass, 0, 1.1, 0);
      add(new THREE.BoxGeometry(6, 0.35, 2.9), shiny('#ffffff'), 0, 1.7, 0);
      for (const x of [-1.8, 0, 1.8]) add(new THREE.BoxGeometry(0.25, 0.95, 2.9), shiny(paint), x, 1.1, 0);
      const tyre = new THREE.CylinderGeometry(0.6, 0.6, 3.1, 14).rotateX(Math.PI / 2);
      for (const x of [-1.8, 1.8]) add(tyre, shiny('#1a1030'), x, -0.9, 0);
      // The line it runs along.
      const wide = Math.abs(h.lat) + 1.5;
      const line = new THREE.Mesh(new THREE.PlaneGeometry(wide * 2, 0.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.theme.warn, side: THREE.DoubleSide }));
      line.position.copy(vec(s.p)).addScaledVector(vec(s.n), 0.06);
      line.rotation.y = s.heading;
      home.add(line);
    } else if (h.kind === 'sweeper') {
      const L = (s.hw - 0.4) * 2;
      const map = canvasTexture(128, 16, (c) => {
        for (let i = 0; i < 8; i++) {
          c.fillStyle = i % 2 ? '#ff3b5c' : '#ffffff';
          c.fillRect(i * 16, 0, 16, 16);
        }
      });
      map.rotation = Math.PI / 2;
      const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, L, 6, 14).rotateX(Math.PI / 2), new THREE.MeshPhongMaterial({ map, shininess: 90 }));
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1, 1.7, 16), shiny('#4a2bd6'));
      o.add(bar, hub);
    } else {
      // A beach ball, scaled to size as it rolls.
      const map = canvasTexture(192, 32, (c) => {
        RAINBOW.forEach((f, i) => {
          c.fillStyle = i % 2 ? '#ffffff' : f;
          c.fillRect(i * 32, 0, 32, 32);
        });
      });
      o.add(new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16).rotateZ(Math.PI / 2), new THREE.MeshPhongMaterial({ map, shininess: 90 })));
    }
    this.moving.push({ h, o });
    home.add(o);
  }
}
