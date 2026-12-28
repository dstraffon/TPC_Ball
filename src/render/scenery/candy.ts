import * as THREE from 'three';
import { Stage, canvasTexture, tube } from './kit';

/** A ball pit under the whole course, with lollipops and clouds around it. */
export function candy(stage: Stage) {
  const { theme, rng, track } = stage;
  const stripes = canvasTexture(32, 64, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 32, 64);
    c.fillStyle = theme.side;
    for (const y of [-32, 0, 32, 64]) {
      c.beginPath();
      c.moveTo(0, y); c.lineTo(32, y - 32); c.lineTo(32, y - 16); c.lineTo(0, y + 16);
      c.fill();
    }
  });
  stripes.wrapS = stripes.wrapT = THREE.RepeatWrapping;
  stripes.repeat.set(3, 9);
  stage.pillars(new THREE.CylinderGeometry(0.8, 0.8, 1, 14, 1, true).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ map: stripes }));

  const G = 9;
  const REACH = 9;
  const cells = new Map<string, { x: number; z: number }>();
  for (const p of stage.road)
    for (let a = -REACH; a <= REACH; a++)
      for (let b = -REACH; b <= REACH; b++) {
        if (Math.hypot(a, b) > REACH) continue;
        const x = Math.round(p.x / G) + a;
        const z = Math.round(p.z / G) + b;
        cells.set(`${x},${z}`, { x: x * G, z: z * G });
      }
  // Washed towards the sky colour, so the road and the racers stand out.
  const haze = new THREE.Color(theme.skyLow);
  const washed = theme.pit.map((c) => `#${new THREE.Color(c).lerp(haze, 0.38).getHexString()}`);
  stage.scatter(
    // Open underneath, where nobody looks.
    new THREE.SphereGeometry(1, 16, 7, 0, Math.PI * 2, 0, Math.PI * 0.7),
    [...cells.values()].map((c) => ({
      x: c.x + rng.range(-2, 2), y: stage.ground(c.x, c.z) + rng.range(-1.5, 1.5), z: c.z + rng.range(-2, 2), s: rng.range(5.6, 7.4), tint: rng.pick(washed),
    })),
    new THREE.MeshPhongMaterial({ shininess: 60, specular: 0x666666 }),
  );

  const swirl = canvasTexture(256, 256, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 256, 256);
    c.translate(128, 128);
    for (let k = 0; k < 6; k++) {
      c.rotate(Math.PI / 3);
      c.beginPath();
      c.moveTo(0, 0);
      for (let r = 0; r <= 128; r += 8) c.lineTo(Math.cos(r / 70) * r, Math.sin(r / 70) * r);
      for (let r = 128; r >= 0; r -= 8) c.lineTo(Math.cos(r / 70 + 0.52) * r, Math.sin(r / 70 + 0.52) * r);
      c.fillStyle = '#ffb3c8';
      c.fill();
    }
  });
  const pops = [];
  for (let i = 20; i < track.samples.length; i += 14) {
    const s = track.samples[i];
    const lat = rng.sign() * rng.range(20, 58);
    const x = s.p.x + s.r.x * lat;
    const z = s.p.z + s.r.z * lat;
    if (stage.dist(x, z) < 17) continue;
    pops.push({ x, y: s.p.y - 22, z, r: rng.range(3.5, 6.5), h: rng.range(22, 38), yaw: s.heading + rng.range(-0.5, 0.5), tint: rng.pick(theme.pit) });
  }
  stage.scatter(new THREE.CylinderGeometry(1, 1, 0.35, 28).rotateX(Math.PI / 2), pops.map((p) => ({ ...p, y: p.y + p.h, s: p.r })), new THREE.MeshLambertMaterial({ map: swirl }));
  stage.scatter(tube(0.45, 0.45, 1, 10).translate(0, 0.5, 0), pops.map((p) => ({ x: p.x, y: p.y, z: p.z, tall: p.h })), new THREE.MeshLambertMaterial({ color: '#ffffff' }));
  stage.clouds('#ffffff', '#8f9bb5');
}
