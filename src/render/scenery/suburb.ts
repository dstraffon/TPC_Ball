import * as THREE from 'three';
import { Solid, Stage, Stamp, box, canvasTexture, cone, lump, orb, part, prop, tube } from './kit';

/** One block of houses, streets included. */
const BLOCK = 84;
const LAWN = '#63c74d';

/** Streets, pavements, driveways and mown lawns for one block. The middle of the picture is the middle of the block. */
const plan = () =>
  canvasTexture(1024, 1024, (c) => {
    const m = 1024 / BLOCK;
    const rect = (color: string, x: number, z: number, w: number, d: number) => {
      c.fillStyle = color;
      c.fillRect((x + BLOCK / 2) * m, (z + BLOCK / 2) * m, w * m, d * m);
    };
    rect('#6d7484', -42, -42, 84, 84);
    rect('#e8e2d4', -35, -35, 70, 70);
    rect(LAWN, -33, -33, 66, 66);
    for (let k = -33; k < 33; k += 6) rect('#74d45c', k, -33, 3, 66);
    for (const s of [-1, 1]) {
      for (const x of [-26, 16]) rect('#d9d3c6', x, s > 0 ? 24 : -35, 7, 11);
      for (const x of [-13, 29]) rect('#f0d9b0', x, s > 0 ? 26 : -35, 2, 9);
    }
    // The street is split over opposite edges, so its middle line is too.
    for (let k = -40; k < 40; k += 8)
      for (const e of [-42, 41.6]) {
        rect('#ffffff', k, e, 4, 0.4);
        rect('#ffffff', e, k, 0.4, 4);
      }
    for (const e of [-34, 33]) for (let k = -30; k < 30; k += 5) rect('#cfc8b8', e, k, 1, 0.3);
  });

