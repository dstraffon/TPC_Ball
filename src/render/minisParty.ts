import * as THREE from 'three';
import { RACERS } from '../racers';
import { CUP_R, Golf } from '../sim/minis/golf';
import { Trivia } from '../sim/minis/trivia';
import { discard } from './discard';
import { Act, INK, TAU, flatPaint, lambert, painted, shiny } from './miniKit';
import { box, canvasTexture, orb, part, prop, tube } from './scenery/kit';
import { Theme } from './theme';

/* ---- Mini Golf ---- */

export const GOLF_GRASS = ['#5ccb62', '#52bd58'];
/** How long the line to aim along is, and how long it gets at full power. */
const LINE = 17;

export class GolfAct implements Act {
  group = new THREE.Group();
  /** What belongs to the hole that is played now. */
  private set: THREE.Group | null = null;
  private shown = -1;
  private slider: THREE.Mesh | null = null;
  private flag: THREE.Mesh | null = null;
  private aim = new THREE.Group();
  private dots: THREE.Mesh;
  private bar: THREE.Mesh;
  private tip: THREE.Mesh;
  private heat = new THREE.MeshBasicMaterial({ color: '#ffffff', depthWrite: false, transparent: true, opacity: 0.85 });

  constructor(private game: Golf, private theme: Theme, private me: number, private calm: boolean) {
    const spots = Array.from({ length: 10 }, (_, k) => part(new THREE.CircleGeometry(0.24, 16).rotateX(-Math.PI / 2), '#ffffff', { at: [0, 0, 2 + (k * (LINE - 2)) / 9] }));
    this.dots = new THREE.Mesh(prop(...spots), flatPaint('#ffffff', 0.9));
    this.bar = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), this.heat);
    const head = new THREE.Shape([new THREE.Vector2(-1.9, 0), new THREE.Vector2(1.9, 0), new THREE.Vector2(0, -2.2)]);
    this.tip = new THREE.Mesh(new THREE.ShapeGeometry(head).rotateX(-Math.PI / 2), this.heat);
    this.aim.add(this.dots, this.bar, this.tip);
    this.group.add(this.aim);
  }

  private build() {
    const { game, theme } = this;
    if (this.set) {
      this.group.remove(this.set);
      discard(this.set);
    }
    this.shown = game.hole;
    this.set = new THREE.Group();
    const { blocks, cup, tee, slide } = game.layout;
    const plank = (o: { w: number; d: number; h: number }, color: string, trim: string, x = 0, z = 0) => [
      part(box(o.w, o.h, o.d), color, { at: [x, o.h / 2, z] }),
      part(box(o.w + 0.16, 0.3, o.d + 0.16), trim, { at: [x, o.h - 0.1, z] }),
    ];
    const still = slide ? blocks.slice(0, -1) : blocks;
    this.set.add(new THREE.Mesh(prop(...still.flatMap((o) => plank(o, '#b5713a', theme.edge, o.x, o.z))), painted()));
    this.slider = null;
    if (slide) {
      const o = blocks[blocks.length - 1];
      this.slider = new THREE.Mesh(prop(...plank(o, '#ff4f9a', '#ffe14d')), painted());
      this.set.add(this.slider);
    }
    const width = (game.players - 1) * 2.5 + 3;
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(width, 3).rotateX(-Math.PI / 2), flatPaint('#2f8f45', 0.9));
    mat.position.set(tee.x, 0.03, tee.z);
    const rim = new THREE.Mesh(new THREE.RingGeometry(CUP_R, CUP_R + 0.22, 40).rotateX(-Math.PI / 2), flatPaint('#ffffff', 1));
    const hole = new THREE.Mesh(new THREE.CircleGeometry(CUP_R, 40).rotateX(-Math.PI / 2), flatPaint('#12251a', 1));
    rim.position.set(cup.x, 0.05, cup.z);
    hole.position.set(cup.x, 0.04, cup.z);
    const pole = new THREE.Mesh(tube(0.09, 0.09, 6, 10), lambert('#ffffff'));
    pole.position.set(cup.x, 3, cup.z);
    const cloth = canvasTexture(192, 128, (c) => {
      c.fillStyle = '#ff3b2f';
      c.fillRect(0, 0, 192, 128);
      c.font = '92px Chango, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#ffffff';
      c.fillText(String(game.hole + 1), 96, 70);
    });
    this.flag = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.8).translate(1.35, 0, 0), new THREE.MeshLambertMaterial({ map: cloth, side: THREE.DoubleSide }));
    this.flag.position.set(cup.x, 5, cup.z);
    this.set.add(mat, rim, hole, pole, this.flag);
    this.group.add(this.set);
  }

  update(time: number, _dt: number, at: (ball: number) => THREE.Vector3) {
    const { game, me } = this;
    if (this.shown !== game.hole) this.build();
    if (this.slider) {
      const o = game.blocks[game.blocks.length - 1];
      this.slider.position.set(o.x, 0, o.z);
    }
    // Towards whoever looks, so the number can be read.
    const yaw = game.balls[me].yaw;
    this.flag!.rotation.y = yaw + Math.PI + (this.calm ? 0 : 0.18 * Math.sin(time * 3));
    const power = game.power(me);
    this.aim.visible = game.ready(me) || power >= 0 || time < 0;
    const p = at(me);
    this.aim.position.set(p.x, 0.1, p.z);
    this.aim.rotation.y = yaw;
    this.bar.visible = this.tip.visible = power >= 0;
    if (power < 0) return;
    const long = 0.5 + power * (LINE - 4);
    this.bar.position.z = 1.5;
    this.bar.scale.z = long;
    this.tip.position.z = 1.5 + long;
    this.heat.color.setHSL(0.33 * (1 - power), 1, 0.5);
  }
}

