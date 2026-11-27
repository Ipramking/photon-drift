import * as THREE from 'three';
import { createRunner } from './runner.js';

// Dressing room: a clean, evenly lit photo studio (no neon) so players can see skin tone,
// hair and outfit colours exactly as they are while customising.

const BACKDROP_VERT = /* glsl */ `
varying vec3 vDir;
void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vDir = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`;

const BACKDROP_FRAG = /* glsl */ `
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  vec3 col = mix(vec3(0.80, 0.82, 0.86), vec3(0.93, 0.94, 0.96), smoothstep(-0.1, 0.6, d.y));
  float spot = exp(-pow(length(d.xz - vec2(0.0, -0.9)), 2.0) * 3.0);
  col += vec3(0.04) * spot;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class DressingRoomScene {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xd9dbe1);
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
    this.runners = {};
    this.runnerId = null;
    this.yaw = 0.35;
    this.yawVel = 0;
    this.lastDrag = -10;
    this.focus = 'body';
    this.focusT = 0;
    this.time = 0;
    this._build();
  }

  _build() {
    const s = this.scene;
    const backdrop = new THREE.Mesh(
      new THREE.SphereGeometry(60, 32, 16),
      new THREE.ShaderMaterial({ vertexShader: BACKDROP_VERT, fragmentShader: BACKDROP_FRAG, side: THREE.BackSide, depthWrite: false })
    );
    backdrop.renderOrder = -10;
    s.add(backdrop);

    const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 64), new THREE.MeshStandardMaterial({ color: 0xd4d7de, roughness: 0.7, metalness: 0.0 }));
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
    const turntable = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.06, 64), new THREE.MeshStandardMaterial({ color: 0xf4f5f8, roughness: 0.4, metalness: 0.05 }));
    turntable.position.y = 0.03;
    s.add(turntable);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.012, 8, 96), new THREE.MeshStandardMaterial({ color: 0x9aa3b5, roughness: 0.3, metalness: 0.6 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.061;
    s.add(ring);
    // soft contact shadow so the runner sits on the turntable
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 32),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'varying vec2 vUv; void main(){ float r = length(vUv-0.5)*2.0; float a = smoothstep(1.0, 0.0, r) * 0.32; gl_FragColor = vec4(0.0,0.0,0.0,a); }',
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.064;
    s.add(shadow);

    // neutral three-point studio light
    s.add(new THREE.HemisphereLight(0xffffff, 0xb9bec9, 1.35));
    const key = new THREE.DirectionalLight(0xfff8f0, 2.4);
    key.position.set(2.4, 4.0, 3.6);
    const fill = new THREE.DirectionalLight(0xeef3ff, 1.0);
    fill.position.set(-3.2, 2.2, 2.4);
    const back = new THREE.DirectionalLight(0xffffff, 1.3);
    back.position.set(0.5, 3.0, -4.0);
    s.add(key, fill, back);

    this.spot = new THREE.Group();
    this.spot.position.y = 0.06;
    s.add(this.spot);
  }

  setRunner(runnerId) {
    if (this.runnerId === runnerId) return;
    this.runnerId = runnerId;
    if (!this.runners[runnerId]) {
      const r = createRunner(runnerId, { studio: true });
      this.runners[runnerId] = r;
      this.spot.add(r.group);
      r.ready.catch((err) => console.warn('[photon-drift] dressing room runner failed', err));
    }
    for (const [id, r] of Object.entries(this.runners)) r.group.visible = id === runnerId;
  }

  /** Drag on the screen spins the turntable. */
  rotate(delta) {
    this.yawTarget = undefined;
    this.yaw += delta;
    this.yawVel = delta * 30;
    this.lastDrag = this.time;
  }

  setFocus(part) {
    this.focus = part === 'head' ? 'head' : 'body';
    // turn the runner to face the camera when the view changes
    this.yawTarget = Math.round(this.yaw / (Math.PI * 2)) * Math.PI * 2 + 0.3;
    this.lastDrag = this.time + 1.5;
  }

  update(engine, dt, width, height) {
    this.time += dt;
    const runner = this.runners[this.runnerId];
    // gentle auto-turn when nobody is dragging, with a little inertia after a flick
    if (this.yawTarget !== undefined) {
      this.yaw += (this.yawTarget - this.yaw) * (1 - Math.exp(-dt * 6));
      if (Math.abs(this.yawTarget - this.yaw) < 0.01) this.yawTarget = undefined;
    } else if (this.time - this.lastDrag > 2.5) this.yaw += dt * 0.3;
    else {
      this.yaw += this.yawVel * dt;
      this.yawVel *= Math.exp(-dt * 4);
    }
    this.spot.rotation.y = this.yaw;
    if (runner) {
      runner.group.rotation.y = Math.PI; // inner body faces away; flip so yaw 0 faces the camera
      runner.update(engine, dt, 0);
    }

    // Frame the runner inside the part of the screen the options panel leaves free:
    // panel on the right for desktop / phone landscape, bottom sheet on phone portrait.
    const side = width >= 900 || (width > height && width >= 560);
    let fx1 = 1;
    let fy0;
    let fy1 = 1;
    if (side) {
      fx1 = (width - Math.min(390, width * 0.46) - 20) / width;
      fy0 = 74 / height;
    } else {
      fy0 = 96 / height;
      fy1 = 0.53;
    }
    const cx = fx1 / 2;
    const cy = (fy0 + fy1) / 2;
    const fh = Math.max(0.2, fy1 - fy0);
    this.focusT += ((this.focus === 'head' ? 1 : 0) - this.focusT) * (1 - Math.exp(-dt * 5));
    const f = this.focusT;
    const cam = this.camera;
    cam.fov = 32;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const span = 2.05 + (0.8 - 2.05) * f; // metres of runner shown in the free area
    const dist = (span / fh) / 2 / tanHalf;
    const lookY = 0.82 + (1.36 - 0.82) * f;
    cam.aspect = width / height;
    cam.position.set(0, lookY + dist * (0.1 - 0.06 * f), dist);
    cam.lookAt(0, lookY, 0);
    cam.setViewOffset(width, height, (0.5 - cx) * width, (0.5 - cy) * height, width, height);
    cam.updateProjectionMatrix();
  }
}
