import * as THREE from 'three';
import { BOX_FALL, Box } from '../sim/battle';
import { Bomb } from '../sim/race';
import { Vec3 } from '../sim/vec';
import { BOMB_RADIUS } from '../sim/weapons';
import { discard } from './discard';
import { INK, shiny } from './miniKit';
import { canvasTexture } from './scenery/kit';

const Y = new THREE.Vector3(0, 1, 0);

/** Yellow item boxes, the cherry bombs that come out of them, and the bang. The same in races and battles. */
export class Loot {
  group = new THREE.Group();
  private boxes = new Map<number, THREE.Object3D>();
  private bombs = new Map<number, THREE.Group>();
  private blasts: { o: THREE.Mesh; t: number }[] = [];
  private boxArt: THREE.MeshPhongMaterial;
  private last = 0;

  constructor(private calm: boolean) {
    this.boxArt = new THREE.MeshPhongMaterial({
      shininess: 80, emissive: '#403000',
      map: canvasTexture(128, 128, (c) => {
        c.fillStyle = '#ffffff';
        c.fillRect(0, 0, 128, 128);
        c.fillStyle = '#ffc400';
        c.fillRect(10, 10, 108, 108);
        c.fillStyle = INK;
        c.font = '96px Chango, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('?', 64, 70);
      }),
    });
  }

  /** A bomb went off here. */
  blast(p: Vec3) {
    const o = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: '#ffb02a', transparent: true, depthWrite: false }));
    o.position.set(p.x, p.y, p.z);
    this.group.add(o);
    this.blasts.push({ o, t: 0 });
  }

  /** `boxes` may say which way is up where they stand. */
  update(time: number, boxes: readonly (Box & { n?: Vec3 })[], bombs: readonly Bomb[]) {
    const dt = Math.min(0.1, Math.max(0, time - this.last));
    this.last = time;
    this.sync(this.boxes, boxes, () => {
      const o = new THREE.Group();
      o.add(new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.7, 1.7), this.boxArt));
      const spot = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.5, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe14d', transparent: true, opacity: 0.8, depthWrite: false }));
      spot.position.y = -1.02;
      o.add(spot);
      return o;
    }, (o, b) => {
      const up = Math.max(0, 1 - b.t / BOX_FALL);
      o.position.set(b.p.x, b.p.y, b.p.z);
      if (b.n) o.quaternion.setFromUnitVectors(Y, new THREE.Vector3(b.n.x, b.n.y, b.n.z).normalize());
      o.children[0].position.y = up * up * 26 + Math.sin(time * 3 + b.id) * 0.15;
      o.children[0].rotation.y = time * 1.6 + b.id;
    });

    this.sync(this.bombs, bombs, () => {
      const o = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.SphereGeometry(BOMB_RADIUS, 20, 14), new THREE.MeshPhongMaterial({ color: '#d3122e', emissive: '#ffffff', emissiveIntensity: 0, shininess: 120 }));
      const stem = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.07, 6, 12, 1.4), shiny('#2f8f3a'));
      stem.position.set(-0.6, 0.65, 0);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8).scale(1.5, 0.3, 0.8), shiny('#5fd04a'));
      leaf.position.set(-0.1, 1.25, 0);
      o.add(ball, stem, leaf);
      return o;
    }, (o, b) => {
      o.position.set(b.p.x, b.p.y, b.p.z);
      o.rotation.x += dt * 6;
      const blink = this.calm ? (b.fuse < 0.5 ? 0.5 : 0) : Math.max(0, Math.sin((1.5 - b.fuse) ** 2 * 18)) * 0.8;
      ((o.children[0] as THREE.Mesh).material as THREE.MeshPhongMaterial).emissiveIntensity = blink;
      o.scale.setScalar(1 + blink * 0.2);
    });

    this.blasts = this.blasts.filter((b) => {
      b.t += dt / 0.35;
      b.o.scale.setScalar(1 + 7.5 * (1 - (1 - Math.min(1, b.t)) ** 3));
      (b.o.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - b.t);
      if (b.t < 1) return true;
      this.group.remove(b.o);
      discard(b.o);
      return false;
    });
  }

  /** Keeps one object for each thing in `list`, by id. */
  private sync<T extends { id: number }, O extends THREE.Object3D>(shown: Map<number, O>, list: readonly T[], make: () => O, place: (o: O, t: T) => void) {
    const live = new Set(list.map((t) => t.id));
    for (const [id, o] of shown)
      if (!live.has(id)) {
        this.group.remove(o);
        // The boxes share their picture, which goes when the stage does.
        o.traverse((m) => m instanceof THREE.Mesh && m.geometry.dispose());
        shown.delete(id);
      }
    for (const t of list) {
      let o = shown.get(t.id);
      if (!o) {
        o = make();
        shown.set(t.id, o);
        this.group.add(o);
      }
      place(o, t);
    }
  }

  dispose() {
    discard(this.group);
    this.boxArt.map?.dispose();
    this.boxArt.dispose();
  }
}
