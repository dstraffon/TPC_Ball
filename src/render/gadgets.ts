import * as THREE from 'three';
import { Ball } from '../sim/race';
import { ActiveId } from '../sim/upgrades';
import { discard } from './discard';

/**
 * The contraptions that pop out of a ball when it fires an ability. They are only
 * for show: everything here follows a `use` event and the ball's own timers.
 * Built around a ball of radius 1 that faces +z.
 */

const INK = '#2a1450';
const STEEL = '#dfe6f5';
const RED = '#ff3b2f';
const YELLOW = '#ffe14d';
const PINK = '#ff4fd0';
const ICE = '#7fdcff';

const POP_IN = 0.16;
const POP_OUT = 0.18;

/** Where a gadget sits. Two on the same spot would overlap, so the newer one takes over. */
type Spot = 'top' | 'shoulder' | 'back' | 'sides' | 'below' | 'around' | 'wings';

interface Gadget {
  spot: Spot;
  group: THREE.Group;
  /** Shortest time on show, in seconds. */
  hold: number;
  /** Stays out for as long as this is true. */
  busy?: (b: Ball) => boolean;
  /** How far the hat is pushed up. */
  lift: number;
  /** `aim` points from the ball at the target, in ball radii, or null without one. */
  update: (t: number, dt: number, aim: THREE.Vector3 | null, b: Ball) => void;
  /** Missiles leave from here. */
  muzzle?: THREE.Object3D;
}
interface Live extends Gadget {
  t: number;
  /** Time since it began to fold away, or -1. */
  gone: number;
  target: number;
}

const solid = (color: string, shininess = 60) => new THREE.MeshPhongMaterial({ color, shininess });
const glow = (color: string, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });

function put(to: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  to.add(m);
  return m;
}
/** A tube along z. */
const tube = (front: number, back: number, length: number, open = false) =>
  new THREE.CylinderGeometry(front, back, length, 20, 1, open).rotateX(Math.PI / 2);

/** Overshoots a little before settling at 1. */
const spring = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
const ramp = (t: number, from: number, to: number) => THREE.MathUtils.smoothstep(t, from, to);

/** The hatch and stalk under everything that comes out of the top. Returns the part that turns to aim. */
function turret(group: THREE.Group, height: number): THREE.Group {
  put(group, new THREE.TorusGeometry(0.46, 0.09, 8, 24).rotateX(Math.PI / 2), solid(INK), 0, 0.9);
  put(group, new THREE.CylinderGeometry(0.13, 0.17, height - 0.85, 12), solid(STEEL, 100), 0, (height + 0.85) / 2);
  const head = new THREE.Group();
  head.position.y = height;
  head.rotation.order = 'YXZ';
  group.add(head);
  return head;
}

const at = new THREE.Vector3();
/** Turns `head` to face the target and returns how far off it is. */
function face(head: THREE.Object3D, aim: THREE.Vector3 | null): number {
  if (!aim) return 0;
  at.copy(aim).sub(head.position);
  const d = at.length();
  head.rotation.set(-Math.asin(THREE.MathUtils.clamp(at.y / (d || 1), -1, 1)), Math.atan2(at.x, at.z), 0);
  return d;
}

