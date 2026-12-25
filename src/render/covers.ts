import * as THREE from 'three';
import { Rng } from '../sim/rng';
import { Sample, Track } from '../sim/track';
import { clamp } from '../sim/vec';
import { box, cone, lump, orb, part, prop, tube } from './scenery/kit';
import { KITCHEN } from './scenery/house';
import { EnvironmentId, Theme } from './theme';

/**
 * Things a road runs through: caves, rows of buildings and low bridges, over
 * samples [i0, i1). Nothing here may be drawn closer to the middle of the road
 * than `half`, or lower over it than `high`, because the race code puts its
 * walls and roof there.
 */
export interface Cover {
  kind: 'cave' | 'alley' | 'bridge';
  i0: number;
  i1: number;
  half: number;
  high: number;
}

type Parts = THREE.BufferGeometry[];
/** Builds one house or its like: `w` wide, `h` tall and `d` deep, with its foot at y 0 and its front at z 0, facing +z. */
type Block = (rng: Rng, w: number, h: number, d: number) => Parts;

interface Look {
  /** Cave walls, dark and light, then the outside from its sides to its top. */
  cave: { inside: [string, string]; outside: [string, string]; rough: number; lamp: string; bands?: string[]; growth: (rng: Rng) => Parts };
  block: Block;
  /** How tall blocks are. */
  tall: [number, number];
  /** What blocks stand on, and what fills the row in tight bends. */
  wall: string;
  cap: string;
  bridge: { pier: string; deck: string; rail: string; on: (rng: Rng) => Parts };
}

const TAU = Math.PI * 2;
const gable = (w: number, h: number, d: number) => new THREE.CylinderGeometry(1, 1, d, 3).rotateX(-Math.PI / 2).translate(0, 0.5, 0).scale(w / 1.732, h / 1.5, 1);
const halfOrb = (r: number) => new THREE.SphereGeometry(r, 14, 7, 0, TAU, 0, Math.PI / 2);

/** Rows of lit or shuttered windows on a front at z 0. */
function panes(w: number, from: number, to: number, colors: string[], rng: Rng, size = 1.3, frame = ''): Parts {
  const out: Parts = [];
  const cols = Math.max(1, Math.floor(w / 2.6));
  for (let y = from; y <= to; y += size * 2.3)
    for (let k = 0; k < cols; k++) {
      const x = ((k + 0.5) / cols - 0.5) * (w - 0.6);
      if (frame) out.push(part(box(size + 0.5, size * 1.3 + 0.5, 0.2), frame, { at: [x, y, -0.3] }));
      out.push(part(box(size, size * 1.3, 0.3), rng.pick(colors), { at: [x, y, -0.25] }));
    }
  return out;
}
const body = (w: number, h: number, d: number, color: string) => part(box(w, h, d - 0.35), color, { at: [0, h / 2, -d / 2 - 0.17] });
const door = (color: string, x = 0, h = 3.4) => part(box(1.9, h, 0.3), color, { at: [x, h / 2, -0.24] });

const box3 = (x: number, y: number, z: number, w: number, h: number, d: number, c: string) => part(box(w, h, d), c, { at: [x, y, z] });
const wheels = (xs: number[], z: number, r: number) => xs.flatMap((x) => [-1, 1].map((s) => part(tube(r, r, 0.6, 10), '#2a2f45', { at: [x, r, s * z], turn: [Math.PI / 2, 0, 0] })));

const ROOFS = ['#e8583c', '#4a6fd0', '#7a4fc0', '#2f9a8a'];
const TOYS = ['#ff4d4d', '#3f8bff', '#ffd21f', '#35c46a', '#ff8a1f', '#a45cff'];

