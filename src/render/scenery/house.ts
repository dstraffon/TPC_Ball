import * as THREE from 'three';
import { Solid, Stage, Stamp, box, canvasTexture, cone, lump, orb, part, prop, tube } from './kit';

/*
 * Here a metre stands for a centimetre, so racers are the size of marbles and
 * a chair is as tall as a house. The floor is level, and roads run between,
 * over and under the furniture.
 */

const WOOD = '#c98a4b';
const DARK = '#8f5a30';
const BRICKS = ['#ff4d4d', '#3f8bff', '#ffd21f', '#35c46a', '#ff8a1f', '#a45cff'];

/** The room itself: floor, papered walls with windows and pictures, and a ceiling with lamps. */
function room(stage: Stage, floor: THREE.Texture, tile: number, paper: [string, string], trim: string) {
  const { rng, track } = stage;
  stage.gap = 5;
  const y = (stage.level = track.minY - 26);
  const top = Math.max(track.maxY + 95, y + 330);
  const pad = 120;
  const { x0, x1, z0, z1 } = stage.box;
  const [w, d, h] = [x1 - x0 + pad * 2, z1 - z0 + pad * 2, top - y];
  const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  floor.wrapS = floor.wrapT = THREE.RepeatWrapping;
  floor.anisotropy = 8;
  floor.repeat.set(w / tile, d / tile);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: floor }));
  ground.position.set(cx, y, cz);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#fff6e6', emissive: '#8a7a68' }));
  ceiling.position.set(cx, top, cz);
  stage.group.add(ground, ceiling);

  const view = canvasTexture(128, 160, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 128, 160);
    const sky = c.createLinearGradient(0, 0, 0, 160);
    sky.addColorStop(0, '#5cc4ff');
    sky.addColorStop(1, '#e4f8ff');
    c.fillStyle = sky;
    c.fillRect(8, 8, 112, 144);
    c.fillStyle = '#7ad05c';
    c.beginPath();
    c.ellipse(40, 158, 70, 38, 0, 0, 7);
    c.fill();
    c.fillStyle = '#ffffff';
    c.fillRect(60, 8, 8, 144);
    c.fillRect(8, 74, 112, 8);
  });
  const windows: Stamp[] = [];
  const frames: Stamp[] = [];
  const drapes: Stamp[] = [];
  const sides: [number, number, number, number][] = [[cx, z0 - pad, 0, w], [cx, z1 + pad, Math.PI, w], [x0 - pad, cz, Math.PI / 2, d], [x1 + pad, cz, -Math.PI / 2, d]];
  for (const [x, z, yaw, long] of sides) {
    const stripes = canvasTexture(64, 64, (c) => {
      c.fillStyle = paper[0];
      c.fillRect(0, 0, 64, 64);
      c.fillStyle = paper[1];
      c.fillRect(0, 0, 32, 64);
      c.fillStyle = trim;
      c.globalAlpha = 0.35;
      for (const [u, v] of [[16, 16], [48, 48]]) {
        c.beginPath();
        c.arc(u, v, 5, 0, 7);
        c.fill();
      }
    });
    stripes.wrapS = stripes.wrapT = THREE.RepeatWrapping;
    stripes.repeat.set(long / 44, h / 44);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(long, h), new THREE.MeshLambertMaterial({ map: stripes }));
    wall.position.set(x, y + h / 2, z);
    wall.rotation.y = yaw;
    const board = new THREE.Mesh(new THREE.BoxGeometry(long, 16, 3), new THREE.MeshLambertMaterial({ color: '#ffffff' }));
    board.position.set(x, y + 8, z);
    board.rotation.y = yaw;
    stage.group.add(wall, board);
    const [ax, az, nx, nz] = [Math.cos(yaw), -Math.sin(yaw), Math.sin(yaw), Math.cos(yaw)];
    const n = Math.floor(long / 190);
    for (let k = 0; k < n; k++) {
      const u = ((k + 0.5) / n - 0.5) * long;
      const s = { x: x + ax * u + nx * 1.5, y: y + h * 0.52, z: z + az * u + nz * 1.5, yaw };
      if (k % 2) frames.push({ ...s, y: y + h * rng.range(0.4, 0.6), s: rng.range(0.8, 1.4), tint: rng.pick(BRICKS) });
      else {
        windows.push(s);
        drapes.push(s);
      }
    }
  }
  stage.scatter(new THREE.PlaneGeometry(110, 138), windows, new THREE.MeshBasicMaterial({ map: view }));
  stage.scatter(prop(part(tube(1.6, 1.6, 170, 8), '#ffd21f', { at: [0, 80, 5], turn: [0, 0, Math.PI / 2] }), ...[-1, 1].flatMap((s) => [0, 1, 2].map((k) => part(tube(4.5, 6, 165, 8), k % 2 ? '#e8604d' : '#f47a62', { at: [s * (58 + k * 9), -3, 5] })))), drapes);
  stage.scatter(prop(part(box(60, 46, 2.4), '#ffffff'), part(box(52, 38, 2.8), '#bfe8ff'), part(orb(9), '#fff0a0', { at: [12, 6, 1.4], size: [1, 1, 0.1] }), part(cone(20, 26, 4), '#7fb08a', { at: [-9, -6, 1.2], size: [1, 1, 0.05] })), frames);

  const lamp = prop(part(tube(0.5, 0.5, 60, 6), '#5a4a48', { at: [0, -30, 0] }), part(cone(17, 17, 16), '#ffffff', { at: [0, -62, 0] }), part(orb(6), '#fffbd8', { at: [0, -70, 0] }));
  stage.scatter(lamp, stage.furnish([[-17, h - 80, -17, 17, h, 17]], 24, [0, 60], { room: 40 }).map((s) => ({ ...s, y: top, tint: rng.pick(['#ffe9b0', '#ffc8b0', '#c8f0e0']) })), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#6a5a40' }));
}

