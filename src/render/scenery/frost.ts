import * as THREE from 'three';
import { Stage, box, cone, lump, orb, part, prop, ramp, tube } from './kit';

/** Snowfields under the northern lights, with pines, ice and giant snowmen. */
export function frost(stage: Stage) {
  const { rng } = stage;
  stage.relief = (x, z, d) => stage.noise(x, z, 44) * 6 + Math.max(0, d - 60) * 0.3 * (0.7 + stage.noise(x, z, 60, 5));
  stage.terrain((y) => ramp(['#a9d0f5', '#e6f3ff', '#ffffff'], (y + 5) / 9), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  stage.terrain(() => new THREE.Color('#4fb4ea'), new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 120, specular: 0x99bbdd }), { lift: -3, bumpy: false, cell: 22 });

  const ice = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 110, specular: 0x88aacc });
  stage.pillars(prop(part(tube(1.3, 0.8, 1, 6).translate(0, 0.5, 0), '#8fd4ff'), part(tube(2, 1.3, 0.06, 6), '#ffffff', { at: [0, 0.97, 0] })), ice);

  const peak = prop(
    part(cone(30, 58, 7), '#6f86c9', { at: [0, 29, 0] }),
    part(cone(16.6, 32, 7), '#ffffff', { at: [0, 43.4, 0] }),
    part(cone(18, 34, 6), '#8299d6', { at: [22, 15, 8] }),
    part(cone(9.6, 18, 6), '#ffffff', { at: [22, 24, 8] }),
  );
  stage.sprinkle(peak, stage.spots(20, 85, 190, 34), [0.9, 1.7], { sink: 8 });

  const snowman = prop(
    part(new THREE.SphereGeometry(8, 16, 12), '#ffffff', { at: [0, 6.5, 0] }),
    part(new THREE.SphereGeometry(6, 16, 12), '#f2f8ff', { at: [0, 17, 0] }),
    part(new THREE.SphereGeometry(4.4, 16, 12), '#ffffff', { at: [0, 25.5, 0] }),
    part(cone(0.9, 5, 8), '#ff8a1f', { at: [0, 25.5, 6], turn: [Math.PI / 2, 0, 0] }),
    ...[-1.5, 1.5].map((x) => part(orb(0.7), '#1a1030', { at: [x, 27, 3.9] })),
    ...[14, 17, 20].map((y) => part(orb(0.7), '#1a1030', { at: [0, y, y === 17 ? 6 : 5.3] })),
    part(new THREE.TorusGeometry(4.2, 1.1, 8, 18).rotateX(Math.PI / 2), '#ff3b5f', { at: [0, 21.8, 0] }),
    part(box(2, 7, 1), '#ff3b5f', { at: [2.6, 18.5, 5.6], turn: [0.1, 0, 0.1] }),
    part(tube(4.6, 4.6, 0.7, 16), '#28268c', { at: [0, 29, 0] }),
    part(tube(3, 3, 5, 16), '#28268c', { at: [0, 31.6, 0] }),
    part(tube(3.1, 3.1, 1.1, 16), '#ffd21f', { at: [0, 30, 0] }),
    ...[-1, 1].map((s) => part(tube(0.35, 0.45, 9, 5), '#7a4d2b', { at: [s * 8.6, 19, 0], turn: [0, 0, s * -1] })),
  );
  const men = stage.spots(9, 28, 62, 14);
  stage.scatter(snowman, men.map((p) => {
    // They turn to watch the race.
    const near = stage.road.reduce((a, b) => (Math.hypot(a.x - p.x, a.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? a : b));
    return { ...p, y: p.y - 1, yaw: Math.atan2(near.x - p.x, near.z - p.z), s: rng.range(0.85, 1.25) };
  }), new THREE.MeshLambertMaterial({ vertexColors: true }));

  const shard = prop(
    part(cone(3, 24, 5), '#9fdcff', { at: [0, 11, 0] }),
    part(cone(2.2, 15, 5), '#d4f1ff', { at: [2.8, 6.5, 1], turn: [0.1, 0, -0.28] }),
    part(cone(2, 13, 5), '#74c4f7', { at: [-2.6, 5.5, -0.6], turn: [-0.1, 0, 0.32] }),
  );
  stage.sprinkle(shard, stage.spots(60, 20, 90, 6), [0.7, 1.6], { sink: 1.5, material: ice });
  stage.sprinkle(shard, stage.spots(70, 0, 60), [0.2, 0.42], { sink: 0.4, material: ice });

  const tier = (y: number, r: number, h: number) => [part(cone(r, h, 8), '#1f7f78', { at: [0, y, 0] }), part(cone(r * 0.72, h * 0.62, 8), '#ffffff', { at: [0, y + h * 0.23, 0] })];
  const pine = prop(part(tube(0.6, 0.8, 4, 6), '#7a4d3b', { at: [0, 1.6, 0] }), ...tier(5.6, 4.4, 7), ...tier(9.4, 3.5, 6), ...tier(12.8, 2.4, 5));
  stage.sprinkle(pine, stage.spots(330, 9, 120), [0.6, 1.4], { sink: 0.4 });
  const igloo = prop(
    part(new THREE.SphereGeometry(5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#ffffff'),
    part(tube(2.4, 2.4, 4, 10), '#d4ecff', { at: [0, 0.6, 5], turn: [Math.PI / 2, 0, 0] }),
    part(tube(1.7, 1.7, 4.1, 10), '#ffb84d', { at: [0, 0.6, 5.05], turn: [Math.PI / 2, 0, 0] }),
  );
  stage.sprinkle(igloo, stage.spots(26, 6, 60, 6), [0.8, 1.4]);
  stage.sprinkle(lump(1, 1), stage.spots(130, 0, 80), [1.5, 4], { tints: ['#ffffff', '#e2f1ff'], tall: [0.4, 0.7], material: new THREE.MeshLambertMaterial({ flatShading: true }) });
  stage.motes(520, ['#ffffff', '#e8f6ff'], 0.26, [1.6, -5, 0.8], 1.1);
}
