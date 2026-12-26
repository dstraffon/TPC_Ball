import * as THREE from 'three';
import { Stage, box, cone, lump, orb, part, prop, ramp, tube } from './kit';

/** A moon base with rockets, domes and curious locals, and planets filling the sky. */
export function moon(stage: Stage) {
  const { rng } = stage;
  stage.relief = (x, z, d) => stage.noise(x, z, 42) * 5 + stage.noise(x, z, 14, 4) * 1.2 + Math.max(0, d - 80) * 0.2 * (0.8 + stage.noise(x, z, 70, 5));
  stage.terrain((y) => ramp(['#7466b8', '#9a8cd8', '#b8aef0', '#d4ccff'], (y + 5) / 13), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));

  const white = '#f4f6ff';
  const steel = '#aab4d8';
  stage.pillars(prop(part(tube(0.7, 0.7, 1, 8).translate(0, 0.5, 0), white), part(tube(2, 0.8, 0.04, 8), '#ff5fd0', { at: [0, 0.97, 0] }), ...[0.25, 0.5, 0.75].map((y) => part(tube(1.1, 1.1, 0.02, 8), steel, { at: [0, y, 0] }))));

  const crater = prop(part(new THREE.TorusGeometry(10, 2.4, 6, 20).rotateX(Math.PI / 2), '#ffffff'), part(tube(9.6, 9.6, 0.4, 20), '#8a7cc8', { at: [0, 0.6, 0] }));
  stage.sprinkle(crater, stage.spots(130, 0, 110), [0.4, 1.7], { tints: ['#b8aef0', '#a598e0', '#c8c0f8'], tall: [0.6, 1] });

  const windowed = (r: number, y: number) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => part(orb(1.3), '#ffe98a', { at: [Math.cos(k * 0.785) * r, y, Math.sin(k * 0.785) * r] }));
  const base = prop(
    part(tube(15, 16, 6, 18), white, { at: [0, 3, 0] }), ...windowed(15.4, 3.4), part(new THREE.SphereGeometry(14, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), '#5fe0f0', { at: [0, 6, 0] }), part(tube(14.3, 14.3, 1.2, 18), '#ff5fd0', { at: [0, 6.2, 0] }),
    part(tube(3, 3, 18, 10), steel, { at: [20, 4, 0], turn: [0, 0, Math.PI / 2] }), part(tube(8, 8.6, 5, 14), white, { at: [32, 2.5, 0] }), part(new THREE.SphereGeometry(7.6, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), '#ffb84a', { at: [32, 5, 0] }),
    part(tube(0.4, 0.4, 14, 6), steel, { at: [0, 26, 0] }), part(orb(1.4), '#ff3b5f', { at: [0, 33, 0] }),
  );
  stage.scatter(base, stage.furnish([[-17, 0, -17, 17, 22, 17], [-1, 0, -1, 1, 35, 1], [16, 0, -9, 42, 14, 9]], 12, [22, 100], { room: 30, s: [0.9, 1.5] }).map((s) => ({ ...s, y: s.y - 2 })));

  const rocket = prop(
    part(tube(5.4, 6, 30, 16), white, { at: [0, 24, 0] }), part(tube(5.7, 5.7, 5, 16), '#ff4d5f', { at: [0, 30, 0] }), part(new THREE.SphereGeometry(5.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#ff4d5f', { at: [0, 39, 0], size: [1, 2.6, 1] }), part(orb(2.5), '#5fe0f0', { at: [0, 34, 4.6], size: [1, 1, 0.5] }),
    ...[0, 1, 2, 3].map((k) => part(box(1.4, 13, 8), '#ff4d5f').translate(0, 11, 8.4).rotateY(k * 1.571)), part(tube(3.4, 5, 5, 14), '#5a6088', { at: [0, 6.5, 0] }), part(tube(11, 13, 3, 12), steel, { at: [0, 1.5, 0] }),
  );
  stage.scatter(rocket, stage.furnish([[-13, 0, -13, 13, 54, 13]], 16, [20, 95], { room: 16, s: [0.9, 1.9] }).map((s) => ({ ...s, y: s.y - 1 })), new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 50 }));

  // Two rockets keep taking off and coming back.
  const flights = stage.furnish([[-9, 0, -9, 9, 300, 9]], 5, [30, 90], { room: 16 });
  const flame = part(cone(3.4, 15, 10), '#ffd23f', { at: [0, -3.6, 0], turn: [Math.PI, 0, 0] });
  const ship = stage.scatter(prop(rocket.clone(), flame), flights, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#2a2030' }));
  const m = new THREE.Matrix4();
  stage.onUpdate((t) => {
    flights.forEach((f, i) => {
      const u = (t * 0.05 + i * 0.37) % 1;
      const up = Math.max(0, Math.sin(u * Math.PI)) ** 3 * 230;
      ship.setMatrixAt(i, m.makeRotationY(t * 0.3).setPosition(f.x, f.y + up, f.z));
    });
    ship.instanceMatrix.needsUpdate = true;
  });

  const dish = prop(part(tube(1, 1.8, 11, 8), steel, { at: [0, 5.5, 0] }), part(new THREE.SphereGeometry(8, 16, 6, 0, Math.PI * 2, 0, 1.1), white, { at: [0, 19, 3], turn: [Math.PI + 0.7, 0, 0] }), part(tube(0.25, 0.25, 9, 5), '#ff5fd0', { at: [0, 15.4, 6.4], turn: [0.7, 0, 0] }), part(orb(0.9), '#ffd23f', { at: [0, 18.6, 9.2] }));
  stage.sprinkle(dish, stage.spots(34, 16, 90, 8), [0.8, 1.6], { sink: 0.6 });
  const buggy = prop(part(box(5, 1.2, 8), white, { at: [0, 2, 0] }), part(box(4, 2, 3), '#ffb84a', { at: [0, 3.4, -1] }), ...[-1, 1].flatMap((s) => [-3, 0, 3].map((z) => part(tube(1.2, 1.2, 1, 10), '#3a3f6a', { at: [s * 2.9, 1.2, z], turn: [0, 0, Math.PI / 2] }))), part(tube(0.12, 0.12, 4, 4), steel, { at: [1.6, 5, 2] }), part(box(1.6, 1, 0.1), '#ff4d5f', { at: [2.4, 6.6, 2] }));
  stage.sprinkle(buggy, stage.spots(38, 8, 70, 4), [0.9, 1.5]);
  const crystal = prop(part(cone(1.4, 11, 5), '#ffffff', { at: [0, 4.6, 0] }), part(cone(1, 7, 5), '#ffffff', { at: [1.8, 2.8, 0], turn: [0, 0, -0.42] }), part(cone(0.9, 6, 5), '#ffffff', { at: [-1.4, 2.3, 0.8], turn: [0.3, 0, 0.45] }));
  stage.sprinkle(crystal, stage.spots(150, 5, 85), [0.6, 1.9], { sink: 0.4, tints: ['#5fe0f0', '#ff5fd0', '#9dff6a'], material: new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 90, emissive: '#2a2050' }) });
  stage.sprinkle(lump(1, 0), stage.spots(220, 0, 95), [0.8, 3.6], { tints: ['#a598e0', '#8a7cc8', '#c8c0f8'], material: new THREE.MeshLambertMaterial({ flatShading: true }) });
  const alien = prop(
    part(orb(2.4), '#ffffff', { at: [0, 3, 0], size: [1, 1.25, 1] }), part(orb(1.5), '#fffdf4', { at: [0, 4.2, 1.6] }), part(orb(0.75), '#241c40', { at: [0, 4.2, 2.7] }), part(box(1.6, 0.35, 0.4), '#241c40', { at: [0, 2.2, 2.3] }),
    ...[-1, 1].flatMap((s) => [part(tube(0.16, 0.16, 2.4, 5), '#ffffff', { at: [s * 1, 6.8, 0], turn: [0, 0, s * -0.3] }), part(orb(0.5), '#ffd23f', { at: [s * 1.4, 8, 0] }), part(orb(0.7), '#ffffff', { at: [s * 2.6, 3.6, 0.3], size: [1.5, 0.6, 0.6], turn: [0, 0, s * 0.6] }), part(orb(0.9), '#ffffff', { at: [s * 1, 0.4, 0.5], size: [1, 0.6, 1.4] })]),
  );
  stage.sprinkle(alien, stage.spots(90, 7, 60, 2), [0.8, 1.7], { tints: ['#7dff6a', '#ff8ae0', '#6ad8ff'], material: new THREE.MeshLambertMaterial({ vertexColors: true }) });

  const saucer = prop(part(orb(6), steel, { size: [1, 0.28, 1] }), part(new THREE.SphereGeometry(3, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), '#8affc8', { at: [0, 1.2, 0] }), part(tube(6.1, 6.1, 0.5, 18), '#ff5fd0'), ...[0, 1, 2, 3, 4, 5].map((k) => part(orb(0.7), '#ffe98a', { at: [Math.cos(k * 1.047) * 4.4, -1, Math.sin(k * 1.047) * 4.4] })));
  stage.drifters(saucer, stage.spots(16, 28, 80).map((p, i) => ({ x: p.x, y: p.y + rng.range(32, 58), z: p.z, r: 13, speed: rng.sign() * 7, phase: i, s: rng.range(0.9, 1.6), bob: 2.5 })));

  // Planets hang at a fixed distance, like the sky.
  const far = new THREE.Group();
  const shine = (g: THREE.BufferGeometry) => new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, emissive: '#2a2050' }));
  const globe = (r: number) => new THREE.SphereGeometry(r, 32, 20);
  const ringed = shine(prop(part(globe(62), '#ffb067'), ...[-30, -6, 20].map((y) => part(tube(Math.sqrt(62.5 ** 2 - (y + 5) ** 2), Math.sqrt(62.5 ** 2 - (y - 5) ** 2), 10, 32), '#ff8f5a', { at: [0, y, 0] })), part(new THREE.TorusGeometry(100, 11, 2, 60).rotateX(Math.PI / 2), '#ffe3a8', { size: [1, 0.1, 1] }), part(new THREE.TorusGeometry(80, 5, 2, 60).rotateX(Math.PI / 2), '#ff9ad0', { size: [1, 0.1, 1] })));
  ringed.position.set(-250, 190, 380);
  ringed.rotation.set(0.35, 0, 0.3);
  const home = shine(prop(part(globe(44), '#3f9aff'), ...Array.from({ length: 9 }, (_, k) => {
    const v = new THREE.Vector3(Math.sin(k * 2.4) * Math.cos(k * 0.7 - 2), Math.sin(k * 0.7 - 2) * 0.8, Math.cos(k * 2.4) * Math.cos(k * 0.7 - 2)).normalize().multiplyScalar(33);
    return part(lump(14, 2), k % 4 ? '#5fd05a' : '#ffffff', { at: [v.x, v.y, v.z] });
  })));
  home.position.set(330, 150, -300);
  const small = shine(part(globe(20), '#ff7ad8'));
  small.position.set(360, 260, 240);
  far.add(ringed, home, small);
  far.traverse((o) => (o.frustumCulled = false));
  stage.group.add(far);
  stage.onUpdate((t, eye) => {
    far.position.copy(eye);
    home.rotation.y = t * 0.04;
  });
  stage.motes(90, ['#ffffff', '#c8b8ff'], 0.12, [0.4, 0.15, 0.2], 0.5, 0.7);
}
