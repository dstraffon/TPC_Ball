import * as THREE from 'three';
import { Stage, box, cone, orb, part, prop, ramp, swaying, tube } from './kit';

const glow = () => new THREE.MeshBasicMaterial({ vertexColors: true });

/** A graveyard under a big moon, with crooked mansions, pumpkins and friendly ghosts. */
export function haunted(stage: Stage) {
  const { rng, theme } = stage;
  stage.relief = (x, z, d) => stage.noise(x, z, 38) * 5 + Math.max(0, d - 70) * 0.2 * (0.7 + stage.noise(x, z, 80, 5));
  stage.terrain((y) => ramp(['#2f6a5c', '#3d5a72', '#5a5390', '#6d5fa6'], (y + 5) / 13), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  // Slime in the hollows.
  const slime = stage.terrain((_, x, z) => ramp(['#4fd04a', '#a8ff5a'], stage.noise(x, z, 12, 9) + 0.5), new THREE.MeshBasicMaterial({ vertexColors: true }), { lift: -3, bumpy: false, cell: 16 });
  stage.onUpdate((t) => (slime.position.y = Math.sin(t * 0.9) * 0.3));

  const bone = '#efe6d4';
  stage.pillars(prop(part(tube(0.9, 1.2, 1, 7).translate(0, 0.5, 0), '#6a6390'), part(box(3, 0.05, 3), '#8a83b0', { at: [0, 0.97, 0] }), ...[0.3, 0.55, 0.8].map((y) => part(tube(1.35, 1.35, 0.025, 7), '#4c4672', { at: [0, y, 0] }))));

  // Every storey leans a different way.
  const wall = '#6b5a9a';
  const slate = '#352a5c';
  const mansion = prop(
    part(box(30, 20, 22), wall, { at: [0, 10, 0] }), part(cone(1, 1, 4), slate, { at: [0, 26, 0], turn: [0, Math.PI / 4, 0], size: [25, 13, 19] }),
    part(box(13, 40, 13), '#7a68ac', { at: [-14, 19, 4], turn: [0, 0, 0.05] }), part(cone(11.5, 24, 4), slate, { at: [-16.5, 50, 4], turn: [0, Math.PI / 4, 0.12] }),
    part(box(10, 30, 10), '#7a68ac', { at: [15, 14, -4], turn: [0, 0, -0.07] }), part(cone(9, 18, 4), slate, { at: [17, 37, -4], turn: [0, Math.PI / 4, -0.16] }),
    part(box(8, 1, 7), slate, { at: [2, 11, 13], turn: [0.2, 0, 0] }), ...[-1, 6].map((x) => part(tube(0.5, 0.5, 11, 6), bone, { at: [x, 5.5, 15] })),
  );
  const lights = prop(
    part(box(5, 9, 0.6), '#ff9a2f', { at: [2, 4.5, 11.1] }), ...[[-6, 13], [10, 13], [10, 5]].map(([x, y]) => part(box(3.6, 4.6, 0.6), '#ffd23f', { at: [x, y, 11.1] })),
    ...[12, 24, 33].map((y) => part(box(3.4, 5, 0.6), '#9dff5a', { at: [-14 - y * 0.04, y, 10.7] })), part(box(3, 4.4, 0.6), '#9dff5a', { at: [15.6, 22, 1.2] }),
  );
  const homes = stage.furnish([[-24, 0, -13, 24, 30, 18], [-25, 0, -4, -7, 64, 12], [10, 0, -11, 24, 48, 3]], 9, [30, 115], { room: 28, s: [0.9, 1.6] }).map((h) => ({ ...h, y: h.y - 2 }));
  stage.scatter(mansion, homes);
  stage.scatter(lights, homes, glow());

  const limbs: THREE.BufferGeometry[] = [part(tube(1, 2, 17, 6), '#4a3a5c', { at: [0, 8, 0] })];
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4;
    limbs.push(part(tube(0.25, 0.75, 10, 5), '#4a3a5c').translate(0, 5, 0).rotateX(0.75 + (k % 3) * 0.22).rotateY(a).translate(0, 9 + k * 1.2, 0));
    limbs.push(part(tube(0.1, 0.35, 6, 4), '#4a3a5c').translate(0, 3, 0).rotateX(-0.1).translate(0, 8, 0).rotateX(0.75 + (k % 3) * 0.22).rotateY(a + 0.4).translate(0, 9 + k * 1.2, 0));
  }
  stage.sprinkle(prop(...limbs), stage.spots(130, 17, 120, 5), [0.9, 1.9], { sink: 1 });

  const stones: [THREE.BufferGeometry, number][] = [
    [prop(part(box(4, 4, 1), '#a7a3c4', { at: [0, 2, 0] }), part(tube(2, 2, 1, 12), '#a7a3c4', { at: [0, 4, 0], turn: [Math.PI / 2, 0, 0] }), part(box(2.4, 0.4, 1.2), '#6d6890', { at: [0, 3.6, 0] }), part(box(1.8, 0.4, 1.2), '#6d6890', { at: [0, 2.6, 0] })), 190],
    [prop(part(box(1.1, 6, 1), '#b8b4d2', { at: [0, 3, 0] }), part(box(4, 1.1, 1), '#b8b4d2', { at: [0, 4.2, 0] }), part(box(3, 0.8, 2.2), '#8a86aa', { at: [0, 0.4, 0] })), 90],
  ];
  for (const [geo, n] of stones) stage.sprinkle(geo, stage.spots(n, 0, 85), [0.8, 1.7], { sink: 0.5 });
  const crypt = prop(part(box(12, 9, 12), '#8a86aa', { at: [0, 4.5, 0] }), part(new THREE.CylinderGeometry(1, 1, 14, 3).rotateX(-Math.PI / 2), '#6d6890', { at: [0, 10.6, 0], size: [8.6, 4, 1] }), ...[-4.6, 4.6].map((x) => part(tube(0.9, 1, 9, 8), bone, { at: [x, 4.5, 7] })), part(box(4.6, 7, 0.4), '#241c40', { at: [0, 3.5, 6] }), part(orb(1.2), '#9dff5a', { at: [0, 11.4, 7], size: [1, 1, 0.3] }));
  stage.sprinkle(crypt, stage.spots(26, 18, 80, 9), [0.9, 1.6], { sink: 1 });
  const fence = prop(...Array.from({ length: 11 }, (_, k) => [part(box(0.25, 4.6, 0.25), '#2a2148', { at: [k * 1.4 - 7, 2.3, 0] }), part(cone(0.35, 0.9, 4), '#2a2148', { at: [k * 1.4 - 7, 5, 0] })]).flat(), ...[1, 3.8].map((y) => part(box(15, 0.25, 0.2), '#2a2148', { at: [0, y, 0] })));
  stage.sprinkle(fence, stage.spots(110, 8, 80), [0.9, 1.4], { sink: 0.6 });

  const pumpkin = prop(...[0, 1, 2, 3, 4, 5].map((k) => part(orb(2), k % 2 ? '#ff8a1f' : '#ff7a0f', { at: [Math.cos(k * 1.047) * 1.3, 1.8, Math.sin(k * 1.047) * 1.3], size: [1, 1.05, 1] })), part(tube(0.3, 0.5, 1.6, 6), '#4f9a3a', { at: [0, 4.4, 0], turn: [0, 0, 0.3] }));
  const face = prop(...[-1, 1].map((s) => part(cone(0.75, 1.1, 3), '#fff06a', { at: [s * 1.1, 2.7, 2.9], size: [1, 1, 0.8] })), part(box(2.8, 0.7, 0.9), '#fff06a', { at: [0, 1.2, 2.95] }), ...[-0.8, 0.8].map((x) => part(box(0.5, 0.5, 1), '#fff06a', { at: [x, 1.6, 2.95] })));
  const patch = stage.spots(150, 4, 75).map((p) => ({ x: p.x, y: p.y - 0.3, z: p.z, yaw: rng.range(0, 6.28), s: rng.range(0.7, 2.6) }));
  stage.scatter(pumpkin, patch);
  stage.scatter(face, patch, glow());

  const mushroom = prop(part(tube(0.6, 0.9, 4, 8), '#e8dcf4', { at: [0, 2, 0] }), part(new THREE.SphereGeometry(2.6, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#ffffff', { at: [0, 3.6, 0] }));
  stage.sprinkle(mushroom, stage.spots(150, 0, 70), [0.6, 2], { sink: 0.3, tints: ['#9dff5a', '#5ae8ff', '#e07aff'], material: new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#1f3a2a' }) });
  const grass = prop(...[0, 1, 2, 3, 4].map((k) => part(cone(0.5, 5, 4), '#ffffff', { size: [1, 1, 0.4] }).translate(0, 2.4, 0).rotateX(0.4).rotateY(k * 1.257)));
  stage.sprinkle(grass, stage.spots(260, 0, 80), [0.6, 1.4], { sink: 0.3, tints: theme.pit, material: swaying(stage, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), 0.01, 1.2) });

  // Ghosts with somewhere to be.
  const ghost = prop(
    part(new THREE.SphereGeometry(2.4, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#ffffff', { at: [0, 2, 0] }), part(tube(2.4, 2.7, 4, 14), '#f0eaff', { at: [0, 0, 0] }), ...[0, 1, 2, 3, 4, 5].map((k) => part(cone(1.1, 1.8, 6), '#e2d8ff', { at: [Math.cos(k * 1.047) * 1.6, -2.7, Math.sin(k * 1.047) * 1.6], turn: [Math.PI, 0, 0] })),
    ...[-1, 1].flatMap((s) => [part(orb(0.5), '#241c40', { at: [s * 0.9, 2.4, 2.2], size: [1, 1.5, 0.5] }), part(orb(0.8), '#ffffff', { at: [s * 2.6, 0.6, 0.8], size: [1.4, 0.7, 0.7] })]), part(orb(0.6), '#241c40', { at: [0, 1, 2.4], size: [1, 1.2, 0.5] }),
  );
  stage.drifters(ghost, stage.spots(34, 13, 60).map((p, i) => ({ x: p.x, y: p.y + rng.range(16, 36), z: p.z, r: 8, speed: rng.sign() * rng.range(2, 5), phase: i, s: rng.range(0.9, 1.7), bob: 2.4, tint: rng.pick(['#ffffff', '#d8ffe0', '#e4d8ff']) })), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#5a4f8a', transparent: true, opacity: 0.86 }));
  const bat = prop(part(orb(0.7), '#2a1f4a', { size: [1, 0.9, 1.4] }), ...[-1, 1].flatMap((s) => [part(box(2.6, 0.1, 1.5), '#3a2c60', { at: [s * 1.7, 0.5, 0], turn: [0, 0, s * 0.45] }), part(cone(0.2, 0.6, 4), '#2a1f4a', { at: [s * 0.3, 0.8, 0.6] })]));
  stage.drifters(bat, stage.spots(9, 30, 70).flatMap((p) => Array.from({ length: 6 }, (_, k) => ({ x: p.x, y: p.y + 38 + k * 2.2, z: p.z, r: 16 + k * 1.4, speed: 13, phase: k * 0.5, s: 1.1, bob: 2 }))));
  stage.motes(150, ['#c8ff6a', '#ffb04a'], 0.2, [0.5, 0.5, 0.3], 1.6);
}