const build: Record<ActiveId, (color: string, calm: boolean) => Gadget> = {
  /** A pair of strap-on rockets that burn for as long as the boost lasts. */
  boost(_color, calm) {
    const group = new THREE.Group();
    const flames: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const r = new THREE.Group();
      r.position.set(side * 1.22, 0.12, -0.25);
      group.add(r);
      put(r, new THREE.BoxGeometry(0.5, 0.16, 0.5), solid(INK), -side * 0.3);
      put(r, tube(0.32, 0.32, 1.1), solid('#ffffff'));
      put(r, tube(0.335, 0.335, 0.24), solid(RED), 0, 0, 0.2);
      put(r, new THREE.ConeGeometry(0.32, 0.6, 20).rotateX(Math.PI / 2), solid(RED), 0, 0, 0.85);
      put(r, tube(0.2, 0.36, 0.34), solid(INK), 0, 0, -0.7);
      for (const a of [0, 1, 2]) {
        const fin = put(r, new THREE.BoxGeometry(0.07, 0.42, 0.5), solid(YELLOW));
        const turn = a * ((Math.PI * 2) / 3);
        fin.position.set(Math.sin(turn) * 0.44, Math.cos(turn) * 0.44, -0.42);
        fin.rotation.z = -turn;
      }
      const flame = new THREE.Group();
      flame.position.z = -0.85;
      // Pivoted at the nozzle, so that stretching it only moves the tip.
      const cone = (radius: number, length: number) => new THREE.ConeGeometry(radius, length, 14).rotateX(-Math.PI / 2).translate(0, 0, -length / 2);
      put(flame, cone(0.34, 1.9), glow('#ff7a1a', 0.85)).renderOrder = 1;
      put(flame, cone(0.22, 1.25), glow('#ffd21f', 0.95)).renderOrder = 2;
      put(flame, cone(0.12, 0.7), glow('#ffffff')).renderOrder = 3;
      r.add(flame);
      flames.push(flame);
    }
    return {
      spot: 'sides', group, hold: 0.6, lift: 0, busy: (b) => b.boostT > 0,
      update: (t) => flames.forEach((f, i) => {
        const flicker = calm ? 0 : 0.18 * Math.sin(t * 61 + i * 2) + 0.1 * Math.sin(t * 97 + i);
        // A big kick at ignition, then a steady burn.
        f.scale.set(1, 1, ramp(t, 0.06, 0.16) * (1 + 0.9 * Math.exp(-t * 5) + flicker));
      }),
    };
  },

  /** A coil that slams down under the ball and wobbles as it leaves the ground. */
  superjump(color) {
    const group = new THREE.Group();
    const coil = new THREE.Group();
    coil.position.y = -0.8;
    group.add(coil);
    class Helix extends THREE.Curve<THREE.Vector3> {
      getPoint(k: number, out = new THREE.Vector3()) {
        const a = k * Math.PI * 2 * 5;
        return out.set(Math.cos(a) * 0.55, -k, Math.sin(a) * 0.55);
      }
    }
    put(coil, new THREE.TubeGeometry(new Helix(), 110, 0.09, 8), solid('#5ee0b0', 110));
    const foot = put(group, new THREE.CylinderGeometry(0.78, 0.86, 0.2, 24), solid(color));
    const sole = put(group, new THREE.CylinderGeometry(0.88, 0.88, 0.08, 24), solid(INK));
    return {
      spot: 'below', group, hold: 0.75, lift: 0,
      update: (t) => {
        const length = 0.35 + 2.2 * ramp(t, 0, 0.12) * Math.exp(-t * 1.6) * (1 + 0.35 * Math.sin(t * 32) * Math.exp(-t * 3));
        coil.scale.y = length;
        foot.position.y = -0.8 - length;
        sole.position.y = foot.position.y - 0.13;
      },
    };
  },

  /** A bazooka that kicks back as the missile slides out of it. */
  missile(color) {
    const group = new THREE.Group();
    const head = turret(group, 1.55);
    const gun = new THREE.Group();
    head.add(gun);
    put(gun, tube(0.46, 0.46, 2.1), solid(color));
    for (const z of [-0.95, 0.95]) put(gun, new THREE.TorusGeometry(0.47, 0.1, 10, 24), solid(YELLOW), 0, 0, z);
    for (const z of [-1.06, 1.06]) {
      const hole = put(gun, new THREE.CircleGeometry(0.42, 24), solid(INK), 0, 0, z);
      if (z < 0) hole.rotation.y = Math.PI;
    }
    put(gun, tube(0.475, 0.475, 0.18), solid('#ffffff'), 0, 0, 0.45);
    put(gun, new THREE.BoxGeometry(0.12, 0.3, 0.3), solid(INK), 0, 0.55, 0.3);
    const blast = put(gun, new THREE.ConeGeometry(0.42, 1.5, 14).rotateX(-Math.PI / 2).translate(0, 0, -0.75), glow('#ff9a1f', 0.9), 0, 0, -1.05);
    const muzzle = new THREE.Object3D();
    muzzle.position.z = 0.9;
    gun.add(muzzle);
    return {
      spot: 'top', group, hold: 0.95, lift: 1.12, muzzle,
      update: (t, _dt, aim) => {
        // Missiles follow the road, so the launcher only has to pick front or back.
        head.rotation.y = aim && aim.z < 0 ? Math.PI : 0;
        gun.rotation.x = -0.12;
        gun.position.z = -0.75 * ramp(t, 0.1, 0.17) * Math.exp(-Math.max(0, t - 0.17) * 6);
        const fire = ramp(t, 0.08, 0.14) * (1 - ramp(t, 0.2, 0.42));
        blast.visible = fire > 0.01;
        blast.scale.setScalar(Math.max(0.01, fire));
      },
    };
  },

  /** A horseshoe magnet, crackling between its tips while it pulls. */
  pull(_color, calm) {
    const group = new THREE.Group();
    const head = turret(group, 1.2);
    const magnet = new THREE.Group();
    magnet.position.y = 0.78;
    head.add(magnet);
    put(magnet, new THREE.TorusGeometry(0.62, 0.23, 12, 24, Math.PI).rotateZ(Math.PI), solid(RED, 100));
    for (const x of [-0.62, 0.62]) {
      put(magnet, new THREE.CylinderGeometry(0.23, 0.23, 0.45, 16), solid(RED, 100), x, 0.22);
      put(magnet, new THREE.CylinderGeometry(0.235, 0.235, 0.36, 16), solid(STEEL, 120), x, 0.6);
    }
    const sparks = [0, 1, 2].map((k) => put(magnet, new THREE.OctahedronGeometry(0.13), glow(k % 2 ? '#ffffff' : '#b98bff'), 0, 0.75));
    return {
      spot: 'top', group, hold: 0.6, lift: 1.25, busy: (b) => b.pullT > 0,
      update: (t) => {
        // Swings rather than spins, so that its shape always shows.
        magnet.rotation.y = calm ? 0 : Math.sin(t * 9) * 0.6;
        sparks.forEach((s, k) => {
          const a = t * 9 + k * 2.1;
          s.position.set(Math.sin(a) * 0.6, 0.8 + Math.sin(a * 2.3) * 0.16, 0);
          s.scale.setScalar(0.7 + 0.5 * Math.abs(Math.sin(a * 3)));
        });
      },
    };
  },

  /** Loudspeakers in every direction, thumping once hard and then dying down. */
  pulse() {
    const group = new THREE.Group();
    const drums: THREE.Object3D[] = [];
    const boxes: THREE.Object3D[] = [];
    for (let k = 0; k < 4; k++) {
      const s = new THREE.Group();
      s.rotation.y = k * (Math.PI / 2);
      group.add(s);
      const box = new THREE.Group();
      s.add(box);
      boxes.push(box);
      put(box, new THREE.BoxGeometry(1, 1.15, 0.5), solid('#7b2ff2'));
      put(box, new THREE.TorusGeometry(0.38, 0.07, 8, 24), solid(YELLOW), 0, -0.1, 0.26);
      put(box, new THREE.CircleGeometry(0.1, 16), solid(STEEL), 0, 0.42, 0.26);
      const drum = new THREE.Group();
      drum.position.set(0, -0.1, 0.27);
      put(drum, new THREE.ConeGeometry(0.35, 0.16, 24).rotateX(Math.PI / 2), solid(PINK));
      put(drum, new THREE.SphereGeometry(0.15, 14, 10), solid('#ffffff'), 0, 0, 0.06);
      box.add(drum);
      drums.push(drum);
    }
    return {
      spot: 'around', group, hold: 0.8, lift: 0,
      update: (t) => {
        const thump = Math.max(0, Math.sin(t * 24)) * Math.exp(-t * 3.2);
        for (const d of drums) d.scale.set(1 + 0.15 * thump, 1 + 0.15 * thump, 1 + 3.2 * thump);
        for (const b of boxes) b.position.z = 1.12 + 0.18 * thump;
      },
    };
  },

  /** A hypnotist's disc sending rings at whoever it caught. */
  reverse(_color, calm) {
    const group = new THREE.Group();
    const head = turret(group, 1.95);
    const disc = new THREE.Group();
    head.add(disc);
    put(disc, tube(0.86, 0.86, 0.12), solid(YELLOW));
    put(disc, new THREE.TorusGeometry(0.86, 0.09, 10, 32), solid(INK));
    // Two spiral arms on each face, since the player sees it from behind.
    for (const z of [0.075, -0.075])
      for (const arm of [0, Math.PI]) {
        const s = new THREE.Shape();
        const edge = (k: number, a0: number) => {
          const a = arm + a0 + k * Math.PI * 3;
          return [Math.cos(a) * k * 0.82, Math.sin(a) * k * 0.82] as const;
        };
        s.moveTo(0, 0);
        for (let k = 1; k <= 40; k++) s.lineTo(...edge(k / 40, 0));
        for (let k = 40; k >= 1; k--) s.lineTo(...edge(k / 40, Math.PI / 2));
        const m = put(disc, new THREE.ShapeGeometry(s), solid(PINK), 0, 0, z);
        // Turned around rather than mirrored, so that it still faces outwards.
        if (z < 0) m.rotation.y = Math.PI;
      }
    const rings = Array.from({ length: 7 }, (_, k) => put(head, new THREE.TorusGeometry(0.5, 0.07, 6, 24), glow(k % 2 ? YELLOW : PINK, 0.85)));
    return {
      spot: 'top', group, hold: 1.1, lift: 2.0,
      update: (t, _dt, aim) => {
        const d = face(head, aim);
        disc.rotation.z = t * (calm ? 2 : 11);
        const on = d > 0 && t > 0.1 && t < 0.95;
        rings.forEach((r, k) => {
          const along = (k / rings.length + t * 1.8) % 1;
          r.visible = on;
          r.position.z = 0.3 + along * Math.max(0, d - 0.3);
          r.scale.setScalar(0.5 + 1.6 * along);
        });
      },
    };
  },

  /** A wand that blows the bubble. The bubble itself belongs to the ball. */
  shield() {
    const group = new THREE.Group();
    const head = turret(group, 1.05);
    const wand = new THREE.Group();
    head.add(wand);
    put(wand, new THREE.CylinderGeometry(0.08, 0.08, 0.7, 10), solid(PINK), 0, 0.35);
    put(wand, new THREE.TorusGeometry(0.48, 0.1, 10, 28), solid(PINK), 0, 1.15);
    const film = put(wand, new THREE.SphereGeometry(0.44, 18, 12), glow('#8fe6ff', 0.55), 0, 1.15);
    return {
      spot: 'top', group, hold: 0.75, lift: 1.7,
      update: (t) => {
        wand.rotation.z = Math.sin(t * 13) * 0.45;
        const blow = ramp(t, 0.08, 0.4);
        film.scale.set(1, 1, 0.1 + 1.1 * blow);
        film.position.z = 0.4 * blow;
      },
    };
  },

  /** A ray gun with a beam all the way to whoever it froze. */
  freeze() {
    const group = new THREE.Group();
    // Held out to one side: from straight behind, the ball and hat would hide the beam.
    const arm = put(group, new THREE.CylinderGeometry(0.12, 0.16, 1, 12), solid(STEEL, 100), 1.05, 0.85);
    arm.rotation.z = -0.75;
    const head = new THREE.Group();
    head.position.set(1.45, 1.35, 0);
    head.rotation.order = 'YXZ';
    group.add(head);
    const gun = new THREE.Group();
    head.add(gun);
    put(gun, new THREE.SphereGeometry(0.46, 20, 14).scale(1, 1, 1.25), solid('#4aa8ff', 110), 0, 0, -0.45);
    put(gun, new THREE.BoxGeometry(0.1, 0.5, 0.6), solid('#ffffff'), 0, 0.42, -0.6);
    put(gun, tube(0.13, 0.2, 1.1), solid('#ffffff'), 0, 0, 0.45);
    [0.62, 0.5, 0.38].forEach((r, k) => put(gun, new THREE.TorusGeometry(r, 0.06, 8, 22), solid(ICE, 120), 0, 0, 0.25 + k * 0.27));
    put(gun, new THREE.SphereGeometry(0.2, 16, 12), solid(RED, 120), 0, 0, 1.05);
    const beam = new THREE.Group();
    beam.position.z = 1.1;
    head.add(beam);
    const ray = (r: number) => tube(r, r, 1).translate(0, 0, 0.5);
    const outer = put(beam, ray(0.24), glow(ICE, 0.45));
    const core = put(beam, ray(0.1), glow('#ffffff'));
    core.renderOrder = 1;
    const shards = Array.from({ length: 8 }, () => put(beam, new THREE.OctahedronGeometry(0.2), glow('#d8f7ff', 0.95)));
    return {
      spot: 'shoulder', group, hold: 0.95, lift: 0,
      update: (t, _dt, aim) => {
        const d = face(head, aim);
        const power = ramp(t, 0.08, 0.13) * (1 - ramp(t, 0.5, 0.7));
        const length = Math.max(0.01, d - 1.1);
        beam.visible = d > 0 && power > 0.01;
        outer.scale.set(power, power, length);
        core.scale.set(power, power, length);
        shards.forEach((s, k) => {
          const a = k * 2.4 + t * 14;
          s.position.set(Math.cos(a) * 0.34, Math.sin(a) * 0.34, ((k / shards.length + t * 2.2) % 1) * length);
          s.rotation.set(a, a, 0);
          s.scale.setScalar(Math.max(0.01, power));
        });
        gun.position.z = -0.25 * power;
      },
    };
  },

  /** A bucket that tips out over the back. */
  goo(color) {
    const group = new THREE.Group();
    const arm = put(group, new THREE.CylinderGeometry(0.1, 0.13, 0.9, 10), solid(STEEL, 100), 0, 0.85, -0.85);
    arm.rotation.x = -0.7;
    const bucket = new THREE.Group();
    bucket.position.set(0, 1.25, -1.2);
    group.add(bucket);
    put(bucket, new THREE.CylinderGeometry(0.58, 0.42, 0.85, 22), solid(STEEL, 110));
    put(bucket, new THREE.CylinderGeometry(0.545, 0.51, 0.24, 22), solid(YELLOW), 0, 0.02).scale.set(1.02, 1, 1.02);
    put(bucket, new THREE.TorusGeometry(0.58, 0.06, 8, 24).rotateX(Math.PI / 2), solid(INK), 0, 0.42);
    put(bucket, new THREE.SphereGeometry(0.53, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1), solid(color, 130), 0, 0.42);
    const pour = put(group, new THREE.CylinderGeometry(0.3, 0.42, 1, 14).translate(0, -0.5, 0), solid(color, 130), 0, 1.05, -1.75);
    return {
      spot: 'back', group, hold: 0.95, lift: 0,
      update: (t) => {
        bucket.rotation.x = -1.95 * ramp(t, 0.04, 0.16);
        const flow = ramp(t, 0.1, 0.18);
        const end = 1 - ramp(t, 0.45, 0.8);
        pour.visible = flow > 0.01 && end > 0.01;
        pour.scale.set(Math.max(0.01, end), Math.max(0.01, flow * 1.95), Math.max(0.01, end));
      },
    };
  },

  /** A pair of feathered wings that beat on the way up and lie still in a glide. */
  wings(_color, calm) {
    const group = new THREE.Group();
    // Feathers hang from the arm of the wing, longest at the tip.
    const shape = (grow: number) => {
      const s = new THREE.Shape();
      s.moveTo(-grow, -0.35 - grow);
      s.quadraticCurveTo(0.5, 1.15 + grow, 1.9, 1.05 + grow);
      s.quadraticCurveTo(2.75 + grow, 0.95 + grow, 2.6 + grow, 0.2 - grow);
      for (const [x, y] of [[2.05, -0.3], [1.45, -0.62], [0.85, -0.75], [0.3, -0.7]]) {
        s.quadraticCurveTo(x + 0.42, y - 0.12 - grow, x, y + 0.2 - grow);
      }
      s.quadraticCurveTo(0, -0.6 - grow, -grow, -0.35 - grow);
      return s;
    };
    const slab = (grow: number, depth: number) => new THREE.ExtrudeGeometry(shape(grow), { depth, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -depth / 2);
    const pivots = [-1, 1].map((side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.7, 0.75, -0.35);
      group.add(pivot);
      const wing = new THREE.Group();
      // Turned round, not mirrored, so that its faces still point outwards.
      if (side < 0) wing.rotation.y = Math.PI;
      pivot.add(wing);
      put(wing, slab(0.09, 0.08), solid(INK));
      // We mostly see their shaded side, so they shine a little themselves.
      const [white, blue] = [solid('#ffffff'), solid(ICE)];
      white.emissive.set('#6d6d80');
      blue.emissive.set('#1f5a75');
      put(wing, slab(0, 0.16), white);
      put(wing, slab(0, 0.2).scale(0.62, 0.6, 1), blue, 0.1, 0.16);
      put(wing, new THREE.SphereGeometry(0.2, 14, 10), solid(YELLOW));
      return pivot;
    });
    let beat = 0;
    return {
      spot: 'wings', group, hold: 0.6, lift: 0, busy: (b) => b.wingT > 0,
      update: (_t, dt, _aim, b) => {
        const climbing = !b.grounded && b.v.y > 1;
        beat += dt * (climbing ? 22 : 4);
        const up = 0.12 + Math.sin(beat) * (climbing ? (calm ? 0.25 : 0.6) : 0.08);
        pivots.forEach((p, k) => (p.rotation.z = k ? up : -up));
      },
    };
  },

  /** Portal hoops sweep over both balls. `color` is that of the ball it came from. */
  swap(color) {
    const group = new THREE.Group();
    const hoops = [color, '#ffffff', color].map((c) => put(group, new THREE.TorusGeometry(1.4, 0.11, 10, 40).rotateX(Math.PI / 2), glow(c, 0.95)));
    const column = put(group, new THREE.CylinderGeometry(1.4, 1.4, 1, 32, 1, true), glow(color, 0.3));
    return {
      spot: 'around', group, hold: 0.7, lift: 0,
      update: (t) => {
        hoops.forEach((h, k) => {
          const y = Math.cos(Math.min(1, Math.max(0, t - k * 0.07) / 0.6) * Math.PI);
          h.position.y = 0.5 + y * 1.6;
          h.scale.setScalar(1 + 0.12 * Math.sin(t * 20 + k));
        });
        const top = hoops[2].position.y;
        const low = hoops[0].position.y;
        column.position.y = (top + low) / 2;
        column.scale.y = Math.max(0.01, Math.abs(top - low));
      },
    };
  },
};

