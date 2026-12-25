import * as THREE from 'three';
import { Stage, box, cone, lump, orb, part, prop, ramp, swaying, tube } from './kit';

/** Rope bridges over a river valley, with giant trees and lost temples. */
export function jungle(stage: Stage) {
  const { rng, theme } = stage;
  stage.relief = (x, z, d) => stage.noise(x, z, 46) * 6 + Math.max(0, d - 70) * 0.22 * (0.6 + stage.noise(x, z, 90, 5));
  stage.terrain((y) => ramp(['#c9a35a', '#4c9b3a', '#2f8f40', '#1f7a3c'], (y + 5) / 14), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  const water = stage.terrain((_, x, z) => ramp(['#18a7b8', '#35d0cf'], stage.noise(x, z, 14, 9) + 0.5), new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, flatShading: true }), { lift: -2.2, bumpy: false });
  stage.onUpdate((t) => (water.position.y = Math.sin(t * 0.8) * 0.25));

  stage.pillars(
    prop(
      part(tube(0.7, 1.1, 1, 9).translate(0, 0.5, 0), '#8a5a2e'),
      part(tube(1.2, 1.2, 0.03, 9), '#4fb83c', { at: [0, 0.94, 0] }),
      part(tube(1.35, 1.35, 0.02, 9), '#2f9a48', { at: [0, 0.6, 0] }),
    ),
  );

  // Landmarks first, so the trees leave them room.
  const steps = [];
  for (let k = 0; k < 6; k++) steps.push(part(box(30 - k * 4.4, 5, 30 - k * 4.4), k % 2 ? '#a9ab8a' : '#bfc09a', { at: [0, 2.5 + k * 5, 0] }));
  const temple = prop(
    ...steps,
    part(box(6, 31, 1), '#d9d6ad', { at: [0, 14, 9.4], turn: [-0.42, 0, 0] }),
    part(box(7, 6, 7), '#cfcda5', { at: [0, 33, 0] }),
    part(box(3, 4, 0.4), '#2a3a2a', { at: [0, 32, 3.5] }),
    part(box(9, 1.4, 9), '#ff7a3d', { at: [0, 36.6, 0] }),
    part(lump(5), '#3fae45', { at: [11, 13, 8], size: [1, 0.5, 1] }),
    part(lump(4), '#58c244', { at: [-10, 19, -5], size: [1, 0.5, 1] }),
  );
  stage.sprinkle(temple, stage.spots(5, 48, 120, 34), [1, 1.7], { sink: 3 });

  const leafy = (a: string, b: string) => [
    part(lump(6.5), a, { at: [0, 34, 0], size: [1, 0.55, 1] }),
    part(lump(5), b, { at: [4.6, 30.5, 2], size: [1, 0.55, 1] }),
    part(lump(4.6), b, { at: [-4.4, 31, -2.4], size: [1, 0.55, 1] }),
    part(lump(4), a, { at: [0.6, 27, -5], size: [1, 0.5, 1] }),
  ];
  // Trunk and leaves are separate shapes, so that only the leaves take a tint.
  const trunk = prop(part(tube(1.1, 2, 32, 7), '#a86c3e', { at: [0, 16, 0] }), part(cone(3.6, 7, 5), '#94592f', { at: [0, 3, 0] }));
  const canopy = prop(
    ...leafy('#ffffff', '#d4e6c4'),
    ...[0, 1, 2, 3].map((k) => part(tube(0.12, 0.12, 12, 4), '#e4ffc0', { at: [Math.cos(k * 1.7) * 5, 23, Math.sin(k * 1.7) * 5] })),
  );
  const trees = stage.spots(170, 22, 170, 5).map((p) => ({
    x: p.x, y: p.y - 2, z: p.z, yaw: rng.range(0, 6.28), s: rng.range(0.8, 1.5), tall: rng.range(0.85, 1.25), tint: rng.pick(['#3fae45', '#2f9a48', '#6fc943', '#9ad23f', '#22935c']),
  }));
  stage.scatter(trunk, trees.map((t) => ({ ...t, tint: undefined })));
  stage.scatter(canopy, trees);

  const fronds = [];
  for (let k = 0; k < 7; k++) {
    const a = (k * Math.PI * 2) / 7;
    fronds.push(part(cone(0.9, 6.5, 4), k % 2 ? '#5fd13a' : '#38b548', { size: [1, 1, 0.25], turn: [0, 0, 0] })
      .rotateX(1.95).translate(0, 0, 3).rotateY(a).translate(0, 15, 0));
  }
  const palm = prop(
    part(tube(0.35, 0.65, 15, 6), '#b9854a', { at: [0, 7.5, 0] }),
    ...fronds,
    ...[0, 2, 4].map((a) => part(orb(0.6), '#7a4720', { at: [Math.cos(a) * 0.7, 14.3, Math.sin(a) * 0.7] })),
  );
  const swayingLeaves = swaying(stage, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), 0.0022, 1.1);
  stage.sprinkle(palm, stage.spots(150, 12, 70), [0.7, 1.15], { sink: 0.5, material: swayingLeaves });

  const fern = prop(...[0, 1, 2, 3, 4].map((k) => part(cone(0.8, 5, 4), k % 2 ? '#ffffff' : '#dfeccf', { size: [1, 1, 0.3] }).translate(0, 2.4, 0).rotateX(0.75).rotateY(k * 1.257)));
  stage.sprinkle(fern, stage.spots(380, 0, 80), [0.7, 1.7], { sink: 0.3, tints: theme.pit });
  const flower = prop(
    part(tube(0.15, 0.2, 4, 5), '#4fae3a', { at: [0, 2, 0] }),
    ...[0, 1, 2, 3, 4].map((k) => part(orb(1), '#ffffff', { at: [Math.cos(k * 1.257) * 1.3, 4.2, Math.sin(k * 1.257) * 1.3], size: [1, 0.35, 1] })),
    part(orb(0.8), '#ffd23f', { at: [0, 4.5, 0] }),
  );
  stage.sprinkle(flower, stage.spots(120, 0, 60), [0.8, 1.5], { tints: ['#ff4f8f', '#ff8a3d', '#c25cff', '#ffffff'] });

  const parrot = prop(
    part(orb(0.7), '#ffffff', { size: [0.8, 0.8, 1.6] }),
    part(orb(0.55), '#ffffff', { at: [0, 0.4, 1.1] }),
    part(cone(0.22, 0.6, 5), '#ffd23f', { at: [0, 0.3, 1.7], turn: [1.7, 0, 0] }),
    part(box(4.6, 0.12, 1.1), '#2bb8ff', { at: [0, 0.3, 0] }),
    part(box(0.6, 0.12, 2), '#ffd23f', { at: [0, 0, -1.8] }),
  );
  stage.drifters(parrot, stage.spots(9, 34, 70).flatMap((p) => [0, 0.25, 0.5].map((k) => ({
    x: p.x, y: p.y + 34 + k * 5, z: p.z, r: 18, speed: 9, phase: p.x + k, s: 0.9, bob: 1.5, tint: rng.pick(['#ff3b4f', '#2fd06a', '#ff8a1f']),
  }))));
  stage.clouds('#ffffff', '#9fb59a', 60, [40, 70]);
  stage.motes(130, ['#fff6a0', '#c8ff70'], 0.16, [0.6, -0.35, 0.3], 1.4);
}
