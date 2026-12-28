import * as THREE from 'three';
import { Racer } from '../racers';
import { Car } from './car';
import { Tail } from './flames';
import { fuse } from './fuse';
import { Rig } from './gadgets';
import { paintSkin } from './skins';

function pattern(r: Racer): THREE.Texture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 256;
  const c = cv.getContext('2d')!;
  c.fillStyle = r.color;
  c.fillRect(0, 0, 512, 256);
  c.fillStyle = r.accent;
  if (r.pattern === 'stripes') for (let x = 0; x < 512; x += 128) c.fillRect(x, 0, 52, 256);
  if (r.pattern === 'dots')
    for (let y = 0; y < 3; y++)
      for (let x = 0; x < 6; x++) {
        c.beginPath();
        c.ellipse(x * 85 + (y % 2 ? 42 : 0) + 20, 64 + y * 64, y === 1 ? 20 : 27, 20, 0, 0, 7);
        c.fill();
      }
  if (r.pattern === 'zigzag') {
    c.beginPath();
    for (let x = 0; x <= 512; x += 32) c.lineTo(x, (x / 32) % 2 ? 80 : 128);
    for (let x = 512; x >= 0; x -= 32) c.lineTo(x, (x / 32) % 2 ? 128 : 176);
    c.fill();
  }
  if (r.pattern === 'star') {
    c.fillRect(0, 116, 512, 24);
    for (const x of [128, 384]) {
      c.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = (k * Math.PI) / 5 - Math.PI / 2;
        const R = k % 2 ? 34 : 78;
        c.lineTo(x + Math.cos(a) * R, 128 + Math.sin(a) * R);
      }
      c.fill();
    }
  }
  // The other skins are drawn for cars, so they go on once for each half of the ball.
  if (['flames', 'checks', 'hearts', 'camo'].includes(r.pattern))
    for (const x of [128, 384]) {
      c.save();
      c.beginPath();
      c.rect(x - 128, 0, 256, 256);
      c.clip();
      c.translate(x, 128);
      c.scale(80, -80);
      paintSkin[r.pattern](c, 'top');
      c.restore();
    }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const phong = (color: string, shininess = 40) => new THREE.MeshPhongMaterial({ color, shininess });

