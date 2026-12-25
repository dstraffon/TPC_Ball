import * as THREE from 'three';

/** Frees the graphics memory of everything inside `root`. */
export function discard(root: THREE.Object3D) {
  root.traverse((o) => {
    const { geometry, material } = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
    if (o instanceof THREE.InstancedMesh) o.dispose();
    // Sprites all share one built-in shape.
    if (!(o instanceof THREE.Sprite)) geometry?.dispose();
    material?.map?.dispose();
    material?.emissiveMap?.dispose();
    material?.dispose();
  });
}
