import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CarId, Racer } from '../racers';
import { Ball } from '../sim/race';
import { clamp, wrapAngle } from '../sim/vec';
import { fuse } from './fuse';
import { Side, paintSkin } from './skins';

/**
 * Little cars. They stand in for a ball of radius 1: wheels
 * touch the road at y = -1, the roof is at about y = 0.9 so hats and gadgets sit on it,
 * and the nose points to +z.
 */

const INK = '#2a1450';
const TYRE = '#241a38';
const STEEL = '#dfe6f5';
const GLASS = '#8fe3ff';

const shiny = (color: string, shininess = 70) => new THREE.MeshPhongMaterial({ color, shininess, specular: 0x666666 });

/* ---- Paint ---- */

/** One canvas holds three flat views of a car: from above, from the side and from the ends. */
const PX = 160;
const WIDE = 3.2;
const TALL = 2.2;
const VIEWS: Side[] = ['top', 'side', 'end'];

/** The racer's color and skin. `trim` adds whatever this model always has, in car units. */
function livery({ color, accent, pattern }: Racer, trim?: (c: CanvasRenderingContext2D, view: Side) => void): THREE.Material {
  const cv = document.createElement('canvas');
  cv.width = WIDE * PX;
  cv.height = TALL * PX * VIEWS.length;
  const c = cv.getContext('2d')!;
  c.fillStyle = color;
  c.fillRect(0, 0, cv.width, cv.height);
  VIEWS.forEach((view, i) => {
    c.save();
    c.beginPath();
    c.rect(0, i * TALL * PX, cv.width, TALL * PX);
    c.clip();
    c.translate(cv.width / 2, (i + 0.5) * TALL * PX);
    c.scale(PX, -PX);
    c.fillStyle = accent;
    paintSkin[pattern](c, view);
    trim?.(c, view);
    c.restore();
  });
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.MeshPhongMaterial({ map, shininess: 80, specular: 0x777777 });
}

