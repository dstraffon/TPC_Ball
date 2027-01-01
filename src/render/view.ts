import * as THREE from 'three';
import { RACERS, Racer } from '../racers';
import { turnBoost } from '../sim/upgrades';
import { GOO_RADIUS, PULL_RADIUS, PULSE_RADIUS, Race, RaceEvent, TICK } from '../sim/race';
import { isBattle } from '../sim/battle';
import { GLOVE_REACH } from '../sim/weapons';
import { Mini, isMini } from '../sim/mini';
import { TEAMS } from '../teams';
import { Vec3, clamp, lerp, wrapAngle } from '../sim/vec';
import { project } from '../sim/track';
import { ArenaStage, Punch } from './arena';
import { BallMesh } from './ballMesh';
import { Course } from './course';
import { discard } from './discard';
import { effects } from './effects';
import { Tracks } from './flames';
import { fullRatio, Pace } from './pace';
import { hazy, skipHazy } from './fuse';
import { DETAIL, Quality, hazeFor } from './quality';
import { MINI_FOV, MiniStage, miniEye } from './minis';
import { Podium } from './podium';
import { Showroom } from './showroom';
import { sky } from './sky';
import { ENVIRONMENTS, Theme } from './theme';

const Y = new THREE.Vector3(0, 1, 0);
const CONFETTI = ['#ff3b2f', '#ffe14d', '#2bb8ff', '#ff7ac8', '#5ee0b0', '#ffffff'];
const FIRE = ['#ff3b1f', '#ff7a1a', '#ffd21f', '#fff6c9'];
const MAX_BITS = 500;
const FAR = 900;

interface Bit {
  p: THREE.Vector3;
  v: THREE.Vector3;
  life: number;
  max: number;
  size: number;
}
interface Ring {
  mesh: THREE.Mesh;
  t: number;
  dur: number;
  from: number;
  to: number;
  follow: number;
}

export class View {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(62, 1, 0.1, FAR);
  private course: Course | ArenaStage | MiniStage | null = null;
  private punches: { by: BallMesh; o: Punch }[] = [];
  private dome: ReturnType<typeof sky> | null = null;
  private balls: BallMesh[] = [];
  /** Set while the champions screen is up, in place of a race. */
  private stage: Podium | null = null;
  /** Set while the garage is up, in place of a race. */
  private showroom: Showroom | null = null;
  private missiles = new Map<number, THREE.Group>();
  private goos = new Map<number, THREE.Group>();
  private bits: Bit[] = [];
  private bitMesh: THREE.InstancedMesh;
  private bitNext = 0;
  private rings: Ring[] = [];
  private tracks: Tracks;
  private pace = new Pace();
  /** Where the haze ends in this place. */
  private haze = FAR;
  /** Snow, embers and the like. */
  private motes: THREE.Object3D[] = [];
  /** The first picture of a new place is still to come. */
  private cold = false;
  /** Scenery that the haze may hide. */
  private stamps: THREE.InstancedMesh[] = [];
  private camYaw = 0;
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private snap = true;
  /** In a mini game: 1 looks at the whole floor from above, 0 follows our own ball. */
  private high = 1;
  private shake = 0;
  private time = 0;
  /** Fireworks still to go off around whoever won. */
  private salute = { who: 0, left: 0, t: 0 };
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Someone reached their podium block. Place 0 is the champion. */
  onLanding: (place: number) => void = () => {};
  theme: Theme = ENVIRONMENTS[0][0];
  private sun = new THREE.DirectionalLight();
  private fill = new THREE.HemisphereLight();
  /** Online, how far to draw each ball from where the race says it is, so corrections glide. */
  offsets: Vec3[] | null = null;

