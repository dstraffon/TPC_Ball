import * as THREE from 'three';
import { Stage, box, canvasTexture, cone, lump, orb, part, prop, ramp, tube } from './kit';

/** Stone roads over a lava sea, between smoking volcanoes. */
export function volcano(stage: Stage) {
  const { rng, track } = stage;
  stage.relief = (x, z, d) => stage.noise(x, z, 34) * 7 + stage.noise(x, z, 12, 4) * 1.6 + Math.max(0, d - 90) * 0.2;
  stage.terrain((y) => ramp(['#7a2f3a', '#4a3046', '#5a3f58', '#6d5068'], (y + 1) / 9), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));

  const crust = canvasTexture(256, 256, (c) => {
    c.fillStyle = '#ff6a1a';
    c.fillRect(0, 0, 256, 256);
    // Blobs wrap at the edges so the pattern repeats without a seam.
    const blob = (x: number, y: number, r: number, color: string) => {
      c.fillStyle = color;
      for (const a of [-256, 0, 256])
        for (const b of [-256, 0, 256]) {
          c.beginPath();
          c.ellipse(x + a, y + b, r, r * 0.7, x, 0, 7);
          c.fill();
        }
    };
    for (let k = 0; k < 26; k++) blob(rng.range(0, 256), rng.range(0, 256), rng.range(12, 34), '#ffa21f');
    for (let k = 0; k < 22; k++) blob(rng.range(0, 256), rng.range(0, 256), rng.range(5, 16), '#ffe25a');
    for (let k = 0; k < 20; k++) blob(rng.range(0, 256), rng.range(0, 256), rng.range(5, 15), '#c9301f');
  });
  crust.wrapS = crust.wrapT = THREE.RepeatWrapping;
  stage.terrain(() => new THREE.Color('#ffffff'), new THREE.MeshBasicMaterial({ map: crust }), { lift: 0, bumpy: false });
  stage.onUpdate((t) => crust.offset.set(t * 0.012, t * 0.02));

  stage.pillars(prop(part(tube(1.4, 1.7, 1, 6).translate(0, 0.5, 0), '#5a4a66'), part(tube(2.1, 1.5, 0.06, 6), '#7a6a88', { at: [0, 0.97, 0] }), part(tube(1.8, 1.8, 0.05, 6), '#ff7a1f', { at: [0, 0.16, 0] })));

  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  const mountain = prop(part(tube(11, 40, 60, 11), '#4a3046', { at: [0, 30, 0] }), part(tube(12.5, 17, 9, 11), '#6d4a5c', { at: [0, 56, 0] }));
  // Streams running down the slope: one narrow slab per side, tipped to lie on it.
  const streams = prop(
    part(tube(10, 10, 1, 11), '#ffd04a', { at: [0, 60.4, 0] }),
    ...[0, 2, 4, 7, 9].map((k) => part(box(k % 2 ? 2.4 : 4, 66, 1), k % 2 ? '#ffb02a' : '#ff6a1a', { turn: [-0.45, 0, 0] }).translate(0, 30, 25.2).rotateY((k * Math.PI * 2) / 11 + Math.PI / 11)),
  );
  const vents = stage.spots(6, 95, 160, 46).map((p) => ({ ...p, y: p.y - 7, s: rng.range(0.9, 1.5), yaw: rng.range(0, 6) }));
  stage.scatter(mountain, vents);
  stage.scatter(streams, vents, glow);
  const puffs = vents.flatMap((v) => Array.from({ length: 9 }, (_, k) => ({ v, k })));
  const smoke = stage.scatter(lump(1, 1), puffs.map(({ v }) => ({ x: v.x, y: v.y, z: v.z, tint: rng.pick(['#7a5568', '#94667a', '#5d4258']) })), new THREE.MeshLambertMaterial({ flatShading: true }));
  const m = new THREE.Matrix4();
  stage.onUpdate((t) => {
    puffs.forEach(({ v, k }, i) => {
      const u = (t * 0.045 + k / 9 + v.x) % 1;
      const f = u < 0 ? u + 1 : u;
      const r = v.s * (4 + f * 13) * Math.min(1, (1 - f) * 5);
      smoke.setMatrixAt(i, m.makeScale(r, r, r).setPosition(v.x + f * f * 26 + Math.sin(k * 9) * 3, v.y + v.s * (60 + f * 58), v.z + Math.cos(k * 7) * 3));
    });
    smoke.instanceMatrix.needsUpdate = true;
  });

  const spire = prop(...[[0, 0, 30], [2.6, 0.6, 22], [-2.4, 1, 25], [0.8, -2.6, 17], [-1.4, 3, 13], [3, 3, 9]].map(([x, z, h], k) => part(tube(1.5, 1.6, h, 6), k % 2 ? '#6a5672' : '#574560', { at: [x, h / 2, z] })));
  stage.sprinkle(spire, stage.spots(80, 20, 100, 6), [0.8, 1.6], { sink: 3, tall: [0.6, 1.5] });
  const bone = '#fff0d4';
  const skull = prop(
    part(orb(5), bone, { at: [0, 6, 0], size: [1, 0.85, 1] }),
    part(box(6, 4, 9), bone, { at: [0, 3.4, 5.5] }),
    ...[-1, 1].flatMap((s) => [
      part(orb(1.4), '#ff6a1a', { at: [s * 2.6, 6.6, 3.6] }),
      part(cone(1.2, 8, 6), '#c9a27a', { at: [s * 5, 10.5, -1.4], turn: [-0.4, 0, s * -0.7] }),
      ...[4, 6.4, 8.8].map((z) => part(cone(0.6, 1.8, 4), '#ffffff', { at: [s * 2.5, 0.8, z], turn: [Math.PI, 0, 0] })),
    ]),
  );
  stage.sprinkle(skull, stage.spots(16, 24, 65, 10), [1, 1.6], { sink: 0.5 });
  stage.sprinkle(lump(1, 0), stage.spots(240, 0, 90), [0.8, 3.4], { tints: ['#5d4458', '#6f536a', '#4a3548'], material: new THREE.MeshLambertMaterial({ flatShading: true }) });
  const crystal = prop(part(cone(1.1, 7, 5), '#ffffff', { at: [0, 3, 0] }), part(cone(0.8, 4.6, 5), '#ffffff', { at: [1.2, 1.8, 0], turn: [0, 0, -0.4] }), part(cone(0.7, 4, 5), '#ffffff', { at: [-1, 1.5, 0.4], turn: [0.2, 0, 0.45] }));
  stage.sprinkle(crystal, stage.spots(90, 6, 70), [0.7, 1.7], { sink: 0.3, tints: ['#ff4fa0', '#b45cff', '#ff8a3d'], material: new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, emissive: '#401030' }) });

  // Lava bombs hopping out of the sea beside the road.
  const jets: { x: number; y: number; z: number; phase: number; high: number; s: number; tint: string }[] = [];
  for (let i = 30; i < track.samples.length; i += 38) {
    const s = track.samples[i];
    const lat = rng.sign() * rng.range(16, 26);
    const x = s.p.x + s.r.x * lat;
    const z = s.p.z + s.r.z * lat;
    if (stage.dist(x, z) > 13) jets.push({ x, y: stage.base(x, z).y, z, phase: rng.next(), high: rng.range(22, 34), s: rng.range(1, 2), tint: rng.pick(['#ffb02a', '#ff7a1f', '#ffe25a']) });
  }
  const bombs = stage.scatter(lump(1, 1), jets, new THREE.MeshBasicMaterial());
  stage.onUpdate((t) => {
    jets.forEach((j, i) => {
      const u = ((t * 0.32 + j.phase) % 1) * 1.6;
      const h = u < 1 ? 4 * u * (1 - u) * j.high : -4;
      bombs.setMatrixAt(i, m.makeScale(j.s, j.s, j.s).setPosition(j.x, j.y + h, j.z));
    });
    bombs.instanceMatrix.needsUpdate = true;
  });
  stage.motes(240, ['#ffb02a', '#ff5a1f'], 0.17, [1.2, 3.4, 0.6], 1.3);
}
