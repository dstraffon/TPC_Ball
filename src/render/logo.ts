import * as THREE from 'three';
import logoUrl from '../assets/tpc-logo.webp';

export { logoUrl };
/** Height over width. */
const SHAPE = 512 / 900;

const image = new Image();
image.src = logoUrl;
/** Wait for this before drawing anything with the logo on it. */
export const logoReady = image.decode().catch(() => {});

/** One picture for every sign, so it is only sent to the graphics card once. */
let shared: THREE.Texture | null = null;
function texture() {
  if (shared) return shared;
  const map = new THREE.Texture(image);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return (shared = map);
}

/** The TPC cloud as a flat sign facing +z, `width` metres across. */
export function logoSign(width: number): THREE.Mesh {
  return new THREE.Mesh(new THREE.PlaneGeometry(width, width * SHAPE), new THREE.MeshBasicMaterial({ map: texture(), transparent: true, alphaTest: 0.05 }));
}

/** The TPC cloud floating in the air, always turned to the camera. */
export function logoCloud(width: number): THREE.Sprite {
  const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture(), transparent: true, alphaTest: 0.05 }));
  o.scale.set(width, width * SHAPE, 1);
  return o;
}