/** Hats sit on a unit ball and stay upright while the ball rolls. */
export function hat(r: Racer): THREE.Group {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, color: string, y: number, x = 0, z = 0) => {
    const m = new THREE.Mesh(geo, phong(color));
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  switch (r.hat) {
    case 'party':
      add(new THREE.ConeGeometry(0.42, 1, 20), '#ffe14d', 1.42);
      add(new THREE.TorusGeometry(0.3, 0.06, 8, 20).rotateX(Math.PI / 2), '#2bb8ff', 1.24);
      add(new THREE.TorusGeometry(0.17, 0.05, 8, 20).rotateX(Math.PI / 2), '#2bb8ff', 1.56);
      add(new THREE.SphereGeometry(0.16, 12, 8), '#ffffff', 1.95);
      break;
    case 'top':
      add(new THREE.CylinderGeometry(0.75, 0.75, 0.08, 24), '#2a1450', 0.98);
      add(new THREE.CylinderGeometry(0.5, 0.44, 0.8, 24), '#2a1450', 1.38);
      add(new THREE.CylinderGeometry(0.47, 0.46, 0.18, 24), '#ff3b7f', 1.12);
      break;
    case 'propeller': {
      add(new THREE.SphereGeometry(0.55, 20, 10, 0, 7, 0, Math.PI / 2), '#ff7ac8', 0.86);
      add(new THREE.CylinderGeometry(0.05, 0.05, 0.35, 8), '#ffffff', 1.5);
      const blade = add(new THREE.BoxGeometry(1.5, 0.05, 0.22), '#ffe14d', 1.68);
      blade.name = 'spin';
      break;
    }
    case 'crown':
      add(new THREE.CylinderGeometry(0.5, 0.45, 0.34, 20, 1, true), '#ffd21f', 1.1);
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        add(new THREE.ConeGeometry(0.17, 0.38, 8), '#ffd21f', 1.42, Math.cos(a) * 0.46, Math.sin(a) * 0.46);
        add(new THREE.SphereGeometry(0.08, 8, 6), '#ff3b7f', 1.62, Math.cos(a) * 0.46, Math.sin(a) * 0.46);
      }
      break;
    case 'cowboy': {
      const brim = new THREE.CylinderGeometry(0.98, 0.98, 0.07, 36, 1).scale(1, 1, 0.86);
      // Turned up at the sides.
      const p = brim.getAttribute('position');
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.42 * p.getX(i) ** 2);
      brim.computeVertexNormals();
      add(brim, '#a8622a', 0.96);
      add(new THREE.CylinderGeometry(0.4, 0.52, 0.62, 26).scale(0.9, 1, 1.05), '#b96f33', 1.3);
      add(new THREE.SphereGeometry(0.4, 24, 10).scale(0.9, 0.35, 1.05), '#b96f33', 1.61);
      add(new THREE.CylinderGeometry(0.515, 0.53, 0.13, 26).scale(0.9, 1, 1.05), '#ffd21f', 1.1);
      break;
    }
    case 'wizard': {
      add(new THREE.CylinderGeometry(0.86, 0.86, 0.07, 32), '#3a3fd0', 0.96);
      add(new THREE.CylinderGeometry(0.28, 0.56, 0.85, 26), '#464cf0', 1.4);
      add(new THREE.CylinderGeometry(0.55, 0.57, 0.14, 26), '#ffd21f', 1.06);
      add(new THREE.ConeGeometry(0.28, 0.8, 22).translate(0, 0.4, 0).rotateX(-0.45), '#464cf0', 1.8);
      for (const [a, y, d] of [[0.3, 1.35, 0.44], [2.2, 1.5, 0.4], [4.1, 1.32, 0.45], [5.4, 1.6, 0.37]]) add(new THREE.OctahedronGeometry(0.1), '#ffe14d', y, Math.sin(a) * d, Math.cos(a) * d);
      break;
    }
    case 'viking':
      add(new THREE.SphereGeometry(0.62, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), '#b9c4d8', 0.94);
      add(new THREE.TorusGeometry(0.62, 0.09, 10, 32).rotateX(Math.PI / 2), '#c98a2b', 0.98);
      add(new THREE.BoxGeometry(0.12, 0.1, 1.2), '#c98a2b', 1.5).scale.set(1, 1, 0.55);
      for (const side of [-1, 1]) {
        add(new THREE.CylinderGeometry(0.13, 0.18, 0.4, 14).rotateZ(side * -1.1), '#fff3d6', 1.24, side * 0.72);
        add(new THREE.ConeGeometry(0.13, 0.6, 14).translate(0, 0.3, 0).rotateZ(side * -0.15), '#fff3d6', 1.3, side * 0.88);
      }
      break;
    case 'chef':
      add(new THREE.CylinderGeometry(0.5, 0.46, 0.5, 26), '#f1f4ff', 1.16);
      add(new THREE.SphereGeometry(0.42, 18, 12), '#ffffff', 1.62);
      for (let k = 0; k < 6; k++) add(new THREE.SphereGeometry(0.32, 16, 12), '#ffffff', 1.5, Math.cos((k * Math.PI) / 3) * 0.36, Math.sin((k * Math.PI) / 3) * 0.36);
      break;
    case 'duck':
      add(new THREE.SphereGeometry(0.56, 24, 16).scale(0.9, 0.7, 1.15), '#ffd21f', 1.2, 0, -0.05);
      add(new THREE.ConeGeometry(0.2, 0.4, 14).rotateX(-0.9), '#ffd21f', 1.42, 0, -0.62);
      add(new THREE.SphereGeometry(0.36, 22, 16), '#ffd21f', 1.76, 0, 0.26);
      add(new THREE.SphereGeometry(0.17, 16, 10).scale(1.1, 0.45, 1.2), '#ff8a1f', 1.72, 0, 0.64);
      for (const side of [-1, 1]) {
        add(new THREE.SphereGeometry(0.065, 10, 8), '#2a1450', 1.86, side * 0.17, 0.55);
        add(new THREE.SphereGeometry(0.26, 16, 12).scale(0.4, 0.7, 1.1), '#ffb800', 1.24, side * 0.48, -0.1);
      }
      break;
    case 'cone':
      add(new THREE.BoxGeometry(1.15, 0.1, 1.15), '#ff6a1a', 0.97);
      add(new THREE.CylinderGeometry(0.09, 0.45, 1.15, 26), '#ff6a1a', 1.58);
      add(new THREE.CylinderGeometry(0.28, 0.365, 0.24, 26), '#ffffff', 1.42);
      add(new THREE.CylinderGeometry(0.16, 0.225, 0.18, 26), '#ffffff', 1.82);
      break;
    case 'none':
      break;
  }
  // All but the propeller, which has a name because it turns.
  fuse(g);
  return g;
}

