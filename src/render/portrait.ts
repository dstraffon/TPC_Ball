import * as THREE from 'three';
import { Racer } from '../racers';
import { BallMesh, hat } from './ballMesh';
import { discard } from './discard';

/** Small pictures of racers for the menus, taken of the real models. */

const W = 160;
const H = 220;
/** How much of a racer to show. */
export type Shot = 'all' | 'ride' | 'hat';

let booth: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera } | null = null;
const taken = new Map<string, string>();

function setUp() {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight('#ffffff', 2.4);
  sun.position.set(0.5, 1, 0.8);
  scene.add(sun, new THREE.HemisphereLight('#ffffff', '#b9a4ff', 2));
  return { renderer, scene, camera: new THREE.PerspectiveCamera(24, 1, 0.1, 60) };
}

/** Balls only have a face in their pictures: on the road it would be a blur. */
function eyes(): THREE.Group {
  const g = new THREE.Group();
  for (const x of [-0.32, 0.32]) {
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.27, 20, 14).scale(1, 1, 0.5), new THREE.MeshPhongMaterial({ color: '#ffffff', shininess: 80 }));
    const ink = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10).scale(1, 1, 0.5), new THREE.MeshPhongMaterial({ color: '#2a1450', shininess: 80 }));
    white.position.set(x, 0.2, 0.92);
    ink.position.set(x * 0.92, 0.2, 1.03);
    g.add(white, ink);
  }
  const grin = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 8, 18, Math.PI).rotateZ(Math.PI), new THREE.MeshPhongMaterial({ color: '#2a1450' }));
  grin.position.set(0, -0.12, 0.98);
  g.add(grin);
  return g;
}

/** The address of a picture with nothing behind it. The same racer is only ever drawn once. */
export function portrait(r: Racer, shot: Shot = 'all'): string {
  const key = shot === 'hat' ? r.hat : [shot, r.car, r.pattern, r.color, shot === 'all' ? r.hat : ''].join();
  const old = taken.get(key);
  if (old) return old;
  const { renderer, scene, camera } = (booth ??= setUp());
  const g = new THREE.Group();
  if (shot === 'hat') g.add(hat(r));
  else {
    const m = new BallMesh(shot === 'all' ? r : { ...r, hat: 'none' }, false, true);
    m.shield.visible = m.dizzy.visible = false;
    if (!m.car) m.group.add(eyes());
    g.add(m.group);
  }
  scene.add(g);
  const wide = shot !== 'all';
  renderer.setSize(W, wide ? W : H, false);
  camera.aspect = wide ? 1 : W / H;
  if (shot === 'all') {
    g.rotation.y = r.car === 'ball' ? 0.1 : 0.5;
    camera.position.set(0, 2.4, 10.6);
    camera.lookAt(0, 0.52, 0);
  } else if (shot === 'ride') {
    g.rotation.y = 0.75;
    camera.position.set(0, 3, 8.6);
    camera.lookAt(0, -0.05, 0);
  } else {
    g.rotation.y = 0.6;
    camera.position.set(0, 2.6, 5.6);
    camera.lookAt(0, 1.38, 0);
  }
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  scene.remove(g);
  discard(g);
  const bytes = Uint8Array.from(atob(renderer.domElement.toDataURL('image/png').split(',')[1]), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
  taken.set(key, url);
  return url;
}