/** Points each face at the view it is seen from. */
function unwrap(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    c.fromBufferAttribute(p, i + 2).sub(a);
    const n = b.cross(c).normalize();
    const row = Math.abs(n.y) > 0.55 ? 0 : Math.abs(n.x) > Math.abs(n.z) ? 1 : 2;
    for (let k = i; k < i + 3; k++) {
      const across = row === 2 ? p.getX(k) : p.getZ(k);
      const up = row === 0 ? p.getX(k) : p.getY(k);
      uv[k * 2] = across / WIDE + 0.5;
      uv[k * 2 + 1] = 1 - (row + 0.5 - up / TALL) / VIEWS.length;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/* ---- Shapes ---- */

type P = [z: number, y: number];
/** A side profile with rounded corners, pulled out to `width` with soft edges. */
function hull(points: P[], width: number, round = 0.14, soft = 0.09): THREE.BufferGeometry {
  const s = new THREE.Shape();
  points.forEach((p, i) => {
    const step = (q: P): P => {
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const k = Math.min(round, d * 0.45) / d;
      return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
    };
    const from = step(points[(i + points.length - 1) % points.length]);
    s[i ? 'lineTo' : 'moveTo'](...from);
    s.quadraticCurveTo(...p, ...step(points[(i + 1) % points.length]));
  });
  const g = new THREE.ExtrudeGeometry(s, { depth: width - soft * 2, bevelSize: soft, bevelThickness: soft, bevelOffset: -soft, bevelSegments: 4, curveSegments: 6 });
  g.translate(0, 0, soft - width / 2).rotateY(-Math.PI / 2);
  return unwrap(toCreasedNormals(g, 0.6));
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
/** A cylinder lying along z. */
const pipe = (r: number, length: number, r2 = r) => new THREE.CylinderGeometry(r, r2, length, 18).rotateX(Math.PI / 2);
/** A cylinder lying along x. */
const axle = (r: number, length: number) => new THREE.CylinderGeometry(r, r, length, 26).rotateZ(Math.PI / 2);

interface Chassis {
  /** Wheels: how big, how thick, and how far out. */
  r: number;
  width: number;
  x: number;
  z: number;
  /** Front wheels, where they are smaller. */
  front?: { r: number; width: number; x: number };
  /** Yellow hubs rather than the accent. */
  gold?: boolean;
  /** Where the headlights go, if not on a flat nose. */
  eyes?: { x: number; y: number; z: number; size: number };
  /** How far back the tail lights are, and how high. */
  tail?: { z: number; y: number; x?: number };
  /** Bumpers and a number plate. */
  bumpers?: boolean;
  low?: number;
}
/** Adds one shape to the body. */
type Put = (geo: THREE.BufferGeometry, mat: THREE.Material | string, x?: number, y?: number, z?: number) => THREE.Mesh;

const DESIGNS: Record<Exclude<CarId, 'ball'>, (put: Put, r: Racer) => Chassis> = {
  /** A hot rod with a big wing. */
  racer(put, r) {
    const paint = livery(r);
    put(hull([[-1.4, -0.72], [-1.45, 0.05], [-0.95, 0.16], [0.45, 0.12], [1.36, -0.16], [1.45, -0.72]], 1.56), paint);
    put(hull([[-0.95, 0], [-0.62, 0.78], [0.25, 0.78], [0.78, 0]], 1.22, 0.1), shiny(GLASS, 130));
    put(hull([[-0.72, 0.66], [-0.66, 0.9], [0.26, 0.9], [0.36, 0.66]], 1.28, 0.08, 0.06), paint);
    // The wing.
    for (const x of [-0.5, 0.5]) put(box(0.09, 0.5, 0.22), INK, x, 0.3, -1.22);
    put(hull([[-1.55, 0.5], [-1.55, 0.62], [-1.02, 0.56], [-1.02, 0.47]], 1.86, 0.04, 0.04), paint);
    for (const x of [-0.93, 0.93]) put(box(0.07, 0.36, 0.6), r.accent, x, 0.55, -1.28);
    // An engine too big for the bonnet.
    put(box(0.4, 0.2, 0.42), STEEL, 0, 0.16, 0.86);
    for (const x of [-0.3, 0.3]) for (const z of [0.72, 0.88, 1.04]) put(pipe(0.05, 0.3), STEEL, x, 0.1, z).rotation.set(0, Math.PI / 2, x * 2);
    for (const x of [-0.42, -0.2, 0.2, 0.42]) put(pipe(0.085, 0.3), STEEL, x, -0.62, -1.5);
    return { r: 0.42, width: 0.38, x: 0.84, z: 0.86 };
  },

  /** A bakery van with its best seller on the side. */
  van(put, r) {
    const paint = livery(r, (c, view) => {
      c.fillStyle = '#fff3d6';
      if (view === 'side') c.fillRect(-1.6, -1.1, 3.2, 0.72);
      if (view === 'end') c.fillRect(-1.1, -1.1, 2.2, 0.72);
      c.fillStyle = r.accent;
      if (view === 'side') c.fillRect(-1.6, -0.42, 3.2, 0.08);
      if (view === 'end') c.fillRect(-1.1, -0.42, 2.2, 0.08);
    });
    put(hull([[-1.4, -0.72], [-1.42, 0.9], [0.5, 0.9], [0.96, 0.18], [1.38, 0.08], [1.45, -0.72]], 1.62), paint);
    const glass = shiny(GLASS, 130);
    const screen = put(box(1.3, 0.62, 0.06), glass, 0, 0.53, 0.75);
    screen.rotation.x = -Math.atan2(0.46, 0.72);
    for (const side of [-1, 1]) {
      put(hull([[0.12, 0.2], [0.12, 0.72], [0.46, 0.72], [0.76, 0.2]], 0.06, 0.06, 0.02), glass, side * 0.81);
      put(box(0.62, 0.42, 0.06), glass, side * 0.36, 0.5, -1.4);
      put(box(0.05, 0.2, 0.05), STEEL, side * 0.1, 0, -1.44);
      // The biscuit.
      put(axle(0.42, 0.1), '#e8a04c', side * 0.83, 0.28, -0.6);
      put(axle(0.34, 0.12), '#f6bd6c', side * 0.83, 0.28, -0.6);
      for (const [z, y] of [[-0.72, 0.42], [-0.45, 0.38], [-0.6, 0.24], [-0.76, 0.14], [-0.44, 0.12]]) put(new THREE.SphereGeometry(0.06, 10, 8), r.accent, side * 0.88, y, z);
    }
    put(box(0.04, 1.15, 0.05), r.accent, 0, 0.22, -1.42);
    return { r: 0.38, width: 0.34, x: 0.82, z: 0.86, gold: true };
  },

  /** A wind-up bubble car. */
  bubble(put, r) {
    const paint = livery(r);
    put(hull([[-1.3, -0.72], [-1.45, -0.2], [-1.1, 0.24], [0.9, 0.2], [1.4, -0.15], [1.36, -0.72]], 1.56, 0.4, 0.22), paint);
    put(new THREE.SphereGeometry(1, 32, 20).scale(0.72, 0.85, 0.92), shiny(GLASS, 140), 0, 0.04, -0.05);
    // The painted roof, with a strap down each side.
    put(unwrap(new THREE.SphereGeometry(1, 32, 10, 0, Math.PI * 2, 0, 0.72).scale(0.75, 0.88, 0.95)), paint, 0, 0.04, -0.05);
    put(new THREE.TorusGeometry(1, 0.06, 8, 32).scale(0.735, 0.865, 1), r.color, 0, 0.04, -0.05);
    for (const x of [-0.72, 0.72]) for (const z of [-0.84, 0.84]) put(new THREE.SphereGeometry(1, 20, 14).scale(0.3, 0.46, 0.55), r.color, x, -0.42, z);
    const key = new THREE.Group();
    key.name = 'key';
    key.position.set(0, 0.0, -1.4);
    const gold = shiny('#ffd21f', 120);
    key.add(new THREE.Mesh(pipe(0.07, 0.6), gold));
    for (const x of [-0.25, 0.25]) {
      const ear = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.075, 10, 24), gold);
      ear.position.set(x, 0, -0.34);
      key.add(ear);
    }
    put(pipe(0.17, 0.1), gold, 0, 0, -1.36).parent!.add(key);
    return { r: 0.38, width: 0.34, x: 0.84, z: 0.84 };
  },

  /** A monster truck. */
  truck(put, r) {
    const paint = livery(r);
    put(hull([[-1.42, -0.36], [-1.45, 0.16], [0.6, 0.2], [1.38, 0.1], [1.45, -0.36]], 1.42, 0.1), paint);
    put(hull([[-0.55, 0.1], [-0.48, 0.78], [0.3, 0.78], [0.7, 0.1]], 1.22, 0.1), shiny(GLASS, 130));
    put(hull([[-0.6, 0.66], [-0.56, 0.9], [0.32, 0.9], [0.44, 0.66]], 1.28, 0.08, 0.06), paint);
    // The load bed: a dark floor between raised walls.
    put(box(1.12, 0.04, 0.74), INK, 0, 0.17, -1.0);
    for (const x of [-0.64, 0.64]) put(box(0.14, 0.24, 0.86), r.color, x, 0.24, -1.0);
    put(box(1.42, 0.24, 0.12), r.color, 0, 0.24, -1.38);
    for (const x of [-0.5, 0.5]) {
      put(new THREE.CylinderGeometry(0.08, 0.08, 0.85, 14), STEEL, x, 0.58, -0.7);
      put(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 14), INK, x, 1.0, -0.7);
    }
    // Underneath, on show because it rides so high.
    put(box(0.5, 0.2, 2.2), INK, 0, -0.44);
    for (const z of [-0.88, 0.88]) {
      put(axle(0.09, 1.6), STEEL, 0, -0.42, z);
      for (const x of [-0.5, 0.5]) put(new THREE.CylinderGeometry(0.09, 0.09, 0.4, 10), '#ffe14d', x, -0.36, z);
    }
    return { r: 0.58, width: 0.5, x: 0.92, z: 0.88, gold: true, low: 0.12 };
  },

  /** Always hungry. */
  shark(put, r) {
    const paint = livery(r);
    const white = '#fff8f0';
    put(hull([[-1.4, -0.3], [-1.35, 0.1], [-0.5, 0.46], [0.6, 0.42], [1.5, 0.06], [1.3, -0.3]], 1.3, 0.3, 0.24), paint);
    put(hull([[-1.2, -0.7], [-1.25, -0.2], [0.95, -0.2], [0.95, -0.7]], 1.24, 0.2, 0.16), white);
    put(hull([[0.7, -0.72], [0.7, -0.5], [1.32, -0.52], [1.2, -0.72]], 1.1, 0.08, 0.06), white);
    put(box(0.96, 0.2, 0.5), '#b3122a', 0, -0.4, 0.94);
    // Two rows of teeth.
    const tooth = new THREE.ConeGeometry(0.085, 0.2, 4);
    for (let k = 0; k < 6; k++) {
      put(tooth.clone().rotateX(Math.PI), '#ffffff', -0.42 + k * 0.168, -0.34, 1.24);
      if (k < 5) put(tooth.clone(), '#ffffff', -0.336 + k * 0.168, -0.45, 1.2);
    }
    for (const x of [-0.56, 0.56]) for (const z of [1.02, 0.92]) put(tooth.clone().rotateX(Math.PI), '#ffffff', x, -0.34, z);
    put(new THREE.SphereGeometry(1, 28, 16).scale(0.5, 0.5, 0.66), shiny(GLASS, 140), 0, 0.38, 0);
    // Fins, on top, behind and to both sides.
    put(hull([[-1.25, 0.2], [-1.15, 1.05], [-0.95, 1.05], [-0.5, 0.3]], 0.18, 0.14, 0.07), paint);
    put(hull([[-1.75, -0.35], [-1.72, 0.62], [-1.5, 0.62], [-1.2, 0], [-1.3, -0.3]], 0.16, 0.12, 0.06), paint);
    for (const side of [-1, 1]) {
      const fin = put(hull([[-0.4, -0.05], [-0.5, 0.05], [0.3, 0.05], [0.3, -0.05]], 0.7, 0.04, 0.04), paint, side * 0.86, -0.02, 0.05);
      fin.rotation.z = side * -0.35;
      for (const z of [0.42, 0.54, 0.66]) put(box(0.03, 0.26, 0.045), INK, side * 0.655, 0.02, z - 0.06);
    }
    return { r: 0.36, width: 0.32, x: 0.8, z: 0.8, eyes: { x: 0.44, y: 0.18, z: 1.12, size: 0.8 }, tail: { z: -1.32, y: -0.12, x: 0.36 }, bumpers: false };
  },

  /** Straight off the launch pad. */
  rocket(put, r) {
    const paint = livery(r);
    const tube = new THREE.LatheGeometry([[0.34, -1.4], [0.5, -1.15], [0.62, -0.6], [0.66, 0], [0.62, 0.6], [0.5, 1.0]].map(([a, b]) => new THREE.Vector2(a, b)), 36).rotateX(Math.PI / 2);
    put(unwrap(tube), paint, 0, -0.14);
    put(new THREE.LatheGeometry([[0.5, 1.0], [0.38, 1.22], [0.2, 1.42], [0.0, 1.55]].map(([a, b]) => new THREE.Vector2(a, b)), 30).rotateX(Math.PI / 2), '#ffffff', 0, -0.14);
    put(new THREE.TorusGeometry(0.51, 0.05, 10, 32), STEEL, 0, -0.14, 1.0);
    put(new THREE.TorusGeometry(0.625, 0.05, 10, 36), STEEL, 0, -0.14, -0.6);
    put(new THREE.SphereGeometry(1, 28, 16).scale(0.46, 0.56, 0.72), shiny(GLASS, 140), 0, 0.33, 0.02);
    put(new THREE.TorusGeometry(1, 0.08, 8, 32).rotateX(Math.PI / 2).scale(0.47, 1, 0.73), STEEL, 0, 0.36, 0.02);
    // Three fins and a nozzle.
    for (const turn of [0, 2.1, -2.1]) {
      const fin = new THREE.Group();
      const m = put(hull([[-1.62, 0.95], [-1.55, 1.12], [-1.25, 1.05], [-0.65, 0.5], [-1.3, 0.4]], 0.14, 0.1, 0.05), r.accent);
      m.parent!.add(fin);
      fin.add(m);
      fin.position.y = -0.14;
      fin.rotation.z = turn;
    }
    put(pipe(0.34, 0.3, 0.46), INK, 0, -0.14, -1.5);
    for (const x of [-0.67, 0.67]) for (const z of [-0.25, 0.25]) put(axle(0.13, 0.05), STEEL, x * 0.97, -0.1, z);
    return { r: 0.36, width: 0.32, x: 0.78, z: 0.78, eyes: { x: 0.3, y: 0.02, z: 1.16, size: 0.75 }, tail: { z: -1.12, y: 0.12, x: 0.36 }, bumpers: false };
  },

  /** With mustard. */
  hotdog(put, r) {
    const paint = livery(r);
    const bun = shiny('#e9a552', 40);
    const roll = (radius: number, length: number) => new THREE.CapsuleGeometry(radius, length, 10, 24).rotateX(Math.PI / 2);
    // A paper tray in the racer's colors.
    put(hull([[-1.25, -0.74], [-1.38, -0.12], [1.22, -0.12], [1.1, -0.74]], 1.6, 0.1), paint);
    for (const x of [-0.5, 0.5]) put(roll(0.36, 1.85), bun, x, -0.02, -0.08);
    put(roll(0.4, 2.2), shiny('#d8432b', 110), 0, 0.14, 0);
    class Squirt extends THREE.Curve<THREE.Vector3> {
      constructor(private from: number, private to: number) { super(); }
      getPoint(k: number, out = new THREE.Vector3()) {
        const x = Math.sin(k * Math.PI * 5) * 0.2;
        return out.set(x, 0.14 + Math.sqrt(0.42 ** 2 - x * x), this.from + (this.to - this.from) * k);
      }
    }
    put(new THREE.TubeGeometry(new Squirt(0.62, 1.1), 40, 0.055, 8), '#ffd21f');
    put(new THREE.TubeGeometry(new Squirt(-0.62, -1.15), 40, 0.055, 8), '#ffd21f');
    put(new THREE.SphereGeometry(1, 28, 16).scale(0.46, 0.5, 0.6), shiny(GLASS, 140), 0, 0.4, 0);
    return { r: 0.38, width: 0.34, x: 0.84, z: 0.84, eyes: { x: 0.21, y: 0.28, z: 1.36, size: 0.72 }, tail: { z: -1.35, y: -0.34 } };
  },

  /** Someone forgot to get out. */
  tub(put, r) {
    const paint = livery(r);
    const white = shiny('#ffffff', 120);
    const foam = new THREE.MeshPhongMaterial({ color: '#ffffff', shininess: 20, emissive: '#9fb8ff', emissiveIntensity: 0.18 });
    put(hull([[-1.05, -0.76], [-1.42, 0.18], [1.4, 0.18], [1.12, -0.76]], 1.56, 0.24, 0.2), paint);
    put(hull([[-1.52, 0.1], [-1.52, 0.27], [1.5, 0.27], [1.5, 0.1]], 1.78, 0.08, 0.08), white);
    put(box(1.36, 0.04, 2.62), '#5fd0ff', 0, 0.26, 0);
    // Foam, heaped up as high as a roof.
    for (const [x, y, z, s] of [[0, 0.42, 0, 0.48], [-0.34, 0.36, 0.26, 0.32], [0.36, 0.36, 0.18, 0.32], [0.26, 0.38, -0.36, 0.34], [-0.32, 0.36, -0.34, 0.33], [0.02, 0.3, 0.62, 0.26], [-0.5, 0.28, -0.72, 0.2], [0.5, 0.28, 0.66, 0.18], [0.12, 0.3, -0.8, 0.22], [-0.52, 0.28, 0.72, 0.16]])
      put(new THREE.SphereGeometry(s, 16, 12), foam, x, y, z);
    // Taps at the back, and a duck at the front.
    const tap = new THREE.CatmullRomCurve3([[0, 0.2, -1.42], [0, 0.72, -1.4], [0, 0.82, -1.2], [0, 0.66, -1.05]].map((p) => new THREE.Vector3(...p)));
    put(new THREE.TubeGeometry(tap, 24, 0.07, 10), STEEL);
    for (const [x, c] of [[-0.34, '#ff3b2f'], [0.34, '#2450f0']] as const) {
      put(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 10), STEEL, x, 0.38, -1.38);
      put(new THREE.SphereGeometry(0.12, 14, 10), c, x, 0.54, -1.38);
    }
    put(new THREE.SphereGeometry(0.2, 16, 12).scale(1, 0.75, 1.2), '#ffd21f', 0.18, 0.38, 1.08);
    put(new THREE.SphereGeometry(0.14, 16, 12), '#ffd21f', 0.18, 0.58, 1.16);
    put(new THREE.ConeGeometry(0.06, 0.14, 10).rotateX(Math.PI / 2), '#ff8a1f', 0.18, 0.56, 1.33);
    return { r: 0.36, width: 0.3, x: 0.72, z: 0.78, gold: true, eyes: { x: 0.44, y: -0.2, z: 1.27, size: 0.95 }, tail: { z: -1.24, y: -0.3 }, bumpers: false };
  },

  /** Huge at the back, tiny at the front. */
  tractor(put, r) {
    const paint = livery(r);
    put(hull([[-0.1, -0.56], [-0.1, 0.2], [1.3, 0.14], [1.4, -0.56]], 0.92, 0.12), paint);
    put(hull([[-1.2, -0.52], [-1.2, 0.02], [0.1, 0.02], [0.1, -0.52]], 1.06, 0.1), paint);
    put(hull([[-0.74, 0], [-0.7, 0.8], [0.22, 0.8], [0.34, 0]], 1.0, 0.08, 0.06), shiny(GLASS, 130));
    put(hull([[-0.88, 0.76], [-0.84, 0.9], [0.36, 0.9], [0.42, 0.76]], 1.28, 0.06, 0.05), paint);
    for (const x of [-0.5, 0.5]) for (const z of [-0.72, 0.26]) put(box(0.07, 0.8, 0.07), INK, x, 0.4, z);
    // Mudguards over the big wheels.
    for (const x of [-0.84, 0.84]) put(new THREE.CylinderGeometry(0.8, 0.8, 0.5, 26, 1, false, -0.4, 2.3).rotateZ(Math.PI / 2).rotateX(-0.15), new THREE.MeshPhongMaterial({ color: r.color, shininess: 80, side: THREE.DoubleSide }), x, -0.34, -0.72);
    put(new THREE.CylinderGeometry(0.07, 0.07, 0.62, 12), STEEL, 0.3, 0.42, 0.78);
    put(new THREE.CylinderGeometry(0.1, 0.08, 0.14, 12), INK, 0.3, 0.76, 0.78);
    for (const x of [-0.47, 0.47]) for (const y of [-0.12, -0.24, -0.36]) put(box(0.03, 0.05, 0.6), INK, x, y, 0.62);
    put(box(0.3, 0.12, 0.4), STEEL, 0, -0.42, -1.3);
    return { r: 0.68, width: 0.44, x: 0.86, z: 0.76, front: { r: 0.36, width: 0.28, x: 0.68 }, gold: true, eyes: { x: 0.27, y: -0.12, z: 1.36, size: 0.85 }, tail: { z: -1.2, y: -0.12, x: 0.36 }, bumpers: false };
  },

  /** All frame and no doors. */
  buggy(put, r) {
    const paint = livery(r);
    const bar = shiny(r.accent, 90);
    const rod = (...points: [number, number, number][]) => {
      const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.15);
      put(new THREE.TubeGeometry(curve, 26, 0.062, 10), bar);
    };
    put(hull([[-1.3, -0.62], [-1.36, -0.08], [-0.5, -0.1], [0.35, 0.02], [1.38, -0.2], [1.42, -0.62]], 1.16, 0.14), paint);
    for (const side of [-1, 1]) {
      rod([side * 0.56, -0.1, -1.2], [side * 0.54, 0.76, -0.55], [side * 0.54, 0.8, 0.3], [side * 0.56, 0, 0.88]);
      rod([side * 0.56, -0.1, -0.5], [side * 0.54, 0.76, -0.55]);
      // Seats and headrests.
      put(box(0.4, 0.62, 0.16), INK, side * 0.27, 0.16, -0.42).rotation.x = -0.15;
      put(box(0.4, 0.14, 0.42), INK, side * 0.27, -0.06, -0.16);
    }
    for (const z of [-0.55, 0.3]) rod([-0.54, 0.79, z], [0.54, 0.79, z]);
    put(hull([[-0.6, 0.78], [-0.6, 0.9], [0.36, 0.9], [0.36, 0.78]], 1.14, 0.05, 0.05), paint);
    put(new THREE.TorusGeometry(0.17, 0.035, 8, 22).rotateX(-1), INK, 0.27, 0.22, 0.24);
    // A spare wheel, and a flag on a whippy pole.
    put(new THREE.TorusGeometry(0.27, 0.13, 12, 26), TYRE, 0, 0.12, -1.22).rotation.x = 0.35;
    put(new THREE.CylinderGeometry(0.02, 0.03, 1.5, 6), STEEL, -0.5, 0.65, -1.22);
    put(new THREE.ConeGeometry(0.2, 0.5, 3).rotateZ(Math.PI / 2).scale(1, 1, 0.1).rotateY(Math.PI / 2), r.color, -0.5, 1.28, -1.45);
    return { r: 0.5, width: 0.44, x: 0.9, z: 0.88 };
  },
};

