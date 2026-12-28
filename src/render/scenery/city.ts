import * as THREE from 'three';
import { Stage, box, canvasTexture, orb, part, prop, tube } from './kit';

const BLOCK = 25;

/** Boxes with windows. The texture repeats by size, so tall towers get more floors, not longer ones. */
class Towers {
  pos: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  add(x: number, y: number, z: number, w: number, h: number, d: number, tint: THREE.Color) {
    const a = w / 2;
    const b = d / 2;
    const face = (p: number[][], u: number, v: number, dim: number) => {
      const t = [[0, 0], [u, 0], [u, v], [0, v]];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        this.pos.push(...p[k]);
        this.uv.push(...t[k]);
        this.col.push(tint.r * dim, tint.g * dim, tint.b * dim);
      }
    };
    const u = Math.max(1, Math.round(w / 12));
    const uz = Math.max(1, Math.round(d / 12));
    const v = Math.max(1, Math.round((h / 24) * 8)) / 8;
    const t = y + h;
    face([[x - a, y, z + b], [x + a, y, z + b], [x + a, t, z + b], [x - a, t, z + b]], u, v, 1);
    face([[x + a, y, z - b], [x - a, y, z - b], [x - a, t, z - b], [x + a, t, z - b]], u, v, 1);
    face([[x + a, y, z + b], [x + a, y, z - b], [x + a, t, z - b], [x + a, t, z + b]], uz, v, 0.8);
    face([[x - a, y, z - b], [x - a, y, z + b], [x - a, t, z + b], [x - a, t, z - b]], uz, v, 0.8);
    // Roofs use a corner of the wall, which has no window in it.
    face([[x - a, t, z + b], [x + a, t, z + b], [x + a, t, z - b], [x - a, t, z - b]], 0.01, 0.01, 0.7);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return g;
  }
}

