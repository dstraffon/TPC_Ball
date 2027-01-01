import { RACERS } from '../racers';
import { Mini, TeamMini } from '../sim/mini';
import type { Spot } from '../sim/minis/base';
import { TEAMS } from '../teams';

const SIZE = 168;
const INK = '#1a1030';

/** The floor of a mini game from above, turned so that up is the way we face. For games seen from behind the ball. */
export class Radar {
  private canvas = document.createElement('canvas');
  private c = this.canvas.getContext('2d')!;

  constructor(private box: HTMLElement) {
    this.canvas.width = this.canvas.height = SIZE * 2;
    this.box.append(this.canvas);
  }

  draw(game: Mini, me: number) {
    const { c } = this;
    const { half, posts } = game.area;
    // Room for the corners, whichever way it is turned.
    const k = (SIZE - 10) / (half * Math.SQRT2);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, SIZE * 2, SIZE * 2);
    const yaw = game.balls[me].yaw;
    c.translate(SIZE, SIZE);
    c.rotate(yaw - Math.PI);
    c.lineJoin = 'round';
    c.beginPath();
    c.roundRect(-half * k, -half * k, half * 2 * k, half * 2 * k, 14);
    c.fillStyle = '#1a1030b0';
    c.strokeStyle = '#ffffffc0';
    c.lineWidth = 5;
    c.fill();
    c.stroke();
    c.fillStyle = '#ffffff50';
    for (const o of posts ?? []) this.dot(o.x * k, o.z * k, o.r * k);
    // The higher, the brighter.
    for (const o of game.blocks) {
      c.fillStyle = o.h > 2.5 ? '#ffffff90' : '#ffffff48';
      c.fillRect((o.x - o.w / 2) * k, (o.z - o.d / 2) * k, o.w * k, o.d * k);
    }
    const spots = game.radar();
    // Homes go under everything else.
    for (const s of spots) if (s.what === 'nest') this.spot(s, k, yaw);
    const color = (i: number) => (game instanceof TeamMini ? TEAMS[game.sides[i]].color : RACERS[i].color);
    c.lineWidth = 5;
    for (const b of [...game.balls].sort((p, q) => Number(p.id === me) - Number(q.id === me))) {
      if (b.state !== 'racing') continue;
      c.fillStyle = color(b.id);
      c.strokeStyle = b.id === me ? '#ffffff' : INK;
      if (b.id === me) this.arrow(b.p.x * k, b.p.z * k, yaw);
      else this.dot(b.p.x * k, b.p.z * k, 10);
      c.stroke();
    }
    for (const s of spots) if (s.what !== 'nest') this.spot(s, k, yaw);
  }

  private dot(x: number, z: number, r: number) {
    this.c.beginPath();
    this.c.arc(x, z, r, 0, Math.PI * 2);
    this.c.fill();
  }
  private arrow(x: number, z: number, yaw: number) {
    const { c } = this;
    c.save();
    c.translate(x, z);
    c.rotate(-yaw);
    c.beginPath();
    c.moveTo(0, 19);
    c.lineTo(13, -13);
    c.lineTo(0, -7);
    c.lineTo(-13, -13);
    c.closePath();
    c.fill();
    c.restore();
  }
  /** One thing that matters in this game, the right way up. */
  private spot(s: Spot, k: number, yaw: number) {
    const { c } = this;
    c.save();
    c.translate(s.x * k, s.z * k);
    c.rotate(Math.PI - yaw);
    c.strokeStyle = INK;
    c.lineWidth = 5;
    switch (s.what) {
      case 'nest':
        c.fillStyle = RACERS[s.of!].color;
        c.globalAlpha = 0.65;
        this.dot(0, 0, 2.7 * k);
        break;
      case 'egg':
        c.fillStyle = s.of ? '#ffc61a' : '#fffaf0';
        this.dot(0, 0, s.of ? 9 : 5);
        break;
      case 'ball':
        c.fillStyle = '#ffffff';
        this.dot(0, 0, 14);
        c.stroke();
        c.fillStyle = INK;
        this.dot(0, 0, 5);
        break;
      case 'bomb':
        c.strokeStyle = '#ff2f1f';
        c.lineWidth = 8;
        c.beginPath();
        c.arc(0, 0, 21, 0, Math.PI * 2);
        c.stroke();
        break;
      case 'crown':
        c.fillStyle = '#ffd21f';
        this.shape([[-15, -8], [-15, -30], [-7, -20], [0, -34], [7, -20], [15, -30], [15, -8]]);
        break;
      case 'hole':
        c.fillStyle = '#ff3b2f';
        this.shape([[-3, 0], [-3, -38], [22, -28], [3, -18], [3, 0]]);
        break;
      case 'flag':
        c.fillStyle = TEAMS[s.of!].color;
        this.shape([[-3, 0], [-3, -38], [22, -28], [3, -18], [3, 0]]);
    }
    c.restore();
  }
  private shape(points: number[][]) {
    const { c } = this;
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.closePath();
    c.stroke();
    c.fill();
  }
}