/** Headlights that look where they are going, a grin, and tail lights for whoever is behind. */
function face(put: Put, { low = 0, eyes = { x: 0.46, y: low - 0.2, z: 1.4, size: 1 }, tail = { z: -1.43, y: low - 0.2 }, bumpers = true }: Chassis) {
  const { x, y, z, size } = eyes;
  for (const side of [-1, 1]) {
    put(new THREE.SphereGeometry(0.25 * size, 20, 14).scale(1, 1, 0.55), '#ffffff', side * x, y, z);
    put(new THREE.SphereGeometry(0.12 * size, 14, 10).scale(1, 1, 0.5), INK, side * x * 0.92, y + 0.01, z + 0.11 * size);
    put(box(0.3, 0.17, 0.08), new THREE.MeshPhongMaterial({ color: '#ff3b2f', emissive: '#ff1a1a', emissiveIntensity: 0.6 }), side * (tail.x ?? 0.53), tail.y, tail.z);
  }
  if (eyes.y < 0 || bumpers) put(new THREE.TorusGeometry(0.2 * size, 0.045, 8, 18, Math.PI).rotateZ(Math.PI), INK, 0, y - (size < 1 ? 0.2 : 0.04), z + 0.06);
  if (!bumpers) return;
  for (const end of [-1.46, 1.46]) put(box(1.36, 0.13, 0.14), STEEL, 0, low - 0.6, end);
  put(box(0.44, 0.2, 0.04), '#ffffff', 0, low - 0.38, -1.47);
}