const LOOKS: Record<EnvironmentId, Look> = {
  candy: {
    cave: { inside: ['#7a3f24', '#96522f'], outside: ['#8a4a2a', '#ff9ad0'], rough: 0.8, lamp: '#fff04a', growth: (rng) => [part(halfOrb(1.5), rng.pick(['#ff4f9a', '#2bb8ff', '#ffd23f', '#5ee0b0']))] },
    block: (rng, w, h, d) => [
      body(w, h, d, '#b8703c'), part(gable(w, 4, d - 0.4), '#b8703c', { at: [0, h, -d / 2 - 0.2] }), ...[-1, 1].map((s) => part(box(w * 0.68, 0.8, d), '#fff6fa', { at: [s * w * 0.26, h + 2.1, -d / 2], turn: [0, 0, s * -0.76] })),
      box3(0, 0.4, -0.2, w, 0.8, 0.4, '#fff6fa'), door('#ff4f9a'), ...panes(w, h * 0.68, h * 0.68, ['#fff04a'], rng, 1.3, '#ffffff'), ...[-1, 1].map((s) => part(orb(0.6), '#5ee0b0', { at: [s * w * 0.4, h * 0.4, -0.65] })),
    ],
    tall: [7, 11], wall: '#ff9bcf', cap: '#ffffff',
    bridge: { pier: '#ffffff', deck: '#e0a860', rail: '#ff4f9a', on: (rng) => [-6, -2, 2, 6].map((x) => part(halfOrb(1.5), rng.pick(['#ff4f9a', '#2bb8ff', '#ffd23f']), { at: [x, 0, 0] })) },
  },
  jungle: {
    cave: { inside: ['#4a5a44', '#66755a'], outside: ['#7a8468', '#3fae45'], rough: 1.7, lamp: '#c8ff70', growth: (rng) => [part(lump(1.6), rng.pick(['#36b84f', '#6fd046', '#1f9a48']), { size: [1, 0.6, 1] })] },
    block: (rng, w, h, d) => [
      body(w, h * 0.55, d, '#a9ab8a'), body(w * 0.84, h * 0.8, d, '#bfc09a').translate(0, 0, -0.8), body(w * 0.6, h, d, '#cfcda5').translate(0, 0, -1.6), door('#2a3a2a', 0, 4), box3(0, 4.5, -0.25, 3.4, 0.9, 0.5, '#ff7a3d'),
      ...[-0.42, -0.3, 0.34, 0.45].map((x) => part(box(0.35, rng.range(2, 5), 0.2), '#4fb83c', { at: [x * w, h * 0.55 - 1.6, -0.2] })), part(lump(1.8), '#36b84f', { at: [w * 0.3, h * 0.58, -2], size: [1, 0.6, 0.8] }),
    ],
    tall: [9, 16], wall: '#9a9c7c', cap: '#4fb83c',
    bridge: { pier: '#a9ab8a', deck: '#8a5a2e', rail: '#d9b070', on: () => [part(lump(2), '#36b84f', { at: [-5, 0.4, 0], size: [1.3, 0.6, 1] }), part(lump(1.5), '#6fd046', { at: [4, 0.3, 0.6], size: [1.3, 0.6, 1] })] },
  },
  desert: {
    cave: { inside: ['#9a4a30', '#b8603c'], outside: ['#d8643a', '#f7b255'], rough: 1.4, lamp: '#ffe27a', growth: () => [part(tube(0.5, 0.55, 3, 8), '#2f9e5a', { at: [0, 1.4, 0] }), part(orb(0.5), '#38ad66', { at: [0, 2.9, 0] }), part(orb(0.35), '#ff4f9a', { at: [0, 3.4, 0] })] },
    block: (rng, w, h, d) => [
      body(w, h, d, rng.pick(['#f0b070', '#e89a5c', '#f7c890'])), box3(0, h + 0.4, -d / 2 - 0.1, w, 0.8, d - 0.2, '#fff0d0'), door('#1f5fd6'), ...[-0.35, -0.12, 0.12, 0.35].map((x) => part(tube(0.25, 0.25, 0.5, 6), '#8a4a2a', { at: [x * w, h - 1, -0.3], turn: [Math.PI / 2, 0, 0] })),
      ...panes(w, h * 0.62, h * 0.62, ['#1f5fd6'], rng, 1.1, '#fff0d0'), ...(rng.chance(0.4) ? [part(halfOrb(w * 0.34), '#1f9ad8', { at: [0, h + 0.8, -d / 2] })] : []),
    ],
    tall: [8, 14], wall: '#e08a52', cap: '#fff0d0',
    bridge: { pier: '#cf5f3c', deck: '#e07a48', rail: '#f7b255', on: () => [part(lump(1.8, 0), '#c9523a', { at: [-4, 0.5, 0] }), part(lump(1.1, 0), '#f0935a', { at: [3, 0.3, 0.4] })] },
  },
  city: {
    cave: { inside: ['#4a4f74', '#5a6088'], outside: ['#4a3aa8', '#6a3fc0'], rough: 0, lamp: '#19f0ff', bands: ['#4a3aa8', '#54429a'], growth: (rng) => [box3(0, 0.6, 0, 1.6, 1.2, 1.6, rng.pick(['#6d69a0', '#8a86c0']))] },
    block: (rng, w, h, d) => {
      const neon = rng.pick(['#19f0ff', '#ff3fa4', '#ffe14d', '#7dff6a']);
      return [body(w, h + 40, d, rng.pick(['#4a3aa8', '#6a3fc0', '#2f58b8', '#a03a98'])).translate(0, -40, 0), ...panes(w, 6, h - 2, ['#ffe9a0', '#8ff0ff', '#ff9ad8', '#2a1f5a', '#2a1f5a'], rng), door('#1c1440'), box3(0, 4.3, -0.2, w * 0.9, 0.4, 0.4, neon), box3(0, h, -0.2, w, 0.4, 0.4, neon)];
    },
    tall: [16, 38], wall: '#4d4780', cap: '#ffe14d',
    bridge: {
      pier: '#5a5688', deck: '#6d69a0', rail: '#19f0ff',
      on: () => [box3(0, 2, 0, 15, 3.2, 2.6, '#f4f0ff'), box3(0, 2.6, 0, 15.1, 1.1, 2.7, '#ffe9a0'), box3(0, 0.8, 0, 15.1, 0.4, 2.7, '#ff3b7f')],
    },
  },
  atlantis: {
    cave: { inside: ['#2f7f90', '#4a9aa4'], outside: ['#5fb0b0', '#ff8fa8'], rough: 1.5, lamp: '#ffe58a', growth: (rng) => [0, 1, 2].map((k) => part(tube(0.25, 0.45, 2.6, 6), rng.pick(['#ff6f91', '#ff9a4d', '#b76cf0']), { at: [k - 1, 1.2, 0], turn: [0, 0, (1 - k) * 0.35] })) },
    block: (rng, w, h, d) => [
      body(w, h, d, '#7fb8bf').translate(0, 0, -1.4), ...[-0.42, -0.14, 0.14, 0.42].map((x) => part(tube(0.55, 0.65, h, 8), '#f4efdf', { at: [x * w, h / 2, -0.8] })), box3(0, h + 0.5, -d / 2, w, 1.2, d, '#ffbf2e'),
      part(gable(w, 3.4, d - 0.4), '#f4efdf', { at: [0, h + 1.1, -d / 2] }), box3(0, 0.4, -d / 2, w, 0.8, d, '#c9dcd8'), part(orb(0.8), rng.pick(['#ff6f91', '#ffbf2e', '#28b7a6']), { at: [0, h + 2.4, -0.8], size: [1, 1, 0.6] }),
    ],
    tall: [8, 13], wall: '#c9dcd8', cap: '#ffbf2e',
    bridge: { pier: '#f4efdf', deck: '#c9dcd8', rail: '#ffbf2e', on: () => [-5, 0, 5].flatMap((x) => [part(tube(0.5, 0.6, 3.4, 8), '#f4efdf', { at: [x, 1.7, 0] }), part(orb(0.9), '#ffbf2e', { at: [x, 3.9, 0] })]) },
  },
  frost: {
    cave: { inside: ['#5fb4ee', '#8fd4ff'], outside: ['#9fdcff', '#ffffff'], rough: 1.3, lamp: '#ffd08a', growth: () => [part(cone(0.8, 3.8, 5), '#c4ecff', { at: [0, 1.6, 0] }), part(cone(0.5, 2.4, 5), '#9fdcff', { at: [0.8, 1, 0.3], turn: [0, 0, -0.3] })] },
    block: (rng, w, h, d) => [
      body(w, h, d, '#a8683c'), ...Array.from({ length: Math.floor(h / 1.5) }, (_, k) => part(tube(0.3, 0.3, w, 6), '#8f5630', { at: [0, k * 1.5 + 0.8, -0.34], turn: [0, 0, Math.PI / 2] })), part(gable(w, 4.4, d - 0.4), '#a8683c', { at: [0, h, -d / 2 - 0.2] }),
      ...[-1, 1].map((s) => part(box(w * 0.7, 1.3, d), '#ffffff', { at: [s * w * 0.26, h + 2.5, -d / 2], turn: [0, 0, s * -0.79] })), door(rng.pick(['#ff3b5f', '#28268c'])), ...panes(w, h * 0.66, h * 0.66, ['#ffd98a'], rng, 1.2, '#ffffff'),
    ],
    tall: [7, 11], wall: '#a9d8ff', cap: '#ffffff',
    bridge: { pier: '#74c4f7', deck: '#d4f1ff', rail: '#ffffff', on: () => [part(orb(1.7), '#ffffff', { at: [0, 1.4, 0] }), part(orb(1.2), '#ffffff', { at: [0, 3.7, 0] }), part(cone(0.25, 1.3, 6), '#ff8a1f', { at: [0, 3.8, -1.6], turn: [-Math.PI / 2, 0, 0] })] },
  },
  volcano: {
    cave: { inside: ['#3f2a3c', '#5a3f50'], outside: ['#574560', '#6d4a5c'], rough: 1.8, lamp: '#ff7a1f', growth: (rng) => [part(cone(0.7, 3.4, 5), rng.pick(['#ff4fa0', '#b45cff', '#ff8a3d']), { at: [0, 1.4, 0] })] },
    block: (rng, w, h, d) => Array.from({ length: 4 }, (_, k) => {
      const tall = h * rng.range(0.6, 1.15);
      const x = ((k + 0.5) / 4 - 0.5) * w;
      return [part(tube(w * 0.145, w * 0.145, tall + 6, 6), k % 2 ? '#6a5672' : '#574560', { at: [x, tall / 2 - 3, -w * 0.15] }), box3(x, tall / 2, -d / 2 - 1, w * 0.24, tall * 1.1, d - 2, '#4a3a54'), part(tube(w * 0.15, w * 0.15, 0.4, 6), '#ff8a2f', { at: [x, tall * 0.3, -w * 0.16] })];
    }).flat(),
    tall: [11, 22], wall: '#574560', cap: '#ff7a1f',
    bridge: { pier: '#574560', deck: '#6a5672', rail: '#ff8a2f', on: () => [part(orb(2), '#fff0d4', { at: [0, 1.7, 0], size: [1, 0.85, 1] }), box3(0, 0.7, -1.7, 2.2, 1.3, 2.4, '#fff0d4'), ...[-1, 1].flatMap((s) => [part(orb(0.55), '#ff6a1a', { at: [s * 0.9, 1.9, -1.6] }), part(cone(0.5, 3, 6), '#c9a27a', { at: [s * 2, 3.3, 0], turn: [0, 0, s * -0.7] })])] },
  },
  suburb: {
    // A brick tunnel through a grassy hill.
    cave: { inside: ['#b8604a', '#c9705a'], outside: ['#74d45c', '#5cc443'], rough: 0.9, lamp: '#fff3b0', growth: (rng) => [part(lump(1.3), rng.pick(['#3fae45', '#5cc443', '#ff9ac8']), { at: [0, 1.6, 0] }), part(tube(0.25, 0.3, 1.4, 6), '#9a6238', { at: [0, 0.4, 0] })] },
    block: (rng, w, h, d) => {
      if (rng.chance(0.25)) return [body(w, 5, d, '#3f9a48'), ...[-0.33, 0, 0.33].map((x) => part(orb(1.5), '#4fb050', { at: [x * w, 5.2, -1.8] })), ...[-0.3, 0.1, 0.36].map((x, k) => part(orb(0.3), '#ff8ac6', { at: [x * w, 2 + k, -0.35] }))];
      const roof = rng.pick(ROOFS);
      return [
        body(w, h, d, rng.pick(['#ffe9b8', '#ffc4b0', '#bfe3ff', '#ffffff', '#cdeccb', '#e4d0ff'])), part(gable(w, 4.4, d - 0.4), '#ffffff', { at: [0, h, -d / 2 - 0.2] }), ...[-1, 1].map((s) => part(box(w * 0.7, 0.6, d), roof, { at: [s * w * 0.26, h + 2.4, -d / 2], turn: [0, 0, s * -0.79] })),
        door(roof, -w * 0.25), box3(-w * 0.25, 3.9, -0.2, 2.8, 0.4, 0.4, '#ffffff'), ...panes(w, h * 0.66, h * 0.66, ['#8fdcff'], rng, 1.3, '#ffffff'), box3(w * 0.2, 1.9, -0.25, 2.2, 1.8, 0.3, '#8fdcff'), box3(w * 0.2, 0.8, -0.25, 2.6, 0.7, 0.45, '#ff8ac6'),
      ];
    },
    tall: [8, 12], wall: '#ffffff', cap: '#3f9a48',
    bridge: { pier: '#c9705a', deck: '#c9cedb', rail: '#ffffff', on: () => [box3(0, 2.5, 0, 11, 3.6, 2.8, '#ffc31f'), box3(0, 3.1, 0, 10, 1.2, 2.9, '#8fdcff'), box3(0, 1.4, 0, 11.1, 0.3, 2.9, '#2a2f45'), ...wheels([-3.4, 3.4], 1.3, 0.9)] },
  },
  house: {
    // A fort made of blankets.
    cave: { inside: ['#b04a5c', '#c45a6a'], outside: ['#ff6f91', '#ff8aa8'], rough: 0.35, lamp: '#ffe98a', bands: ['#ff6f91', '#ff6f91', '#fff4e0', '#5a8fe8', '#fff4e0'], growth: (rng) => [box3(0, 0.8, 0, 2.6, 1.5, 1.8, rng.pick(TOYS)), ...[-0.7, 0.7].map((x) => part(tube(0.4, 0.4, 0.4, 8), '#ffffff', { at: [x, 1.7, 0] }))] },
    // Books stood on end.
    block: (rng, w, h, d) => {
      const out: Parts = [];
      for (let x = -w / 2; x < w / 2 - 0.4; ) {
        const t = Math.min(w / 2 - x, rng.range(1.3, 2.8));
        const c = rng.pick(['#e8485a', '#3f8bff', '#ffd21f', '#35a86a', '#8a5cf0', '#ff8a3d', '#2a3f6a', '#fff0d8']);
        const tall = h * rng.range(0.75, 1.1);
        out.push(box3(x + t / 2, tall / 2, -d / 2 - 0.15, t * 0.94, tall, d - 0.3, c), ...[0.18, 0.8].map((y) => box3(x + t / 2, tall * y, -0.12, t * 0.95, 0.5, 0.2, '#ffe9b0')));
        x += t;
      }
      return out;
    },
    tall: [12, 19], wall: '#c98a4b', cap: '#ffe9b0',
    // A ruler on two stacks, with a toy train.
    bridge: {
      pier: '#3f8bff', deck: '#ffd98a', rail: '#e0a850',
      on: () => [box3(4, 2, 0, 5, 2.2, 2.2, '#35a86a'), box3(6, 3.6, 0, 2.2, 2.6, 2.4, '#ff4d4d'), part(tube(0.5, 0.7, 1.6, 8), '#3a3f55', { at: [2.6, 3.8, 0] }), box3(-1.4, 1.8, 0, 4.4, 1.8, 2.2, '#3f8bff'), box3(-6.6, 1.8, 0, 4.4, 1.8, 2.2, '#ffd21f'), ...wheels([-8, -5.2, -2.8, 0, 2.6, 5.6], 1.1, 0.8)],
    },
  },
  haunted: {
    cave: { inside: ['#3f3666', '#554a80'], outside: ['#5a5390', '#4a8f6a'], rough: 1.6, lamp: '#9dff5a', growth: () => [part(orb(1), '#ff8a1f', { at: [0, 0.8, 0], size: [1.2, 0.9, 1.2] }), part(tube(0.15, 0.2, 0.7, 5), '#4f9a3a', { at: [0, 1.9, 0] })] },
    block: (rng, w, h, d) => {
      const lean = rng.range(0, 0.05);
      return [
        body(w * 0.94, h, d, rng.pick(['#6b5a9a', '#7a68ac', '#5a4c88'])), part(cone(1, 1, 4), '#352a5c', { at: [0, h + h * 0.24, -d / 2], turn: [0, Math.PI / 4, 0], size: [w * 0.66, h * 0.5, d * 0.68] }), door('#241c40', 0, 3.8),
        ...panes(w, 5.6, h - 1.4, ['#9dff5a', '#ff9a2f', '#241c40'], rng, 1.2, '#352a5c'), part(box(w * 0.3, h * 0.35, d * 0.4), '#7a68ac', { at: [w * 0.22, h * 1.1, -d * 0.6], turn: [0, 0, -lean] }),
      ];
    },
    tall: [10, 17], wall: '#6d6890', cap: '#9dff5a',
    bridge: { pier: '#6a6390', deck: '#8a83b0', rail: '#2a2148', on: () => [-5, 0, 5].flatMap((x, k) => [part(orb(1.2), k % 2 ? '#ff7a0f' : '#ff8a1f', { at: [x, 1, 0], size: [1.2, 0.95, 1.2] }), box3(x, 0.9, -1.35, 1, 0.35, 0.3, '#fff06a')]) },
  },
  moon: {
    cave: { inside: ['#5a4c98', '#7466b8'], outside: ['#9a8cd8', '#c8c0f8'], rough: 1.6, lamp: '#5fe0f0', growth: (rng) => [part(cone(0.7, 3.6, 5), rng.pick(['#5fe0f0', '#ff5fd0', '#9dff6a']), { at: [0, 1.5, 0] })] },
    block: (rng, w, h, d) => [
      body(w, h, d, '#f4f6ff'), box3(0, h * 0.34, -0.22, w, 0.6, 0.4, '#ff5fd0'), box3(0, h - 0.4, -0.22, w, 0.8, 0.4, '#aab4d8'), part(tube(1.5, 1.5, 0.3, 14), '#5a6088', { at: [0, 1.9, -0.2], turn: [Math.PI / 2, 0, 0] }),
      ...[-0.3, 0, 0.3].map((x) => part(tube(0.9, 0.9, 0.3, 12), rng.pick(['#ffe98a', '#5fe0f0']), { at: [x * w, h * 0.66, -0.2], turn: [Math.PI / 2, 0, 0] })), part(halfOrb(Math.min(w, d) * 0.42), rng.pick(['#5fe0f0', '#ffb84a']), { at: [0, h, -d / 2] }),
      part(tube(0.15, 0.15, 5, 5), '#aab4d8', { at: [w * 0.38, h + 2.4, -d * 0.7] }), part(orb(0.5), '#ff3b5f', { at: [w * 0.38, h + 5, -d * 0.7] }),
    ],
    tall: [8, 13], wall: '#aab4d8', cap: '#ff5fd0',
    bridge: { pier: '#f4f6ff', deck: '#aab4d8', rail: '#ff5fd0', on: () => [part(orb(3.4), '#aab4d8', { at: [0, 2.2, 0], size: [1, 0.3, 1] }), part(halfOrb(1.7), '#8affc8', { at: [0, 2.8, 0] }), ...[-1, 1].map((s) => part(tube(0.2, 0.2, 2, 5), '#5a6088', { at: [s * 1.6, 0.9, 0], turn: [0, 0, s * 0.3] }))] },
  },
  funfair: {
    cave: { inside: ['#c43a50', '#e04a60'], outside: ['#ff4d5f', '#ffd21f'], rough: 0, lamp: '#ffe98a', bands: ['#ff4d5f', '#ff4d5f', '#fff8ec', '#fff8ec'], growth: (rng) => [part(orb(1), rng.pick(['#ff4d5f', '#ffd21f', '#3fc8ff', '#5fe08a']), { at: [0, 2.6, 0], size: [1, 1.2, 1] }), part(tube(0.06, 0.06, 1.8, 4), '#ffffff', { at: [0, 0.6, 0] })] },
    block: (rng, w, h, d) => {
      const c = rng.pick(['#ff4d5f', '#3f8bff', '#a45cff', '#2fb87a']);
      return [
        body(w, h, d, '#fff8ec').translate(0, 0, -1.6), box3(0, 1.4, -1, w, 2.8, 1.6, c), ...Array.from({ length: 6 }, (_, k) => part(box(w / 6, 0.4, 3.2), k % 2 ? '#fff8ec' : c, { at: [((k + 0.5) / 6 - 0.5) * w, h * 0.78, -1.75], turn: [0.45, 0, 0] })),
        ...[-0.3, 0, 0.3].map((x) => part(orb(0.8), rng.pick(['#ffd21f', '#3fc8ff', '#ff8ae0', '#5fe08a']), { at: [x * w, 3.7, -1.1] })), ...Array.from({ length: 5 }, (_, k) => part(orb(0.4), k % 2 ? '#ffd21f' : '#ff8ae0', { at: [((k + 0.5) / 5 - 0.5) * w, h, -1.4] })), part(cone(w * 0.5, 3.6, 8), c, { at: [0, h + 1.6, -d / 2 - 1] }),
      ];
    },
    tall: [7, 10], wall: '#ff8ae0', cap: '#ffd21f',
    // A coaster going over.
    bridge: { pier: '#ffffff', deck: '#ff5fa8', rail: '#ffd21f', on: () => [-5.4, 0, 5.4].flatMap((x, k) => [box3(x, 1.7, 0, 4.4, 1.8, 2.4, ['#3fc8ff', '#5fe08a', '#ff4d5f'][k]), part(orb(0.7), '#ffd0a0', { at: [x, 3.2, 0] }), ...wheels([x - 1.4, x + 1.4], 1.1, 0.7)]) },
  },
};