/** Everything currently sticking out of one ball. */
export class Rig {
  /** Belongs inside the ball's group. Turns with the ball's heading and does not roll. */
  group = new THREE.Group();
  /** How far the hat is pushed up, in ball radii. */
  lift = 0;
  private live: Live[] = [];

  /** `room` makes space for things that stand all around, for bodies longer than a ball. */
  constructor(private calm: boolean, private room = 1) {}

  /** `color` is the paint, usually the racer's own. `target` is a ball to aim at, or -1. */
  use(id: ActiveId, color: string, target: number) {
    const g = build[id](color, this.calm);
    this.live = this.live.filter((o) => {
      if (o.spot !== g.spot) return true;
      this.drop(o);
      return false;
    });
    g.group.scale.setScalar(0.01);
    this.group.add(g.group);
    this.live.push({ ...g, t: 0, gone: -1, target });
  }

  clear() {
    this.live.forEach((g) => this.drop(g));
    this.live = [];
    this.lift = 0;
  }

  private drop(g: Live) {
    this.group.remove(g.group);
    discard(g.group);
  }

  /** `find` gives a target's position relative to this ball, in this ball's frame and radii. */
  update(dt: number, b: Ball, find: (target: number) => THREE.Vector3 | null) {
    let lift = 0;
    this.live = this.live.filter((g) => {
      g.t += dt;
      if (g.gone >= 0) g.gone += dt;
      else if (g.t > g.hold && !g.busy?.(b)) g.gone = 0;
      if (g.gone > POP_OUT) {
        this.drop(g);
        return false;
      }
      const size = g.gone >= 0 ? 1 - g.gone / POP_OUT : spring(Math.min(1, g.t / POP_IN));
      g.group.scale.setScalar(Math.max(0.01, size * (g.spot === 'around' ? this.room : 1)));
      const aim = g.target >= 0 ? find(g.target) : null;
      g.update(g.t, dt, aim, b);
      lift = Math.max(lift, g.lift * size);
      return true;
    });
    this.lift = lift;
  }

  /** The end of the launcher while it is still firing. */
  muzzle(): THREE.Object3D | null {
    return this.live.find((g) => g.muzzle && g.t < 0.5)?.muzzle ?? null;
  }
}