/** Rows of bright houses with gardens, pools and an ice cream van, all seen from the air. */
export function suburb(stage: Stage) {
  const { rng, theme } = stage;
  stage.relief = (x, z, d) => stage.noise(x, z, 130) * 2 + Math.max(0, d - 120) * 0.12;
  const map = plan();
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  map.offset.set(0.5, 0.5);
  stage.terrain(() => new THREE.Color('#ffffff'), new THREE.MeshLambertMaterial({ vertexColors: true, map }), { cell: 14, tile: BLOCK });

  stage.pillars(prop(part(tube(0.8, 0.8, 1, 10).translate(0, 0.5, 0), '#c9cedb'), part(box(5, 0.03, 2), '#9aa3b8', { at: [0, 0.98, 0] }), part(tube(1.5, 1.5, 0.12, 10), '#ffcf3a', { at: [0, 0.12, 0] })));

  // Walls and roofs take a tint each, so they are separate shapes from the details.
  const gable = (w: number, h: number, d: number) => new THREE.CylinderGeometry(1, 1, d, 3).rotateX(-Math.PI / 2).translate(0, 0.5, 0).scale(w / 1.732, h / 1.5, 1);
  const walls = prop(part(box(15, 19, 14), '#ffffff', { at: [2, 1.5, 0] }), part(box(9, 14.5, 12), '#f1ede4', { at: [-9, -0.75, 1] }), part(gable(15, 7, 13.8), '#ffffff', { at: [2, 11, 0] }));
  const roof = prop(
    ...[-1, 1].map((s) => part(box(10.6, 0.9, 16), '#ffffff', { at: [2 + s * 4.1, 14.4, 0], turn: [0, 0, s * -0.74] })),
    ...[-1, 1].map((s) => part(box(9.8, 0.8, 7.6), '#dddddd', { at: [-9, 8, 1 + s * 3.2], turn: [s * 0.5, 0, 0] })),
  );
  const glass = '#8fdcff';
  const windowAt = (x: number, y: number, z = 7) => [part(box(3.2, 3.4, 0.3), '#ffffff', { at: [x, y, z] }), part(box(2.5, 2.7, 0.4), glass, { at: [x, y, z + 0.02] }), part(box(0.25, 2.7, 0.5), '#ffffff', { at: [x, y, z + 0.02] })];
  const details = prop(
    part(box(2.6, 5, 0.4), '#ff5a3c', { at: [4.5, 2.5, 7] }),
    part(lump(0.25, 0), '#ffd23f', { at: [5.4, 2.4, 7.3] }),
    part(box(4.6, 0.4, 3), '#ffffff', { at: [4.5, 6, 8.2] }),
    ...[2.6, 6.4].map((x) => part(tube(0.2, 0.2, 6, 6), '#ffffff', { at: [x, 3, 9.4] })),
    part(box(6.4, 4.6, 0.4), '#ffffff', { at: [-9, 2.3, 7] }),
    ...[1, 2.2, 3.4].map((y) => part(box(5.8, 0.15, 0.5), '#c9cedb', { at: [-9, y, 7] })),
    ...windowAt(-1.5, 3.2), ...windowAt(-1.5, 8.6), ...windowAt(5.5, 8.6), ...windowAt(2, 12.4),
    ...windowAt(-1.5, 8.6, -7), ...windowAt(5.5, 8.6, -7), ...windowAt(2, 3, -7),
    part(box(2, 6, 2), '#c9603c', { at: [6.6, 16, -3] }),
    part(box(2.5, 0.6, 2.5), '#8a3f2a', { at: [6.6, 19, -3] }),
  );
  const pool = prop(part(tube(6, 6, 0.6, 20), '#fff4e0', { at: [0, 0.3, 0], size: [1.3, 1, 0.8] }), part(tube(5.2, 5.2, 0.5, 20), '#2fc8f0', { at: [0, 0.42, 0], size: [1.3, 1, 0.8] }), part(new THREE.TorusGeometry(0.9, 0.35, 6, 14).rotateX(Math.PI / 2), '#ff5fa8', { at: [2, 0.9, 1] }), part(box(1, 0.2, 3), '#ffffff', { at: [-7, 1.3, 0], turn: [0, Math.PI / 2, 0] }));
  const trampoline = prop(part(tube(3.4, 3.4, 0.3, 18), '#2a2f55', { at: [0, 1.6, 0] }), part(new THREE.TorusGeometry(3.4, 0.35, 6, 20).rotateX(Math.PI / 2), '#3f8bff', { at: [0, 1.7, 0] }), ...[0, 1, 2, 3].map((k) => part(tube(0.15, 0.15, 1.6, 5), '#aab2c8', { at: [Math.cos(k * 1.57) * 3.2, 0.8, Math.sin(k * 1.57) * 3.2] })));
  const swings = prop(...[-1, 1].flatMap((s) => [part(tube(0.18, 0.18, 6.4, 5), '#ff5a3c', { at: [s * 4, 3, 1.2], turn: [-0.38, 0, 0] }), part(tube(0.18, 0.18, 6.4, 5), '#ff5a3c', { at: [s * 4, 3, -1.2], turn: [0.38, 0, 0] })]), part(tube(0.2, 0.2, 8.6, 6), '#ff5a3c', { at: [0, 6, 0], turn: [0, 0, Math.PI / 2] }), ...[-1.8, 1.8].flatMap((x) => [part(box(1.6, 0.2, 0.7), '#ffd23f', { at: [x, 1.6, 0] }), part(box(0.08, 4.4, 0.08), '#ffffff', { at: [x - 0.7, 3.8, 0] }), part(box(0.08, 4.4, 0.08), '#ffffff', { at: [x + 0.7, 3.8, 0] })]));
  const barbecue = prop(part(orb(1.2), '#e8412f', { at: [0, 2.4, 0], size: [1, 0.8, 1] }), ...[0, 2.1, 4.2].map((a) => part(tube(0.12, 0.12, 2.4, 5), '#3a3f55', { at: [Math.cos(a) * 0.7, 1.1, Math.sin(a) * 0.7] })), part(tube(0.1, 0.1, 3.4, 6), '#ffffff', { at: [4, 1.7, 0] }), part(cone(3, 1.4, 8), '#ffd23f', { at: [4, 4, 0] }), part(tube(1.6, 1.6, 0.2, 10), '#ffffff', { at: [4, 1.6, 0] }));
  const extras: [THREE.BufferGeometry, Stamp[]][] = [[pool, []], [trampoline, []], [swings, []], [barbecue, []]];

  const homes: Stamp[] = [];
  const fences: Stamp[] = [];
  const hedges: Stamp[] = [];
  const lamps: Stamp[] = [];
  const boxes: Stamp[] = [];
  const parked: Stamp[] = [];
  const trees: Stamp[] = [];
  const HOUSE: Solid[] = [[-14, 0, -9, 11, 20, 10]];
  const TREE: Solid[] = [[-4, 0, -4, 4, 13, 4]];
  const paint = ['#ff5a4d', '#3f8bff', '#ffd23f', '#ffffff', '#35c08a', '#ff8ac6'];
  const reach = 165;
  const { x0, x1, z0, z1 } = stage.box;
  const plant = (x: number, z: number, s = rng.range(0.8, 1.35)) => {
    const y = stage.ground(x, z);
    if (stage.fits(TREE, x, y, z, 0, s).ok) trees.push({ x, y: y - 0.4, z, yaw: rng.range(0, 6), s, tint: rng.pick(['#3fae45', '#5cc443', '#2f9a58', '#8fd03f', '#ff9ac8']) });
  };
  for (let bx = Math.floor((x0 - reach) / BLOCK) * BLOCK; bx < x1 + reach; bx += BLOCK)
    for (let bz = Math.floor((z0 - reach) / BLOCK) * BLOCK; bz < z1 + reach; bz += BLOCK) {
      if (stage.dist(bx, bz) > reach) continue;
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const front = sz > 0 ? 0 : Math.PI;
        // Garages line up with the driveways in the picture.
        const x = bx + (sz > 0 ? (sx < 0 ? -13.5 : 28.5) : sx < 0 ? -31.5 : 10.5);
        const z = bz + sz * 18;
        const y = Math.min(stage.ground(x - 10, z), stage.ground(x + 10, z), stage.ground(x, z)) + 0.6;
        const garage = x + (sz > 0 ? -9 : 9);
        if (stage.fits(HOUSE, x, y, z, front).ok) {
          homes.push({ x, y, z, yaw: front });
          if (rng.chance(0.6)) parked.push({ x: garage, y: stage.ground(garage, z + sz * 11.5) + 0.2, z: z + sz * 11.5, yaw: rng.pick([0, Math.PI]), s: 1.1, tint: rng.pick(paint) });
        } else plant(x, z);
        boxes.push({ x: garage + 5, y: stage.ground(garage + 5, bz + sz * 34.4) - 0.1, z: bz + sz * 34.4, yaw: front });
        plant(bx + sx * rng.range(2, 5), bz + sz * 30, rng.range(0.6, 0.9));
        const yard = rng.pick(extras);
        const [ex, ez] = [bx + sx * rng.range(11, 24), bz + sz * 4.6];
        yard[1].push({ x: ex, y: stage.ground(ex, ez), z: ez, yaw: rng.range(-0.2, 0.2), s: 0.95 });
        lamps.push({ x: bx + sx * 34, y: stage.ground(bx + sx * 34, bz + sz * 20) - 0.2, z: bz + sz * 20, yaw: sx > 0 ? 0 : Math.PI });
      }
      for (const x of [-22, 0, 22]) fences.push({ x: bx + x, y: stage.ground(bx + x, bz) - 0.2, z: bz });
      for (const s of [-1, 1]) for (const k of [-1, 1]) hedges.push({ x: bx + s * 32, y: stage.ground(bx + s * 32, bz + k * 8) - 0.3, z: bz + k * 8 });
    }
  stage.scatter(walls, homes.map((h) => ({ ...h, tint: rng.pick(theme.pit) })));
  stage.scatter(roof, homes.map((h) => ({ ...h, tint: rng.pick(['#e8583c', '#4a6fd0', '#7a4fc0', '#b8453a', '#2f9a8a', '#5a6178']) })));
  stage.scatter(details, homes);
  for (const [geo, list] of extras) stage.scatter(geo, list);
  stage.scatter(prop(...Array.from({ length: 15 }, (_, k) => part(box(0.7, 2.4, 0.2), '#ffffff', { at: [k * 1.5 - 10.5, 1.2, 0] })), part(box(22, 0.3, 0.15), '#ffffff', { at: [0, 0.8, 0] }), part(box(22, 0.3, 0.15), '#ffffff', { at: [0, 1.8, 0] })), fences);
  stage.scatter(prop(part(box(2, 3, 14), '#3f9a48', { at: [0, 1.5, 0] }), ...[-5, 0, 5].map((z) => part(lump(1.9, 0), '#4fb050', { at: [0, 3.4, z] }))), hedges);
  stage.scatter(prop(part(tube(0.18, 0.28, 10, 6), '#5a6178', { at: [0, 5, 0] }), part(box(3, 0.3, 0.3), '#5a6178', { at: [1.3, 10, 0] }), part(lump(0.8, 0), '#fff3b0', { at: [2.7, 9.6, 0] })), lamps);
  stage.scatter(prop(part(box(0.3, 2, 0.3), '#ffffff', { at: [0, 1, 0] }), part(box(0.9, 0.9, 1.6), '#3f6fe0', { at: [0, 2.3, 0] }), part(box(0.15, 0.9, 0.3), '#ff3b3b', { at: [0.5, 2.9, 0] })), boxes);

  stage.scatter(prop(part(tube(0.6, 0.9, 6, 7), '#9a6238', { at: [0, 3, 0] })), trees.map((t) => ({ ...t, tint: undefined })));
  stage.scatter(prop(part(lump(4), '#ffffff', { at: [0, 8.4, 0] }), part(lump(2.6), '#e8f2dc', { at: [2.4, 6.6, 1] }), part(lump(2.4), '#f4ffe8', { at: [-2, 7, -1.6] })), trees);
  stage.sprinkle(prop(part(lump(1.5), '#3f9a48', { at: [0, 0.9, 0] }), ...[0, 1.3, 2.6, 3.9, 5.2].map((a) => part(lump(0.4, 0), '#ffffff', { at: [Math.cos(a) * 1.1, 1.5, Math.sin(a) * 1.1] }))), stage.spots(160, 5, 110), [0.8, 1.4]);

  const car = prop(
    part(box(4, 1.4, 8), '#ffffff', { at: [0, 1.4, 0] }),
    part(box(3.4, 1.3, 4.2), '#dff4ff', { at: [0, 2.7, -0.3] }),
    part(box(3.5, 0.3, 4), '#ffffff', { at: [0, 3.4, -0.3] }),
    ...[[-1, -1], [1, 1], [-1, 1], [1, -1]].map(([x, z]) => part(tube(0.85, 0.85, 0.7, 10), '#2a2f45', { at: [x * 1.9, 0.85, z * 2.5], turn: [0, 0, Math.PI / 2] })),
  );
  stage.scatter(car, parked);
  // Everyone drives on the right, up and down the streets.
  const drive = Array.from({ length: 70 }, () => {
    const p = rng.pick(stage.road);
    const along = rng.chance(0.5);
    const lane = (Math.floor((along ? p.x : p.z) / BLOCK) + 0.5 + rng.int(-1, 1)) * BLOCK;
    return { along, lane, mid: along ? p.z : p.x, speed: rng.sign() * rng.range(9, 16), phase: rng.range(0, 360), x: 0, y: 0, z: 0, tint: rng.pick(paint) };
  });
  const heights = drive.map((c) => stage.street((go) => (c.along ? stage.ground(c.lane - Math.sign(c.speed) * 3.2, go) : stage.ground(go, c.lane + Math.sign(c.speed) * 3.2))));
  const traffic = stage.swarm(car, drive);
  const m = new THREE.Matrix4();
  stage.onUpdate((t) => {
    drive.forEach((c, i) => {
      const go = ((((c.phase + t * c.speed) % 360) + 360) % 360) - 180 + c.mid;
      const side = Math.sign(c.speed) * 3.2;
      const x = c.along ? c.lane - side : go;
      const z = c.along ? go : c.lane + side;
      traffic.setMatrixAt(i, m.makeRotationY((c.along ? 0 : Math.PI / 2) + (c.speed < 0 ? Math.PI : 0)).setPosition(x, heights[i](go) + 0.3, z));
    });
    traffic.instanceMatrix.needsUpdate = true;
  });

  // Landmarks: a water tower, and a giant ice cream on the roof of a shop.
  const tower = prop(
    part(orb(9), '#7fd4ff', { at: [0, 38, 0], size: [1, 0.85, 1] }), part(tube(9.1, 9.1, 2.4, 16), '#ffffff', { at: [0, 38, 0] }), part(cone(5, 4, 12), '#ff5a3c', { at: [0, 46.4, 0] }),
    part(tube(1.6, 1.6, 34, 8), '#e8eef8', { at: [0, 17, 0] }), ...[0, 1, 2, 3].map((k) => part(tube(0.5, 0.5, 34, 6), '#c9d4e4', { at: [Math.cos(k * 1.57 + 0.78) * 6, 17, Math.sin(k * 1.57 + 0.78) * 6] })),
  );
  stage.scatter(tower, stage.furnish([[-10, 0, -10, 10, 50, 10]], 6, [30, 110], { room: 13, s: [1, 1.5] }));
  const shop = prop(
    part(box(22, 10, 16), '#fff0dc', { at: [0, 5, 0] }), ...Array.from({ length: 8 }, (_, k) => part(box(2.75, 0.5, 5), k % 2 ? '#ffffff' : '#ff5fa8', { at: [k * 2.75 - 9.6, 7, 9.6], turn: [0.35, 0, 0] })),
    part(box(14, 4, 0.4), '#8fdcff', { at: [-2, 3.4, 8] }), part(cone(4, 13, 10), '#e0a050', { at: [0, 17, 0], turn: [Math.PI, 0, 0] }),
    part(orb(4.8), '#ff9ac8', { at: [0, 25, 0] }), part(orb(4), '#fff6d8', { at: [0, 30, 0] }), part(orb(1.1), '#ff2f4a', { at: [0, 34.4, 0] }),
  );
  stage.scatter(shop, stage.furnish([[-12, 0, -9, 12, 36, 13]], 7, [22, 90], { room: 15, turns: 4, s: [1, 1.4] }));

  const kite = prop(part(new THREE.OctahedronGeometry(3), '#ffffff', { size: [1, 1.4, 0.12] }), ...[1, 2, 3, 4].map((k) => part(box(1.4, 0.5, 0.1), '#ffd23f', { at: [Math.sin(k) * 0.8, -4 - k * 1.8, 0] })));
  stage.drifters(kite, stage.spots(18, 24, 90).map((p, i) => ({ x: p.x, y: p.y + rng.range(34, 60), z: p.z, r: 5, speed: 2.4, phase: i, s: 1.1, bob: 2.5, tint: rng.pick(paint) })));
  stage.clouds('#ffffff', '#a8b8cc', 60, [36, 80]);
}