/** An elevated highway through a neon skyline at dusk. */
export function city(stage: Stage) {
  const { rng, theme, track } = stage;
  stage.terrain((_, x, z) => new THREE.Color(stage.noise(x, z, 30) > 0 ? '#3a2370' : '#432a7c'), new THREE.MeshLambertMaterial({ vertexColors: true }), { cell: 18 });

  stage.pillars(prop(part(box(1.8, 1, 1.8).translate(0, 0.5, 0), '#5a5688'), part(box(6, 0.05, 2.4), '#6d69a0', { at: [0, 0.975, 0] })));

  const lit = ['#ffe9a0', '#ffc861', '#8ff0ff', '#ff9ad8', '#fff6d8'];
  const windows = (glow: boolean) => {
    const r = [7, 3, 11, 5, 2, 13, 1, 9, 4, 12, 6, 10, 0, 8];
    const map = canvasTexture(64, 128, (c) => {
      c.fillStyle = glow ? '#000000' : '#ffffff';
      c.fillRect(0, 0, 64, 128);
      for (let j = 0; j < 8; j++)
        for (let i = 0; i < 4; i++) {
          const k = r[(i * 5 + j * 3 + ((i * j) % 4)) % r.length];
          c.fillStyle = k < 8 ? lit[k % lit.length] : glow ? '#000000' : '#6a5fae';
          c.fillRect(i * 16 + 4, j * 16 + 4, 9, 9);
        }
    });
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    return map;
  };

  const towers = new Towers();
  const neon: THREE.BufferGeometry[] = [];
  const roofs: { x: number; y: number; z: number; d: number }[] = [];
  const tints = theme.pit.map((c) => new THREE.Color(c));
  const glows = ['#19f0ff', '#ff3fa4', '#ffe14d', '#7dff6a', '#b56bff'];
  const reach = 210;
  const { x0, x1, z0, z1 } = stage.box;
  for (let x = Math.floor((x0 - reach) / BLOCK) * BLOCK; x < x1 + reach; x += BLOCK)
    for (let z = Math.floor((z0 - reach) / BLOCK) * BLOCK; z < z1 + reach; z += BLOCK) {
      const { y, d } = stage.base(x, z);
      if (d > reach || rng.chance(0.07)) continue;
      const w = rng.range(13, 18);
      const l = rng.range(13, 18);
      // Rooftops stay well under the road and only tower over it from a distance.
      const tall = d > 34;
      const h = tall ? rng.range(18, 42) + Math.min(60, d * rng.range(0.1, 0.55)) : rng.range(5, 11);
      const tint = rng.pick(tints);
      const foot = y - 14;
      towers.add(x, foot, z, w, h + 14, l, tint);
      let top = y + h;
      if (tall && h > 40) {
        const extra = rng.range(8, 20);
        towers.add(x, top, z, w * 0.62, extra, l * 0.62, tint);
        top += extra;
        neon.push(part(tube(0.12, 0.35, 12, 5), rng.pick(glows), { at: [x, top + 6, z] }));
      }
      if (rng.chance(tall ? 0.6 : 0.85)) {
        const c = rng.pick(glows);
        const e = y + h;
        for (const s of [-1, 1]) {
          neon.push(part(box(w + 0.5, 0.45, 0.45), c, { at: [x, e, z + (s * l) / 2] }));
          neon.push(part(box(0.45, 0.45, l + 0.5), c, { at: [x + (s * w) / 2, e, z] }));
        }
      }
      if (!tall) roofs.push({ x, y: y + h, z, d });
    }
  stage.group.add(new THREE.Mesh(towers.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, map: windows(false), emissive: '#ffffff', emissiveMap: windows(true), emissiveIntensity: 0.75 })));
  if (neon.length) stage.group.add(new THREE.Mesh(prop(...neon), new THREE.MeshBasicMaterial({ vertexColors: true })));

  const tank = prop(
    part(tube(2, 2, 3, 10), '#d9774a', { at: [0, 4, 0] }),
    part(new THREE.ConeGeometry(2.3, 1.6, 10), '#8f4a6a', { at: [0, 6.3, 0] }),
    ...[[-1, -1], [1, 1], [-1, 1], [1, -1]].map(([x, z]) => part(tube(0.15, 0.15, 3, 4), '#2a1f4a', { at: [x * 1.2, 1.3, z * 1.2] })),
  );
  stage.scatter(tank, roofs.filter(() => rng.chance(0.3)).map((r) => ({ x: r.x + rng.range(-4, 4), y: r.y, z: r.z + rng.range(-4, 4), yaw: rng.range(0, 6), s: 0.9 })));

  // Billboards beside the road, turned to face the racers.
  const ads: [string, string, string][] = [['ROLL!', '#ff3b7f', '#ffffff'], ['BOING', '#19c8ff', '#12082e'], ['TPC BALL', '#ea2bea', '#ffffff'], ['BUMP & GO', '#7a3bff', '#7dffe0']];
  const boards = ads.map(() => [] as { x: number; y: number; z: number; yaw: number }[]);
  for (let i = 40, k = 0; i < track.samples.length; i += 52) {
    const s = track.samples[i];
    const lat = rng.sign() * rng.range(19, 26);
    const x = s.p.x + s.r.x * lat;
    const z = s.p.z + s.r.z * lat;
    if (stage.dist(x, z) < 17) continue;
    boards[k++ % ads.length].push({ x, y: s.p.y, z, yaw: s.heading + Math.PI - Math.sign(lat) * 0.35 });
  }
  boards.forEach((list, k) => {
    const [text, bg, fg] = ads[k];
    const map = canvasTexture(512, 192, (c) => {
      c.fillStyle = fg;
      c.fillRect(0, 0, 512, 192);
      c.fillStyle = bg;
      c.fillRect(12, 12, 488, 168);
      c.fillStyle = fg;
      c.font = '92px Chango, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, 256, 104, 450);
    });
    stage.scatter(new THREE.PlaneGeometry(16, 6).translate(0, 7, 0.3), list, new THREE.MeshBasicMaterial({ map }));
  });
  stage.scatter(
    prop(part(box(16.8, 6.8, 0.5), '#1c1440', { at: [0, 7, 0] }), ...[-5, 5].map((x) => part(tube(0.35, 0.35, 44, 6), '#4d4780', { at: [x, -18, -0.1] }))),
    boards.flat(),
  );

  // Flying traffic along the streets between the blocks.
  const car = prop(
    part(box(2.2, 0.9, 4.6), '#ffffff'),
    part(box(1.8, 0.8, 2.2), '#1c1440', { at: [0, 0.8, -0.2] }),
    part(box(2, 0.3, 0.2), '#fffbd0', { at: [0, 0, 2.35] }),
    part(box(2, 0.3, 0.2), '#ff2f4f', { at: [0, 0, -2.35] }),
  );
  const cars = Array.from({ length: 110 }, () => {
    const p = rng.pick(stage.road);
    const along = rng.chance(0.5);
    const lane = (Math.floor((along ? p.x : p.z) / BLOCK) + 0.5 + rng.int(-3, 3)) * BLOCK;
    return { along, lane, mid: along ? p.z : p.x, speed: rng.sign() * rng.range(14, 26), phase: rng.range(0, 320), up: rng.range(1, 6), x: 0, y: 0, z: 0, tint: rng.pick(glows) };
  });
  const heights = cars.map((c) => stage.street((go) => (c.along ? stage.base(c.lane + Math.sign(c.speed) * 2, go) : stage.base(go, c.lane + Math.sign(c.speed) * 2)).y));
  const traffic = stage.swarm(car, cars, new THREE.MeshBasicMaterial({ vertexColors: true }));
  const m = new THREE.Matrix4();
  stage.onUpdate((t) => {
    cars.forEach((c, i) => {
      const go = ((((c.phase + t * c.speed) % 320) + 320) % 320) - 160 + c.mid;
      const x = c.along ? c.lane + Math.sign(c.speed) * 2 : go;
      const z = c.along ? go : c.lane + Math.sign(c.speed) * 2;
      const yaw = (c.along ? 0 : Math.PI / 2) + (c.speed < 0 ? Math.PI : 0);
      traffic.setMatrixAt(i, m.makeRotationY(yaw).setPosition(x, heights[i](go) + c.up, z));
    });
    traffic.instanceMatrix.needsUpdate = true;
  });

  const blimp = prop(
    part(orb(5), '#ffffff', { size: [1, 1, 2.4] }),
    part(tube(5.1, 5.1, 3, 14), '#ffe14d', { turn: [Math.PI / 2, 0, 0] }),
    part(box(2, 1.6, 5), '#1c1440', { at: [0, -5.4, 1] }),
    part(box(0.5, 9, 4), '#ff3fa4', { at: [0, 0, -11] }),
    part(box(9, 0.5, 4), '#ff3fa4', { at: [0, 0, -11] }),
  );
  stage.drifters(blimp, stage.spots(4, 45, 90, 40).map((p, i) => ({ x: p.x, y: p.y + 62, z: p.z, r: 30, speed: 4, phase: i * 2, s: 1, bob: 1.5, tint: i % 2 ? '#ff9ad8' : '#8ff0ff' })));
}