/* ---- Ancient Trivia ---- */

const LAMP = { off: '#5a4d86', in: '#ffffff', right: '#1fe04f', wrong: '#ff2b1f' };

export class TriviaAct implements Act {
  group = new THREE.Group();
  private lamps: THREE.MeshPhongMaterial[];
  private marks: THREE.Object3D[] = [];

  constructor(private game: Trivia, private calm: boolean) {
    const carpet = new THREE.Mesh(new THREE.PlaneGeometry(27, 8).rotateX(-Math.PI / 2), flatPaint('#8f1f2b', 0.9));
    carpet.position.set(0, 0.04, 7);
    this.group.add(carpet);
    this.lamps = game.spots.map(({ x, z }, i) => {
      const { color } = RACERS[i];
      // A desk with a big lamp on it.
      const desk = new THREE.Mesh(prop(
        part(box(3.6, 1.5, 1), color, { at: [0, 0.75, 0] }),
        part(box(3.9, 0.3, 1.4), '#ffffff', { at: [0, 1.6, 0] }),
        part(box(4, 0.25, 1.3), INK, { at: [0, 0.12, 0] }),
        part(tube(0.85, 0.95, 0.2, 24), INK, { at: [0, 1.82, 0] }),
      ), painted());
      desk.position.set(x, 0, z - 3);
      const paint = shiny(LAMP.off, 120);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.75, 26, 14, 0, TAU, 0, Math.PI / 2), paint);
      lamp.position.set(x, 1.9, z - 3);
      this.group.add(desk, lamp);
      return paint;
    });
    for (const s of [-1, 1]) {
      const o = new THREE.Group();
      o.add(new THREE.Mesh(prop(
        part(new THREE.TorusGeometry(1.35, 0.48, 12, 30, Math.PI * 1.3).rotateZ(-Math.PI * 0.45), '#ffd21f', { at: [0, 4.3, 0] }),
        part(tube(0.48, 0.48, 1.3, 16), '#ffd21f', { at: [0, 2.35, 0] }),
        part(orb(0.48), '#ffd21f', { at: [0, 3, 0] }),
        part(orb(0.62), '#ffd21f', { at: [0, 0.9, 0] }),
      ), painted()));
      o.position.set(s * 11.4, 0, 1.2);
      o.scale.setScalar(0.72);
      this.marks.push(o);
      this.group.add(o);
    }
  }

  update(time: number) {
    const { open, picks } = this.game;
    this.lamps.forEach((m, i) => {
      // What the others picked stays hidden, but not that they did.
      const color = !picks[i] ? LAMP.off : open ? LAMP.in : this.game.knew(i) ? LAMP.right : LAMP.wrong;
      m.color.set(color);
      m.emissive.set(picks[i] ? color : '#000000');
      m.emissiveIntensity = 0.6;
    });
    if (!this.calm) this.marks.forEach((o, i) => (o.rotation.y = 0.5 * Math.sin(time * 1.4 + i * 2)));
  }
}
