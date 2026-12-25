import { SkinId } from '../racers';

/** Which way a flat picture of a car is seen. Across is z with the nose to the right, or x for the ends. Up is y, or x from above. */
export type Side = 'top' | 'side' | 'end';
type Ctx = CanvasRenderingContext2D;

function star(c: Ctx, x: number, y: number, size: number, turn = Math.PI / 2) {
  c.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = (k * Math.PI) / 5 + turn;
    const r = k % 2 ? size * 0.44 : size;
    c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  c.fill();
}
function heart(c: Ctx, x: number, y: number, s: number, turn: number) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.beginPath();
  c.moveTo(0, -s);
  c.bezierCurveTo(-s * 1.7, s * 0.1, -s * 0.9, s * 1.3, 0, s * 0.45);
  c.bezierCurveTo(s * 0.9, s * 1.3, s * 1.7, s * 0.1, 0, -s);
  c.fill();
  c.restore();
}
/** Staggered spots over the whole view. */
function scatter(gapX: number, gapY: number, lift: number, draw: (x: number, y: number) => void) {
  for (let i = -5; i <= 5; i++) for (let j = -4; j <= 4; j++) draw(i * gapX + (j % 2 ? gapX / 2 : 0), j * gapY + lift);
}

/** Paints a skin in car units (a car is about 3 long and 2 high), with the accent already set as the fill. */
export const paintSkin: Record<SkinId, (c: Ctx, side: Side) => void> = {
  plain() {},
  star(c, side) {
    if (side === 'side') c.fillRect(-1.6, -0.42, 3.2, 0.13);
    else if (side === 'end') c.fillRect(-0.2, -1.1, 0.4, 2.2);
    else {
      c.fillRect(-1.6, -0.52, 3.2, 0.1);
      c.fillRect(-1.6, 0.42, 3.2, 0.1);
      star(c, -0.17, 0, 0.38, Math.PI);
      star(c, 1.0, 0, 0.3, 0);
    }
  },
  stripes(c, side) {
    for (let x = -1.5; x < 1.6; x += 0.42) c.fillRect(x, -1.1, 0.2, 2.2);
    if (side === 'end') c.fillRect(-0.1, -1.1, 0.2, 2.2);
  },
  dots(c, side) {
    scatter(0.44, 0.38, side === 'top' ? 0 : -0.1, (x, y) => {
      c.beginPath();
      c.arc(x, y, 0.115, 0, 7);
      c.fill();
    });
  },
  zigzag(c, side) {
    const mid = side === 'top' ? 0 : -0.1;
    const half = side === 'top' ? 0.16 : 0.09;
    c.beginPath();
    for (let i = -8; i <= 8; i++) c.lineTo(i * 0.2, mid + half + (i % 2 ? 0.12 : -0.12));
    for (let i = 8; i >= -8; i--) c.lineTo(i * 0.2, mid - half + (i % 2 ? 0.12 : -0.12));
    c.fill();
  },
  flames(c, side) {
    if (side === 'end') return c.fillRect(-1.6, -1.1, 3.2, 0.75);
    // Tongues licking back from the nose, round between them and curling to a point.
    const lick = (low: number, high: number, tips: [tip: number, dip: number][]) => {
      const h = (high - low) / tips.length;
      let from = 1.1;
      c.beginPath();
      c.moveTo(1.8, high);
      c.lineTo(from, high);
      tips.forEach(([tip, dip], i) => {
        const y = high - h * i;
        c.bezierCurveTo(from, y - h * 0.35, tip + 0.55, y - h * 0.75, tip, y - h * 0.05);
        c.bezierCurveTo(tip + 0.3, y - h * 1.25, dip, y - h * 0.55, dip, y - h);
        from = dip;
      });
      c.lineTo(1.8, low);
      c.fill();
    };
    if (side === 'top') lick(-0.85, 0.85, [[-0.2, 0.75], [-1.1, 0.5], [-0.75, 0.6], [-0.1, 1]]);
    else lick(-0.75, 0.32, [[-0.3, 0.6], [-1.2, 0.35], [-0.45, 0.7]]);
  },
  checks(c, side) {
    const s = 0.2;
    const [low, high] = side === 'top' ? [-2, 1] : [-3, 0];
    for (let i = -8; i < 8; i++) for (let j = low; j <= high; j++) if ((i + j) & 1) c.fillRect(i * s, j * s, s, s);
  },
  hearts(c, side) {
    scatter(0.56, 0.44, -0.05, (x, y) => heart(c, x, y, 0.13, side === 'top' ? -Math.PI / 2 : 0));
  },
  camo(c, side) {
    const blob = (x: number, y: number, s: number, turn: number) => {
      c.beginPath();
      c.ellipse(x, y, 0.34 * s, 0.17 * s, turn, 0, 7);
      c.fill();
      c.beginPath();
      c.ellipse(x + 0.2 * s, y + 0.12 * s, 0.22 * s, 0.13 * s, turn + 0.9, 0, 7);
      c.fill();
    };
    const spots = [[-1.35, 0.3, 1], [-0.75, -0.3, 1.2], [-0.35, 0.45, 0.9], [0.15, -0.05, 1.1], [0.6, 0.5, 1], [0.95, -0.35, 1.2], [1.35, 0.15, 0.9], [-1.3, -0.65, 1], [0.15, -0.75, 1], [-0.7, 0.85, 1.1], [1.2, 0.9, 1]];
    spots.forEach(([x, y, s], i) => {
      c.globalAlpha = i % 2 ? 0.85 : 0.4;
      blob(x, y + (side === 'side' ? -0.1 : 0), s, i * 0.8);
    });
    c.globalAlpha = 1;
  },
};
