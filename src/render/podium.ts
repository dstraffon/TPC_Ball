import * as THREE from 'three';
import { RACERS } from '../racers';
import { BallMesh } from './ballMesh';
import { discard } from './discard';
import { logoSign } from './logo';
import { Theme } from './theme';

/** Best first: where each place stands, how tall its block is and when its ball lands. The title in style.css waits for the last one. */
const SPOTS = [
  { x: 0, z: 0, height: 4.4, color: '#ffd21f', lands: 2.6 },
  { x: -3.7, z: 0.3, height: 2.9, color: '#dfe6f5', lands: 1.9 },
  { x: 3.7, z: 0.3, height: 1.8, color: '#f0924a', lands: 1.3 },
  { x: 7.8, z: 0.9, height: 0.5, color: '#ff8ac6', lands: 0.7 },
  { x: -7.8, z: 0.9, height: 0.5, color: '#8fdcff', lands: 0.2 },
];
const WIDTH = 3.4;
const DROP = 13;
const FALL_TIME = 0.55;
/** What the camera must keep in view, in metres around the middle of it. */
const HIGH = 3.5;
const HALF_HEIGHT = 5.6;

export interface Landing {
  place: number;
  p: THREE.Vector3;
}

function numeral(n: number, color: string): THREE.Mesh {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const c = cv.getContext('2d')!;
  c.fillStyle = color;
  c.fillRect(0, 0, 128, 128);
  c.fillStyle = '#1a1030';
  c.font = '92px Chango, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(String(n), 64, 70);
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map }));
}

/** A sea of balls, all around a stage. */
export function ballPit(theme: Theme): THREE.InstancedMesh {
  const pit = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshPhongMaterial({ shininess: 60, specular: 0x666666 }), 21 * 21);
  const haze = new THREE.Color(theme.skyLow);
  const m = new THREE.Matrix4();
  for (let i = 0; i < pit.count; i++) {
    const a = (i % 21) - 10;
    const b = Math.floor(i / 21) - 10;
    const r = 6 + ((i * 7) % 5) * 0.35;
    pit.setMatrixAt(i, m.makeScale(r, r, r).setPosition(a * 9 + ((i * 13) % 5) - 2, -17 + ((i * 11) % 4) * 0.7, b * 9 + ((i * 17) % 5) - 2));
    pit.setColorAt(i, new THREE.Color(theme.pit[(i * 3 + b * b) % theme.pit.length]).lerp(haze, 0.38));
  }
  pit.frustumCulled = false;
  return pit;
}

/** The champions stage: three blocks, mats for 4th and 5th, and everyone dropping in from last to 1st. */
export class Podium {
  group = new THREE.Group();
  private balls: BallMesh[];
  private t = 0;
  private landed: boolean[];
  private centre: THREE.Vector3;
  private halfWidth: number;

  constructor(private standings: number[], names: readonly string[], theme: Theme, private calm: boolean) {
    this.landed = standings.map(() => false);
    const spots = SPOTS.slice(0, standings.length);
    const [from, to] = [Math.min(...spots.map((s) => s.x)), Math.max(...spots.map((s) => s.x))];
    this.centre = new THREE.Vector3((from + to) / 2, HIGH, 0);
    this.halfWidth = Math.max(8.4, (to - from) / 2 + 2.6);
    const add = (geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ color, shininess: 50, emissive: color, emissiveIntensity: 0.35 }));
      m.position.set(x, y, z);
      this.group.add(m);
    };
    add(new THREE.CylinderGeometry(12, 11, 1.2, 64), theme.road[0], this.centre.x, -0.6, 0);
    add(new THREE.TorusGeometry(12, 0.35, 12, 64).rotateX(Math.PI / 2), theme.edge, this.centre.x, 0, 0);
    spots.forEach((s, place) => {
      add(new THREE.BoxGeometry(WIDTH, s.height, WIDTH), s.color, s.x, s.height / 2, s.z);
      add(new THREE.BoxGeometry(WIDTH + 0.3, 0.3, WIDTH + 0.3), '#ffffff', s.x, s.height, s.z);
      if (place > 2) return;
      const n = numeral(place + 1, s.color);
      n.position.set(s.x, s.height - 1.1, s.z + WIDTH / 2 + 0.01);
      this.group.add(n);
    });
    const logo = logoSign(14);
    logo.position.set(this.centre.x, 9.8, -8);
    this.group.add(ballPit(theme), logo);

    this.balls = standings.map((id) => {
      const ball = new BallMesh({ ...RACERS[id], name: names[id] }, true);
      ball.shield.visible = ball.dizzy.visible = false;
      this.group.add(ball.group, ball.tag!.sprite);
      return ball;
    });
  }

  rename(seat: number, name: string) {
    this.balls[this.standings.indexOf(seat)]?.tag?.rename(name);
  }

  dispose() {
    discard(this.group);
    for (const b of this.balls) discard(b.shadow);
  }

  /** Moves everyone on and returns the balls that touched down just now. */
  update(dt: number): Landing[] {
    this.t += dt;
    const now: Landing[] = [];
    this.balls.forEach((ball, place) => {
      const s = SPOTS[place];
      const since = this.t - (this.calm ? 0 : s.lands);
      const fall = Math.max(0, -since / FALL_TIME);
      let y = s.height + 1.15;
      if (since < 0) y += DROP * (1 - (1 - fall) ** 2);
      // One settling bounce, then the champion keeps hopping for joy.
      else if (!this.calm) {
        const hop = place === 0 && since > 0.5 ? 1.5 : since < 0.5 ? 0.9 : 0;
        y += hop * Math.abs(Math.sin((since / (since < 0.5 ? 0.5 : 0.62)) * Math.PI));
      }
      ball.group.visible = ball.tag!.sprite.visible = fall < 1;
      ball.group.position.set(s.x, y, s.z);
      ball.group.rotation.y = this.calm ? 0 : Math.sin(this.t * 1.3 + place * 2) * 0.5;
      // Cars are best seen from the front corner.
      if (ball.car) ball.group.rotation.y += 0.45;
      ball.tag!.sprite.position.set(s.x, y + 2.9, s.z);
      ball.tag!.drawName();
      const spin = ball.hat.getObjectByName('spin');
      if (spin && !this.calm) spin.rotation.y += dt * 5;
      if (since >= 0 && !this.landed[place]) {
        this.landed[place] = true;
        now.push({ place, p: ball.group.position.clone() });
      }
    });
    return now;
  }

  /** Frames the whole podium inside the part of the window the scores leave free. */
  aim(camera: THREE.PerspectiveCamera, width: number, height: number) {
    const wide = width > 1100;
    const free = wide ? { x: width * 0.52, y: 90, w: width * 0.48, h: height - 90 } : { x: 0, y: 90, w: width, h: Math.max(180, height * 0.42 - 90) };
    camera.fov = 38;
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const dist = Math.max((HALF_HEIGHT / tan) * (height / free.h), (this.halfWidth / tan) * (height / free.w)) + 2;
    const swing = this.calm ? 0 : Math.sin(this.t * 0.35) * 0.16;
    camera.position.set(this.centre.x + Math.sin(swing) * dist, this.centre.y + dist * 0.13, Math.cos(swing) * dist);
    camera.lookAt(this.centre);
    camera.setViewOffset(width, height, width / 2 - (free.x + free.w / 2), height / 2 - (free.y + free.h / 2), width, height);
  }
}
