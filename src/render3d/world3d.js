import * as THREE from 'three';
import { TRACK_HALF_WIDTH } from '../config.js';

/**
 * Real worlds, 3D side (M9, GAME-DESIGN §15.6). The Snow World first: pine forests, log
 * cabins with warm windows, ski-lift towers and cables, rocks and snowmen, snow banks along
 * the track and ice arches over it. Everything is built in code from a few merged meshes,
 * drawn instanced and placed from fixed slots along the road (hash per slot), so it scrolls
 * steadily and costs a handful of draw calls. Plus the snowboard's powder spray.
 */

export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
export function M(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return new THREE.Matrix4().compose(v3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), v3(sx, sy, sz));
}

/** Merges parts into one geometry with vertex colours. */
export function merged(parts) {
  const pos = [];
  const nor = [];
  const col = [];
  for (const { geo, color, m } of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m);
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    const c = new THREE.Color(color);
    for (let i = 0; i < p.length; i += 3) {
      pos.push(p[i], p[i + 1], p[i + 2]);
      nor.push(n[i], n[i + 1], n[i + 2]);
      col.push(c.r, c.g, c.b);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

const SNOW = '#f3f7ff';

function pineGeo() {
  const parts = [{ geo: new THREE.CylinderGeometry(0.16, 0.22, 1.2, 6), color: '#4a3022', m: M(0, 0.6, 0) }];
  const tiers = [
    [1.55, 2.0, 1.55],
    [1.2, 1.8, 2.55],
    [0.82, 1.55, 3.45],
    [0.45, 1.1, 4.25],
  ];
  tiers.forEach(([r, h, y], i) => {
    parts.push({ geo: new THREE.ConeGeometry(r, h, 8), color: i % 2 ? '#1f4a36' : '#24563f', m: M(0, y, 0, 0, i * 0.4) });
    parts.push({ geo: new THREE.ConeGeometry(r * 0.62, h * 0.42, 8), color: SNOW, m: M(0, y + h * 0.3, 0, 0, i * 0.4 + 0.2) });
  });
  return merged(parts);
}

function cabinGeo() {
  const wood = '#6b4428';
  const dark = '#4e2f1a';
  const parts = [
    { geo: new THREE.BoxGeometry(4.2, 2.6, 3.4), color: wood, m: M(0, 1.3, 0) },
    // log lines
    ...[0.45, 1.05, 1.65, 2.25].map((y) => ({ geo: new THREE.BoxGeometry(4.28, 0.08, 3.48), color: dark, m: M(0, y, 0) })),
    // snowy roof (a triangular prism) and its eaves
    { geo: new THREE.CylinderGeometry(2.25, 2.25, 4.8, 3, 1), color: SNOW, m: M(0, 3.15, 0, 0, 0, Math.PI / 2, 1, 1, 1.05) },
    { geo: new THREE.BoxGeometry(4.9, 0.12, 4.0), color: dark, m: M(0, 2.62, 0) },
    // chimney
    { geo: new THREE.BoxGeometry(0.55, 1.5, 0.55), color: '#6f6f74', m: M(1.2, 3.9, -0.6) },
    { geo: new THREE.BoxGeometry(0.62, 0.14, 0.62), color: SNOW, m: M(1.2, 4.68, -0.6) },
    // door + snow on the step
    { geo: new THREE.BoxGeometry(0.9, 1.7, 0.08), color: dark, m: M(0, 0.85, 1.72) },
    { geo: new THREE.BoxGeometry(4.6, 0.25, 4.0), color: SNOW, m: M(0, 0.1, 0) },
  ];
  return merged(parts);
}

/** Warm cabin windows (same instance matrices as the cabins). */
function cabinWindowGeo() {
  const parts = [];
  for (const x of [-1.25, 1.25]) parts.push({ geo: new THREE.PlaneGeometry(0.85, 0.7), color: '#ffffff', m: M(x, 1.45, 1.72) });
  for (const z of [-0.8, 0.8]) parts.push({ geo: new THREE.PlaneGeometry(0.7, 0.7), color: '#ffffff', m: M(2.12, 1.45, z, 0, Math.PI / 2) });
  for (const z of [-0.8, 0.8]) parts.push({ geo: new THREE.PlaneGeometry(0.7, 0.7), color: '#ffffff', m: M(-2.12, 1.45, z, 0, -Math.PI / 2) });
  return merged(parts);
}

function towerGeo() {
  const metal = '#8a929c';
  return merged([
    { geo: new THREE.CylinderGeometry(0.18, 0.26, 9, 8), color: metal, m: M(0, 4.5, 0) },
    { geo: new THREE.BoxGeometry(3.2, 0.25, 0.3), color: metal, m: M(0, 8.8, 0) },
    { geo: new THREE.BoxGeometry(3.4, 0.08, 0.36), color: SNOW, m: M(0, 8.96, 0) },
    { geo: new THREE.CylinderGeometry(0.22, 0.22, 0.2, 10), color: '#2c3036', m: M(-1.45, 8.6, 0, Math.PI / 2) },
    { geo: new THREE.CylinderGeometry(0.22, 0.22, 0.2, 10), color: '#2c3036', m: M(1.45, 8.6, 0, Math.PI / 2) },
  ]);
}

function chairGeo() {
  return merged([
    { geo: new THREE.BoxGeometry(0.05, 1.6, 0.05), color: '#3a3f46', m: M(0, -0.8, 0) },
    { geo: new THREE.BoxGeometry(1.1, 0.1, 0.5), color: '#c0392b', m: M(0, -1.6, 0.1) },
    { geo: new THREE.BoxGeometry(1.1, 0.55, 0.08), color: '#c0392b', m: M(0, -1.35, -0.15) },
  ]);
}

function rockGeo() {
  return merged([
    { geo: new THREE.DodecahedronGeometry(0.9, 0), color: '#5d646e', m: M(0, 0.45, 0, 0.3, 0.5, 0, 1.2, 0.8, 1) },
    { geo: new THREE.SphereGeometry(0.85, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.45), color: SNOW, m: M(0, 0.62, 0, 0, 0, 0, 1.15, 0.55, 0.95) },
  ]);
}

function snowmanGeo() {
  return merged([
    { geo: new THREE.SphereGeometry(0.55, 12, 9), color: SNOW, m: M(0, 0.5, 0) },
    { geo: new THREE.SphereGeometry(0.4, 12, 9), color: SNOW, m: M(0, 1.2, 0) },
    { geo: new THREE.SphereGeometry(0.28, 12, 9), color: SNOW, m: M(0, 1.72, 0) },
    { geo: new THREE.ConeGeometry(0.05, 0.3, 6), color: '#ff7a1a', m: M(0, 1.72, 0.38, Math.PI / 2) },
    { geo: new THREE.SphereGeometry(0.035, 6, 5), color: '#111111', m: M(-0.1, 1.8, 0.24) },
    { geo: new THREE.SphereGeometry(0.035, 6, 5), color: '#111111', m: M(0.1, 1.8, 0.24) },
    { geo: new THREE.CylinderGeometry(0.2, 0.2, 0.28, 12), color: '#1a1a1e', m: M(0, 2.08, 0) },
    { geo: new THREE.CylinderGeometry(0.3, 0.3, 0.04, 12), color: '#1a1a1e', m: M(0, 1.95, 0) },
    { geo: new THREE.TorusGeometry(0.33, 0.06, 6, 14), color: '#c0392b', m: M(0, 1.45, 0, Math.PI / 2) },
  ]);
}

function bankGeo() {
  return merged([{ geo: new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), color: SNOW, m: M(0, 0, 0, 0, 0, 0, 1.3, 0.55, 3.4) }]);
}

function archGeo() {
  const w = TRACK_HALF_WIDTH + 0.9;
  const ice = '#a9d9f5';
  return merged([
    { geo: new THREE.BoxGeometry(0.9, 6.2, 0.9), color: ice, m: M(-w, 3.1, 0) },
    { geo: new THREE.BoxGeometry(0.9, 6.2, 0.9), color: ice, m: M(w, 3.1, 0) },
    { geo: new THREE.BoxGeometry(w * 2 + 0.9, 0.9, 0.9), color: ice, m: M(0, 6.6, 0) },
    { geo: new THREE.BoxGeometry(w * 2 + 1.1, 0.25, 1.05), color: SNOW, m: M(0, 7.15, 0) },
    // icicles under the beam
    ...Array.from({ length: 9 }, (_, i) => ({ geo: new THREE.ConeGeometry(0.1, 0.7, 5), color: '#d8f0ff', m: M(-w + 0.6 + (i * (w * 2 - 1.2)) / 8, 5.8, 0, Math.PI) })),
  ]);
}

export function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export class Pool {
  constructor(scene, geo, mat, max) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.max = max;
    this.n = 0;
    scene.add(this.mesh);
  }
  begin() {
    this.n = 0;
  }
  add(m) {
    if (this.n < this.max) this.mesh.setMatrixAt(this.n++, m);
  }
  end() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export class SnowWorld {
  constructor(scene) {
    const lit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 });
    const ice = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0.1, emissive: new THREE.Color('#4aa8e8'), emissiveIntensity: 0.25, transparent: true, opacity: 0.88 });
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb35a').multiplyScalar(1.8), toneMapped: false });
    this.group = new THREE.Group();
    scene.add(this.group);
    const g = this.group;
    this.trees = new Pool(g, pineGeo(), lit, 260);
    this.cabins = new Pool(g, cabinGeo(), lit, 12);
    this.windows = new Pool(g, cabinWindowGeo(), glow, 12);
    this.towers = new Pool(g, towerGeo(), lit, 10);
    this.chairs = new Pool(g, chairGeo(), lit, 40);
    this.cables = new Pool(g, new THREE.BoxGeometry(0.04, 0.04, 1), new THREE.MeshBasicMaterial({ color: 0x2c3036 }), 24);
    this.rocks = new Pool(g, rockGeo(), lit, 40);
    this.snowmen = new Pool(g, snowmanGeo(), lit, 12);
    this.banks = new Pool(g, bankGeo(), lit, 140);
    this.arches = new Pool(g, archGeo(), ice, 4);
    this.pools = [this.trees, this.cabins, this.windows, this.towers, this.chairs, this.cables, this.rocks, this.snowmen, this.banks, this.arches];
    this.m = new THREE.Matrix4();
  }

  /** span: the world ({ startM, endM }) or null; dist: the road distance at z = 0. */
  update(dist, farZ, span, time) {
    for (const p of this.pools) p.begin();
    this.group.visible = Boolean(span);
    if (span) this._place(dist, farZ, span, time);
    for (const p of this.pools) p.end();
  }

  _place(dist, farZ, span, time) {
    const m = this.m;
    const lo = Math.max(dist - 14, span.startM);
    const hi = Math.min(dist + farZ + 20, span.endM);
    if (hi <= lo) return;
    const H = TRACK_HALF_WIDTH;
    const SLOT = 6;
    for (let i = Math.ceil(lo / SLOT); i * SLOT < hi; i++) {
      const z = i * SLOT - dist; // metres ahead
      for (const s of [-1, 1]) {
        const k = i * 2 + (s > 0 ? 1 : 0);
        const h1 = hash(k);
        const h2 = hash(k + 0.37);
        const h3 = hash(k + 0.71);
        // snow banks hug the road
        m.compose(v3(s * (H + 1.15), 0, -z), new THREE.Quaternion(), v3(1, 0.8 + h3 * 0.5, 1));
        this.banks.add(m);
        if (h1 < 0.7) {
          const sc = 0.75 + h2 * 0.95;
          m.compose(v3(s * (H + 2.6 + h2 * 8.5), 0, -z - h3 * 3), new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), h1 * 6.3), v3(sc, sc * (0.9 + h3 * 0.3), sc));
          this.trees.add(m);
        }
        if (h2 > 0.45) {
          const sc = 0.9 + h3 * 1.1;
          m.compose(v3(s * (H + 9 + h1 * 9), 0, -z + 2), new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), h3 * 6.3), v3(sc, sc, sc));
          this.trees.add(m);
        }
        if (h3 > 0.86 && h1 >= 0.7) {
          m.compose(v3(s * (H + 2.4 + h2 * 3), 0, -z), new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), h2 * 6.3), v3(0.8 + h1, 0.8 + h1 * 0.6, 0.8 + h1));
          this.rocks.add(m);
        }
        if (h1 > 0.985) {
          m.compose(v3(s * (H + 2.2), 0, -z), new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), s > 0 ? -1.2 : 1.2), v3(1, 1, 1));
          this.snowmen.add(m);
        }
        if (i % 19 === (s > 0 ? 5 : 14)) {
          // a cabin set back from the road, door facing the track
          m.compose(v3(s * (H + 8.5), 0, -z), new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), s > 0 ? -Math.PI / 2 : Math.PI / 2), v3(1, 1, 1));
          this.cabins.add(m);
          this.windows.add(m);
        }
      }
      // the ski lift on the left: a tower every 66 m, cables between, chairs gliding along
      if (i % 11 === 0) {
        const x = -(H + 6.8);
        m.compose(v3(x, 0, -z), new THREE.Quaternion(), v3(1, 1, 1));
        this.towers.add(m);
        for (const cx of [-1.45, 1.45]) {
          m.compose(v3(x + cx, 8.6, -z - 33), new THREE.Quaternion(), v3(1, 1, 66));
          this.cables.add(m);
        }
        for (let c = 0; c < 4; c++) {
          const up = (c * 16.5 + time * 3) % 66;
          const down = (c * 16.5 + 8 - time * 3 + 660) % 66;
          m.compose(v3(x - 1.45, 8.55, -z - up), new THREE.Quaternion(), v3(1, 1, 1));
          this.chairs.add(m);
          m.compose(v3(x + 1.45, 8.55, -z - down), new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), Math.PI), v3(1, 1, 1));
          this.chairs.add(m);
        }
      }
      // an ice arch over the road every ~150 m
      if (i % 25 === 12) {
        m.compose(v3(0, 0, -z), new THREE.Quaternion(), v3(1, 1, 1));
        this.arches.add(m);
      }
    }
  }
}