/** Stacks of toy bricks, and now and then a pencil, holding up the road. */
function brickPosts(stage: Stage) {
  const { rng } = stage;
  const bricks: Stamp[] = [];
  const pencils: Stamp[] = [];
  for (const p of stage.posts()) {
    if (rng.chance(0.3)) {
      pencils.push({ x: p.x, y: p.foot, z: p.z, yaw: rng.range(0, 6), tall: p.top - p.foot, tint: rng.pick(BRICKS) });
      continue;
    }
    const n = Math.max(1, Math.round((p.top - p.foot) / 5.2));
    const h = (p.top - p.foot) / n;
    for (let k = 0; k < n; k++) bricks.push({ x: p.x + rng.range(-0.3, 0.3), y: p.foot + k * h, z: p.z + rng.range(-0.3, 0.3), yaw: p.yaw + (k % 2 ? Math.PI / 2 : 0), tall: h, tint: rng.pick(BRICKS) });
  }
  stage.scatter(prop(part(box(7, 0.86, 3.6).translate(0, 0.43, 0), '#ffffff'), ...[-2.2, 0, 2.2].map((x) => part(tube(0.9, 0.9, 0.14, 8), '#f0f0f0', { at: [x, 0.93, 0] }))), bricks);
  stage.scatter(prop(part(tube(1.6, 1.6, 0.94, 6), '#ffffff', { at: [0, 0.47, 0] }), part(tube(1.7, 1.7, 0.02, 10), '#ffd9a0', { at: [0, 0.95, 0] }), part(tube(1.7, 1.7, 0.03, 10), '#ff9ab0', { at: [0, 0.985, 0] })), pencils);
}

const legs = (x: number, z: number, h: number, r: number, color: string) => [[-1, -1], [1, 1], [-1, 1], [1, -1]].map(([a, b]) => part(box(r * 2, h, r * 2), color, { at: [a * x, h / 2, b * z] }));
const legSolids = (x: number, z: number, h: number, r: number): Solid[] => [[-1, -1], [1, 1], [-1, 1], [1, -1]].map(([a, b]) => [a * x - r, 0, b * z - r, a * x + r, h, b * z + r]);