/** The kitchen has groceries where the living room has books. */
const pantry: Block = (rng, w, h, d) => {
  const out: Parts = [];
  for (const s of [-1, 1]) {
    const x = (s * w) / 4;
    const c = rng.pick(['#ff4d4d', '#7a4fe0', '#1f9ad8', '#35b86a', '#ff8a1f']);
    const tall = h * rng.range(0.6, 1);
    if (rng.chance(0.55)) out.push(box3(x, tall / 2, -d / 2 - 0.15, w * 0.46, tall, d - 0.3, c), part(tube(w * 0.18, w * 0.18, 0.2, 16), '#ffffff', { at: [x, tall * 0.42, -0.14], turn: [Math.PI / 2, 0, 0] }), box3(x, tall * 0.8, -0.14, w * 0.38, tall * 0.13, 0.2, '#ffe14d'));
    else out.push(part(tube(w * 0.23, w * 0.23, tall * 0.8, 16), '#dfe6f0', { at: [x, tall * 0.4, -w * 0.24] }), part(tube(w * 0.236, w * 0.236, tall * 0.5, 16), c, { at: [x, tall * 0.4, -w * 0.24] }), part(tube(w * 0.24, w * 0.24, 0.5, 16), '#aab4c8', { at: [x, tall * 0.8, -w * 0.245] }));
  }
  return out;
};