// ---------------------------------------------------------------- powder spray from the board
const SPRAY_VERT = /* glsl */ `
attribute float aAlpha; attribute float aSize; uniform float uScale;
varying float vA;
void main() {
  vA = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = clamp(aSize * uScale / max(0.4, -mv.z), 1.0, 48.0);
  gl_Position = projectionMatrix * mv;
}`;
const SPRAY_FRAG = /* glsl */ `
uniform vec3 uColor;
varying float vA;
void main() {
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.1, r) * vA;
  if (a < 0.02) discard;
  gl_FragColor = vec4(uColor, a);
}`;

export class SnowSpray {
  constructor(scene, max = 260) {
    this.max = max;
    this.parts = [];
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3);
    this.alpha = new Float32Array(max);
    this.size = new Float32Array(max);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.mat = new THREE.ShaderMaterial({ uniforms: { uScale: { value: 600 }, uColor: { value: new THREE.Color(0.97, 0.99, 1.0) } }, vertexShader: SPRAY_VERT, fragmentShader: SPRAY_FRAG, transparent: true, depthWrite: false });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.geo = geo;
    scene.add(this.points);
    this.carry = 0;
  }

  /** Each world's board throws its own stuff: powder, embers, leaves, grit, sand, thruster mist, foam. */
  setLook(color, rate = 1) {
    this.mat.uniforms.uColor.value.set(color);
    this.rate = rate;
  }

  /** x, y: where the board's tail is; dir: -1/0/1 sideways push (carving). */
  emit(count, x, y, dir = 0, strength = 1) {
    for (let i = 0; i < count; i++) {
      if (this.parts.length >= this.max) this.parts.shift();
      this.parts.push({
        x: x + (Math.random() - 0.5) * 0.5,
        y: y + Math.random() * 0.1,
        z: 0.35 + Math.random() * 0.5,
        vx: (Math.random() - 0.5) * 1.6 * strength + dir * (2 + Math.random() * 3) * strength,
        vy: (1 + Math.random() * 2.2) * strength,
        vz: 3 + Math.random() * 5,
        life: 0.45 + Math.random() * 0.4,
        age: 0,
        size: 0.18 + Math.random() * 0.22,
      });
    }
  }

  /** Continuous spray while riding (per second), plus the update. */
  update(dt, focal, riding, x, vx) {
    if (riding) {
      this.carry += dt * (36 + Math.min(80, Math.abs(vx) * 9)) * (this.rate ?? 1);
      const n = Math.floor(this.carry);
      this.carry -= n;
      if (n) this.emit(n, x, 0.06, Math.sign(-vx) * Math.min(1, Math.abs(vx) / 6), 0.7 + Math.min(0.8, Math.abs(vx) / 10));
    }
    let k = 0;
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.parts.splice(i, 1);
        continue;
      }
      p.vy -= 7 * dt;
      p.vx *= 1 - dt * 1.5;
      p.x += p.vx * dt;
      p.y = Math.max(0.02, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const t = p.age / p.life;
      this.pos[k * 3] = p.x;
      this.pos[k * 3 + 1] = p.y;
      this.pos[k * 3 + 2] = p.z;
      this.alpha[k] = (1 - t) * 0.85;
      this.size[k] = p.size * (1 + t * 1.6);
      k++;
    }
    this.geo.setDrawRange(0, k);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.mat.uniforms.uScale.value = focal;
    this.points.visible = k > 0;
  }
}
