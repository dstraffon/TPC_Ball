import * as THREE from 'three';

/** What a floor tile looks like: its top, and its sides. */
export type Face = [top: THREE.Material, side: THREE.Material];

/**
 * A floor of loose square tiles, drawn in one go for each look instead of one by one. Move
 * and hide the `tiles` like any other object, set their `face`, and then call `lay`.
 */
export class Tiles {
  group = new THREE.Group();
  tiles: (THREE.Object3D & { face: number })[];
  private sets: THREE.InstancedMesh[];

  constructor(faces: Face[], width: number, thick: number, spots: { x: number; z: number }[]) {
    const g = new THREE.BoxGeometry(width, thick, width).translate(0, -thick / 2, 0);
    // The top is the third side of a box. Bring it forward, so that the others are a single piece.
    const at = [...g.index!.array];
    g.setIndex([...at.splice(12, 6), ...at]);
    g.clearGroups();
    g.addGroup(0, 6, 0);
    g.addGroup(6, 30, 1);
    this.tiles = spots.map(({ x, z }) => {
      const o = Object.assign(new THREE.Object3D(), { face: 0 });
      o.position.set(x, 0, z);
      return o;
    });
    this.sets = faces.map((f) => {
      const m = new THREE.InstancedMesh(g, f, spots.length);
      m.frustumCulled = false;
      return m;
    });
    this.group.add(...this.sets);
    this.lay();
  }

  lay() {
    for (const s of this.sets) s.count = 0;
    for (const o of this.tiles) {
      if (!o.visible) continue;
      o.updateMatrix();
      const s = this.sets[o.face];
      s.setMatrixAt(s.count++, o.matrix);
    }
    for (const s of this.sets) s.instanceMatrix.needsUpdate = true;
  }
}
