import * as THREE from 'three';
import { Stage, box, cone, lump, orb, part, prop, ramp, swaying, tube } from './kit';

const MARBLE = '#f4efdf';
const SHADE = '#c9dcd8';
const GOLD = '#ffbf2e';

/** A drowned city: temples and columns among coral, kelp and fish. */
export function atlantis(stage: Stage) {
  const { rng, theme } = stage;
  stage.relief = (x, z, d) => stage.noise(x, z, 40) * 4 + stage.noise(x, z, 13, 4) + Math.max(0, d - 80) * 0.15;
  stage.terrain((y) => ramp(['#2f9aa8', '#7fcdb8', '#f2e2ac'], (y + 5) / 9), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));

  const fluted = (top: number, bottom: number) => tube(top, bottom, 1, 8).translate(0, 0.5, 0);
  stage.pillars(prop(part(fluted(0.95, 1.1), MARBLE), part(box(2.9, 0.04, 2.9), GOLD, { at: [0, 0.98, 0] }), part(box(2.6, 0.05, 2.6), SHADE, { at: [0, 0.92, 0] }), part(box(3, 0.16, 3), SHADE, { at: [0, 0.08, 0] })));

  const column = (x: number, z: number, y: number, h: number) => [
    part(tube(1.1, 1.3, h, 9), MARBLE, { at: [x, y + h / 2, z] }),
    part(box(3.2, 1, 3.2), GOLD, { at: [x, y + h, z] }),
    part(box(3.2, 1, 3.2), SHADE, { at: [x, y + 0.4, z] }),
  ];
  const front = [-14, -7, 0, 7, 14];
  const temple = prop(
    ...[0, 1, 2].map((k) => part(box(44 - k * 3, 2, 32 - k * 3), k % 2 ? SHADE : MARBLE, { at: [0, 1 + k * 2, 0] })),
    ...front.flatMap((x) => [...column(x, 10, 6, 16), ...column(x, -10, 6, 16)]),
    part(box(28, 15, 12), '#7fb8bf', { at: [0, 13.5, 0] }),
    part(box(38, 3, 28), MARBLE, { at: [0, 24, 0] }),
    // A three-sided prism lying on its side makes the gable.
    part(new THREE.CylinderGeometry(1, 1, 28, 3).rotateX(-Math.PI / 2), SHADE, { at: [0, 29, 0], size: [22, 9, 1] }),
    part(orb(2.4), GOLD, { at: [0, 29, 13.6], size: [1, 1, 0.4] }),
  );
  stage.sprinkle(temple, stage.spots(8, 46, 115, 34), [0.9, 1.4], { sink: 3 });
  const dome = prop(
    part(tube(15, 16, 4, 16), SHADE, { at: [0, 2, 0] }),
    ...Array.from({ length: 8 }, (_, k) => column(Math.cos(k * 0.785) * 11, Math.sin(k * 0.785) * 11, 4, 14)).flat(),
    part(tube(13.5, 13.5, 2, 16), MARBLE, { at: [0, 19.5, 0] }),
    part(new THREE.SphereGeometry(12, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#28b7a6', { at: [0, 20.5, 0] }),
    part(cone(1, 6, 8), GOLD, { at: [0, 34.5, 0] }),
  );
  stage.sprinkle(dome, stage.spots(9, 34, 110, 20), [0.9, 1.6], { sink: 2 });
  // Poseidon's trident, planted in the sand.
  const trident = prop(
    part(tube(1, 1.2, 46, 8), GOLD, { at: [0, 23, 0] }),
    part(box(17, 2, 2), GOLD, { at: [0, 44, 0] }),
    ...[-7.5, 0, 7.5].flatMap((x) => [part(tube(0.8, 0.8, x ? 10 : 14, 8), GOLD, { at: [x, x ? 49 : 51, 0] }), part(cone(2, 5, 4), '#ffe58a', { at: [x, x ? 56 : 60, 0] })]),
  );
  stage.sprinkle(trident, stage.spots(4, 30, 70, 14), [0.9, 1.2], { sink: 5 });

  const ruin = prop(...column(0, 0, 0, 15), part(lump(1.6, 0), MARBLE, { at: [3, 0.6, 2] }));
  stage.sprinkle(ruin, stage.spots(60, 17, 80, 4), [0.8, 1.4], { sink: 1, tall: [0.5, 1.4] });
  const fallen = prop(...[0, 1, 2].map((k) => part(tube(1.2, 1.2, 4.6, 9), k % 2 ? SHADE : MARBLE, { at: [k * 5.2 - 5, 1, k * 0.5], turn: [0, k * 0.15, Math.PI / 2] })));
  stage.sprinkle(fallen, stage.spots(50, 0, 70), [0.9, 1.4]);

  const branch = (x: number, z: number, lean: number, h: number) => part(tube(0.35, 0.7, h, 6), '#ffffff', { at: [x, h / 2, z], turn: [z ? lean : 0, 0, -x * 0.2] });
  const coral = prop(branch(0, 0, 0, 6), branch(1.3, 0, 0, 5), branch(-1.3, 0, 0, 4.4), branch(0.3, 1.2, 0.35, 4), branch(-0.3, -1.2, -0.35, 4.6), part(orb(0.7), '#fff0d8', { at: [0, 6, 0] }));
  stage.sprinkle(coral, stage.spots(260, 0, 80), [0.8, 2], { sink: 0.4, tints: theme.pit });
  const brain = prop(part(lump(2, 1), '#ffffff', { size: [1, 0.7, 1] }), part(tube(3, 0.5, 1.4, 9), '#ffe9f4', { at: [2.6, 1.6, 0] }));
  stage.sprinkle(brain, stage.spots(140, 0, 80), [0.7, 1.8], { tints: theme.pit });

  const blade = new THREE.CylinderGeometry(0.15, 0.9, 22, 4, 9).translate(0, 11, 0).scale(1, 1, 0.3);
  const kelp = prop(part(blade.clone(), '#ffffff'), part(blade.clone(), '#d8f0c0', { at: [1.6, 0, 0.6], size: [1, 0.75, 1] }), part(blade, '#e8ffd8', { at: [-1.3, 0, -0.9], size: [1, 0.6, 1] }));
  const weed = swaying(stage, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.007, 1.3);
  stage.sprinkle(kelp, stage.spots(190, 13, 85), [0.7, 1.5], { sink: 0.5, tints: ['#1fa86a', '#3cc46a', '#8bcf3f', '#17908a'], material: weed });

  const fish = prop(
    part(orb(1), '#ffffff', { size: [0.5, 0.9, 1.4] }),
    part(cone(0.9, 1.3, 4), '#ffffff', { at: [0, 0, -1.7], turn: [Math.PI / 2, 0, 0], size: [0.3, 1, 1] }),
    part(box(0.95, 1.5, 0.35), '#fff4b0', { at: [0, 0, 0.3] }),
    part(orb(0.16), '#12082e', { at: [0.42, 0.2, 0.9] }),
    part(orb(0.16), '#12082e', { at: [-0.42, 0.2, 0.9] }),
  );
  stage.drifters(fish, stage.spots(26, 24, 60).flatMap((p) => {
    const tint = rng.pick(['#ff8a1f', '#ffd21f', '#ff4f9a', '#7a5cff', '#2fe0c0']);
    const speed = rng.sign() * rng.range(3, 6);
    const y = rng.range(16, 36);
    return Array.from({ length: 9 }, (_, k) => ({ x: p.x, y: p.y + y + rng.range(-2, 2), z: p.z, r: 10 + rng.range(-2.5, 2.5), speed, phase: k * 0.24, s: rng.range(0.7, 1.2), bob: 0.6, tint }));
  }));
  const whale = prop(
    part(orb(6), '#4a6ff0', { size: [1, 0.85, 2] }),
    part(orb(5.6), '#dff0ff', { at: [0, -1.3, 1], size: [0.95, 0.75, 1.9] }),
    part(cone(3.4, 10, 8), '#4a6ff0', { at: [0, 0.6, -14], turn: [-Math.PI / 2, 0, 0] }),
    ...[-1, 1].flatMap((s) => [
      part(box(7, 0.6, 3.4), '#3a5ad8', { at: [s * 3.4, 1, -19], turn: [0, s * 0.5, 0] }),
      part(box(7, 0.6, 3), '#3a5ad8', { at: [s * 7.5, -2, 3], turn: [0, s * 0.4, s * -0.3] }),
      part(orb(0.6), '#12082e', { at: [s * 5.2, 0.8, 7] }),
    ]),
  );
  stage.drifters(whale, stage.spots(3, 48, 75, 30).map((p, i) => ({ x: p.x, y: p.y + 48, z: p.z, r: 32, speed: 5, phase: i * 2, s: 1, bob: 3 })));

  // Sunbeams slanting down from the surface.
  const beam = new THREE.CylinderGeometry(3, 9, 130, 10, 1, true).translate(0, 40, 0).rotateZ(0.22);
  stage.sprinkle(beam, stage.spots(34, 26, 100, 8), [0.7, 1.3], {
    material: new THREE.MeshBasicMaterial({ color: '#c8fff4', transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
  });
  stage.motes(260, ['#ffffff', '#a8f4ff'], 0.3, [0, 3.2, 0], 0.7, 0.6);
}
