import * as THREE from 'three';
import { Ball } from '../sim/race';

/**
 * Fire for a ball or car that has just been sped up, whether by a pad on the road or by
 * Speed Boost: a tail of flames, and two burning tracks left on the ground behind it.
 */

/** From the foot of a flame to its tip. */
const HEAT = ['#fff3b0', '#ffd21f', '#ff8a14', '#f0301a'].map((c) => new THREE.Color(c));
const heat = (k: number, out: THREE.Color) => {
  const at = Math.min(0.999, Math.max(0, k)) * (HEAT.length - 1);
  return out.copy(HEAT[Math.floor(at)]).lerp(HEAT[Math.floor(at) + 1], at % 1);
};
export const fire = (opacity: number) => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity, depthWrite: false });

/** A tongue of fire along +y, one unit tall, from a rounded foot to a point. */
export function tongue(sides: number): THREE.BufferGeometry {
  const side = [[0, 0], [0.2, 0.05], [0.3, 0.2], [0.28, 0.36], [0.18, 0.6], [0.08, 0.82], [0, 1]];
  const geo = new THREE.LatheGeometry(side.map(([x, y]) => new THREE.Vector2(x, y)), sides);
  const p = geo.getAttribute('position');
  const colors = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) heat(p.getY(i) * 1.05, c).toArray(colors, i * 3);
  return geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/** The tail, built around a ball of radius 1 that faces +z. */
export class Tail {
  group = new THREE.Group();
  private tongues: { mesh: THREE.Object3D; length: number; beat: number }[] = [];
  private size = 0;

  /** Cars burn from the exhaust, balls all around the back. */
  constructor(car: boolean, private calm: boolean) {
    const geo = tongue(14).rotateX(-Math.PI / 2);
    const mat = fire(0.8);
    const add = (x: number, y: number, z: number, wide: number, length: number) => {
      const mesh = new THREE.Group();
      mesh.add(new THREE.Mesh(geo, mat));
      mesh.children[0].scale.set(wide, wide, 1);
      mesh.position.set(x, y, z);
      // Fanned out from the middle.
      mesh.rotation.set(y * 0.35, -x * 0.35, 0);
      this.group.add(mesh);
      this.tongues.push({ mesh, length, beat: this.tongues.length * 1.9 });
    };
    if (car) for (const x of [-0.4, 0.4]) add(x, -0.4, -1.35, 1.5, 1.9);
    else {
      add(0, 0.05, -0.75, 1.5, 2.3);
      for (let k = 0; k < 6; k++) add(Math.sin((k * Math.PI) / 3) * 0.6, Math.cos((k * Math.PI) / 3) * 0.62, -0.6, 1.1, 1.5);
    }
    this.group.visible = false;
  }

  update(time: number, dt: number, lit: boolean) {
    this.size = Math.max(0, Math.min(1, this.size + (lit ? dt * 9 : -dt * 5)));
    this.group.visible = this.size > 0;
    for (const { mesh, length, beat } of this.tongues) {
      const flicker = this.calm ? 0 : 0.16 * Math.sin(time * 47 + beat * 3) + 0.12 * Math.sin(time * 83 + beat);
      mesh.scale.set(this.size, this.size, Math.max(0.01, this.size * length * (1 + flicker)));
    }
  }
}

const MAX = 520;
/** Pairs of flames set down each second. */
const RATE = 60;
const LIFE = 0.6;

interface Flame {
  p: THREE.Vector3;
  up: THREE.Quaternion;
  life: number;
  size: number;
}

/** The burning tracks of everyone in the race. */
export class Tracks {
  mesh = new THREE.InstancedMesh(tongue(8), fire(0.85), MAX);
  private flames: Flame[] = [];
  private next = 0;
  private due = new Map<number, number>();
  private last = new Map<number, THREE.Vector3>();
  /** Dims from its own colours to embers. */
  private shades = ['#ffffff', '#ff8a5a'].map((c) => new THREE.Color(c));

  constructor(private calm: boolean) {
    this.mesh.frustumCulled = false;
    for (let i = 0; i < MAX; i++) {
      this.flames.push({ p: new THREE.Vector3(), up: new THREE.Quaternion(), life: 0, size: 0 });
      this.mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
      this.mesh.setColorAt(i, this.shades[0]);
    }
  }

  clear() {
    for (const f of this.flames) f.life = Math.min(f.life, 0.001);
    this.due.clear();
    this.last.clear();
  }

  /** `body` is the ball's own frame, turned to where it is heading. */
  lay(b: Ball, body: THREE.Object3D, lit: boolean, dt: number) {
    if (!lit) {
      this.due.delete(b.id);
      this.last.delete(b.id);
      return;
    }
    body.updateWorldMatrix(true, false);
    const here = new THREE.Vector3().setFromMatrixPosition(body.matrixWorld);
    const from = this.last.get(b.id) ?? here;
    this.last.set(b.id, here);
    const step = here.clone().sub(from);
    // A swap or a respawn is not a drive.
    if (step.length() > 8) return;
    let due = (this.due.get(b.id) ?? 0) + dt * RATE * (this.calm ? 0.5 : 1);
    const n = Math.min(6, Math.floor(due));
    due -= Math.floor(due);
    this.due.set(b.id, due);
    const up = body.getWorldQuaternion(new THREE.Quaternion());
    for (let k = 0; k < n; k++)
      for (const x of [-0.7, 0.7]) {
        const f = this.flames[this.next++ % MAX];
        // Spread between the last frame and this one, or fast balls leave clumps.
        f.p.set(x, -0.97, -0.7).applyMatrix4(body.matrixWorld).addScaledVector(step, -k / n);
        f.up.copy(up);
        f.life = LIFE * (this.calm ? 1 : 0.7 + Math.random() * 0.5);
        f.size = b.stats.radius * (this.calm ? 1.1 : 0.6 + Math.random() * 0.6);
      }
  }

  draw(time: number, dt: number) {
    // Nothing burns most of the time.
    this.mesh.visible = this.flames.some((f) => f.life > 0);
    if (!this.mesh.visible) return;
    const m = new THREE.Matrix4();
    const s = new THREE.Vector3();
    const c = new THREE.Color();
    this.flames.forEach((f, i) => {
      if (f.life <= 0) return;
      f.life = Math.max(0, f.life - dt);
      const age = 1 - Math.min(1, f.life / LIFE);
      const tall = f.size * Math.min(1, f.life / LIFE / 0.6) * (this.calm ? 1 : 1 + 0.25 * Math.sin(time * 50 + i));
      this.mesh.setMatrixAt(i, m.compose(f.p, f.up, s.set(f.life ? f.size * (1 - age * 0.6) : 0, f.life ? tall * 1.2 : 0, f.life ? f.size * (1 - age * 0.6) : 0)));
      this.mesh.setColorAt(i, c.copy(this.shades[0]).lerp(this.shades[1], age));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