/** A table with room for a road underneath, and whatever is standing on it. */
function table(stage: Stage, n: number, cloth: string, ...on: THREE.BufferGeometry[]) {
  const geo = prop(
    part(box(170, 6, 110), WOOD, { at: [0, 81, 0] }), part(box(156, 9, 96), DARK, { at: [0, 74, 0] }), ...legs(76, 46, 78, 5, DARK),
    part(box(60, 0.6, 111), cloth, { at: [0, 84.2, 0] }), ...[-1, 1].map((s) => part(box(60, 16, 0.6), cloth, { at: [0, 77, s * 55.4] })), ...on,
  );
  stage.scatter(geo, stage.furnish([[-85, 69, -56, 85, 112, 56], ...legSolids(76, 46, 78, 5)], n, [20, 110], { room: 62, over: true, s: [1, 1.45] }));
}
function chairs(stage: Stage, n: number, seat: string) {
  const geo = prop(
    part(box(46, 5, 44), WOOD, { at: [0, 45, 0] }), part(box(42, 5, 40), seat, { at: [0, 49, 0] }), ...legs(19, 18, 44, 2.4, DARK),
    ...[-1, 1].map((s) => part(box(5, 56, 5), WOOD, { at: [s * 19, 74, -19.5] })), ...[66, 80, 95].map((y) => part(box(42, 8, 3), y === 95 ? seat : WOOD, { at: [0, y, -19.5] })),
  );
  stage.scatter(geo, stage.furnish([[-24, 42, -22, 24, 52, 22], [-24, 52, -23, 24, 102, -16], ...legSolids(19, 18, 44, 2.4)], n, [12, 100], { room: 27, over: true, s: [1, 1.7] }));
}

const mug = (x: number, y: number, z: number, color: string, s = 1) => [
  part(tube(6 * s, 5 * s, 12 * s, 14), color, { at: [x, y + 6 * s, z] }), part(tube(5.2 * s, 5.2 * s, 0.6 * s, 14), '#5a3420', { at: [x, y + 11.9 * s, z] }),
  part(new THREE.TorusGeometry(3.6 * s, 1.1 * s, 6, 12), color, { at: [x + 7 * s, y + 6 * s, z] }),
];
const fruit = (x: number, y: number, z: number, r: number, color: string) => [part(orb(r), color, { at: [x, y + r * 0.9, z], size: [1, 0.92, 1] }), part(tube(r * 0.08, r * 0.08, r * 0.7, 5), '#6b4124', { at: [x, y + r * 2, z] })];

