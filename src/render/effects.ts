import * as THREE from 'three';

let kit: THREE.Group | null = null;
/**
 * A speck of every kind of paint that only turns up in the middle of a race: missiles, goo,
 * gadgets, rings and blasts. Drawing these beforehand gets the graphics card's programs for
 * them ready. They are kept for good, because a program goes when nothing uses it any more.
 */
export function effects(): THREE.Group {
  if (kit) return kit;
  kit = new THREE.Group();
  const dot = new THREE.BoxGeometry(0.01, 0.01, 0.01);
  const glass = { transparent: true, opacity: 0.5, depthWrite: false };
  for (const m of [
    new THREE.MeshPhongMaterial(),
    new THREE.MeshPhongMaterial(glass),
    new THREE.MeshBasicMaterial(),
    new THREE.MeshBasicMaterial(glass),
  ]) kit.add(new THREE.Mesh(dot, m));
  return kit;
}
