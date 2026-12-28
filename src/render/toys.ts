import * as THREE from 'three';
import { Body, GEYSER_HEIGHT, Hazard, LIFT_DEEP, LIFT_OPEN, LOG_HALF, Lift, MILL_HEIGHT, MILL_SAIL, PEG_HEIGHT, Ride, WRECKER_LENGTH, bodyOf, liftClock, liftHeight, turnOf } from '../sim/toys';
import { Belt, Disc, Sample, Track, Wind } from '../sim/track';
import { Vec3 } from '../sim/vec';
import { canvasTexture } from './scenery/kit';
import { fire, tongue } from './flames';
import { fuse } from './fuse';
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
  private fires: THREE.Object3D[] = [];
  private cabins: { l: Lift; cabin: THREE.Object3D; doors: THREE.Object3D[]; lamp: THREE.MeshBasicMaterial; y: number }[] = [];
  private floors: { map: THREE.Texture; speed: number }[] = [];
  private spinning: { o: THREE.Object3D; spin: number }[] = [];
  private streaks: { o: THREE.Object3D; from: THREE.Vector3; dir: THREE.Vector3; width: number; phase: number }[] = [];

  constructor(private track: Track, private theme: Theme) {
    const tubes: { ride: Ride; r: number; color: string }[] = [];
    for (const [k, g] of track.gates.entries()) {
      const mystery = g.rides.length > 1;
      const ride = track.rides[g.rides[g.slot % g.rides.length]];
      if (ride.kind === 'loop' || ride.kind === 'wall') this.loop(ride);
      if (ride.kind === 'cannon') this.cannon(ride, g.halfWidth > 90 ? 3.6 : 1.5);
      if (g.halfWidth > 90 && ['cannon', 'jump', 'dive'].includes(ride.kind)) this.target(track.samples[ride.s1]);
      if (ride.kind === 'tube') tubes.push({ ride, r: 1.5, color: mystery ? '#ffe14d' : RAINBOW[k % RAINBOW.length] });
      if (mystery && g.slot === 0) this.mystery(track.samples[g.i0 + 2]);
      if (g.up !== undefined) {
        this.star(track.samples[Math.max(0, g.i0 - (g.up > 0 ? 14 : 24))], Math.sign(g.lat));
      }
    }
    this.tubes(tubes);
    this.rings();
    for (const h of track.hazards) this.hazard(h);
    for (const w of track.winds) this.fans(w);
    track.lifts.forEach((l, k) => this.lift(l, RAINBOW[(k * 2) % RAINBOW.length]));
    for (const b of track.belts) this.belt(b);
    for (const d of track.discs) this.disc(d);
    for (const c of track.covers) if (c.kind === 'glass') this.glass(c.i0, c.i1, c.half, c.high);
    for (const p of track.pads) if (p.jackpot) this.jackpot(track.samples[p.i0 - 3], p.lat);
    this.update(0);
  }

  update(clock: number) {
    const S = this.track.samples;
    this.fires.forEach((f, i) => (f.visible = Math.floor(clock * 9) % 2 === i));
    for (const { l, cabin, doors, lamp, y } of this.cabins) {
      const t = liftClock(l, clock);
      cabin.position.y = y + liftHeight(l, t);
      // Just before it shuts the lamp turns yellow.
      const wide = t < LIFT_OPEN ? Math.min(1, t * 8, (LIFT_OPEN - t) * 8) : 0;
      doors.forEach((d, i) => (d.position.x = (i ? 1 : -1) * l.half * (0.5 + 0.95 * wide)));
      lamp.color.set(t >= LIFT_OPEN ? '#ff3b5c' : t > LIFT_OPEN - 0.5 ? '#ffe14d' : '#3dffb0');
    }
    for (const { map, speed } of this.floors) map.offset.y = -(((clock * speed) / 5) % 1);
    for (const { o, spin } of this.spinning) o.rotation.y = clock * spin;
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
      else if (m.h.kind === 'mole') {
        m.o.position.copy(vec(b.b));
        // Squashed while it is down, so it does not hang out underneath the road.
        m.o.scale.y = Math.max(0.05, vec(b.a).distanceTo(vec(b.b)) / 2.9);
      }
      else if (m.h.kind === 'windmill') {
        const s = S[m.h.idx];
        m.o.position.copy(vec(b.a).add(vec(b.b)).multiplyScalar(0.5));
        m.o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(vec(s.t).cross(vec(b.a).sub(vec(b.b)).normalize()).negate(), vec(b.a).sub(vec(b.b)).normalize(), vec(s.t)));
      } else if (m.h.kind === 'puncher') {
        const reach = vec(b.b).sub(vec(b.a));
        m.o.position.copy(vec(b.a));
        m.o.quaternion.setFromUnitVectors(Z, reach.clone().normalize());
        // The spring stretches from the back of the glove to the box.
        m.o.getObjectByName('spring')!.scale.z = Math.max(0.05, reach.length() - 1);
      }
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
        const roll = new THREE.Quaternion().setFromAxisAngle(vec(s.r), (clock * m.h.speed) / (m.h.kind === 'log' ? 0.85 : 2.3));
        if (m.h.kind !== 'log') m.o.quaternion.copy(roll);
        else {
          const c = vec(b.a).add(vec(b.b)).multiplyScalar(0.5);
          m.o.position.copy(c);
          m.o.quaternion.copy(roll).multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), vec(b.b).sub(c).normalize()));
          m.o.scale.set(1, b.r / 0.85, b.r / 0.85);
        }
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
  }

  /** Burning rings that speed up whoever goes through: along flights, at both ends of a hidden pipe, and over the boost of a hidden road. */
  private rings() {
    const { rides, samples, strips, pads, forks } = this.track;
    const at: { p: THREE.Vector3; d: THREE.Vector3; r: number }[] = [];
    for (const ride of rides)
      for (const h of ride.hoops)
        at.push({ p: vec(ride.pts[h.k]).addScaledVector(vec(ride.side), h.lat), d: vec(ride.pts[h.k + 1]).sub(vec(ride.pts[h.k])).normalize(), r: h.r });
    for (const p of pads) {
      const s = samples[p.i0 + 3];
      if (p.kind !== 'boost' || !s.strip || !strips[s.strip] || forks.some((f) => f.ways.includes(s.strip))) continue;
      at.push({ p: vec(s.p).addScaledVector(vec(s.n), 1.2), d: vec(s.t), r: 2.4 });
    }
    if (!at.length) return;
    const m = new THREE.Matrix4();
    const ring = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.1, 10, 32), new THREE.MeshBasicMaterial({ color: '#ff8a14' }), at.length);
    at.forEach(({ p, d, r }, i) => ring.setMatrixAt(i, m.compose(p, new THREE.Quaternion().setFromUnitVectors(Z, d), new THREE.Vector3(r, r, r))));
    const N = 14;
    // Two sets of flames that take turns, so the fire flickers.
    this.fires = [0, 1].map((set) => {
      const mesh = new THREE.InstancedMesh(tongue(7), fire(0.85), at.length * N);
      at.forEach(({ p, d, r }, i) => {
        const turn = new THREE.Quaternion().setFromUnitVectors(Z, d);
        for (let k = 0; k < N; k++) {
          const a = ((k + set * 0.5) / N) * Math.PI * 2;
          const out = new THREE.Vector3(Math.cos(a), Math.sin(a), 0).applyQuaternion(turn);
          const high = r * (0.34 + 0.16 * ((k * 5 + set * 3) % 3));
          mesh.setMatrixAt(i * N + k, m.compose(p.clone().addScaledVector(out, r), new THREE.Quaternion().setFromUnitVectors(Y, out), new THREE.Vector3(r * 0.55, high, r * 0.55)));
        }
      });
      return mesh;
    });
    for (const o of [ring, ...this.fires]) {
      o.frustumCulled = false;
      this.group.add(o);
    }
  }

  /** A see-through lift shaft with a cabin, sliding doors and a lamp over them. */
  private lift(l: Lift, color: string) {
    const s = this.track.samples[l.i];
    const o = new THREE.Group();
    o.position.copy(vec(s.p));
    o.rotation.y = s.heading;
    this.group.add(o);
    const paint = new THREE.MeshPhongMaterial({ color, shininess: 90 });
    const white = new THREE.MeshPhongMaterial({ color: '#ffffff', shininess: 80 });
    const glass = new THREE.MeshPhongMaterial({ color: '#c9f2ff', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
    // Doors you can see through, so they never hide the ball behind them.
    const pane = new THREE.MeshPhongMaterial({ color: '#ff5b78', transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
    const box = (to: THREE.Object3D, m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      p.position.set(x, y, z);
      to.add(p);
      return p;
    };
    // Facing along the road, right is towards -x.
    const x0 = -l.lat;
    const tall = l.high + 7;
    const deep = LIFT_DEEP * 2;
    for (const x of [-l.half - 0.2, l.half + 0.2]) for (const z of [0.2, deep]) box(o, paint, 0.35, tall + 6, 0.35, x0 + x, tall / 2 - 3, z);
    for (let y = 12; y < tall; y += 12) for (const z of [0.2, deep]) if (z < 1 || y < l.high - 2) box(o, paint, l.half * 2 + 0.6, 0.35, 0.35, x0, y, z);
    for (const x of [-l.half - 0.2, l.half + 0.2]) box(o, glass, 0.08, tall, deep, x0 + x, tall / 2, deep / 2);
    // Over the doors.
    box(o, paint, l.half * 2 + 0.7, 1.4, 0.5, x0, 5.9, 0);
    const lamp = new THREE.MeshBasicMaterial({ color: '#ff3b5c' });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.7, 18, 12), lamp);
    bulb.position.set(x0, 5.9, -0.4);
    o.add(bulb);
    const front = new THREE.Group();
    front.position.set(x0, 0, 0);
    o.add(front);
    const doors = [-1, 1].map((k) => box(front, pane, l.half, 4.9, 0.18, (k * l.half) / 2, 2.45, 0));
    const cabin = new THREE.Group();
    cabin.position.set(x0, 0, 0);
    o.add(cabin);
    box(cabin, paint, l.half * 2, 0.5, deep - 0.4, 0, -0.28, deep / 2);
    box(cabin, paint, l.half * 2, 0.4, deep - 0.4, 0, 5.2, deep / 2);
    for (const x of [-l.half + 0.1, l.half - 0.1]) {
      box(cabin, white, 0.16, 1, deep - 0.4, x, 0.6, deep / 2);
      for (const z of [0.4, deep - 0.4]) box(cabin, white, 0.22, 5.2, 0.22, x, 2.6, z);
    }
    const rope = box(cabin, white, 0.12, 14, 0.12, 0, 12, deep / 2);
    rope.renderOrder = 1;
    // The lamp changes colour, so it cannot share its paint.
    fuse(o, new Set([cabin, bulb, ...doors]));
    this.cabins.push({ l, cabin, doors, lamp, y: 0 });
  }

  /** A strip of moving floor. Its arrows run the way it carries you. */
  private belt(b: Belt) {
    const S = this.track.samples;
    const good = b.push > 0;
    const map = canvasTexture(128, 128, (c) => {
      c.fillStyle = good ? '#16b36a' : '#d8264a';
      c.fillRect(0, 0, 128, 128);
      c.strokeStyle = '#ffffff';
      c.lineWidth = 20;
      c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(24, 88);
      c.lineTo(64, 44);
      c.lineTo(104, 88);
      c.stroke();
    });
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    const pos: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    for (let i = b.i0; i <= b.i1; i++) {
      const s = S[i];
      for (const lat of [b.l0, b.l1]) {
        const p = vec(s.p).addScaledVector(vec(s.r), lat).addScaledVector(vec(s.n), 0.07);
        pos.push(p.x, p.y, p.z);
        uv.push((lat === b.l0) === good ? 0 : 1, ((i - b.i0) / 5) * (good ? 1 : -1));
      }
      const k = (i - b.i0) * 2;
      if (i < b.i1) index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    this.group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide })));
    this.floors.push({ map, speed: Math.abs(b.push) });
  }

  /** A spinning floor, striped like a lollipop, with arrows round the edge. */
  private disc(d: Disc) {
    const s = this.track.samples[d.idx];
    const map = canvasTexture(512, 512, (c) => {
      c.translate(256, 256);
      for (let k = 0; k < 12; k++) {
        c.fillStyle = k % 2 ? '#ffffff' : RAINBOW[(k / 2) % RAINBOW.length];
        c.beginPath();
        // Swept back, so that it looks as if it is turning even in a picture.
        for (let j = 0; j <= 16; j++) c.lineTo(Math.cos((k / 12) * 2 * Math.PI + j * 0.05) * j * 16, Math.sin((k / 12) * 2 * Math.PI + j * 0.05) * j * 16);
        for (let j = 16; j >= 0; j--) c.lineTo(Math.cos(((k + 1) / 12) * 2 * Math.PI + j * 0.05) * j * 16, Math.sin(((k + 1) / 12) * 2 * Math.PI + j * 0.05) * j * 16);
        c.fill();
      }
      c.fillStyle = '#4a2bd6';
      c.beginPath();
      c.arc(0, 0, 46, 0, 7);
      c.fill();
    });
    const o = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CircleGeometry(d.r, 56).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map, emissive: '#302030' }));
    if (d.spin > 0) top.scale.x = -1;
    (top.material as THREE.Material).side = THREE.DoubleSide;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(d.r, 0.16, 8, 64).rotateX(Math.PI / 2), new THREE.MeshPhongMaterial({ color: '#ffe14d' }));
    o.add(top, rim);
    o.position.copy(vec(s.p)).addScaledVector(Y, 0.08);
    this.group.add(o);
    this.spinning.push({ o, spin: d.spin });
  }

  /** The glass in front of a plinko wall, with a frame round it. */
  private glass(i0: number, i1: number, half: number, high: number) {
    const S = this.track.samples;
    const pos: number[] = [];
    const index: number[] = [];
    for (let i = i0; i < i1; i++) {
      const s = S[i];
      for (const lat of [-half, half]) {
        const p = vec(s.p).addScaledVector(vec(s.r), lat).addScaledVector(vec(s.n), high);
        pos.push(p.x, p.y, p.z);
      }
      const k = (i - i0) * 2;
      if (i < i1 - 1) index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    this.group.add(new THREE.Mesh(g, new THREE.MeshPhongMaterial({ color: '#c9f2ff', transparent: true, opacity: 0.13, shininess: 160, side: THREE.DoubleSide, depthWrite: false })));
    const frame = new THREE.MeshPhongMaterial({ color: '#ffe14d', shininess: 90 });
    const line = (pts: THREE.Vector3[]) => this.group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.3, 8), frame));
    for (const lat of [-half, half]) line(S.slice(i0, i1).map((s) => vec(s.p).addScaledVector(vec(s.r), lat).addScaledVector(vec(s.n), high)));
    for (const s of [S[i0], S[i1 - 1]]) line([-1, 0, 1].map((k) => vec(s.p).addScaledVector(vec(s.r), k * half).addScaledVector(vec(s.n), high)));
  }

  /** A gold star over the best slot. */
  private jackpot(s: Sample, lat: number) {
    const shape = new THREE.Shape(Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.sin((i * Math.PI) / 5) * (i % 2 ? 0.8 : 1.8), Math.cos((i * Math.PI) / 5) * (i % 2 ? 0.8 : 1.8))));
    const o = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.4, bevelEnabled: false }), new THREE.MeshPhongMaterial({ color: '#ffe14d', emissive: '#a06a00', shininess: 120 }));
    o.position.copy(vec(s.p)).addScaledVector(vec(s.r), lat).addScaledVector(vec(s.n), 5);
    o.rotation.y = s.heading;
    this.group.add(o);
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
      fuse(home);
      return;
    }
    if (h.kind === 'peg') {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, PEG_HEIGHT, 14), shiny(RAINBOW[Math.abs(Math.round(h.idx / 5 + h.lat)) % RAINBOW.length]));
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.8, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), shiny('#ffffff'));
      pin.position.y = PEG_HEIGHT / 2 - 0.4;
      cap.position.y = PEG_HEIGHT - 0.4;
      cap.scale.y = 0.5;
      o.add(pin, cap);
      o.position.copy(vec(s.p)).addScaledVector(vec(s.r), h.lat);
      o.quaternion.setFromUnitVectors(Y, vec(s.n));
      home.add(o);
      fuse(home);
      return;
    }
    if (h.kind === 'fence') {
      const b = bodyOf(this.track.samples, h, 0);
      const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, vec(b.a).distanceTo(vec(b.b)), 6, 12).rotateX(Math.PI / 2), shiny('#ffe14d'));
      o.add(bar);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.8, vec(b.a).distanceTo(vec(b.b))), shiny('#ffffff'));
      foot.position.y = -0.4;
      o.add(foot);
      o.position.copy(vec(b.a).add(vec(b.b)).multiplyScalar(0.5));
      o.rotation.y = s.heading;
      home.add(o);
      fuse(home);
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
      fuse(home);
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
    } else if (h.kind === 'puncher') {
      // A boxing glove on a spring, out of a box beside the road.
      const side = Math.sign(h.lat);
      const glove = new THREE.Group();
      const fist = new THREE.Mesh(new THREE.SphereGeometry(1.3, 22, 16), shiny('#ff3b5c'));
      fist.scale.set(0.95, 0.9, 1.1);
      const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), shiny('#ff3b5c'));
      thumb.position.set(-0.95, 0.55, 0.1);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.7, 18).rotateX(Math.PI / 2), shiny('#ffffff'));
      cuff.position.z = 1.3;
      glove.add(fist, thumb, cuff);
      const coil = new THREE.CatmullRomCurve3(Array.from({ length: 73 }, (_, k) => new THREE.Vector3(Math.cos((k / 9) * Math.PI * 2) * 0.5, Math.sin((k / 9) * Math.PI * 2) * 0.5, k / 72)));
      const spring = new THREE.Mesh(new THREE.TubeGeometry(coil, 110, 0.13, 6), shiny('#dfe6f2'));
      spring.position.z = 1.2;
      spring.name = 'spring';
      o.add(glove, spring);
      const box = new THREE.Group();
      const crate = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.4, 3.6), shiny('#4a2bd6'));
      const lip = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.25, 8, 24).rotateY(Math.PI / 2), shiny('#ffe14d'));
      lip.position.x = 1.35;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 9, 10), shiny(this.theme.edge));
      leg.position.y = -6;
      box.add(crate, lip, leg);
      box.position.copy(vec(s.p)).addScaledVector(vec(s.r), side * (s.hw + 3.9)).addScaledVector(vec(s.n), 1.4);
      const inward = vec(s.r).multiplyScalar(-side);
      box.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(inward, vec(s.n), inward.clone().cross(vec(s.n))));
      home.add(box);
      // How far it reaches.
      const lane = s.hw * 1.3 - 0.6;
      const mark = new THREE.Mesh(new THREE.PlaneGeometry(lane, 2.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.theme.warn, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
      mark.position.copy(vec(s.p)).addScaledVector(vec(s.r), side * (s.hw - lane / 2)).addScaledVector(vec(s.n), 0.07);
      mark.quaternion.copy(box.quaternion);
      home.add(mark);
    } else if (h.kind === 'windmill') {
      // Straight off a mini golf course: a gate over the road with two long sails.
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.4, MILL_SAIL * 2, 0.3), shiny('#ffffff'));
      o.add(mast);
      for (const k of [-1, 1])
        for (let j = 0; j < 4; j++) {
          const slat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.15, 0.22), shiny(j % 2 ? '#ffffff' : '#ff3b5c'));
          slat.position.y = k * (MILL_SAIL - 0.55 - j * 1.25);
          o.add(slat);
        }
      const hub = new THREE.Mesh(new THREE.SphereGeometry(0.8, 18, 12), shiny('#ffe14d'));
      o.add(hub);
      const frame = new THREE.Group();
      const wide = s.hw + 1.6;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(wide * 2, 0.9, 0.9), shiny('#4a2bd6'));
      beam.position.set(0, MILL_HEIGHT, 1.2);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(3, 2.6, 4).rotateY(Math.PI / 4), shiny('#ff3b5c'));
      roof.position.set(0, MILL_HEIGHT + 1.9, 1.6);
      frame.add(beam, roof);
      for (const x of [-wide, wide]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, MILL_HEIGHT + 9, 10), shiny(this.theme.edge));
        post.position.set(x, MILL_HEIGHT / 2 - 4.5, 1.2);
        frame.add(post);
      }
      frame.position.copy(vec(s.p));
      frame.rotation.y = s.heading;
      home.add(frame);
    } else if (h.kind === 'mole') {
      const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
        const p = new THREE.Mesh(g, m);
        p.position.set(x, y, z);
        o.add(p);
      };
      const fur = shiny('#9a5a2c');
      add(new THREE.CapsuleGeometry(1.1, 1.6, 8, 20), fur, 0, -0.9, 0);
      add(new THREE.SphereGeometry(0.3, 12, 8), shiny('#ff6fa8'), 0, 0.1, -1.15);
      for (const x of [-0.4, 0.4]) add(new THREE.SphereGeometry(0.2, 10, 8), shiny('#1a1030'), x, 0.45, -0.9);
      add(new THREE.BoxGeometry(0.4, 0.35, 0.12), shiny('#ffffff'), 0, -0.3, -1.08);
      add(new THREE.SphereGeometry(0.95, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), shiny('#ffe14d'), 0, 0.62, 0);
      add(new THREE.CylinderGeometry(1.15, 1.15, 0.12, 20), shiny('#ffe14d'), 0, 0.64, 0);
      o.rotation.y = s.heading;
      const hole = new THREE.Group();
      hole.add(new THREE.Mesh(new THREE.CircleGeometry(1.5, 28), new THREE.MeshBasicMaterial({ color: '#1a1030' })));
      hole.add(new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.22, 8, 28), shiny('#ffffff')));
      hole.position.copy(vec(s.p)).addScaledVector(vec(s.r), h.lat).addScaledVector(vec(s.n), 0.08);
      hole.quaternion.setFromUnitVectors(Z, vec(s.n));
      home.add(hole);
    } else if (h.kind === 'log') {
      const wood = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, (LOG_HALF + 0.6) * 2, 16).rotateZ(Math.PI / 2), shiny('#a8642e'));
      o.add(wood);
      for (const x of [-1, 1]) {
        const end = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.1, 16).rotateZ(Math.PI / 2), shiny('#ffdf9e'));
        end.position.x = x * (LOG_HALF + 0.62);
        o.add(end);
      }
      // Stripes that show it rolling.
      for (let k = 0; k < 3; k++) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(LOG_HALF * 2, 0.12, 0.3), shiny('#ffe14d'));
        const a = (k * Math.PI * 2) / 3;
        stripe.position.set(0, Math.cos(a) * 0.84, Math.sin(a) * 0.84);
        stripe.rotation.x = a;
        o.add(stripe);
      }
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
    fuse(home, new Set([o]));
  }
}
