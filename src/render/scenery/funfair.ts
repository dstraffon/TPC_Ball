import * as THREE from 'three';
import { Stage, Stamp, box, canvasTexture, cone, orb, part, prop, tube } from './kit';

const LIGHTS = ['#ff4d5f', '#ffd21f', '#3fc8ff', '#5fe08a', '#ff8ae0'];
/** A wheel or roof cut into coloured wedges. */
const wedges = (r: number, h: number, n: number, colors: string[], top = 0) =>
  Array.from({ length: n }, (_, k) => part(new THREE.CylinderGeometry(top, r, h, 2, 1, false, (k * Math.PI * 2) / n, (Math.PI * 2) / n), colors[k % colors.length]));

/** Big wheels, carousels and striped tents, all turning. */
export function funfair(stage: Stage) {
  const { rng } = stage;
  stage.relief = (x, z, d) => stage.noise(x, z, 70) * 3 + Math.max(0, d - 110) * 0.16;
  const paving = canvasTexture(256, 256, (c) => {
    c.fillStyle = '#7ed06a';
    c.fillRect(0, 0, 256, 256);
    c.fillStyle = '#8bdc76';
    for (const [x, y] of [[0, 0], [128, 128]]) c.fillRect(x, y, 128, 128);
    c.fillStyle = '#ffe9c0';
    c.fillRect(100, 0, 56, 256);
    c.fillRect(0, 100, 256, 56);
    c.beginPath();
    c.arc(128, 128, 52, 0, 7);
    c.fill();
    c.fillStyle = '#ff9a8a';
    c.beginPath();
    c.arc(128, 128, 22, 0, 7);
    c.fill();
  });
  paving.wrapS = paving.wrapT = THREE.RepeatWrapping;
  stage.terrain(() => new THREE.Color('#ffffff'), new THREE.MeshLambertMaterial({ vertexColors: true, map: paving }), { cell: 14, tile: 64 });

  stage.pillars(prop(part(tube(0.8, 0.8, 1, 10).translate(0, 0.5, 0), '#ffffff'), ...[0.08, 0.24, 0.4, 0.56, 0.72, 0.88].map((y) => part(tube(0.86, 0.86, 0.08, 10), '#ff4d5f', { at: [0, y, 0] })), part(orb(1), '#ffd21f', { at: [0, 0.96, 0], size: [2, 0.03, 2] })));

  const spin = (geo: THREE.BufferGeometry, at: Stamp[], speed: number, up: number, axis: 'y' | 'z', material?: THREE.Material) => {
    const mesh = stage.scatter(geo, at, material);
    const [m, r] = [new THREE.Matrix4(), new THREE.Matrix4()];
    const [p, q, v, Y] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(0, 1, 0)];
    stage.onUpdate((t) => {
      at.forEach((s, i) => {
        const k = s.s ?? 1;
        const a = t * speed + i;
        m.compose(p.set(s.x, s.y + up * k, s.z), q.setFromAxisAngle(Y, s.yaw ?? 0), v.setScalar(k));
        mesh.setMatrixAt(i, m.multiply(axis === 'y' ? r.makeRotationY(a) : r.makeRotationZ(a)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  };

  // The big wheels.
  const R = 27;
  const rims = [-3, 3].flatMap((z) => [part(new THREE.TorusGeometry(R, 0.7, 6, 36), '#ffffff', { at: [0, 0, z] }), part(new THREE.TorusGeometry(R * 0.6, 0.4, 5, 28), '#ffd21f', { at: [0, 0, z] })]);
  const spokes = Array.from({ length: 12 }, (_, k) => [-3, 3].map((z) => part(box(0.5, R, 0.5), LIGHTS[k % 5]).translate(0, R / 2, z).rotateZ((k * Math.PI) / 6))).flat();
  const bulbs = Array.from({ length: 24 }, (_, k) => [-3.6, 3.6].map((z) => part(orb(0.9), LIGHTS[k % 5], { at: [Math.cos(k * 0.2618) * R, Math.sin(k * 0.2618) * R, z] }))).flat();
  const wheels = stage.furnish([[-30, 0, -8, 30, 66, 8]], 11, [30, 105], { room: 32, s: [0.9, 1.7] });
  spin(prop(...rims, ...spokes, ...bulbs, part(tube(2.6, 2.6, 9, 14), '#ff4d5f', { turn: [Math.PI / 2, 0, 0] })), wheels, 0.22, 34, 'z');
  stage.scatter(prop(...[-5, 5].flatMap((z) => [-1, 1].map((s) => part(box(1.6, 38, 1.6), '#4a6fe0', { at: [s * 8, 17, z], turn: [0, 0, s * 0.45] }))), part(box(30, 2.4, 18), '#ff8ae0', { at: [0, 0.6, 0] })), wheels);
  // Cabins hang straight down while the wheel turns.
  const cabins = wheels.flatMap((w, i) => Array.from({ length: 12 }, (_, k) => ({ ...w, w: i, k, tint: LIGHTS[k % 5] })));
  const cabin = stage.scatter(prop(part(box(4.4, 3, 4.4), '#ffffff', { at: [0, -4, 0] }), part(cone(3.4, 2, 6), '#ffffff', { at: [0, 0, 0] }), part(box(0.4, 3, 4), '#ffffff', { at: [2, -1.6, 0] }), part(box(0.4, 3, 4), '#ffffff', { at: [-2, -1.6, 0] })), cabins);
  const [m, p, q, v, Y] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(0, 1, 0)];
  stage.onUpdate((t) => {
    cabins.forEach((c, i) => {
      const a = t * 0.22 + c.w + (c.k * Math.PI) / 6;
      const out = Math.cos(a) * R * c.s!;
      p.set(c.x + Math.cos(c.yaw!) * out, c.y + (34 + Math.sin(a) * R) * c.s!, c.z - Math.sin(c.yaw!) * out);
      cabin.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(Y, c.yaw!), v.setScalar(c.s!)));
    });
    cabin.instanceMatrix.needsUpdate = true;
  });

  // Carousels.
  const horse = (a: number, c: string) => [part(tube(0.25, 0.25, 11, 6), '#ffd21f', { at: [0, 6.5, 0] }), part(box(1.8, 2, 4.4), c, { at: [0, 5, 0] }), part(box(1.3, 3, 1.5), c, { at: [0, 6.8, 2.3], turn: [0.4, 0, 0] }), part(box(1.2, 1.2, 2.4), c, { at: [0, 8, 3.2] }), ...[-0.6, 0.6].flatMap((x) => [-1.6, 1.6].map((z) => part(box(0.5, 2.4, 0.5), c, { at: [x, 3, z], turn: [z * 0.25, 0, 0] })))].map((g) => g.translate(10, 0, 0).rotateY(a));
  const rounds = stage.furnish([[-16, 0, -16, 16, 30, 16]], 12, [20, 90], { room: 19, s: [0.9, 1.6] });
  spin(prop(part(tube(14, 14, 1.4, 24), '#ff8ae0', { at: [0, 0.9, 0] }), part(tube(3, 3, 13, 14), '#fff4dc', { at: [0, 7, 0] }), ...Array.from({ length: 8 }, (_, k) => horse((k * Math.PI) / 4, ['#ffffff', '#8fd8ff', '#ffd0e8', '#ffe38a'][k % 4])).flat(), ...wedges(15.6, 8, 16, ['#ff4d5f', '#fff8ec']).map((g) => g.translate(0, 17.4, 0)), part(tube(15.7, 15.7, 1.8, 24), '#ffd21f', { at: [0, 13, 0] }), part(orb(1.7), '#ffd21f', { at: [0, 22.4, 0] })), rounds, 0.5, 0, 'y');

  // Tents, in two colourings.
  for (const [c, n] of [[['#ff4d5f', '#fff8ec'], 9], [['#3f8bff', '#ffe38a'], 8]] as const) {
    const tent = prop(
      ...wedges(19, 14, 16, [...c], 19).map((g) => g.translate(0, 7, 0)), ...wedges(22, 6, 16, [...c], 12).map((g) => g.translate(0, 17, 0)), ...wedges(12, 16, 16, [...c]).map((g) => g.translate(0, 28, 0)),
      part(tube(0.3, 0.3, 9, 5), '#ffffff', { at: [0, 39, 0] }), part(box(5, 2.6, 0.2), '#ffd21f', { at: [2.6, 42, 0] }), part(box(8, 10, 1), '#4a2a5c', { at: [0, 5, 18.8] }),
    );
    stage.scatter(tent, stage.furnish([[-22, 0, -22, 22, 22, 22], [-6, 20, -6, 6, 45, 6]], n, [25, 100], { room: 24, s: [0.9, 1.6] }).map((s) => ({ ...s, y: s.y - 1 })), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  }

  // A coaster loop with a train that never stops.
  const loops = stage.furnish([[-34, 0, -4, 34, 46, 4]], 7, [26, 90], { room: 30, s: [0.9, 1.4] });
  stage.scatter(prop(...[-1.6, 1.6].flatMap((z) => [part(new THREE.TorusGeometry(18, 0.55, 6, 40), '#ff5fa8', { at: [0, 21, z] }), part(box(66, 0.9, 0.9), '#ff5fa8', { at: [0, 3, z] })]), ...Array.from({ length: 24 }, (_, k) => part(box(0.4, 0.4, 3.6), '#ffffff', { at: [Math.cos(k * 0.2618) * 18, 21 + Math.sin(k * 0.2618) * 18, 0] })), ...[-30, -16, 16, 30].map((x) => part(tube(0.5, 0.5, 4, 6), '#ffffff', { at: [x, 1, 0] })), ...[-1, 1].map((s) => part(tube(0.6, 0.6, 24, 6), '#ffffff', { at: [s * 21, 11, 0], turn: [0, 0, s * 0.12] }))), loops);
  spin(prop(...[0, 1, 2, 3].map((k) => part(box(4, 3, 3), LIGHTS[k]).translate(0, -16, 0).rotateZ(k * -0.29))), loops, 1.5, 21, 'z');

  const stall = prop(part(box(10, 4, 6), '#ffffff', { at: [0, 2, 0] }), ...[-4.6, 4.6].map((x) => part(tube(0.25, 0.25, 9, 5), '#ffffff', { at: [x, 4.5, 2.8] })), ...Array.from({ length: 6 }, (_, k) => part(box(1.9, 0.4, 8), k % 2 ? '#fff8ec' : '#ff4d5f', { at: [k * 1.9 - 4.75, 9.4, 0.6], turn: [0.22, 0, 0] })), part(box(10, 9, 0.5), '#ffd21f', { at: [0, 4.5, -2.8] }), ...[-3, 0, 3].map((x, k) => part(orb(1.1), LIGHTS[k], { at: [x, 5, 0.5] })));
  stage.sprinkle(stall, stage.spots(60, 10, 80, 5), [1, 1.6]);
  const popcorn = prop(part(tube(3.6, 2.6, 8, 12), '#ffffff', { at: [0, 4, 0] }), ...[0, 1, 2, 3, 4, 5].map((k) => part(box(1.2, 8, 0.4), '#ff4d5f').translate(0, 4, 3.05).rotateX(0.0).rotateY(k * 1.047)), ...Array.from({ length: 10 }, (_, k) => part(orb(1.4), k % 3 ? '#fff6c8' : '#ffe38a', { at: [Math.cos(k * 2.4) * (k % 4) * 0.8, 8.6 + (k % 3) * 0.7, Math.sin(k * 2.4) * (k % 4) * 0.8] })));
  stage.sprinkle(popcorn, stage.spots(46, 7, 70, 4), [0.9, 2.2]);
  const lamp = prop(part(tube(0.22, 0.35, 12, 6), '#4a6fe0', { at: [0, 6, 0] }), part(orb(1.2), '#fff3b0', { at: [0, 12.6, 0] }), ...LIGHTS.map((c, k) => part(cone(0.7, 1.5, 3), c, { at: [k * 2 + 1.4, 11 - Math.sin((k + 0.5) * 0.63) * 1.6, 0], turn: [Math.PI, 0, 0] })), part(box(10, 0.1, 0.1), '#ffffff', { at: [5.4, 11.6, 0] }));
  stage.sprinkle(lamp, stage.spots(130, 5, 85), [0.9, 1.3]);

  const balloon = prop(part(orb(1.8), '#ffffff', { size: [1, 1.2, 1] }), part(cone(0.4, 0.6, 6), '#ffffff', { at: [0, -2.3, 0] }), part(tube(0.05, 0.05, 6, 3), '#ffffff', { at: [0, -5.4, 0] }));
  stage.drifters(balloon, stage.spots(34, 13, 70).flatMap((s) => {
    const y = rng.range(12, 50);
    return Array.from({ length: 5 }, (_, k) => ({ x: s.x, y: s.y + y + (k % 3) * 2.2, z: s.z, r: 3, speed: 0.7, phase: k * 1.25, s: 1.1, bob: 1.2, tint: LIGHTS[k] }));
  }), new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 80 }));
  stage.clouds('#ffffff', '#b8a8b8', 70, [40, 80]);
  stage.motes(110, ['#ffd21f', '#ff8ae0'], 0.17, [1.5, -1.2, 0.6], 1.2);
}