/** Name tag with a health bar, drawn on a canvas and shown above a rival. */
class Tag {
  sprite: THREE.Sprite;
  private cv = document.createElement('canvas');
  private tex: THREE.CanvasTexture;
  private shown = -1;
  constructor(private r: Racer) {
    this.cv.width = 256;
    this.cv.height = 88;
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, depthTest: false, transparent: true, fog: false }));
    this.sprite.renderOrder = 5;
    this.sprite.scale.set(3.4, 1.17, 1);
  }
  rename(name: string) {
    if (name === this.r.name) return;
    this.r = { ...this.r, name };
    this.shown = -1;
  }
  /** The name alone, for when health no longer matters. */
  drawName() {
    this.draw(null);
  }
  draw(frac: number | null) {
    const v = frac === null ? -2 : Math.round(frac * 40);
    if (v === this.shown) return;
    this.shown = v;
    const c = this.cv.getContext('2d')!;
    c.clearRect(0, 0, 256, 88);
    c.font = '800 38px "Baloo 2", sans-serif';
    c.textAlign = 'center';
    c.lineJoin = 'round';
    c.lineWidth = 9;
    c.strokeStyle = '#1a1030';
    c.strokeText(this.r.name, 128, 40, 240);
    c.fillStyle = '#ffffff';
    c.fillText(this.r.name, 128, 40, 240);
    this.tex.needsUpdate = true;
    if (frac === null) return;
    c.fillStyle = '#1a1030';
    c.beginPath();
    c.roundRect(48, 56, 160, 24, 12);
    c.fill();
    if (v > 0) {
      c.fillStyle = frac > 0.35 ? this.r.color : '#ff3b2f';
      c.beginPath();
      c.roundRect(53, 61, Math.max(14, 150 * frac), 14, 7);
      c.fill();
    }
  }
}

export class BallMesh {
  group = new THREE.Group();
  /** What rolls: the painted ball. Null when it is a car. */
  shell: THREE.Mesh | null = null;
  car: Car | null = null;
  hat: THREE.Group;
  shield: THREE.Mesh;
  /** Bubble Shield. */
  bubble: THREE.Mesh;
  /** Seconds since the bubble began to grow. */
  blown = 0;
  ice: THREE.Mesh;
  dizzy: THREE.Group;
  /** Whatever its abilities have popped out of it. */
  rig: Rig;
  /** Fire out of the back while it is boosted. */
  tail: Tail;
  shadow: THREE.Mesh;
  tag: Tag | null;
  /** Rendered size, eased towards the real radius. */
  scale = 1;

  constructor(public racer: Racer, showTag: boolean, calm = false) {
    const { car } = racer;
    if (car !== 'ball') this.car = new Car({ ...racer, car }, calm);
    else
      this.shell = new THREE.Mesh(
        new THREE.SphereGeometry(1, 36, 24),
        new THREE.MeshPhongMaterial({ map: pattern(racer), shininess: 90, specular: 0x888888 }),
      );
    // Cars stick out further than balls do, so whatever wraps around them is bigger.
    const room = this.car ? 1.3 : 1;
    this.rig = new Rig(calm, room);
    this.tail = new Tail(!!this.car, calm);
    this.rig.group.add(this.tail.group);
    this.hat = hat(racer);
    this.shield = new THREE.Mesh(
      new THREE.SphereGeometry(1.25 * room, 24, 16),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false }),
    );
    this.bubble = new THREE.Mesh(
      new THREE.SphereGeometry(1.5 * room, 28, 18),
      new THREE.MeshPhongMaterial({ color: '#3fd4ff', emissive: '#1a7bff', emissiveIntensity: 0.35, transparent: true, opacity: 0.3, shininess: 120, depthWrite: false }),
    );
    this.ice = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.3 * room, 0),
      new THREE.MeshPhongMaterial({ color: '#d8f7ff', transparent: true, opacity: 0.6, flatShading: true, shininess: 140, depthWrite: false }),
    );
    this.bubble.visible = this.ice.visible = false;
    this.dizzy = new THREE.Group();
    for (let k = 0; k < 5; k++) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), new THREE.MeshBasicMaterial({ color: k % 2 ? '#ffe94a' : '#ff4fd0' }));
      s.position.set(Math.cos((k * 2 * Math.PI) / 5) * 1.5, 0.8, Math.sin((k * 2 * Math.PI) / 5) * 1.5);
      this.dizzy.add(s);
    }
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1, 24),
      new THREE.MeshBasicMaterial({ color: '#14082e', transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    );
    this.group.add(this.car?.group ?? this.shell!, this.hat, this.shield, this.bubble, this.ice, this.dizzy, this.rig.group);
    this.tag = showTag ? new Tag(racer) : null;
  }
}