function wheel(r: number, width: number, hub: string): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(axle(r, width), new THREE.MeshPhongMaterial({ color: TYRE, shininess: 12 })));
  // Knobbles, so that you can see it turn.
  const lump = box(width * 0.96, r * 0.16, r * 0.26);
  const rubber = new THREE.MeshPhongMaterial({ color: '#4a3d66', shininess: 12 });
  for (let k = 0; k < 9; k++) {
    const a = (k * Math.PI * 2) / 9;
    const m = new THREE.Mesh(lump, rubber);
    m.position.set(0, Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
    m.rotation.x = a;
    g.add(m);
  }
  g.add(new THREE.Mesh(axle(r * 0.62, width + 0.04), shiny(hub)));
  const bolt = new THREE.MeshPhongMaterial({ color: INK, shininess: 12 });
  g.add(new THREE.Mesh(box(width + 0.07, r * 0.22, r * 0.95), bolt), new THREE.Mesh(box(width + 0.07, r * 0.95, r * 0.22), bolt));
  fuse(g);
  return g;
}

export class Car {
  /** Belongs in the racer's group. Turns with its heading. */
  group = new THREE.Group();
  /** How far the body leans on its springs, for whatever rides on the roof. */
  sway = new THREE.Euler(0, 0, 0, 'YXZ');
  /** How far the body has sunk. */
  dip = 0;
  private body = new THREE.Group();
  private corners: { steer: THREE.Group; roll: THREE.Group; front: boolean; r: number }[] = [];
  private key: THREE.Object3D | undefined;
  private dipV = 0;
  private speed = 0;
  private climb = 0;
  private heading: number | null = null;