const at = (s: Sample, lat: number, up: number): [number, number, number] => [s.p.x + s.r.x * lat + s.n.x * up, s.p.y + s.r.y * lat + s.n.y * up, s.p.z + s.r.z * lat + s.n.z * up];

/** Triangles with a flat colour each. */
class Shell {
  pos: number[] = [];
  col: number[] = [];
  quad(a: number[], b: number[], c: number[], d: number[], color: THREE.Color, k = 1) {
    this.pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i++) this.col.push(color.r * k, color.g * k, color.b * k);
  }
  mesh() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  }
}

/** Places a shape built around the origin at a point beside the road, facing it. */
function set(parts: Parts, s: Sample, lat: number, up: number, yaw: number): Parts {
  const [x, y, z] = at(s, lat, up);
  return parts.map((g) => g.rotateY(yaw).translate(x, y, z));
}

function cave(c: Cover, S: Sample[], look: Look, theme: Theme, rng: Rng, shell: Shell, solid: Parts, lit: Parts) {
  const { inside, outside, rough, lamp, bands, growth } = look.cave;
  const [in0, in1, side, top] = [...inside, ...outside].map((v) => new THREE.Color(v));
  const stripes = bands?.map((v) => new THREE.Color(v));
  const { half, high } = c;
  // From the left foot over the top to the right foot. The inner line never enters the clear space.
  const inner: [number, number][] = [[-half, -0.9], [-half, high * 0.5], [-half, high], [-half * 0.55, high + 1.5], [0, high + 2], [half * 0.55, high + 1.5], [half, high], [half, high * 0.5], [half, -0.9]];
  const thick = 2.4 + rough;
  const outer: [number, number][] = [[-half - thick - rough, -2.6], [-half - thick - rough * 0.8, high * 0.5], [-half - thick + 0.6, high + 1], [-half * 0.6, high + 3 + thick * 0.5], [0, high + 3.4 + thick * 0.6], [half * 0.6, high + 3 + thick * 0.5], [half + thick - 0.6, high + 1], [half + thick + rough * 0.8, high * 0.5], [half + thick + rough, -2.6]];
  const K = inner.length;
  const step = rough > 0.5 ? 3 : 1;
  const rows: { s: Sample; i: number; a: [number, number, number][]; b: [number, number, number][] }[] = [];
  for (let i = c.i0; ; i = Math.min(i + step, c.i1 - 1)) {
    const s = S[i];
    const out = (v: number, sign: number) => v + sign * rng.range(0, 1) * rough;
    rows.push({
      s, i,
      a: inner.map(([x, y]) => at(s, Math.abs(x) >= half ? out(x, Math.sign(x) * 0.3) : x, y > high ? out(y, 0.4) : y)),
      b: outer.map(([x, y], k) => at(s, out(x, Math.sign(x) * 0.9), k && k < K - 1 ? out(y, 0.9) : y)),
    });
    if (i >= c.i1 - 1) break;
  }
  rows.forEach((r, n) => {
    const q = rows[n + 1];
    if (!q) return;
    for (let k = 0; k < K - 1; k++) {
      shell.quad(r.a[k], q.a[k], q.a[k + 1], r.a[k + 1], (n + k) % 2 ? in0 : in1);
      const up = Math.min(k, K - 2 - k) / 3;
      const paint = stripes ? stripes[Math.floor(r.i / 2) % stripes.length] : up > 0.5 ? top : side;
      shell.quad(r.b[k], q.b[k], q.b[k + 1], r.b[k + 1], paint, rough ? 0.88 + 0.16 * rng.next() : 1);
    }
    shell.quad(r.a[0], q.a[0], q.b[0], r.b[0], side, 0.7);
    shell.quad(r.a[K - 1], q.a[K - 1], q.b[K - 1], r.b[K - 1], side, 0.7);
  });
  // Mouths, with a bright rim so the way in is plain to see.
  const rim = new THREE.Color(theme.edge);
  for (const [r, dir] of [[rows[0], -1], [rows[rows.length - 1], 1]] as const)
    for (let k = 0; k < K - 1; k++) {
      const push = (p: number[]) => [p[0] + r.s.t.x * dir * 0.3, p[1] + r.s.t.y * dir * 0.3, p[2] + r.s.t.z * dir * 0.3];
      const mix = (k2: number, u: number) => r.a[k2].map((v, j) => v + (r.b[k2][j] - v) * u);
      shell.quad(r.a[k], r.a[k + 1], r.b[k + 1], r.b[k], k > 1 && k < K - 3 ? top : side, 0.92);
      shell.quad(push(r.a[k]), push(r.a[k + 1]), push(mix(k + 1, 0.28)), push(mix(k, 0.28)), rim);
    }
  for (let i = c.i0 + 5; i < c.i1 - 3; i += 9) lit.push(...set([part(orb(0.75), lamp, { size: [1, 0.7, 1] })], S[i], 0, high + 1.3, 0));
  for (let i = c.i0 + 2; i < c.i1 - 2; i += 3) {
    if (rng.chance(0.35)) continue;
    const u = rng.range(-0.75, 0.75);
    solid.push(...set(growth(rng), S[i], u * half, high + 3.1 + thick * 0.55 - Math.abs(u) * 0.9, rng.range(0, TAU)));
  }
}