/** Between the sofa and the bookshelf. */
export function livingRoom(stage: Stage) {
  const { rng } = stage;
  const boards = canvasTexture(512, 512, (c) => {
    const tones = ['#d9a066', '#cf9358', '#e0aa72', '#c98c52'];
    for (let y = 0; y < 8; y++)
      for (let k = 0; k < 3; k++) {
        const x = ((k * 200 + y * 130) % 600) - 88;
        for (const o of [0, 600, -600]) {
          c.fillStyle = tones[(y * 5 + k * 3) % 4];
          c.fillRect(x + o, y * 64, 200, 64);
          c.fillStyle = '#a8703e';
          c.fillRect(x + o, y * 64, 3, 64);
        }
        c.fillRect(0, y * 64, 512, 3);
      }
  });
  room(stage, boards, 110, ['#7fcfc4', '#92dbd0'], '#ffffff');
  brickPosts(stage);
  const y = stage.level!;

  // Rugs go down first and take up no space.
  const rug = prop(...['#e8485a', '#ffd9a0', '#3f6fe0', '#ffd9a0', '#e8485a'].map((c, k) => part(tube(90 - k * 17, 90 - k * 17, 0.6, 40), c, { at: [0, 0.4 + k * 0.35, 0] })));
  stage.scatter(rug, stage.spots(16, 0, 60).map((p) => ({ x: p.x, y, z: p.z, s: rng.range(0.7, 1.2) })));

  const cloth = '#5a6fe0';
  const soft = '#7286f0';
  const sofa = prop(
    part(box(220, 26, 88), cloth, { at: [0, 22, 0] }), part(box(220, 58, 24), cloth, { at: [0, 58, -34] }), ...[-1, 1].map((s) => part(box(24, 44, 90), soft, { at: [s * 104, 40, 0] })),
    ...[-62, 0, 62].flatMap((x) => [part(box(58, 14, 62), soft, { at: [x, 41, 10] }), part(box(56, 40, 14), soft, { at: [x, 66, -20], turn: [-0.18, 0, 0] })]),
    part(box(34, 34, 12), '#ffd21f', { at: [-70, 62, 0], turn: [-0.35, 0.3, 0.2] }), part(box(34, 34, 12), '#ff6f91', { at: [72, 62, 0], turn: [-0.35, -0.3, -0.2] }), ...legs(98, 36, 10, 4, DARK),
  );
  const SOFA: Solid[] = [[-118, 0, -46, 118, 66, 46], [-118, 60, -48, 118, 90, -8]];
  stage.scatter(sofa, stage.furnish(SOFA, 7, [30, 110], { room: 78, s: [1, 1.35] }));

  const books: THREE.BufferGeometry[] = [];
  for (let shelf = 0; shelf < 6; shelf++) {
    let x = -52;
    while (x < 46) {
      const w = rng.range(4, 9);
      const h = rng.range(22, 33);
      if (rng.chance(0.86)) books.push(part(box(w * 0.92, h, 24), rng.pick(['#e8485a', '#3f8bff', '#ffd21f', '#35a86a', '#fff0d8', '#8a5cf0', '#ff8a3d', '#2a3f6a']), { at: [x + w / 2, 8 + shelf * 40 + h / 2, 2], turn: [0, 0, rng.chance(0.12) ? 0.16 : 0] }));
      x += w;
    }
  }
  const shelf = prop(part(box(120, 248, 3), DARK, { at: [0, 124, -16] }), ...[-1, 1].flatMap((s) => [part(box(5, 248, 34), WOOD, { at: [s * 59, 124, 0] }), ...[0, 1, 2].map((k) => part(box(1, 66, 24), '#dba562', { at: [s * 61.7, 45 + k * 79, 0] }))]), ...[-28, 28].flatMap((x) => [0, 1, 2].map((k) => part(box(48, 66, 1), '#a56c3c', { at: [x, 45 + k * 79, -18] }))), ...Array.from({ length: 7 }, (_, k) => part(box(120, 4, 34), WOOD, { at: [0, 4 + k * 40, 0] })), ...books);
  stage.scatter(shelf, stage.furnish([[-62, 0, -18, 62, 250, 18]], 20, [24, 110], { room: 46, s: [0.9, 1.4] }));

  table(stage, 9, '#ffffff', ...mug(-60, 84, 20, '#ff5a4d', 1.3), part(tube(20, 12, 9, 18), '#3fb8d0', { at: [30, 88, 0] }), ...fruit(24, 90, 4, 8, '#ff4d4d'), ...fruit(38, 90, -3, 8, '#ffa21f'), ...fruit(30, 95, -8, 7, '#8fd03f'));
  chairs(stage, 14, '#ff6f61');

  const light = prop(part(tube(17, 19, 4, 18), '#3a3f55', { at: [0, 2, 0] }), part(tube(1.5, 1.5, 150, 8), '#d8b04a', { at: [0, 76, 0] }), part(tube(15, 26, 34, 18), '#ffe7a8', { at: [0, 162, 0] }));
  stage.scatter(light, stage.furnish([[-3, 0, -3, 3, 150, 3], [-26, 142, -26, 26, 182, 26]], 16, [14, 90], { room: 24, s: [0.9, 1.3] }), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#3a2a08' }));

  const screen = prop(part(box(150, 34, 40), WOOD, { at: [0, 21, 0] }), ...[-48, 0, 48].map((x) => part(box(42, 24, 2), DARK, { at: [x, 21, 20] })), part(box(130, 76, 6), '#22253a', { at: [0, 84, 0] }), part(box(122, 68, 1), '#38c8f0', { at: [0, 84, 3.4] }), part(orb(14), '#ffe14d', { at: [30, 94, 3.6], size: [1, 1, 0.1] }), part(box(122, 20, 1.2), '#5fd05a', { at: [0, 60, 3.6] }), part(orb(9), '#ff4d4d', { at: [-22, 77, 4], size: [1, 1, 0.1] }));
  stage.scatter(screen, stage.furnish([[-76, 0, -22, 76, 124, 22]], 6, [28, 100], { room: 60, s: [1, 1.4] }));

  const leaves = Array.from({ length: 11 }, (_, k) => part(orb(1), k % 2 ? '#3fae58' : '#2f8f4a', { size: [9, 1.2, 26] }).translate(0, 0, 24).rotateX(-0.95 + (k % 3) * 0.3).rotateY(k * 2.4).translate(0, 62 + k * 5, 0));
  stage.scatter(prop(part(tube(22, 15, 34, 16), '#ff8a5c', { at: [0, 17, 0] }), part(tube(24, 24, 6, 16), '#ffa27a', { at: [0, 34, 0] }), part(tube(2.4, 3.4, 90, 7), '#6fae4a', { at: [0, 76, 0] }), ...leaves), stage.furnish([[-36, 0, -36, 36, 136, 36]], 12, [18, 90], { room: 34, s: [0.8, 1.3] }));

  toys(stage);

  // The cat is asleep. Mostly.
  const fur = '#f0913a';
  const cat = prop(
    part(orb(30), fur, { at: [0, 24, 0], size: [1.5, 0.85, 1] }), part(orb(17), fur, { at: [44, 22, 14] }), ...[-1, 1].map((s) => part(cone(6, 11, 4), fur, { at: [44 + s * 9, 38, 14], turn: [0, 0, s * -0.25] })),
    ...[-12, 4, 20].map((x) => part(orb(1), '#d8702a', { at: [x, 24, 0], size: [3.4, 26.6, 31] })), part(orb(3), '#ff8aa8', { at: [52, 20, 29], size: [1, 0.7, 0.6] }), part(orb(8), '#fff0dc', { at: [50, 16, 24], size: [1.2, 0.7, 0.8] }),
    ...[-1, 1].map((s) => part(box(6, 1.2, 1), '#3a2418', { at: [47 + s * 8, 27, 28 - s * 2.4], turn: [0, 0.3, 0] })),
    part(new THREE.TorusGeometry(34, 5.5, 8, 18, 2.4).rotateX(Math.PI / 2), '#e07f2e', { at: [-6, 7, 8] }), part(orb(6), '#fff0dc', { at: [26, 5, 34], size: [1.5, 0.8, 1] }),
  );
  stage.scatter(cat, stage.furnish([[-46, 0, -34, 64, 48, 44]], 5, [22, 80], { room: 48, s: [1, 1.5] }), new THREE.MeshLambertMaterial({ vertexColors: true }));
}

/** Everything somebody forgot to tidy away. */
function toys(stage: Stage) {
  const { rng } = stage;
  const smooth = () => new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60 });
  const duck = prop(part(orb(16), '#ffd21f', { at: [0, 13, 0], size: [0.9, 0.8, 1.25] }), part(orb(11), '#ffd21f', { at: [0, 31, 9] }), part(orb(5), '#ff8a1f', { at: [0, 29, 20], size: [1.2, 0.45, 1] }), ...[-1, 1].map((s) => part(orb(1.7), '#1a1030', { at: [s * 5, 34, 18] })), part(cone(6, 12, 8), '#ffd21f', { at: [0, 21, -19], turn: [-0.9, 0, 0] }));
  stage.scatter(duck, stage.furnish([[-16, 0, -24, 16, 44, 26]], 16, [12, 75], { room: 24, s: [0.8, 1.8] }), smooth());
  const bear = prop(
    part(orb(19), '#c98a5a', { at: [0, 20, 0] }), part(orb(12), '#f0d0a8', { at: [0, 19, 9] }), part(orb(15), '#c98a5a', { at: [0, 48, 0] }), part(orb(7), '#f0d0a8', { at: [0, 45, 11] }), part(orb(2.4), '#3a2418', { at: [0, 48, 17] }),
    ...[-1, 1].flatMap((s) => [part(orb(6), '#c98a5a', { at: [s * 12, 60, 0] }), part(orb(2), '#1a1030', { at: [s * 6, 52, 13] }), part(orb(8), '#c98a5a', { at: [s * 12, 8, 16], size: [1, 1, 1.5] }), part(orb(7), '#c98a5a', { at: [s * 21, 28, 5], size: [1, 1.7, 1] })]),
    part(box(16, 7, 4), '#ff4d6a', { at: [0, 35, 14] }),
  );
  stage.scatter(bear, stage.furnish([[-27, 0, -20, 27, 68, 27]], 11, [16, 80], { room: 30, s: [0.9, 1.7] }), smooth());
  const cube = (x: number, y: number, z: number, c: string, yaw: number) => [part(box(16, 16, 16), c, { at: [x, y + 8, z], turn: [0, yaw, 0] }), part(box(11, 11, 16.6), '#fff4dc', { at: [x, y + 8, z], turn: [0, yaw, 0] }), part(box(5, 8, 17), c, { at: [x, y + 8, z], turn: [0, yaw, 0] })];
  stage.scatter(prop(...cube(-9, 0, 0, '#ff4d4d', 0.1), ...cube(10, 0, 2, '#3f8bff', -0.2), ...cube(1, 16, 1, '#ffd21f', 0.3), ...cube(24, 0, 20, '#35c46a', 0.7)), stage.furnish([[-20, 0, -10, 36, 33, 32]], 26, [10, 80], { room: 24, s: [0.8, 1.6] }));
  const rocket = prop(part(tube(9, 9, 34, 14), '#ffffff', { at: [0, 27, 0] }), part(cone(9, 18, 14), '#ff4d4d', { at: [0, 53, 0] }), part(orb(4.5), '#5cc4ff', { at: [0, 34, 7] }), ...[0, 1, 2].map((k) => part(box(2, 20, 12), '#ff4d4d').translate(0, 11, 11).rotateY(k * 2.094)), part(tube(6, 8, 8, 12), '#5a6178', { at: [0, 7, 0] }));
  stage.scatter(rocket, stage.furnish([[-16, 0, -16, 16, 63, 16]], 12, [12, 75], { room: 19, s: [0.9, 1.8] }), smooth());
  const wheel = (x: number, z: number) => part(tube(5, 5, 3, 12), '#ffd21f', { at: [x, 5, z], turn: [0, 0, Math.PI / 2] });
  const train = prop(part(box(16, 14, 34), '#35a86a', { at: [0, 14, 0] }), part(box(18, 14, 14), '#ff4d4d', { at: [0, 27, -10] }), part(box(20, 3, 17), '#3f6fe0', { at: [0, 35, -10] }), part(tube(3, 4.4, 10, 10), '#3a3f55', { at: [0, 26, 10] }), ...[-1, 1].flatMap((s) => [-11, 0, 11].map((z) => wheel(s * 9, z))), part(box(16, 10, 26), '#3f8bff', { at: [0, 12, -36] }), ...[-1, 1].flatMap((s) => [-44, -29].map((z) => wheel(s * 9, z))), ...[-42, -34, -28].map((z, k) => part(orb(6), BRICKS[k], { at: [k * 3 - 3, 20, z] })));
  stage.scatter(train, stage.furnish([[-12, 0, -50, 12, 38, 20]], 11, [12, 75], { room: 30, s: [0.9, 1.6] }));
  stage.sprinkle(prop(part(box(7, 4, 3.6), '#ffffff', { at: [0, 2, 0] }), ...[-2.2, 0, 2.2].map((x) => part(tube(0.9, 0.9, 0.7, 8), '#f0f0f0', { at: [x, 4.2, 0] }))), stage.spots(160, 6, 80), [0.9, 1.8], { tints: BRICKS });
  stage.sprinkle(prop(part(orb(5), '#ffffff', { at: [0, 5, 0] }), part(tube(5.1, 5.1, 1.6, 14), '#fff0b0', { at: [0, 5, 0], turn: [0.5, 0, 0.3] })), stage.spots(60, 8, 80), [0.7, 2.2], { tints: BRICKS, material: smooth() });
  // Paper planes.
  const plane = prop(part(new THREE.TetrahedronGeometry(3.4), '#ffffff', { size: [1.3, 0.16, 1.7], turn: [0, 0.785, 0] }), part(box(0.3, 1.4, 5), '#dfe8f4', { at: [0, -0.6, 0] }));
  const lift = stage.track.maxY - stage.level!;
  stage.drifters(plane, stage.spots(26, 14, 70).map((p, i) => ({ x: p.x, y: p.y + rng.range(30, Math.max(60, lift)), z: p.z, r: 14, speed: 9, phase: i, s: 1.1, bob: 3, tint: rng.pick(['#ffffff', '#fff3a8', '#bfe8ff', '#ffc8dc']) })));
}

