import * as THREE from 'three';
import { Racer } from '../racers';
import { BallMesh } from './ballMesh';
import { discard } from './discard';
import { logoSign } from './logo';
import { ballPit } from './podium';
import { Theme } from './theme';

/** The garage: one racer on a turntable. */
export class Showroom {
  group = new THREE.Group();
  private table = new THREE.Group();
  private on: BallMesh | null = null;
  private t = 0;
  /** Turned by hand, on top of the slow spin. */
  private turn = 0.6;
  private held = 0;

  constructor(theme: Theme, private calm: boolean) {
    const mat = (color: string) => new THREE.MeshPhongMaterial({ color, shininess: 50, emissive: color, emissiveIntensity: 0.3 });
    const add = (to: THREE.Group, geo: THREE.BufferGeometry, color: string, y: number) => {
      const m = new THREE.Mesh(geo, mat(color));
      m.position.y = y;
      to.add(m);
    };
    add(this.group, new THREE.CylinderGeometry(9, 8, 1, 64), theme.road[0], -1.9);
    add(this.group, new THREE.TorusGeometry(9, 0.28, 12, 72).rotateX(Math.PI / 2), theme.edge, -1.4);
    add(this.group, new THREE.CylinderGeometry(3.1, 3.3, 0.4, 56), '#ffffff', -1.25);
    add(this.table, new THREE.CylinderGeometry(2.8, 2.8, 0.1, 56), theme.road[1], -1.05);
    // Marks round the rim, so that it is seen to turn.
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 14), mat('#ffe14d'));
      m.position.set(Math.sin(a) * 2.5, -1, Math.cos(a) * 2.5);
      this.table.add(m);
    }
    const logo = logoSign(4.6);
    logo.position.set(2, 2.1, -7);
    this.group.add(this.table, ballPit(theme), logo);
  }

  /** Swaps in another racer, which hops as it lands. */
  put(r: Racer) {
    this.drop();
    this.on = new BallMesh(r, false, this.calm);
    this.on.shield.visible = this.on.dizzy.visible = false;
    this.table.add(this.on.group);
    this.t = 0;
  }
  private drop() {
    if (!this.on) return;
    this.table.remove(this.on.group);
    discard(this.on.group);
    discard(this.on.shadow);
    this.on = null;
  }

  /** The player drags it round. */
  spin(by: number) {
    this.turn += by;
    this.held = 2;
  }

  update(dt: number) {
    this.t += dt;
    this.held = Math.max(0, this.held - dt);
    if (!this.calm && !this.held) this.turn += dt * 0.45;
    this.table.rotation.y = this.turn;
    if (!this.on) return;
    const hop = this.calm ? 1 : Math.min(1, this.t / 0.42);
    const squash = this.calm ? 0 : Math.exp(-this.t * 7) * Math.cos(this.t * 26) * 0.16;
    this.on.group.scale.set(1 - squash * 0.6, 1 + squash, 1 - squash * 0.6);
    this.on.group.position.y = Math.sin(hop * Math.PI) * 0.55;
    const blade = this.on.hat.getObjectByName('spin');
    if (blade && !this.calm) blade.rotation.y += dt * 5;
    const key = this.on.car?.group.getObjectByName('key');
    if (key && !this.calm) key.rotation.z -= dt * 1.5;
  }

  /** Keeps the turntable in the part of the window the panel leaves free. */
  aim(camera: THREE.PerspectiveCamera, width: number, height: number) {
    const wide = width > 900;
    const panel = Math.min(620, width * 0.52);
    const free = wide ? { x: panel, y: 0, w: width - panel, h: height } : { x: 0, y: 0, w: width, h: height * 0.38 };
    camera.fov = 30;
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const dist = Math.max((2.7 / tan) * (height / free.h), (3.1 / tan) * (height / free.w));
    camera.up.set(0, 1, 0);
    camera.position.set(0, 0.35 + dist * 0.24, dist * 0.97);
    camera.lookAt(0, 0.35, 0);
    camera.setViewOffset(width, height, width / 2 - (free.x + free.w / 2), height / 2 - (free.y + free.h / 2), width, height);
  }

  dispose() {
    this.drop();
    discard(this.group);
  }
}