function alley(c: Cover, S: Sample[], look: Look, block: Block, rng: Rng, solid: Parts) {
  const { half } = c;
  for (const side of [-1, 1]) {
    let i = c.i0;
    while (i < c.i1 - 1) {
      const straight = (n: number) => {
        for (let j = i; j < Math.min(i + n, c.i1); j++) if (Math.abs(S[j].k) > 0.016) return false;
        return true;
      };
      const wide = i + 7 <= c.i1 && straight(8);
      const n = Math.min(wide ? rng.int(7, 9) : 2, c.i1 - 1 - i);
      if (n < 1) break;
      const s = S[Math.min(c.i1 - 1, i + Math.floor(n / 2))];
      // Blocks turn their front to the road. Positive curvature bends right, so there the right side is the inside.
      const yaw = s.heading + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
      const bend = s.k * side;
      const w = n * (1 - bend * half);
      // A flat front would cut the inside of a corner, so it stands back a little.
      const back = 0.05 + Math.max(0, bend) * n * n * 0.25 + (wide ? 0.25 : 0);
      if (wide) {
        const h = rng.range(...look.tall);
        const d = rng.range(6, 8);
        solid.push(...set([...block(rng, w * 0.97, h, d), box3(0, -1.6, -d / 2, w * 1.02, 3.4, d, look.wall), part(cone(w * 0.62, 7, 4), look.wall, { at: [0, -6.6, -d / 2], turn: [Math.PI, Math.PI / 4, 0] })], s, side * (half + back), 0, yaw));
      } else {
        const len = Math.max(0.6, w * 1.12 + 0.15);
        const h = 7 + (Math.floor(i / 2) % 2);
        solid.push(...set([box3(0, h / 2 - 1.5, -0.9, len, h + 3, 1.7, look.wall), box3(0, h + 0.3, -0.9, len, 0.7, 1.7, look.cap)], s, side * (half + back), 0, yaw));
      }
      i += n;
    }
  }
}

