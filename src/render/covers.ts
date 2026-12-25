import * as THREE from 'three';
import { Cover, Sample, Track } from '../sim/track';
import { part, prop, box } from './scenery/kit';
import { Theme } from './theme';

/** Draws every closed-in stretch: walls and roofs of caves, buildings along alleys, and low bridges. Nothing may reach inside `half` and `high`. */
export function covers(track: Track, theme: Theme): THREE.Object3D {
  const group = new THREE.Group();
  const pos: number[] = [];
  const col: number[] = [];
  const quad = (p: number[][], c: THREE.Color) => {
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(...p[k]);
      col.push(c.r, c.g, c.b);
    }
  };
  const at = (s: Sample, lat: number, up: number) => [s.p.x + s.r.x * lat + s.n.x * up, s.p.y + s.r.y * lat + s.n.y * up, s.p.z + s.r.z * lat + s.n.z * up];
  const tone = (c: string, k: number) => new THREE.Color(c).multiplyScalar(k);
  const S = track.samples;

  /** A shell of the given outline, pushed `grow` metres outwards. */
  const shell = (c: Cover, outline: number[][], shade: (i: number, k: number) => THREE.Color, out: boolean) => {
    for (let i = c.i0; i < c.i1 - 1; i++)
      for (let k = 0; k < outline.length - 1; k++) {
        const [a, b] = [outline[k], outline[k + 1]];
        const q = [at(S[i], a[0], a[1]), at(S[i + 1], a[0], a[1]), at(S[i + 1], b[0], b[1]), at(S[i], b[0], b[1])];
        quad(out ? q : q.reverse(), shade(i, k));
      }
  };

  for (const c of track.covers) {
    const { half: w, high: h } = c;
    if (c.kind === 'cave') {
      const inner = [[-w, -1], [-w, h * 0.62], [-w * 0.62, h], [w * 0.62, h], [w, h * 0.62], [w, -1]];
      const outer = inner.map(([x, y]) => [x * 1.28, y < 0 ? -2 : y * 1.18]);
      const shades = [0.62, 0.5, 0.42, 0.5, 0.62];
      shell(c, inner, (i, k) => tone(theme.side, shades[k] * (Math.floor(i / 5) % 2 ? 1.5 : 1.25)), false);
      shell(c, outer, (i, k) => tone(theme.pit[Math.floor(i / 9) % theme.pit.length], 0.75 + 0.08 * (k % 2)), true);
      for (const [i, back] of [[c.i0, false], [c.i1 - 1, true]] as const)
        for (let k = 0; k < inner.length - 1; k++) {
          const q = [at(S[i], inner[k][0], inner[k][1]), at(S[i], inner[k + 1][0], inner[k + 1][1]), at(S[i], outer[k + 1][0], outer[k + 1][1]), at(S[i], outer[k][0], outer[k][1])];
          quad(back ? q.reverse() : q, tone(theme.edge, 1));
        }
      // Lamps, so the way ahead can be seen.
      const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff3b0' }), Math.ceil((c.i1 - c.i0) / 10));
      const m = new THREE.Matrix4();
      for (let k = 0; k < lamps.count; k++) {
        const [x, y, z] = at(S[Math.min(c.i1 - 1, c.i0 + 4 + k * 10)], 0, h - 0.4);
        lamps.setMatrixAt(k, m.makeTranslation(x, y, z));
      }
      lamps.frustumCulled = false;
      group.add(lamps);
    } else if (c.kind === 'alley') {
      for (const side of [-1, 1])
        for (let i = c.i0, k = side > 0 ? 1 : 0; i < c.i1 - 1; k++) {
          const end = Math.min(c.i1 - 1, i + 7 + ((k * 5) % 4));
          const paint = theme.pit[k % theme.pit.length];
          const top = h * (0.62 + 0.19 * ((k * 7) % 3));
          const [x0, x1] = [side * w, side * (w + 2.6)];
          for (; i < end; i++) {
            const [a, b] = [S[i], S[i + 1]];
            const face = [at(a, x0, -1), at(b, x0, -1), at(b, x0, top), at(a, x0, top)];
            const back = [at(b, x1, -1), at(a, x1, -1), at(a, x1, top), at(b, x1, top)];
            const roof = [at(a, x0, top), at(b, x0, top), at(b, x1, top), at(a, x1, top)];
            quad(side < 0 ? face : face.reverse(), tone(paint, (i - end) % 3 ? 0.95 : 0.8));
            quad(side < 0 ? back : back.reverse(), tone(paint, 0.7));
            quad(side < 0 ? roof : roof.reverse(), tone(theme.edge, 1));
          }
        }
    } else {
      const s = S[(c.i0 + c.i1) >> 1];
      const long = c.i1 - c.i0;
      const o = new THREE.Mesh(
        prop(
          part(box(w * 2 + 8, 1.4, long), theme.side, { at: [0, h + 0.7, 0] }),
          part(box(w * 2 + 8, 0.7, 0.4), theme.edge, { at: [0, h + 1.7, long / 2] }),
          part(box(w * 2 + 8, 0.7, 0.4), theme.edge, { at: [0, h + 1.7, -long / 2] }),
          ...[-1, 1].map((x) => part(box(1.6, h + 14, long * 0.7), theme.side, { at: [x * (w + 1.6), (h - 14) / 2, 0] })),
        ),
        new THREE.MeshLambertMaterial({ vertexColors: true }),
      );
      o.position.set(s.p.x, s.p.y, s.p.z);
      o.rotation.y = s.heading;
      group.add(o);
    }
  }
  if (pos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    group.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ffffff', emissiveIntensity: 0.05 })));
  }
  return group;
}