  constructor(canvas: HTMLCanvasElement, private quality: Quality = 'auto') {
    // Smooth edges can only be chosen here, so a change to or from low quality has them from the next visit on.
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', powerPreference: 'high-performance' });
    // Asking after every shader makes the game wait for each one in turn.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.sun.position.set(0.5, 1, -0.35);
    this.scene.add(this.sun, this.fill);
    this.bitMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.3), new THREE.MeshBasicMaterial(), MAX_BITS);
    this.bitMesh.frustumCulled = false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_BITS; i++) {
      this.bits.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, size: 0 });
      this.bitMesh.setMatrixAt(i, zero);
      this.bitMesh.setColorAt(i, new THREE.Color('#fff'));
    }
    this.tracks = new Tracks(this.calm);
    this.scene.add(this.bitMesh, this.tracks.mesh);
    addEventListener('resize', () => this.fit());
    this.fit();
  }

  /** Fills the window, as sharp as this computer can keep up with. */
  private fit() {
    const { ratio, adapts } = DETAIL[this.quality];
    const full = Math.min(ratio, fullRatio(innerWidth, innerHeight, devicePixelRatio));
    this.renderer.setPixelRatio(adapts ? Math.max(Math.min(full, 0.5), full * this.pace.scale) : full);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  /** Call before each frame with the milliseconds since the last one. */
  keepUp(ms: number) {
    if (DETAIL[this.quality].adapts && this.pace.note(ms)) this.fit();
  }

  /** Changes how good the picture looks, also in the middle of a race. */
  setQuality(q: Quality) {
    if (q === this.quality) return;
    this.quality = q;
    this.pace = new Pace();
    this.fit();
    this.setSight();
  }

  /** How far one can see. Mini games are small enough to show whole. */
  private setSight() {
    const { fog } = this.scene;
    if (!(fog instanceof THREE.Fog) || !this.course) return;
    const mini = this.course instanceof MiniStage;
    [fog.near, fog.far] = mini ? [110, 520] : hazeFor(this.quality, this.theme.haze);
    this.haze = fog.far;
    const { bare } = DETAIL[this.quality];
    this.camera.far = bare && !mini ? this.haze : FAR;
    this.camera.updateProjectionMatrix();
    for (const m of this.motes) m.visible = !bare;
  }

  /** What is doing the drawing, and how sharply. */
  about(): string {
    const gl = this.renderer.getContext();
    const more = gl.getExtension('WEBGL_debug_renderer_info');
    const { calls, triangles } = this.renderer.info.render;
    return `${this.renderer.domElement.width} x ${this.renderer.domElement.height}, ${this.quality}, ${Math.round(this.renderer.getPixelRatio() * 100) / 100} pixels a dot\n${calls} parts, ${Math.round(triangles / 1000)}k triangles\n${more ? gl.getParameter(more.UNMASKED_RENDERER_WEBGL) : ''}`;
  }

  load(race: Race, theme: Theme, focus: number, names: readonly string[]) {
    this.clear();
    this.theme = theme;
    const mini = isMini(race);
    this.course = isMini(race) ? new MiniStage(race, this.theme, focus, this.calm, (i) => this.balls[i].group.position) : isBattle(race) ? new ArenaStage(race, this.theme, this.calm) : new Course(race, this.theme, this.calm);
    this.dome = sky(this.theme);
    this.scene.fog = new THREE.Fog(theme.skyLow);
    this.sun.color.set(theme.sun[0]);
    this.sun.intensity = theme.sun[1];
    this.fill.color.set(theme.fill[0]);
    this.fill.groundColor.set(theme.fill[1]);
    this.fill.intensity = theme.fill[2];
    this.scene.add(this.course.group, this.dome);
    this.addRacers(race, focus, names);
    this.camera.fov = mini ? MINI_FOV : 62;
    // Trees and towers between the camera and a mini game would hide the floor, so they are cut away.
    this.camera.near = mini ? 27 : 0.1;
    this.motes = [];
    this.course.group.traverse((o) => o instanceof THREE.Points && this.motes.push(o));
    this.setSight();
    this.camera.up.copy(Y);
    this.snap = true;
    this.high = 1;
    this.cold = true;
    this.stamps = mini ? [] : hazy(this.course.group);
    if (this.pace.fresh()) this.fit();
  }

  /** No name tags behind the menus, where nobody is playing. */
  private addRacers(race: Race, focus: number, names: readonly string[]) {
    this.balls = race.balls.map((b) => {
      const m = new BallMesh({ ...RACERS[b.id], name: names[b.id] }, (focus >= 0 && b.id !== focus) || isMini(race), this.calm);
      m.scale = b.stats.radius;
      this.scene.add(m.group, m.shadow);
      if (m.tag) this.scene.add(m.tag.sprite);
      return m;
    });
  }
  private dropRacers() {
    this.punches = [];
    for (const b of this.balls) {
      this.scene.remove(b.group, b.shadow);
      discard(b.group);
      discard(b.shadow);
      if (b.tag) {
        this.scene.remove(b.tag.sprite);
        discard(b.tag.sprite);
      }
    }
    this.balls = [];
  }

  /** Swaps the race for the champions screen until the next `load`. `standings` is best first. */
  podium(standings: number[], names: readonly string[]) {
    this.clear();
    this.stage = new Podium(standings, names, this.theme, this.calm);
    this.dome = sky(this.theme);
    this.scene.add(this.stage.group, this.dome);
  }

  /** Swaps the race for the garage until the next `load`, or changes who is on show in it. */
  garage(r: Racer) {
    if (!this.showroom) {
      this.clear();
      this.showroom = new Showroom(this.theme, this.calm);
      this.dome = sky(this.theme);
      this.scene.add(this.showroom.group, this.dome);
    }
    this.showroom.put(r);
  }
  /** Turns the turntable in the garage. */
  spin(by: number) {
    this.showroom?.spin(by);
  }

  /** Takes away the race, podium or garage on show. */
  private clear() {
    this.camera.near = 0.1;
    this.camera.far = FAR;
    this.camera.updateProjectionMatrix();
    this.offsets = null;
    this.salute.left = 0;
    if (this.stage) {
      this.scene.remove(this.stage.group);
      this.stage.dispose();
      this.stage = null;
      this.camera.clearViewOffset();
    }
    if (this.showroom) {
      this.scene.remove(this.showroom.group);
      this.showroom.dispose();
      this.showroom = null;
      this.camera.clearViewOffset();
    }
    if (this.course) {
      this.scene.remove(this.course.group);
      this.course.dispose();
      this.stamps = [];
      this.motes = [];
      this.course = null;
    }
    if (this.dome) {
      this.scene.remove(this.dome);
      this.dome.geometry.dispose();
      this.dome.material.dispose();
    }
    this.dropRacers();
    for (const m of this.missiles.values()) {
      this.scene.remove(m);
      discard(m);
    }
    this.missiles.clear();
    for (const g of this.goos.values()) {
      this.scene.remove(g);
      discard(g);
    }
    this.goos.clear();
    for (const r of this.rings) this.scene.remove(r.mesh);
    this.rings = [];
    this.tracks.clear();
    this.tracks.draw(0, 1);
  }

  /** A bot and a person can swap a seat mid-race. */
  rename(seat: number, name: string) {
    this.balls[seat]?.tag?.rename(name);
    this.stage?.rename(seat, name);
  }

  burst(p: { x: number; y: number; z: number }, n: number, speed: number, colors = CONFETTI, size = 0.28) {
    if (DETAIL[this.quality].bare) n = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const k = this.bitNext++ % MAX_BITS;
      const b = this.bits[k];
      b.p.set(p.x, p.y, p.z);
      b.v.set(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random()));
      b.max = b.life = 0.5 + Math.random() * 0.6;
      b.size = size * (0.6 + Math.random() * 0.8);
      this.bitMesh.setColorAt(k, new THREE.Color(colors[i % colors.length]));
    }
    this.bitMesh.instanceColor!.needsUpdate = true;
  }

  private ring(follow: number, color: string, from: number, to: number, dur: number) {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.022, 8, 64).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.scene.add(mesh);
    this.rings.push({ mesh, t: 0, dur, from, to, follow });
  }

  onEvent(e: RaceEvent, race: Race, focus: number) {
    if (this.stage || this.showroom) return;
    if (this.course instanceof MiniStage) this.course.onEvent(e);
    switch (e.type) {
      case 'bump':
        this.burst(e.p, Math.min(18, 4 + e.power * 1.5), 7, ['#ffffff', '#ffe14d'], 0.22);
        if (e.a === focus || e.b === focus) this.shake = Math.min(0.5, e.power * 0.04);
        break;
      case 'boom':
        this.burst(e.p, 40, 15, ['#ff3b2f', '#ff9a1f', '#ffe14d', '#ffffff'], 0.4);
        if (e.target === focus) this.shake = 0.7;
        break;
      case 'pop':
        this.burst(race.balls[e.ball].p, 70, 14, [RACERS[e.ball].color, RACERS[e.ball].accent, '#ffffff'], 0.42);
        break;
      case 'respawn':
        this.burst(race.balls[e.ball].p, 14, 6);
        if (e.ball === focus) this.snap = true;
        break;
      case 'finish':
        this.burst(race.balls[e.ball].p, e.place === 1 ? 160 : 90, e.place === 1 ? 21 : 17, CONFETTI, e.place === 1 ? 0.45 : 0.28);
        if (e.place > 1) break;
        this.salute = { who: e.ball, left: 6, t: 0.3 };
        // No jolt for someone still driving.
        if (e.ball === focus || isMini(race) || isBattle(race)) this.shake = 0.9;
        break;
      case 'lap':
        this.burst(race.balls[e.ball].p, 90, 17, CONFETTI, 0.28);
        break;
      case 'land':
        this.burst(race.balls[e.ball].p, 6, 5, ['#ffffff'], 0.2);
        break;
      case 'ride':
        this.burst(race.balls[e.ball].p, e.kind === 'cannon' ? 50 : 20, e.kind === 'cannon' ? 16 : 9, ['#ffe14d', '#ff4fd0', '#19c8ff', '#ffffff'], 0.4);
        if (e.ball === focus && e.kind === 'cannon') this.shake = 0.6;
        break;
      case 'bonk':
        this.burst(e.p, 26, 13, ['#ffe14d', '#ff3b7f', '#ffffff'], 0.36);
        if (e.ball === focus && e.kind !== 'peg' && e.kind !== 'fence') this.shake = 0.6;
        break;
      case 'pad':
        if (e.kind === 'boost') this.burst(race.balls[e.ball].p, 26, 10, FIRE, 0.36);
        else this.burst(race.balls[e.ball].p, 14, 8, ['#ff2f7d', '#ffe94a']);
        break;
      case 'use':
        // Both ends of a swap get their hoops when it lands.
        if (e.ability !== 'swap') this.balls[e.ball].rig.use(e.ability, RACERS[e.ball].color, e.target);
        if (e.ability === 'pulse') for (let i = 0; i < 3; i++) this.ring(e.ball, i % 2 ? '#ffe14d' : '#ffffff', 1, PULSE_RADIUS - i * 4, 0.5);
        if (e.ability === 'pull') for (let i = 0; i < 4; i++) this.ring(e.ball, i % 2 ? '#ffffff' : '#7b2ff2', PULL_RADIUS * (0.35 + i * 0.2), 1, 0.6 + i * 0.5);
        if (e.ability === 'boost') {
          this.burst(race.balls[e.ball].p, 44, 14, FIRE, 0.42);
          if (e.ball === focus) this.shake = 0.35;
        }
        if (e.ability === 'superjump') this.burst(race.balls[e.ball].p, 24, 9, ['#5ee0b0', '#ffffff']);
        if (e.ability === 'wings') this.burst(race.balls[e.ball].p, 30, 8, ['#ffffff', '#7fdcff'], 0.5);
        if (e.ability === 'shield') this.ring(e.ball, '#3fd4ff', 3, 1.4, 0.3);
        break;
      case 'box':
        this.burst(e.p, 26, 9, ['#ffc400', '#ffffff', RACERS[e.ball].color], 0.4);
        break;
      case 'weapon':
        if (e.weapon === 'glove') {
          const o = new Punch(GLOVE_REACH);
          this.balls[e.ball].rig.group.add(o.group);
          this.punches.push({ by: this.balls[e.ball], o });
        } else if (e.weapon === 'turbo') this.burst(race.balls[e.ball].p, 44, 14, FIRE, 0.42);
        else if (e.weapon === 'mega') {
          this.ring(e.ball, RACERS[e.ball].color, 1, 7, 0.5);
          this.burst(race.balls[e.ball].p, 40, 12, [RACERS[e.ball].color, '#ffe14d', '#ffffff'], 0.4);
        }
        break;
      case 'blast': {
        if (this.course instanceof ArenaStage || this.course instanceof Course) this.course.blast(e.p);
        this.burst(e.p, 60, 17, ['#d3122e', '#ff9a1f', '#ffe14d', '#ffffff'], 0.45);
        const { p } = race.balls[focus];
        this.shake = Math.max(this.shake, 0.8 - Math.hypot(p.x - e.p.x, p.z - e.p.z) * 0.04);
        break;
      }
      case 'out':
        this.burst({ ...race.balls[e.ball].p, y: 1 }, 90, 18, [RACERS[e.ball].color, RACERS[e.ball].accent, '#ffffff'], 0.45);
        break;
      case 'crumble':
        this.shake = 0.7;
        break;
      case 'gain':
        this.burst(e.p, 10, 7, e.n > 0 ? [RACERS[e.ball].color, '#ffffff', '#ffe14d'] : ['#2a2140', '#ff3b2f'], 0.35);
        break;
      case 'mini':
        if (e.what === 'splash') this.burst(e.p, 60, 15, [RACERS[e.ball].color, RACERS[e.ball].color, '#ffffff'], 0.55);
        else if (e.what === 'pass' || e.what === 'steal') this.burst(e.p, 20, 9, ['#ff3b2f', '#ffe14d', '#ffffff'], 0.4);
        else if (e.what === 'splat') this.burst(e.p, e.ball < 0 ? 12 : 34, e.ball < 0 ? 6 : 11, ['#ffffff', '#cfe6ff'], 0.4);
        else if (e.what === 'goal') {
          const { color } = TEAMS[e.ball];
          this.burst(e.p, 140, 20, [color, color, '#ffffff', '#ffe14d'], 0.6);
          this.shake = 0.5;
        } else if (e.what === 'kick') this.burst(e.p, 16, 9, ['#ffffff', '#ffe14d'], 0.35);
        else if (e.what === 'foul') this.burst(e.p, 24, 9, ['#2a2140', '#ff3b2f', '#ffffff'], 0.4);
        else if (e.what === 'burst') this.burst(e.p, 70, 16, [RACERS[e.ball].color, RACERS[e.ball].color, '#ffffff', '#ffe14d'], 0.5);
        else if (e.what === 'sink') this.burst(e.p, 70, 15, [RACERS[e.ball].color, RACERS[e.ball].color, '#ffffff', '#ffe14d'], 0.45);
        else if (e.what === 'golden') this.burst(e.p, 60, 14, ['#ffc61a', '#fff3b0'], 0.5);
        break;
      case 'hit':
        if (e.blocked) this.ring(e.target, '#3fd4ff', 1.4, 3.5, 0.3);
        else if (e.with === 'reverse') this.burst(race.balls[e.target].p, 24, 8, ['#ff4fd0', '#ffe94a']);
        else if (e.with === 'freeze') this.burst(race.balls[e.target].p, 24, 8, ['#d8f7ff', '#7fdcff', '#ffffff']);
        else if (e.with === 'goo') this.burst(race.balls[e.target].p, 24, 7, [RACERS[e.by].color, '#ffffff']);
        else if (e.with === 'swap') {
          this.balls[e.by].rig.use('swap', RACERS[e.target].color, -1);
          this.balls[e.target].rig.use('swap', RACERS[e.by].color, -1);
          for (const i of [e.by, e.target]) this.burst(race.balls[i].p, 24, 9, [RACERS[e.by].color, RACERS[e.target].color, '#ffffff']);
          if (e.by === focus || e.target === focus) this.snap = true;
        }
        break;
    }
  }

  /** Jumps to whoever the camera follows next, instead of flying there. */
  cut() {
    this.snap = true;
  }

  /** `alpha` is how far we are between the last two simulation ticks. */
  frame(race: Race, alpha: number, dt: number, focus: number, orbit: boolean) {
    this.time += dt;
    if (this.stage) return this.celebrate(this.stage, dt);
    if (this.showroom) {
      this.showroom.update(dt);
      this.drawBits(dt);
      this.showroom.aim(this.camera, innerWidth, innerHeight);
      this.moveSky();
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const up = new THREE.Vector3(0, 1, 0);

    race.balls.forEach((b, i) => {
      const m = this.balls[i];
      const off = this.offsets?.[i];
      const x = lerp(b.prev.x, b.p.x, alpha) + (off?.x ?? 0);
      const y = lerp(b.prev.y, b.p.y, alpha) + (off?.y ?? 0);
      const z = lerp(b.prev.z, b.p.z, alpha) + (off?.z ?? 0);
      const dx = x - m.group.position.x;
      const dz = z - m.group.position.z;
      m.group.position.set(x, y, z);
      m.group.visible = b.state !== 'popped' && b.state !== 'out';
      m.scale += (b.stats.radius - m.scale) * Math.min(1, dt * 6);
      m.group.scale.setScalar(m.scale);
      const dist = Math.hypot(dx, dz);
      if (m.shell && dist > 0.0001 && dist < 4) {
        const axis = new THREE.Vector3(dz, 0, -dx).normalize();
        m.shell.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, dist / b.stats.radius));
      }
      const road = m.group.visible ? race.floor({ x, y, z }) : null;
      let yaw = lerp(b.prevYaw, b.yaw, alpha);
      if (m.car) {
        const q = this.stance(race, b, yaw, road);
        // Along the path on a wall or loop, whichever way it was facing when it drove in.
        if (b.ride >= 0) {
          const f = new THREE.Vector3(b.v.x, b.v.y, b.v.z).applyQuaternion(q.clone().invert());
          if (Math.hypot(f.x, f.z) > 1) yaw = Math.atan2(f.x, f.z);
        }
        // No lag on a ride, and a touch higher, or the wheels cut into the tightest loops.
        m.group.quaternion.slerp(q, Math.min(1, dt * (b.ride >= 0 ? 60 : 14)));
        if (b.ride >= 0) m.group.position.add(new THREE.Vector3(0, 0.16, 0).applyQuaternion(q));
        m.car.update(dt, b, yaw);
        m.hat.rotation.copy(m.car.sway);
      } else m.group.quaternion.slerp(this.lean(race, b), Math.min(1, dt * 14));
      m.hat.rotation.y = m.rig.group.rotation.y = yaw;
      if (!m.group.visible) m.rig.clear();
      m.rig.update(dt, b, (to) => this.bearing(i, to));
      m.hat.position.y = m.rig.lift + (m.car?.dip ?? 0);
      const spin = m.hat.getObjectByName('spin');
      if (spin) spin.rotation.y += dt * (3 + Math.hypot(b.v.x, b.v.z));
      m.shield.visible = b.shieldT > 0 && (b.shieldT > 0.6 || Math.sin(b.shieldT * 40) > 0);
      // Blown up by the wand, with a bit of wobble.
      if (b.bubbleT <= 0) m.blown = 0;
      else m.blown += dt;
      const blow = Math.min(1, m.blown / 0.45);
      m.bubble.scale.setScalar(1 - (1 - blow) ** 3 + 0.12 * Math.sin(blow * Math.PI * 3) * (1 - blow));
      m.bubble.visible = b.bubbleT > 0 && (b.bubbleT > 0.8 || Math.sin(b.bubbleT * 30) > 0);
      m.ice.visible = b.slowT > 0;
      m.dizzy.visible = b.reversedT > 0;
      m.dizzy.rotation.y -= dt * 6;
      const lit = b.boostT > 0 && b.state === 'racing';
      m.tail.update(this.time, dt, lit);
      this.tracks.lay(b, m.rig.group, lit, dt);
      // Dust from a ball that has been sent flying.
      if (b.reelT > 0.25 && b.state === 'racing') this.burst({ x, y: y - 0.4, z }, 1, 2, ['#ffffff', RACERS[i].color], 0.5);

      m.shadow.visible = !!road;
      if (road) {
        const h = Math.max(0, road.d - b.stats.radius);
        m.shadow.position.set(x - road.n.x * road.d, y - road.n.y * road.d, z - road.n.z * road.d).addScaledVector(road.n as THREE.Vector3, 0.07);
        m.shadow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(road.n.x, road.n.y, road.n.z).normalize());
        m.shadow.scale.setScalar(b.stats.radius * (0.95 + Math.min(h, 12) * 0.03));
      }
      if (m.tag) {
        // Names far down the road only pile up on each other. From behind, our own and those right by the camera would hide the game.
        m.tag.sprite.visible = m.group.visible && (isMini(race) ? !(race.behind && this.high < 0.5 && (i === focus || m.group.position.distanceTo(this.camera.position) < 8)) : m.group.position.distanceTo(this.camera.position) < 45);
        // A name that bobs would give away what goes on behind a curtain.
        const high = isMini(race) && race.veiled(i, focus) ? b.stats.radius : y;
        m.tag.sprite.position.set(x, high + m.scale * (2.2 + m.rig.lift) + 1.1, z);
        if (isMini(race)) m.tag.drawName();
        else m.tag.draw(b.health / b.stats.maxHealth);
      }
    });

    this.punches = this.punches.filter(({ by, o }) => {
      if (o.update(dt, by.scale)) return true;
      by.rig.group.remove(o.group);
      discard(o.group);
      return false;
    });
    this.fireworks(dt);
    this.drawMissiles(race, alpha, dt);
    this.drawGoos(race);
    this.drawBits(dt);
    this.tracks.draw(this.time, dt);
    this.rings = this.rings.filter((r) => {
      r.t += dt / r.dur;
      const c = race.balls[r.follow];
      r.mesh.position.copy(this.balls[c.id].group.position);
      r.mesh.scale.setScalar(Math.max(0.01, lerp(r.from, r.to, Math.min(1, r.t))));
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = r.to > r.from ? 1 - r.t * r.t : 0.3 + 0.6 * Math.min(1, r.t);
      if (r.t < 1) return true;
      this.scene.remove(r.mesh);
      r.mesh.geometry.dispose();
      return false;
    });

    this.moveCamera(race, alpha, dt, focus, orbit, up);
    this.course?.update(this.time, race.time + (alpha - 1) * TICK, this.camera.position);
    skipHazy(this.stamps, this.camera, this.haze);
    this.moveSky();
    if (this.cold) this.warm();
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Draws everything in the place once, hidden things and those out of sight included, so
   * that the graphics card has it all before the race and does not stumble over it on the
   * way round. Only a single dot on screen is touched, and the real picture covers it.
   */
  private warm() {
    this.cold = false;
    const hidden: THREE.Object3D[] = [];
    const culled: THREE.Object3D[] = [];
    const kit = effects();
    this.scene.add(kit);
    this.scene.traverse((o) => {
      if (!o.visible) hidden.push(o);
      if (o.frustumCulled) culled.push(o);
      o.visible = true;
      o.frustumCulled = false;
    });
    this.renderer.setScissor(0, 0, 1, 1);
    this.renderer.setScissorTest(true);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setScissorTest(false);
    for (const o of hidden) o.visible = false;
    for (const o of culled) o.frustumCulled = true;
    this.scene.remove(kit);
  }

  private fireworks(dt: number) {
    const s = this.salute;
    if (s.left <= 0 || this.calm || (s.t -= dt) > 0) return;
    s.left--;
    s.t = 0.32;
    const { x, y, z } = this.balls[s.who].group.position;
    const a = Math.random() * Math.PI * 2;
    this.burst({ x: x + Math.cos(a) * 6, y: y + 3 + Math.random() * 4, z: z + Math.sin(a) * 6 }, 45, 13, [RACERS[s.who].color, '#ffe14d', '#ffffff'], 0.4);
  }

  private moveSky() {
    if (!this.dome) return;
    this.dome.position.copy(this.camera.position);
    this.dome.material.uniforms.time.value = this.time;
  }

  private celebrate(stage: Podium, dt: number) {
    for (const { place, p } of stage.update(dt)) {
      this.burst(p, place ? 30 : 160, place ? 9 : 17);
      this.onLanding(place);
    }
    if (!this.calm && Math.random() < dt * 9) this.burst({ x: (Math.random() - 0.5) * 18, y: 11, z: -2 }, 3, 4);
    this.drawBits(dt);
    stage.aim(this.camera, innerWidth, innerHeight);
    this.moveSky();
    this.renderer.render(this.scene, this.camera);
  }

  /** Where a ball is on screen and how big it looks, in CSS pixels, or null when out of view. */
  onScreen(i: number): { x: number; y: number; r: number } | null {
    const m = this.balls[i];
    if (!m?.group.visible) return null;
    const p = m.group.position.clone().project(this.camera);
    if (p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return null;
    const far = m.group.position.distanceTo(this.camera.position);
    const r = (m.scale / far / Math.tan((this.camera.fov * Math.PI) / 360)) * (innerHeight / 2);
    return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight, r };
  }

  private drawGoos(race: Race) {
    const live = new Set(race.goos.map((g) => g.id));
    for (const [id, g] of this.goos)
      if (!live.has(id)) {
        this.scene.remove(g);
        discard(g);
        this.goos.delete(id);
      }
    for (const g of race.goos) {
      if (this.goos.has(g.id)) continue;
      const group = new THREE.Group();
      const blob = (size: number, color: string, lift: number) => {
        const s = new THREE.Shape();
        for (let k = 0; k <= 48; k++) {
          const a = (k / 48) * Math.PI * 2;
          const r = GOO_RADIUS * size * (1 + 0.12 * Math.sin(a * 5 + g.id) + 0.07 * Math.sin(a * 3));
          s[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
        }
        const mesh = new THREE.Mesh(
          new THREE.ShapeGeometry(s),
          new THREE.MeshPhongMaterial({ color, shininess: 130, polygonOffset: true, polygonOffsetFactor: -2 - lift * 20, polygonOffsetUnits: -2 }),
        );
        mesh.position.z = lift;
        group.add(mesh);
      };
      // In the owner's colour, so everyone knows whose it is.
      blob(1.12, '#1a1030', 0.05);
      blob(1, RACERS[g.owner].color, 0.09);
      blob(0.35, '#ffffff', 0.13);
      group.position.set(g.p.x, g.p.y, g.p.z);
      group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(g.n.x, g.n.y, g.n.z).normalize());
      this.goos.set(g.id, group);
      this.scene.add(group);
    }
  }

  /** Where ball `to` is as seen from ball `from`: turned to its heading and measured in its radii. */
  private bearing(from: number, to: number): THREE.Vector3 | null {
    const a = this.balls[from];
    const b = this.balls[to];
    if (!b?.group.visible) return null;
    return b.group.position.clone().sub(a.group.position).applyQuaternion(a.group.quaternion.clone().invert()).applyAxisAngle(new THREE.Vector3(0, 1, 0), -a.rig.group.rotation.y).divideScalar(a.scale);
  }

  /** Hats point away from the road, even on a wall or upside down in a loop. */
  private lean(race: Race, b: Race['balls'][number]): THREE.Quaternion {
    const q = new THREE.Quaternion();
    const r = race.track.rides[b.ride];
    if (!r || (r.kind !== 'wall' && r.kind !== 'loop')) return q;
    const side = new THREE.Vector3(r.side.x, r.side.y, r.side.z);
    const n = side.clone().cross(new THREE.Vector3(b.v.x, b.v.y, b.v.z));
    return n.lengthSq() ? q.setFromAxisAngle(side, Math.atan2(n.dot(side.clone().cross(Y)), n.y)) : q;
  }

  /** How a car sits: flat on the road, or nose first along its flight. */
  private stance(race: Race, b: Race['balls'][number], yaw: number, road: ReturnType<Race['floor']>): THREE.Quaternion {
    const q = new THREE.Quaternion();
    const kind = race.track.rides[b.ride]?.kind;
    if (kind === 'wall' || kind === 'loop') return this.lean(race, b);
    if (!kind && road && road.d < b.stats.radius + 1) return q.setFromUnitVectors(Y, new THREE.Vector3(road.n.x, road.n.y, road.n.z).normalize());
    const climb = Math.atan2(b.v.y, Math.max(6, Math.hypot(b.v.x, b.v.z)));
    const left = kind ? new THREE.Vector3(b.v.z, 0, -b.v.x) : new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    return left.lengthSq() ? q.setFromAxisAngle(left.normalize(), -climb * (kind ? 1 : 0.65)) : q;
  }

  private drawMissiles(race: Race, alpha: number, dt: number) {
    const live = new Set(race.missiles.map((m) => m.id));
    for (const [id, g] of this.missiles)
      if (!live.has(id)) {
        this.scene.remove(g);
        discard(g);
        this.missiles.delete(id);
      }
    for (const m of race.missiles) {
      let g = this.missiles.get(m.id);
      if (!g) {
        g = new THREE.Group();
        const mat = new THREE.MeshPhongMaterial({ color: RACERS[m.owner].color, shininess: 80 });
        const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 1.1, 6, 14).rotateX(Math.PI / 2), mat);
        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.7, 14).rotateX(Math.PI / 2), new THREE.MeshPhongMaterial({ color: '#ffffff' }));
        nose.position.z = 1.05;
        g.add(body, nose);
        for (let k = 0; k < 3; k++) {
          const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.5), new THREE.MeshPhongMaterial({ color: '#ffe14d' }));
          fin.position.set(Math.sin((k * 2 * Math.PI) / 3) * 0.45, Math.cos((k * 2 * Math.PI) / 3) * 0.45, -0.7);
          fin.rotation.z = (-k * 2 * Math.PI) / 3;
          g.add(fin);
        }
        g.userData.age = 0;
        this.missiles.set(m.id, g);
        this.scene.add(g);
      }
      g.position.set(lerp(m.prev.x, m.p.x, alpha), lerp(m.prev.y, m.p.y, alpha), lerp(m.prev.z, m.p.z, alpha));
      // It comes out of the launcher and eases onto its real path.
      const age = (g.userData.age += dt) / 0.35;
      const muzzle = age < 1 ? this.balls[m.owner].rig.muzzle() : null;
      if (muzzle) g.position.lerp(muzzle.getWorldPosition(new THREE.Vector3()), (1 - age) ** 2);
      g.scale.setScalar(muzzle ? 0.7 + 0.3 * age : 1);
      g.lookAt(g.position.x + m.v.x, g.position.y + m.v.y, g.position.z + m.v.z);
      this.burst({ x: g.position.x - m.v.x * 0.025, y: g.position.y, z: g.position.z - m.v.z * 0.025 }, 1, 1.5, ['#ffffff', '#ffcf6b'], 0.5);
    }
  }

  private drawBits(dt: number) {
    this.bitMesh.visible = this.bits.some((b) => b.size > 0);
    if (!this.bitMesh.visible) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();
    this.bits.forEach((b, i) => {
      if (b.life <= 0 && b.size === 0) return;
      b.life -= dt;
      b.v.y -= 22 * dt;
      b.p.addScaledVector(b.v, dt);
      const k = Math.max(0, b.life / b.max) * b.size;
      if (b.life <= 0) b.size = 0;
      q.setFromEuler(e.set(b.life * 9 + i, b.life * 7, i));
      this.bitMesh.setMatrixAt(i, m.compose(b.p, q, s.set(k, k, k)));
    });
    this.bitMesh.instanceMatrix.needsUpdate = true;
  }

  /** Out of a battle: circle the platform and see how it ends. */
  private watch(radius: number, dt: number) {
    this.camYaw += dt * (this.calm ? 0 : 0.12);
    const far = 14 + radius * 1.05;
    const want = new THREE.Vector3(-Math.sin(this.camYaw) * far, 10 + radius * 0.65, -Math.cos(this.camYaw) * far);
    this.camPos.lerp(want, Math.min(1, dt * 1.8));
    this.camLook.lerp(new THREE.Vector3(0, -2, 0), Math.min(1, dt * 2.5));
    this.camera.position.copy(this.camPos);
    this.camera.up.lerp(Y, Math.min(1, dt * 9)).normalize();
    this.camera.lookAt(this.camLook);
    this.shake = 0;
  }

  /** Mini games: the whole floor, from a spot that never moves. Some come down to follow our own ball once the rules have been read. */
  private overlook(game: Mini, dt: number, focus: number) {
    const { eye, look } = miniEye(this.camera.aspect, (game.area.sides ?? 4) > 4 ? game.area.half * 1.13 : game.area.half);
    // Swoops in while the rules are up.
    const k = this.calm ? 0 : clamp(-(game.time + 4) / 3, 0, 1) ** 2;
    eye.multiplyScalar(1 + k * 0.7);
    // Leaves room for the rules, then settles in the middle.
    look.z += 7 * clamp(-(game.time + 1) / 1.5, 0, 1);
    if (game.behind) {
      const b = game.balls[focus];
      // Out of the game: back up, to see how it ends.
      const want = b.lives <= 0 ? 1 : 0;
      if (game.time < 0) this.high = clamp(-(game.time + 1.2) / 2.2, 0, 1);
      else this.high += clamp(want - this.high, -dt / 0.8, dt / 0.8);
      const h = this.calm ? Math.round(this.high) : this.high * this.high * (3 - 2 * this.high);
      this.chase(game, b, dt);
      eye.lerpVectors(this.camPos, eye, h);
      look.lerpVectors(this.camLook, look, h);
      this.camera.fov = lerp(this.camera.aspect < 1 ? 78 : 62, MINI_FOV, h);
      this.camera.near = Math.max(0.1, 27 * h ** 3);
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.copy(eye);
    if (this.shake > 0 && !this.calm) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
    }
    this.shake = Math.max(0, this.shake - dt * 2);
    this.camera.lookAt(look);
    this.snap = false;
  }

  /** Behind our own ball in a mini game, closer and higher where a post or the edge is in the way. */
  private chase(game: Mini, b: Race['balls'][number], dt: number) {
    const p = this.balls[b.id].group.position;
    if (this.snap) this.camYaw = b.yaw;
    else this.camYaw += wrapAngle(b.yaw - this.camYaw) * Math.min(1, dt * 9);
    const f = new THREE.Vector3(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    let back = 10;
    for (const k of ['x', 'z'] as const) {
      const room = game.area.half + 6 + Math.sign(f[k]) * p[k];
      if (Math.abs(f[k]) > 0.01) back = Math.min(back, room / Math.abs(f[k]));
    }
    for (const o of game.area.posts ?? []) {
      const [x, z] = [p.x - o.x, p.z - o.z];
      const along = x * f.x + z * f.z;
      const aside = Math.abs(x * f.z - z * f.x);
      if (along > 0 && aside < o.r + 0.5) back = Math.min(back, along - Math.sqrt((o.r + 0.5) ** 2 - aside ** 2) - 0.2);
    }
    // In front of a platform that would hide the ball, where the view from above just clears it.
    if (game.blocks.length)
      for (let m = 1; m < back; m += 0.5) if (game.ground(p.x - f.x * m, p.z - f.z * m) > p.y + ((game.above - p.y * 0.6) * m) / back) back = m - 0.5;
    back = Math.max(3.2, back);
    const want = p.clone().addScaledVector(f, -back).setY(game.above + (10 - back) * 0.55 + p.y * 0.4);
    const look = p.clone().addScaledVector(f, back / 2).setY(1 + p.y * 0.4);
    // Eases in and out, but never lags behind the ball itself.
    if (this.snap) this.camPos.copy(want);
    else this.camPos.lerp(want, Math.min(1, dt * 12));
    if (this.snap) this.camLook.copy(look);
    else this.camLook.lerp(look, Math.min(1, dt * 14));
  }

  /** Keeps the camera between the walls and under the roof when the ball is. */
  private squeeze(race: Race, b: Race['balls'][number]) {
    const { track } = race;
    const pr = project(track, race.ahead(b.idx, -9), this.camPos);
    const c = track.covers.find((o) => o.kind !== 'bridge' && o.kind !== 'glass' && [b.idx, pr.idx].some((i) => i >= o.i0 && i < o.i1));
    if (!c || Math.abs(b.lat) > c.half) return;
    const lim = c.half - 0.7;
    const lat = clamp(pr.lat, -lim, lim) - pr.lat;
    const up = c.kind === 'cave' ? Math.min(0, c.high * 0.62 - pr.d) : 0;
    this.camPos.x += pr.r.x * lat + pr.n.x * up;
    this.camPos.y += pr.r.y * lat + pr.n.y * up;
    this.camPos.z += pr.r.z * lat + pr.n.z * up;
  }

  private moveCamera(race: Race, alpha: number, dt: number, focus: number, orbit: boolean, up: THREE.Vector3) {
    if (isMini(race)) return this.overlook(race, dt, focus);
    const b = race.balls[focus];
    if (b.state === 'out' && isBattle(race)) return this.watch(race.radius, dt);
    const p = this.balls[focus].group.position;
    const speed = Math.hypot(b.v.x, b.v.z);
    const size = Math.max(0, b.stats.radius - 1);
    const down = b.state === 'falling' || b.state === 'popped';
    const yaw = orbit ? this.camYaw + dt * 0.35 : lerp(b.prevYaw, b.yaw, alpha);
    if (this.snap) this.camYaw = yaw;
    else this.camYaw += wrapAngle(yaw - this.camYaw) * (orbit ? 1 : 1 - Math.exp(-dt * 6 * turnBoost(b.loadout)));
    const back = 9 + size * 4;
    const f = new THREE.Vector3(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    const want = p.clone().addScaledVector(f, -back).addScaledVector(up, 4.6 + size * 2);
    const look = p.clone().addScaledVector(f, 6).addScaledVector(up, 1.2);
    if (orbit) look.copy(p);
    // On a wall the road is the floor, wherever it points. In a dive or a climb, look where the ball is heading.
    let tilt: THREE.Vector3 | null = null;
    let keen = 1;
    if (b.ride >= 0 && !orbit) {
      const r = race.track.rides[b.ride];
      const t = new THREE.Vector3(b.v.x, b.v.y, b.v.z);
      const last = r.pts[r.pts.length - 1];
      // The tallest loops are ridden like a wall. Spinning round a stack of small ones would only make you dizzy.
      const tall = r.kind === 'loop' && Math.abs(last.y - r.pts[0].y) < 1 && r.pts[r.pts.length >> 1].y - last.y > 40;
      if (r.kind !== 'loop' || tall) keen = 2.5;
      if ((r.kind === 'wall' || tall) && t.lengthSq() && !this.calm) {
        t.normalize();
        tilt = new THREE.Vector3(r.side.x, r.side.y, r.side.z).cross(t);
        want.copy(p).addScaledVector(t, -back * 0.9).addScaledVector(tilt, 4.6 + size * 2);
        look.copy(p).addScaledVector(t, 6).addScaledVector(tilt, 1.2);
      } else if (r.kind === 'loop') {
        // Watch smaller loops from outside, where the road never hides the ball.
        const out = Math.sign((last.x - r.pts[0].x) * r.side.x + (last.z - r.pts[0].z) * r.side.z);
        want.copy(p).addScaledVector(f, -13).addScaledVector(up, 5);
        want.x -= r.side.x * out * 17;
        want.z -= r.side.z * out * 17;
        look.copy(p);
      } else if (r.kind === 'hole') {
        // Straight above, so the road it fell from is never in the way.
        want.copy(p).addScaledVector(f, -2.5).addScaledVector(up, 10 + size * 2);
        look.copy(p).addScaledVector(f, 1.5);
      } else {
        want.y -= clamp(b.v.y, -60, 40) * 0.13;
        look.y += clamp(b.v.y, -60, 40) * 0.1;
      }
    }
    // Out in front of a plinko wall, looking down it. From behind the ball, the wall itself would be in the way.
    if (b.ride < 0 && !orbit && race.track.covers.some((c) => c.kind === 'glass' && b.idx >= c.i0 - 2 && b.idx < c.i1 + 22)) {
      const s = race.track.samples[b.idx];
      const t = new THREE.Vector3(s.t.x, s.t.y, s.t.z);
      const n = new THREE.Vector3(s.n.x, s.n.y, s.n.z);
      const steep = clamp(-s.slope, 0, 1);
      want.copy(p).addScaledVector(t, -9 - 2 * steep).addScaledVector(n, 5 + 7 * steep);
      look.copy(p).addScaledVector(t, 7).addScaledVector(n, 1);
      keen = 2.5;
      if (!this.calm) tilt = n;
    }
    if (this.snap) {
      this.camPos.copy(want);
      this.camLook.copy(look);
    } else if (!down) {
      this.camPos.x += (want.x - this.camPos.x) * Math.min(1, dt * 14 * keen);
      this.camPos.z += (want.z - this.camPos.z) * Math.min(1, dt * 14 * keen);
      this.camPos.y += (want.y - this.camPos.y) * Math.min(1, dt * 7 * keen);
      this.camLook.lerp(look, Math.min(1, dt * 14 * keen));
    } else this.camLook.lerp(p, Math.min(1, dt * 5));
    this.snap = false;
    if (b.ride < 0 && b.state !== 'falling' && !orbit) this.squeeze(race, b);

    this.camera.position.copy(this.camPos);
    this.camera.up.lerp(tilt ?? Y, Math.min(1, dt * 9)).normalize();
    if (this.shake > 0 && !this.calm) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
    }
    this.shake = Math.max(0, this.shake - dt * 2);
    this.camera.lookAt(this.camLook);
    // Narrow windows need a wider view to keep the road in sight.
    const base = this.camera.aspect < 1 ? 78 : 62;
    const fov = base + (this.calm ? 0 : Math.min(20, speed * 0.45 + (b.boostT > 0 ? 7 : 0)));
    if (Math.abs(fov - this.camera.fov) > 0.05) {
      this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 5);
      this.camera.updateProjectionMatrix();
    }
  }
}