function bridge(c: Cover, S: Sample[], look: Look, rng: Rng, solid: Parts) {
  const s = S[Math.floor((c.i0 + c.i1 - 1) / 2)];
  const deep = Math.max(3.4, c.i1 - c.i0);
  // Level, so on a slope or a banked bend it has to sit higher to keep the same head room.
  const y = c.high + Math.abs(s.slope) * deep * 0.5 + Math.abs(s.r.y) * c.half + 0.1;
  const { pier, deck, rail, on } = look.bridge;
  const span = c.half + 11;
  const lift = Math.abs(s.r.y) * c.half;
  const parts = [
    box3(0, y + 0.8, 0, span * 2, 1.6, deep, deck),
    ...[-1, 1].flatMap((z) => [box3(0, y + 2.8, (z * (deep - 0.4)) / 2, span * 2, 0.35, 0.35, rail), ...Array.from({ length: 9 }, (_, k) => box3(((k + 0.5) / 9 - 0.5) * span * 2, y + 2.2, (z * (deep - 0.4)) / 2, 0.35, 1.4, 0.35, rail))]),
    ...[-1, 1].flatMap((x) => [
      box3(x * (c.half + 1.6 + lift), y / 2 - 5, 0, 2.4, y + 10, deep * 0.8, pier), box3(x * (c.half + 1.6 + lift), y - 0.5, 0, 3, 1, deep * 0.96, rail), box3(x * (span - 1.4), y / 2 - 5, 0, 2.4, y + 10, deep * 0.8, pier),
      // Striped, because people do drive into these.
      ...[1.2, 3.2].map((h) => box3(x * (c.half + 1.6 + lift), h, 0, 2.5, 0.9, deep * 0.82, rail)),
    ]),
    ...on(rng).map((g) => g.translate(0, y + 1.6, 0)),
  ];
  solid.push(...set(parts, { ...s, n: { x: 0, y: 1, z: 0 } }, 0, 0, s.heading));
}

/** Everything the road runs through or under, dressed for the environment. */
export function covers(track: Track & { covers?: Cover[] }, theme: Theme): THREE.Object3D {
  const group = new THREE.Group();
  const rng = new Rng(track.seed ^ 0xc07e);
  const look = LOOKS[theme.env];
  const block = theme.name === KITCHEN ? pantry : look.block;
  const shell = new Shell();
  const solid: Parts = [];
  const lit: Parts = [];
  for (const c of track.covers ?? []) {
    if (clamp(c.i1, 0, track.samples.length) - c.i0 < 2) continue;
    if (c.kind === 'cave') cave(c, track.samples, look, theme, rng, shell, solid, lit);
    else if (c.kind === 'alley') alley(c, track.samples, look, block, rng, solid);
    else bridge(c, track.samples, look, rng, solid);
  }
  if (shell.pos.length) group.add(shell.mesh());
  if (solid.length) group.add(new THREE.Mesh(prop(...solid), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  if (lit.length) group.add(new THREE.Mesh(prop(...lit), new THREE.MeshBasicMaterial({ vertexColors: true })));
  return group;
}
