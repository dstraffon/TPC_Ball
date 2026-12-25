import * as THREE from 'three';
import { Stage, box, cone, lump, orb, part, prop, ramp, tube } from './kit';

/** Rolling dunes with mesas, pyramids, cacti and hot-air balloons. */
export function desert(stage: Stage) {
  const { rng } = stage;
  // Long ridges, all swept the same way by the wind.
  stage.relief = (x, z, d) => {
    const ridge = 1 - Math.abs(Math.sin((x * 0.6 + z) / 34 + stage.noise(x, z, 70) * 1.6));
    return (ridge * 7 - 3) * Math.min(1.8, 0.8 + d / 120) + stage.noise(x, z, 60, 3) * 2;
  };
  stage.terrain((y) => ramp(['#d9743c', '#ee9b4a', '#f8bd62', '#ffd98a'], (y + 4) / 12), new THREE.MeshLambertMaterial({ vertexColors: true }));

  stage.pillars(
    prop(
      part(box(1.9, 1, 1.9).translate(0, 0.5, 0), '#d98a55'),
      part(box(2.7, 0.05, 2.7), '#f0b070', { at: [0, 0.97, 0] }),
      ...[0.2, 0.45, 0.7].map((y) => part(box(2.1, 0.035, 2.1), '#1f5fd6', { at: [0, y, 0] })),
    ),
  );

  const courses = [];
  for (let k = 0; k < 9; k++) courses.push(part(box(46 - k * 5, 3.6, 46 - k * 5), k % 2 ? '#f0b765' : '#ffd083', { at: [0, 1.8 + k * 3.6, 0] }));
  const pyramid = prop(...courses, part(cone(4, 5, 4), '#fff27a', { at: [0, 34.5, 0], turn: [0, Math.PI / 4, 0] }), part(box(5, 8, 2), '#8a3f2a', { at: [0, 4, 22.6] }));
  stage.sprinkle(pyramid, stage.spots(5, 58, 140, 42), [1, 1.8], { sink: 4 });

  const bands = ['#b84a3a', '#d8643a', '#f0935a', '#c9523a', '#e87f4a'];
  const mesa = prop(...bands.map((c, k) => part(tube(12 - k * 0.9 + (k % 2), 13 - k * 0.9 + (k % 2), 9, 9), c, { at: [0, 4.5 + k * 9, 0], turn: [0, k * 0.3, 0] })));
  stage.sprinkle(mesa, stage.spots(34, 40, 170, 16), [0.7, 1.7], { sink: 4, tall: [0.6, 1.3] });
  const arch = prop(
    ...[-1, 1].map((s) => part(tube(3.4, 5, 24, 7), '#cf5f3c', { at: [s * 13, 12, 0] })),
    part(new THREE.TorusGeometry(13, 3.6, 6, 12, Math.PI), '#e07a48', { at: [0, 23, 0] }),
  );
  stage.sprinkle(arch, stage.spots(7, 32, 80, 18), [0.8, 1.3], { sink: 3 });

  const green = '#2f9e5a';
  const cactus = prop(
    part(tube(1, 1.1, 10, 9), green, { at: [0, 5, 0] }),
    part(orb(1), green, { at: [0, 10, 0] }),
    part(tube(0.6, 0.6, 3, 8), green, { at: [2, 5, 0], turn: [0, 0, 1.57] }),
    part(tube(0.6, 0.6, 3.4, 8), green, { at: [3.4, 6.7, 0] }),
    part(orb(0.6), green, { at: [3.4, 8.4, 0] }),
    part(orb(0.6), green, { at: [3.4, 5, 0] }),
    part(tube(0.55, 0.55, 2.6, 8), '#38ad66', { at: [-1.8, 3.6, 0], turn: [0, 0, 1.57] }),
    part(tube(0.55, 0.55, 3, 8), '#38ad66', { at: [-3, 5, 0] }),
    part(orb(0.55), '#38ad66', { at: [-3, 6.5, 0] }),
    part(orb(0.55), '#38ad66', { at: [-3, 3.6, 0] }),
    part(lump(0.8, 0), '#ff4f9a', { at: [0, 11.2, 0] }),
    part(lump(0.5, 0), '#ff4f9a', { at: [3.4, 9.1, 0] }),
  );
  stage.sprinkle(cactus, stage.spots(150, 4, 90), [0.7, 1.5], { sink: 0.6 });
  stage.sprinkle(lump(1, 0), stage.spots(160, 0, 90), [0.8, 3], { tints: ['#c9603c', '#e08a52', '#a84a38'], material: new THREE.MeshLambertMaterial({ flatShading: true }) });

  // A white balloon with a stripe takes any tint.
  const balloon = prop(
    part(new THREE.SphereGeometry(8, 14, 10), '#ffffff', { at: [0, 14, 0], size: [1, 1.1, 1] }),
    part(tube(8.1, 8.1, 3, 14), '#ffe9c9', { at: [0, 14, 0] }),
    part(tube(5.4, 1.8, 6, 14), '#ffffff', { at: [0, 6.6, 0] }),
    part(box(2.6, 2, 2.6), '#8a4a2a', { at: [0, 0, 0] }),
    ...[[-1, -1], [1, 1], [-1, 1], [1, -1]].map(([x, z]) => part(tube(0.08, 0.08, 4, 4), '#5a2f1a', { at: [x, 2.4, z] })),
  );
  stage.drifters(balloon, stage.spots(14, 34, 110, 12).map((p, i) => ({
    x: p.x, y: p.y + rng.range(36, 66), z: p.z, r: 6, speed: 0.5, phase: i, s: rng.range(0.8, 1.4), bob: 1.6, tint: ['#ff3b5f', '#2f7bff', '#ffd21f', '#1fc2a0', '#a44bff'][i % 5],
  })));
  stage.motes(110, ['#ffe9b8', '#ffd28a'], 0.13, [7, -0.4, 3], 0.6, 0.7);
}