  constructor(r: Racer & { car: Exclude<CarId, 'ball'> }, private calm: boolean) {
    const put: Put = (geo, mat, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, typeof mat === 'string' ? shiny(mat) : mat);
      m.position.set(x, y, z);
      this.body.add(m);
      return m;
    };
    const made = DESIGNS[r.car](put, r);
    face(put, made);
    this.key = this.body.getObjectByName('key');
    fuse(this.body);
    this.group.add(this.body);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const { r: size, width, x } = (sz > 0 && made.front) || made;
        const steer = new THREE.Group();
        steer.position.set(sx * x, size - 1, sz * made.z);
        const roll = wheel(size, width, made.gold ? '#ffe14d' : r.accent);
        steer.add(roll);
        this.group.add(steer);
        this.corners.push({ steer, roll, front: sz > 0, r: size });
      }
  }

  /** Turns the wheels and works the springs. `yaw` is the heading on screen. */
  update(dt: number, b: Ball, yaw: number) {
    this.group.rotation.y = yaw;
    if (dt <= 0) return;
    const riding = b.ride >= 0;
    // On a ride the car always points along its path.
    const speed = riding ? Math.hypot(b.v.x, b.v.y, b.v.z) : (b.v.x * Math.sin(yaw) + b.v.z * Math.cos(yaw));
    const turn = this.heading === null || riding ? 0 : clamp(wrapAngle(yaw - this.heading) / dt, -4, 4);
    this.heading = yaw;
    const pull = clamp((speed - this.speed) / dt, -60, 60);
    this.speed = speed;
    const ease = Math.min(1, dt * 9);
    const loose = this.calm ? 0.4 : 1;
    // Leans out of bends, squats when it speeds up and dives when it brakes.
    this.sway.z += (clamp(turn * speed * 0.0024, -0.16, 0.16) * loose - this.sway.z) * ease;
    this.sway.x += (clamp(-pull * 0.004, -0.13, 0.13) * loose - this.sway.x) * ease;
    // A landing squashes the springs.
    const knock = b.v.y - this.climb;
    this.climb = b.v.y;
    if (!riding && b.grounded && knock > 4) this.dipV -= Math.min(knock, 22) * 0.14 * loose;
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const step = Math.min(left, 1 / 120);
      this.dipV += (-this.dip * 260 - this.dipV * 15) * step;
      this.dip = clamp(this.dip + this.dipV * step, -0.2, 0.2);
    }
    this.body.rotation.copy(this.sway);
    this.body.position.y = this.dip;
    const hang = b.grounded || riding ? 0 : -0.1;
    for (const c of this.corners) {
      c.roll.rotation.x += (speed * dt) / (c.r * b.stats.radius);
      if (c.front) c.steer.rotation.y += (clamp(turn * 0.22, -0.45, 0.45) - c.steer.rotation.y) * Math.min(1, dt * 14);
      c.steer.position.y += (c.r - 1 + hang - c.steer.position.y) * ease;
    }
    if (this.key) this.key.rotation.z -= dt * (1.5 + Math.abs(speed) * 0.12) * loose;
  }
}