/** Under the kitchen table, past the cereal. */
export function kitchen(stage: Stage) {
  const { rng } = stage;
  const tiles = canvasTexture(256, 256, (c) => {
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      c.fillStyle = (x + y) % 2 ? '#fff8ec' : '#7fc8e8';
      c.fillRect(x * 128, y * 128, 128, 128);
    }
    c.strokeStyle = '#d8d4c8';
    c.lineWidth = 5;
    for (const k of [0, 128, 256]) c.strokeRect(k - 128, k - 128, 256, 256);
  });
  room(stage, tiles, 90, ['#ffd98a', '#ffe3a4'], '#ff8a5c');
  brickPosts(stage);

  const door = (x: number, c: string) => [part(box(54, 62, 3), c, { at: [x, 44, 31] }), part(box(3, 14, 3), '#ffffff', { at: [x + 20, 58, 34] })];
  const units = prop(
    part(box(240, 84, 60), '#f4f0e6', { at: [0, 44, 0] }), part(box(248, 7, 68), '#8a6a58', { at: [0, 90, 0] }), ...[-90, -30, 30, 90].flatMap((x) => door(x, '#ff7f6a')),
    part(box(56, 2, 46), '#2f3448', { at: [-84, 94, 0] }), ...[[-96, -10], [-72, -10], [-96, 12], [-72, 12]].map(([x, z]) => part(tube(9, 9, 1.4, 16), '#ff5a3c', { at: [x, 95.4, z] })),
    part(tube(17, 17, 22, 18), '#c8d0dc', { at: [-72, 107, -8] }), part(tube(18, 18, 3, 18), '#e4eaf2', { at: [-72, 119, -8] }), part(orb(3), '#2f3448', { at: [-72, 122, -8] }), part(box(26, 3, 5), '#2f3448', { at: [-46, 112, -8] }),
    part(box(34, 26, 20), '#e8485a', { at: [6, 107, 0] }), ...[-4, 4].map((z) => part(box(24, 16, 4), '#e0a860', { at: [6, 121, z] })),
    part(tube(12, 16, 30, 14), '#35b8a8', { at: [70, 109, 0] }), part(new THREE.TorusGeometry(12, 2, 6, 14, Math.PI), '#2f3448', { at: [70, 124, 0] }), part(cone(4, 18, 8), '#35b8a8', { at: [87, 112, 0], turn: [0, 0, -1] }), ...mug(100, 94, 14, '#ffd21f', 1.2),
  );
  stage.scatter(units, stage.furnish([[-126, 0, -36, 126, 142, 38]], 15, [34, 110], { room: 76, s: [0.9, 1.3] }));

  const fridge = prop(
    part(box(84, 210, 74), '#8fe0d0', { at: [0, 108, 0] }), part(box(80, 70, 4), '#a8ecdf', { at: [0, 172, 38] }), ...[-1, 1].flatMap((s) => [part(box(1, 60, 44), '#fffbe8', { at: [s * 42.5, 150, 0], turn: [s * 0.06, 0, 0] }), part(orb(13), ['#ff8a1f', '#ff5fa8'][(s + 1) / 2], { at: [s * 43, 156, 2], size: [0.08, 1, 1] }), part(box(1.4, 12, 34), '#5fd08a', { at: [s * 43, 130, 0] }), ...[[60, -18, '#ff4d4d'], [84, 14, '#3f8bff'], [48, 16, '#ffd21f'], [184, 0, '#ff4d4d']].map(([y, z, c]) => part(orb(5), c as string, { at: [s * 42.5, y as number, z as number], size: [0.4, 1, 1] }))]), part(box(80, 126, 4), '#a8ecdf', { at: [0, 70, 38] }), ...[[172, 40], [90, 60]].map(([y, h]) => part(box(4, h, 5), '#ffffff', { at: [32, y, 43] })),
    part(box(20, 26, 1), '#ffffff', { at: [-14, 178, 41], turn: [0, 0, 0.1] }), part(orb(6), '#ff8a1f', { at: [-14, 180, 41.6], size: [1, 1, 0.1] }), ...[[6, 100, '#ff4d4d'], [-20, 96, '#3f8bff'], [-8, 118, '#ffd21f'], [-26, 60, '#a45cff']].map(([x, y, c]) => part(tube(3.4, 3.4, 2, 10), c as string, { at: [x as number, y as number, 41], turn: [Math.PI / 2, 0, 0] })),
  );
  stage.scatter(fridge, stage.furnish([[-44, 0, -38, 44, 214, 46]], 13, [28, 105], { room: 44, s: [0.9, 1.35] }));

  table(stage, 9, '#ff8a8a', ...mug(-64, 84, 24, '#3f8bff', 1.3), ...mug(58, 84, -30, '#35c46a', 1.3), part(tube(24, 24, 3, 24), '#ffffff', { at: [0, 86, 0] }), part(tube(16, 16, 12, 20), '#fff0d8', { at: [0, 93, 0] }), part(tube(16.4, 16.4, 4, 20), '#ff8ac6', { at: [0, 100, 0] }), part(orb(3), '#ff2f4a', { at: [0, 104, 0] }));
  chairs(stage, 14, '#ffd21f');

  const cereal = (name: string, bg: string, fg: string) => {
    const face = canvasTexture(256, 360, (c) => {
      c.fillStyle = bg;
      c.fillRect(0, 0, 256, 360);
      c.fillStyle = fg;
      c.beginPath();
      c.ellipse(128, 86, 116, 56, -0.12, 0, 7);
      c.fill();
      c.fillStyle = bg;
      c.font = '58px Chango, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(name, 128, 90, 200);
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(128, 250, 84, 0, Math.PI);
      c.fill();
      for (let k = 0; k < 12; k++) {
        c.strokeStyle = ['#ff4d4d', '#ffd21f', '#3f8bff', '#35c46a'][k % 4];
        c.lineWidth = 9;
        c.beginPath();
        c.arc(64 + ((k * 47) % 130), 212 + ((k * 23) % 34), 11, 0, 7);
        c.stroke();
      }
    });
    stage.scatter(new THREE.BoxGeometry(42, 60, 13).translate(0, 30, 0), stage.furnish([[-21, 0, -7, 21, 60, 7]], 9, [12, 85], { room: 24, s: [1, 2] }), new THREE.MeshLambertMaterial({ map: face }));
  };
  cereal('ZOOMIES', '#ff4d4d', '#ffe14d');
  cereal('LOOPS', '#7a4fe0', '#8ff0c0');
  cereal('BONK', '#1f9ad8', '#ffd21f');
  const milk = prop(part(box(20, 38, 20), '#ffffff', { at: [0, 19, 0] }), part(box(20.4, 12, 20.4), '#3f8bff', { at: [0, 14, 0] }), part(new THREE.CylinderGeometry(1, 1, 20, 3).rotateX(-Math.PI / 2), '#e4eefc', { at: [0, 42, 0], size: [11.6, 9, 1] }), part(tube(3, 3, 4, 10), '#ff4d4d', { at: [6, 44, 0], turn: [0, 0, -0.7] }));
  stage.scatter(milk, stage.furnish([[-11, 0, -11, 11, 52, 11]], 16, [12, 80], { room: 16, s: [1, 2] }));
  const smooth = () => new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60 });
  for (const c of ['#ff3b3b', '#ff9a1f', '#8fd03f']) stage.scatter(prop(...fruit(0, 0, 0, 9, c), part(orb(1), '#3fae45', { at: [4, 18.5, 0], size: [4, 0.6, 2] })), stage.furnish([[-9, 0, -9, 9, 20, 9]], 14, [8, 75], { room: 12, s: [1, 2.2] }), smooth());
  const banana = prop(part(new THREE.TorusGeometry(18, 4.6, 7, 14, 2.2), '#ffdf3a', { at: [0, 5, 0], turn: [Math.PI / 2, 0, 0] }), part(orb(2.6), '#7a5a20', { at: [18, 5, 0] }));
  stage.scatter(banana, stage.furnish([[-20, 0, -8, 24, 11, 24]], 20, [8, 75], { room: 16, s: [0.9, 1.5] }), smooth());
  const spoon = prop(part(orb(9), '#dfe6f0', { at: [0, 2, 24], size: [0.8, 0.25, 1.2] }), part(box(3, 1.4, 46), '#dfe6f0', { at: [0, 1.6, -8] }), part(box(5, 1.6, 12), '#ff8a5c', { at: [0, 1.7, -28] }));
  stage.scatter(spoon, stage.furnish([[-8, 0, -35, 8, 5, 36]], 24, [6, 75], { room: 20, s: [0.9, 1.6] }), smooth());
  stage.sprinkle(part(new THREE.TorusGeometry(3, 1.3, 7, 14).rotateX(Math.PI / 2), '#ffffff', { at: [0, 1.3, 0] }), stage.spots(220, 4, 75), [0.8, 1.6], { tints: ['#ff6a6a', '#ffd21f', '#5aa8ff', '#5fd08a', '#ff9ad0'] });
  stage.sprinkle(lump(1, 0), stage.spots(120, 0, 70), [0.6, 1.8], { tints: ['#e0a860', '#c98a4b'], material: new THREE.MeshLambertMaterial({ flatShading: true }) });
  // Flies would be true to life. Butterflies are nicer.
  const fly = prop(part(orb(0.5), '#3a2f55', { size: [1, 1, 3] }), ...[-1, 1].map((s) => part(orb(1.6), '#ffffff', { at: [s * 1.6, 0.4, 0], size: [1, 0.12, 1.2], turn: [0, 0, s * 0.4] })));
  const lift = stage.track.maxY - stage.level!;
  stage.drifters(fly, stage.spots(40, 12, 60).map((p, i) => ({ x: p.x, y: p.y + rng.range(20, Math.max(50, lift)), z: p.z, r: 7, speed: 5, phase: i, s: 1.1, bob: 3, tint: rng.pick(['#ff8ac6', '#5cc4ff', '#ffd21f']) })));
}

export const house = (stage: Stage) => (stage.theme.name === KITCHEN ? kitchen : livingRoom)(stage);
export const KITCHEN = 'Kitchen Chaos';
