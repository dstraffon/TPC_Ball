import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Ways to draw the same picture with less work. Every mesh costs the processor a draw
 * call, and every shape out of sight still costs the graphics card its corners.
 */

type Paint = THREE.MeshPhongMaterial | THREE.MeshLambertMaterial | THREE.MeshBasicMaterial;

/** What two materials must share to be drawn together. Colours may differ: they move into the shape. */
function look(m: Paint): string {
  const { emissive, emissiveIntensity, specular, shininess, flatShading } = m as THREE.MeshPhongMaterial;
  return [m.type, m.map?.uuid, m.side, m.fog, flatShading, emissive?.getHex() && [emissive.getHex(), emissiveIntensity], specular?.getHex(), shininess].join();
}

const plain = (o: THREE.Object3D): o is THREE.Mesh<THREE.BufferGeometry, Paint> =>
  o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && !Array.isArray(o.material) && o.visible && !o.renderOrder && o.frustumCulled &&
  ['MeshPhongMaterial', 'MeshLambertMaterial', 'MeshBasicMaterial'].includes(o.material.type) &&
  // See-through things are sorted by distance, so they stay apart.
  !o.material.transparent && !o.material.alphaTest && !o.material.polygonOffset && o.material.depthTest && o.material.depthWrite;

/** The mesh's shape where it stands, with its colour painted on. */
function baked({ geometry, material }: THREE.Mesh<THREE.BufferGeometry, Paint>, at: THREE.Matrix4): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const n = geometry.getAttribute('position').count;
  for (const name of ['position', 'normal', ...(material.map ? ['uv'] : [])]) g.setAttribute(name, geometry.getAttribute(name).clone());
  g.setIndex(geometry.index ? [...geometry.index.array] : Array.from({ length: n }, (_, i) => i));
  const own = material.vertexColors ? geometry.getAttribute('color') : null;
  const { r, g: green, b } = material.color;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([r * (own?.getX(i) ?? 1), green * (own?.getY(i) ?? 1), b * (own?.getZ(i) ?? 1)], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g.applyMatrix4(at);
}

/**
 * Joins the meshes inside `root` that never move on their own. Anything that does must
 * have a name or be in `moving`; what is inside it is joined separately.
 */
export function fuse(root: THREE.Object3D, moving: ReadonlySet<THREE.Object3D> = new Set()) {
  const groups = new Map<string, { m: THREE.Mesh<THREE.BufferGeometry, Paint>; at: THREE.Matrix4 }[]>();
  const walk = (o: THREE.Object3D, at: THREE.Matrix4) => {
    for (const c of o.children) {
      if (c.name || moving.has(c)) {
        fuse(c, moving);
        continue;
      }
      c.updateMatrix();
      const here = at.clone().multiply(c.matrix);
      // A mirrored shape would come out inside out.
      if (plain(c) && !c.children.length && here.determinant() > 0) {
        const key = look(c.material);
        groups.set(key, [...(groups.get(key) ?? []), { m: c, at: here }]);
      } else walk(c, here);
    }
  };
  walk(root, new THREE.Matrix4());
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const material = list[0].m.material.clone();
    material.color.set('#ffffff');
    material.vertexColors = true;
    root.add(new THREE.Mesh(mergeGeometries(list.map(({ m, at }) => baked(m, at)))!, material));
    for (const { m } of list) {
      const from = m.parent!;
      from.remove(m);
      if (from !== root && !from.children.length) from.removeFromParent();
    }
  }
}

/** Shapes with fewer triangles than this in all are not worth splitting up, and those with fewer than the second only into big squares. */
const WORTH = [16000, 60000];
const CELLS = [280, 130];

/**
 * Splits a shape that is stamped out all over a course into one mesh for each square of
 * land, so that those behind the camera can be skipped. Not for stamps that move.
 */
export function spread(mesh: THREE.InstancedMesh): THREE.InstancedMesh[] {
  const { geometry, material, count } = mesh;
  const corners = geometry.index?.count ?? geometry.getAttribute('position').count;
  const total = (corners / 3) * count;
  if (total < WORTH[0]) return [mesh];
  const cell = CELLS[total < WORTH[1] ? 0 : 1];
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  const cells = new Map<string, number[]>();
  for (let i = 0; i < count; i++) {
    mesh.getMatrixAt(i, m);
    const key = `${Math.floor(m.elements[12] / cell)},${Math.floor(m.elements[14] / cell)}`;
    cells.set(key, [...(cells.get(key) ?? []), i]);
  }
  return [...cells.values()].map((ids) => {
    const part = new THREE.InstancedMesh(geometry, material, ids.length);
    ids.forEach((i, k) => {
      mesh.getMatrixAt(i, m);
      part.setMatrixAt(k, m);
      if (!mesh.instanceColor) return;
      mesh.getColorAt(i, c);
      part.setColorAt(k, c);
    });
    part.computeBoundingSphere();
    // Leaves sway a little.
    part.boundingSphere!.radius += 3;
    return part;
  });
}

const eye = new THREE.Vector3();
/**
 * Skips stamps that the haze has swallowed whole. Below the horizon they have exactly the
 * colour of the sky behind them, so nobody can tell. Taller things still show against it.
 */
export function skipHazy(stamps: readonly THREE.InstancedMesh[], camera: THREE.Camera, haze: number) {
  camera.updateMatrixWorld();
  for (const o of stamps) {
    const { center, radius } = o.boundingSphere!;
    o.visible = center.y + radius > camera.position.y - 1 || -eye.copy(center).applyMatrix4(camera.matrixWorldInverse).z - radius < haze;
  }
}
/** Which of the stamps inside `root` can be skipped that way. */
export function hazy(root: THREE.Object3D): THREE.InstancedMesh[] {
  const out: THREE.InstancedMesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.InstancedMesh && o.frustumCulled && o.boundingSphere && !Array.isArray(o.material) && (o.material as THREE.MeshLambertMaterial).fog) out.push(o);
  });
  return out;
}
