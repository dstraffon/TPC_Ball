import * as THREE from 'three';
import type { Block } from '../sim/minis/base';
import { box, canvasTexture, orb, part, prop, tube } from './scenery/kit';
import { Theme } from './theme';

/** What the looks of all mini games share. */
export const INK = '#1a1030';
export const TAU = Math.PI * 2;
export const lambert = (color: string) => new THREE.MeshLambertMaterial({ color });
export const shiny = (color: string, shininess = 90) => new THREE.MeshPhongMaterial({ color, shininess });
export const painted = () => new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 80 });
/** Something flat on the floor: a marking, a shadow or a warning. */
export const flatPaint = (color: string, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });

/** Draws one game. `at` is where a ball is on screen right now. */
export interface Act {
  group: THREE.Group;
  update(time: number, dt: number, at: (ball: number) => THREE.Vector3): void;
}

/** A round padded post to hide behind. */
export function pillar(o: { x: number; z: number; r: number }, theme: Theme): THREE.Mesh {
  const m = new THREE.Mesh(prop(
    part(tube(o.r, o.r, 1.8, 28), theme.warn, { at: [0, 0.9, 0] }),
    part(tube(o.r + 0.12, o.r + 0.12, 0.4, 28), theme.edge, { at: [0, 0.6, 0] }),
    part(new THREE.SphereGeometry(o.r, 24, 10, 0, TAU, 0, Math.PI / 2), theme.edge, { at: [0, 1.8, 0], size: [1, 0.45, 1] }),
  ), painted());
  m.position.set(o.x, 0, o.z);
  return m;
}

/** Blocks to jump onto: the higher they are, the brighter. */
export function platforms(blocks: readonly Block[], theme: Theme): THREE.Mesh {
  const low = Math.min(...blocks.map((o) => o.h));
  return new THREE.Mesh(prop(...blocks.flatMap((o) => {
    const high = o.h > low;
    return [
      part(box(o.w - 0.3, o.h, o.d - 0.3), theme.side, { at: [o.x, o.h / 2, o.z] }),
      part(box(o.w, 0.5, o.d), high ? theme.warn : theme.edge, { at: [o.x, o.h - 0.25, o.z] }),
      part(box(o.w - 0.9, 0.04, o.d - 0.9), high ? '#fff3b0' : '#ffffff', { at: [o.x, o.h + 0.01, o.z] }),
    ];
  })), painted());
}

/** A stretch of low padded wall along x, with a knob at each end. */
export const rail = (long: number, color: string, knob: string) => [
  part(new THREE.CapsuleGeometry(0.45, long, 6, 12).rotateZ(Math.PI / 2), color, { at: [0, 0.45, 0] }),
  part(orb(0.7), knob, { at: [long / 2, 0.55, 0] }),
  part(orb(0.7), knob, { at: [-long / 2, 0.55, 0] }),
];

/** A few big letters that float over something. */
export class Tag {
  readonly sprite = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true, fog: false }));
  private shown: string | null = null;

  constructor() {
    this.sprite.scale.set(4, 1.5, 1);
    this.sprite.renderOrder = 5;
  }
  /** Says whether the text is new. */
  set(text: string): boolean {
    if (text === this.shown) return false;
    this.shown = text;
    this.sprite.visible = !!text;
    const m = this.sprite.material;
    m.map?.dispose();
    m.map = canvasTexture(256, 96, (c) => {
      c.font = `${text.length > 3 ? 54 : 74}px Chango, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      c.lineWidth = 14;
      c.strokeStyle = INK;
      c.strokeText(text, 128, 52, 236);
      c.fillStyle = '#ffffff';
      c.fillText(text, 128, 52, 236);
    });
    m.needsUpdate = true;
    return true;
  }
}
