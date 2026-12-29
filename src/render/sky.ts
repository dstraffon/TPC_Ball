import * as THREE from 'three';
import { Theme } from './theme';

/** A dome that follows the camera. It is drawn after everything solid and behind it all, so that only the sky one can see costs anything.
 * Set `uniforms.time` to move the northern lights. */
export function sky(theme: Theme) {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(600, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(theme.skyTop) }, low: { value: new THREE.Color(theme.skyLow) }, glow: { value: new THREE.Color(theme.glow) },
        stars: { value: theme.stars ? 1 : 0 }, aurora: { value: theme.aurora ? 1 : 0 }, time: { value: 0 },
      },
      vertexShader: 'varying vec3 dir; void main(){ dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.999999; }',
      fragmentShader: `
        uniform vec3 top, low, glow; uniform float stars, aurora, time; varying vec3 dir;
        float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        void main() {
          vec3 d = normalize(dir);
          vec3 c = mix(low, top, smoothstep(-0.02, 0.55, d.y));
          float sun = dot(d, normalize(vec3(0.5, 0.42, -0.6)));
          c = mix(c, glow, 0.9 * smoothstep(0.9955, 0.9965, sun) + 0.3 * pow(max(sun, 0.0), 24.0));
          vec3 g = d * 90.0;
          float star = hash(floor(g));
          c += stars * step(0.988, star) * smoothstep(0.4, 0.1, length(fract(g) - 0.5)) * smoothstep(0.12, 0.45, d.y);
          float a = atan(d.x, d.z);
          float wave = 0.36 + 0.07 * sin(a * 3.0 + time * 0.15) + 0.04 * sin(a * 7.0 - time * 0.22);
          float band = smoothstep(wave - 0.03, wave + 0.02, d.y) * (1.0 - smoothstep(wave, wave + 0.3, d.y));
          band *= 0.65 + 0.35 * sin(a * 40.0 + sin(a * 9.0 + time * 0.4) * 3.0);
          c += aurora * band * mix(vec3(0.1, 0.8, 0.45), vec3(0.5, 0.15, 0.8), smoothstep(wave, wave + 0.25, d.y));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  dome.renderOrder = 1;
  return dome;
}
