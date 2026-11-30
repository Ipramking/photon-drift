import * as THREE from 'three';
import { TRACK_HALF_WIDTH } from '../config.js';
import { M, Pool, SnowWorld, hash, merged, v3 } from './world3d.js';

/**
 * The real worlds after Snow (plan R4, 2026-11-30): Volcano, Autumn, City, Desert, Moon Base and
 * Ocean. Same recipe as the Snow World: a few merged, vertex-coloured meshes per world, drawn
 * instanced and placed from fixed 6 m slots along the road (a hash per slot), so the scenery
 * scrolls steadily, is the same every time you pass, and costs a handful of draw calls.
 */

const H = TRACK_HALF_WIDTH;
const SLOT = 6;
const UP = v3(0, 1, 0);
const PI = Math.PI;

// ---------------------------------------------------------------- shared bits
function rock(color, s = 1, y = 0.4) {
  return { geo: new THREE.DodecahedronGeometry(0.9 * s, 0), color, m: M(0, y * s, 0, 0.3, 0.5, 0, 1.2, 0.8, 1) };
}
function box(w, h, d, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  return { geo: new THREE.BoxGeometry(w, h, d), color, m: M(x, y, z, rx, ry, rz) };
}
function cyl(rt, rb, h, seg, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  return { geo: new THREE.CylinderGeometry(rt, rb, h, seg), color, m: M(x, y, z, rx, ry, rz) };
}
function ball(r, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, detail = 0) {
  return { geo: new THREE.IcosahedronGeometry(r, detail), color, m: M(x, y, z, 0, 0, 0, sx, sy, sz) };
}

class Scenery {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.pools = [];
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.p = new THREE.Vector3();
    this.s = new THREE.Vector3();
    this.lit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 });
    this.shiny = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.55 });
  }
  pool(parts, mat, max) {
    const p = new Pool(this.group, Array.isArray(parts) ? merged(parts) : parts, mat, max);
    this.pools.push(p);
    return p;
  }
  glow(hex, k = 1.8, vertex = false) {
    return new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), vertexColors: vertex, toneMapped: false });
  }
  /** Place in engine space: x across, y up, z metres ahead. */
  put(pool, x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) {
    if (rx || rz) this.q.setFromEuler(new THREE.Euler(rx, ry, rz));
    else this.q.setFromAxisAngle(UP, ry);
    this.m.compose(this.p.set(x, y, -z), this.q, this.s.set(sx, sy, sz));
    pool.add(this.m);
  }
  update(dist, farZ, span, time) {
    for (const p of this.pools) p.begin();
    this.group.visible = Boolean(span);
    if (span) {
      const lo = Math.max(dist - 14, span.startM);
      const hi = Math.min(dist + farZ + 20, span.endM);
      if (hi > lo) {
        for (let i = Math.ceil(lo / SLOT); i * SLOT < hi; i++) {
          const z = i * SLOT - dist;
          for (const s of [-1, 1]) {
            const k = i * 2 + (s > 0 ? 1 : 0);
            this.side(i, z, s, hash(k), hash(k + 0.37), hash(k + 0.71), time);
          }
          this.slot(i, z, time);
        }
      }
    }
    for (const p of this.pools) p.end();
  }
  side() {}
  slot() {}
}

// ---------------------------------------------------------------- VOLCANO WORLD
function spireGeo() {
  const parts = [];
  const cols = [[0, 0, 0.9, 8.5], [1.3, 0.4, 0.75, 6], [-1.1, 0.6, 0.7, 5], [0.4, -1.2, 0.65, 7.2], [-0.6, -0.9, 0.55, 3.6], [1.0, -0.8, 0.5, 4.4]];
  cols.forEach(([x, z, r, h], i) => {
    parts.push(cyl(r, r * 1.04, h, 6, i % 2 ? '#2b2420' : '#352c27', x, h / 2, z));
    parts.push(cyl(r * 0.98, r, 0.12, 6, '#4a3b31', x, h + 0.06, z));
  });
  return parts;
}
function deadTreeGeo() {
  return [
    cyl(0.12, 0.24, 4.4, 6, '#1c1512', 0, 2.2, 0, 0, 0, 0.06),
    cyl(0.05, 0.1, 1.8, 5, '#1c1512', 0.55, 3.4, 0, 0, 0, -0.85),
    cyl(0.04, 0.08, 1.4, 5, '#1c1512', -0.45, 3.0, 0.2, 0.3, 0, 0.9),
    cyl(0.03, 0.06, 1.0, 5, '#241b17', 0.2, 4.4, -0.2, -0.4, 0, -0.3),
  ];
}
function ventGeo() {
  return [
    cyl(0.5, 1.6, 1.5, 9, '#2a221e', 0, 0.75, 0),
    cyl(0.62, 0.52, 0.18, 9, '#3a2c24', 0, 1.55, 0),
    rock('#211a17', 0.5, 0.3),
  ];
}
function rubbleGeo() {
  const parts = [];
  for (let i = 0; i < 5; i++) {
    const g = new THREE.DodecahedronGeometry(0.35 + (i % 3) * 0.12, 0);
    parts.push({ geo: g, color: i % 2 ? '#241d1a' : '#30261f', m: M((i % 2) * 0.4, 0.12, -2.4 + i * 1.2, i, i * 0.7, 0, 1.2, 0.7, 1) });
  }
  return parts;
}
function basaltArchGeo() {
  const w = H + 1.3;
  const parts = [];
  for (const s of [-1, 1]) {
    parts.push(cyl(0.7, 0.85, 7.4, 6, '#2b2420', s * w, 3.7, 0));
    parts.push(cyl(0.45, 0.5, 5.2, 6, '#352c27', s * (w + 0.9), 2.6, 0.3));
  }
  parts.push(box(w * 2 + 2.2, 1.3, 1.6, '#2e2622', 0, 7.6, 0));
  parts.push(box(w * 2 + 1.2, 0.5, 1.2, '#3a2f29', 0, 8.45, 0, 0, 0, 0.02));
  return parts;
}
function archSeamGeo() {
  const w = H + 1.3;
  return [box(w * 2 + 1.6, 0.08, 1.62, '#ffffff', 0, 6.96, 0), box(0.1, 6.8, 0.1, '#ffffff', -w + 0.72, 3.5, 0.72), box(0.1, 6.8, 0.1, '#ffffff', w - 0.72, 3.5, 0.72)];
}
function lavaFallCliffGeo() {
  return [
    box(9, 16, 5, '#231c19', 0, 8, 0),
    rock('#2b2420', 3.2, 0.5),
    { geo: new THREE.DodecahedronGeometry(3.2, 0), color: '#1d1714', m: M(-3.5, 14, 0.5, 0.4, 0.2, 0) },
    { geo: new THREE.DodecahedronGeometry(2.6, 0), color: '#2a221e', m: M(3.6, 13, -0.4, 0.1, 0.9, 0.3) },
  ];
}

export class VolcanoWorld extends Scenery {
  constructor(scene) {
    super(scene);
    const lava = this.glow('#ff5a1f', 2.2);
    const hot = this.glow('#ff7a2a', 2.6);
    this.spires = this.pool(spireGeo(), this.lit, 60);
    this.trees = this.pool(deadTreeGeo(), this.lit, 120);
    this.vents = this.pool(ventGeo(), this.lit, 30);
    this.ventGlow = this.pool(new THREE.CircleGeometry(0.48, 12).rotateX(-PI / 2).translate(0, 1.66, 0), hot, 30);
    this.rubble = this.pool(rubbleGeo(), this.lit, 140);
    this.channel = this.pool(new THREE.BoxGeometry(0.8, 0.06, SLOT + 0.05), lava, 140);
    this.pools_ = this.pool(new THREE.CircleGeometry(1, 18).rotateX(-PI / 2).translate(0, 0.04, 0), lava, 40);
    this.poolRims = this.pool(Array.from({ length: 8 }, (_, i) => ({ geo: new THREE.DodecahedronGeometry(0.3, 0), color: '#241c18', m: M(Math.cos((i / 8) * PI * 2) * 1.05, 0.08, Math.sin((i / 8) * PI * 2) * 1.05, i, i, 0, 1.2, 0.6, 1) })), this.lit, 40);
    this.arches = this.pool(basaltArchGeo(), this.lit, 4);
    this.archSeams = this.pool(archSeamGeo(), hot, 4);
    this.cliffs = this.pool(lavaFallCliffGeo(), this.lit, 6);
    this.falls = this.pool(new THREE.PlaneGeometry(2.2, 15).translate(0, 7.5, 2.55), lava, 6);
  }
  side(i, z, s, h1, h2, h3, time) {
    this.put(this.channel, s * (H + 0.45), -0.02, z);
    this.put(this.rubble, s * (H + 1.35), 0, z, h1 * 6, 0.9 + h2 * 0.5);
    if (h1 < 0.38) this.put(this.spires, s * (H + 6 + h2 * 16), 0, z + h3 * 3, h3 * 6, 0.7 + h2 * 0.9, 0.6 + h3 * 0.9);
    if (h2 > 0.55) this.put(this.trees, s * (H + 3 + h1 * 10), 0, z - h3 * 2, h1 * 6.3, 0.8 + h3 * 0.6);
    if (h3 > 0.8) {
      this.put(this.pools_, s * (H + 4 + h1 * 6), 0, z, 0, 1.2 + h2 * 1.4, 1, 1 + h1);
      this.put(this.poolRims, s * (H + 4 + h1 * 6), 0, z, 0, 1.2 + h2 * 1.4, 1, 1 + h1);
    }
    if (h1 > 0.9 && h3 < 0.5) {
      this.put(this.vents, s * (H + 3.2 + h2 * 4), 0, z, h3 * 6, 0.8 + h2 * 0.6);
      this.put(this.ventGlow, s * (H + 3.2 + h2 * 4), 0, z, h3 * 6, 0.8 + h2 * 0.6);
    }
    if (i % 23 === (s > 0 ? 7 : 18)) {
      this.put(this.cliffs, s * (H + 17), 0, z, s > 0 ? -PI / 2 : PI / 2);
      this.put(this.falls, s * (H + 17), 0, z, s > 0 ? -PI / 2 : PI / 2);
    }
  }
  slot(i, z) {
    if (i % 25 === 12) {
      this.put(this.arches, 0, 0, z);
      this.put(this.archSeams, 0, 0, z);
    }
  }
}

// ---------------------------------------------------------------- AUTUMN WORLD
function oakGeo(a, b) {
  return [
    cyl(0.18, 0.3, 2.8, 7, '#4a3222', 0, 1.4, 0),
    cyl(0.06, 0.1, 1.2, 5, '#4a3222', 0.4, 2.7, 0, 0, 0, -0.7),
    ball(1.55, a, 0, 3.7, 0, 1, 0.85, 1, 1),
    ball(1.15, b, 1.0, 3.3, 0.35, 1, 0.85, 1, 1),
    ball(1.2, b, -0.9, 3.4, -0.3, 1, 0.85, 1, 1),
    ball(1.0, a, 0.15, 4.6, 0.1, 1, 0.8, 1, 1),
  ];
}
function fenceGeo() {
  const parts = [];
  for (const z of [-2, 0, 2]) parts.push(box(0.13, 1.15, 0.13, '#7a5a3c', 0, 0.57, z));
  parts.push(box(0.07, 0.11, SLOT, '#8d6b4a', 0, 0.48, 0));
  parts.push(box(0.07, 0.11, SLOT, '#8d6b4a', 0, 0.9, 0));
  return parts;
}
function hayGeo() {
  return [cyl(0.78, 0.78, 1.25, 14, '#d4a040', 0, 0.78, 0, 0, 0, PI / 2), cyl(0.6, 0.6, 1.27, 14, '#c08a30', 0, 0.78, 0, 0, 0, PI / 2)];
}
function pumpkinGeo() {
  const parts = [];
  [[0, 0, 0.38], [0.75, 0.3, 0.3], [-0.5, 0.55, 0.26]].forEach(([x, z, r]) => {
    parts.push({ geo: new THREE.SphereGeometry(r, 12, 8), color: '#e8731c', m: M(x, r * 0.72, z, 0, 0, 0, 1, 0.72, 1) });
    parts.push(cyl(0.035, 0.05, 0.18, 5, '#3e5a1e', x, r * 1.45, z, 0.2));
  });
  return parts;
}
function barnGeo() {
  const parts = [];
  parts.push(box(7, 5, 9, '#9e2a20', 0, 2.5, 0));
  // gambrel roof: lower steep slopes, upper shallow slopes
  for (const s of [-1, 1]) {
    parts.push(box(2.3, 0.25, 9.4, '#3a2a24', s * 2.95, 5.75, 0, 0, 0, s * -1.05));
    parts.push(box(2.6, 0.25, 9.4, '#3a2a24', s * 1.15, 7.0, 0, 0, 0, s * -0.38));
  }
  parts.push(box(6.9, 2.2, 0.1, '#9e2a20', 0, 6.0, 4.5));
  parts.push(box(6.9, 2.2, 0.1, '#9e2a20', 0, 6.0, -4.5));
  // the doors with white trim, facing +x (the road, once rotated)
  parts.push(box(0.12, 3.4, 3.4, '#7a1e16', 3.52, 1.7, 0));
  parts.push(box(0.14, 0.2, 3.6, '#f0ece0', 3.55, 3.45, 0));
  parts.push(box(0.14, 3.6, 0.2, '#f0ece0', 3.55, 1.75, 1.7));
  parts.push(box(0.14, 3.6, 0.2, '#f0ece0', 3.55, 1.75, -1.7));
  parts.push(box(0.14, 0.18, 4.6, '#f0ece0', 3.56, 1.7, 0, 0.75));
  parts.push(box(0.14, 0.18, 4.6, '#f0ece0', 3.56, 1.7, 0, -0.75));
  // the silo
  parts.push(cyl(1.6, 1.6, 10, 14, '#b8b4ac', -1.5, 5, -6.5));
  parts.push({ geo: new THREE.SphereGeometry(1.65, 14, 6, 0, PI * 2, 0, PI / 2), color: '#8a9098', m: M(-1.5, 10, -6.5) });
  for (let y = 1.5; y < 10; y += 2) parts.push(cyl(1.63, 1.63, 0.1, 14, '#8e8a84', -1.5, y, -6.5));
  return parts;
}
function barnLightGeo() {
  return [box(0.05, 0.9, 0.9, '#ffffff', 3.56, 5.9, 0), box(0.05, 0.6, 0.6, '#ffffff', 3.56, 3.9, 2.8), box(0.05, 0.6, 0.6, '#ffffff', 3.56, 3.9, -2.8)];
}
function gateGeo() {
  const w = H + 0.8;
  return [
    box(0.42, 6.6, 0.42, '#5e4430', -w, 3.3, 0),
    box(0.42, 6.6, 0.42, '#5e4430', w, 3.3, 0),
    box(w * 2 + 1.4, 0.5, 0.5, '#6e5038', 0, 6.4, 0),
    box(w * 2 + 0.6, 0.3, 0.3, '#5e4430', 0, 5.8, 0),
    box(1.6, 0.25, 0.25, '#5e4430', -w + 0.7, 5.6, 0, 0, 0, 0.75),
    box(1.6, 0.25, 0.25, '#5e4430', w - 0.7, 5.6, 0, 0, 0, -0.75),
  ];
}
function lanternGeo() {
  const parts = [];
  for (let x = -3; x <= 3; x += 1.5) parts.push(box(0.26, 0.36, 0.26, '#ffffff', x, 5.35, 0));
  return parts;
}

export class AutumnWorld extends Scenery {
  constructor(scene) {
    super(scene);
    this.red = this.pool(oakGeo('#b8321e', '#d4472a'), this.lit, 110);
    this.orange = this.pool(oakGeo('#d9701e', '#ee8a2a'), this.lit, 110);
    this.gold = this.pool(oakGeo('#d9a521', '#f0c43a'), this.lit, 110);
    this.green = this.pool(oakGeo('#5a6e2a', '#6e8232'), this.lit, 40);
    this.fence = this.pool(fenceGeo(), this.lit, 140);
    this.hay = this.pool(hayGeo(), this.lit, 40);
    this.pumpkins = this.pool(pumpkinGeo(), this.lit, 30);
    this.barns = this.pool(barnGeo(), this.lit, 6);
    this.barnLights = this.pool(barnLightGeo(), this.glow('#ffb35a', 1.6), 6);
    this.gates = this.pool(gateGeo(), this.lit, 4);
    this.lanterns = this.pool(lanternGeo(), this.glow('#ffb35a', 2.2), 4);
  }
  side(i, z, s, h1, h2, h3) {
    this.put(this.fence, s * (H + 0.95), 0, z);
    const trees = [this.red, this.orange, this.gold, this.red, this.orange, this.gold, this.green];
    if (h1 < 0.72) this.put(trees[Math.floor(h2 * 7)], s * (H + 3.2 + h2 * 8), 0, z - h3 * 3, h1 * 6.3, 0.8 + h3 * 0.6);
    if (h2 > 0.4) this.put(trees[Math.floor(h3 * 7)], s * (H + 12 + h1 * 12), 0, z + 2, h3 * 6.3, 0.9 + h1 * 0.7);
    if (h3 > 0.88 && h1 > 0.72) this.put(this.hay, s * (H + 3 + h2 * 5), 0, z, h1 * 3, 1);
    if (h3 < 0.06) this.put(this.pumpkins, s * (H + 1.8), 0, z, h2 * 6, 1);
    if (i % 19 === (s > 0 ? 6 : 15)) {
      this.put(this.barns, s * (H + 11), 0, z, s > 0 ? PI : 0);
      this.put(this.barnLights, s * (H + 11), 0, z, s > 0 ? PI : 0);
      this.put(this.hay, s * (H + 7), 0, z + 6, 0.4);
      this.put(this.hay, s * (H + 7.4), 0, z + 7.4, 1.2);
    }
  }
  slot(i, z) {
    if (i % 25 === 12) {
      this.put(this.gates, 0, 0, z);
      this.put(this.lanterns, 0, 0, z);
    }
  }
}

// ---------------------------------------------------------------- CITY WORLD
const BUILDINGS = [
  { w: 8, h: 14, d: 8, color: '#5a5e6a', trim: '#7a7e8a' },
  { w: 10, h: 26, d: 9, color: '#6a6058', trim: '#8a8076' },
  { w: 9, h: 40, d: 9, color: '#3e4656', trim: '#5e6878' },
];
function buildingGeo(b) {
  const parts = [box(b.w, b.h, b.d, b.color, 0, b.h / 2, 0)];
  parts.push(box(b.w + 0.3, 0.5, b.d + 0.3, b.trim, 0, b.h + 0.25, 0));
  parts.push(box(b.w * 0.4, 1.6, b.d * 0.4, '#3a3c42', 0, b.h + 1.3, 0));
  parts.push(box(b.w + 0.15, 0.3, b.d + 0.15, b.trim, 0, 3.6, 0));
  return parts;
}
function windowsGeo(b, seed) {
  const parts = [];
  let n = seed;
  const rnd = () => hash((n += 1.37));
  const tints = ['#ffd28a', '#ffe8b8', '#bfe0ff', '#ffc070'];
  for (const [nx, nz, w, d] of [[1, 0, b.w, b.d], [-1, 0, b.w, b.d], [0, 1, b.d, b.w], [0, -1, b.d, b.w]]) {
    const face = nx ? w / 2 : d / 2;
    const across = nx ? d : w;
    for (let y = 5; y < b.h - 1; y += 3) {
      for (let a = -across / 2 + 1.2; a <= across / 2 - 1.2; a += 2) {
        if (rnd() < 0.42) continue;
        const g = new THREE.PlaneGeometry(1.1, 1.6);
        const x = nx ? nx * (face + 0.03) : a;
        const z = nz ? nz * (face + 0.03) : a;
        parts.push({ geo: g, color: tints[Math.floor(rnd() * tints.length)], m: M(x, y, z, 0, nx ? (nx > 0 ? PI / 2 : -PI / 2) : nz > 0 ? 0 : PI) });
      }
    }
    // the shop front along the ground floor
    const shop = ['#ff4f6a', '#3ad6ff', '#ffd23a', '#7dff6a'][Math.floor(rnd() * 4)];
    parts.push({ geo: new THREE.PlaneGeometry(across - 1.2, 2.2), color: shop, m: M(nx ? nx * (face + 0.04) : 0, 1.6, nz ? nz * (face + 0.04) : 0, 0, nx ? (nx > 0 ? PI / 2 : -PI / 2) : nz > 0 ? 0 : PI) });
  }
  return parts;
}
function sidewalkGeo() {
  return [box(3.2, 0.2, SLOT, '#85858a', 0, 0.1, 0), box(0.25, 0.22, SLOT, '#9a9aa0', -1.5, 0.11, 0)];
}
function lampGeo() {
  return [cyl(0.08, 0.11, 6.2, 6, '#2a2c30', 0, 3.1, 0), box(1.7, 0.09, 0.09, '#2a2c30', -0.8, 6.15, 0), box(0.7, 0.16, 0.32, '#2a2c30', -1.55, 6.05, 0)];
}
function plantedTreeGeo() {
  return [box(1.2, 0.6, 1.2, '#6a6a6e', 0, 0.3, 0), cyl(0.09, 0.13, 2.2, 6, '#4a3626', 0, 1.6, 0), ball(1.05, '#3f6e34', 0, 3.1, 0, 1, 1, 1, 1), ball(0.75, '#4e8040', 0.5, 3.5, 0.2, 1, 1, 1, 1)];
}
function gantryGeo() {
  const w = H + 0.9;
  const parts = [cyl(0.16, 0.2, 6.8, 8, '#2e3034', -w, 3.4, 0), cyl(0.16, 0.2, 6.8, 8, '#2e3034', w, 3.4, 0), box(w * 2 + 0.6, 0.32, 0.32, '#2e3034', 0, 6.6, 0)];
  for (const x of [-2.45, 0, 2.45]) parts.push(box(0.42, 1.3, 0.36, '#16171a', x, 5.85, 0));
  return parts;
}
function signalsGeo() {
  const parts = [];
  for (const x of [-2.45, 0, 2.45]) {
    parts.push({ geo: new THREE.CircleGeometry(0.12, 10), color: '#ff2a1a', m: M(x, 6.25, 0.19) });
    parts.push({ geo: new THREE.CircleGeometry(0.12, 10), color: '#3a2a10', m: M(x, 5.85, 0.19) });
    parts.push({ geo: new THREE.CircleGeometry(0.12, 10), color: '#103a18', m: M(x, 5.45, 0.19) });
  }
  return parts;
}
function billboardGeo() {
  return [cyl(0.2, 0.25, 7, 8, '#2a2c30', -2.6, 3.5, 0), cyl(0.2, 0.25, 7, 8, '#2a2c30', 2.6, 3.5, 0), box(8.4, 4.4, 0.4, '#1a1b20', 0, 8.6, 0)];
}
function billboardFaceGeo() {
  const g = new THREE.PlaneGeometry(8, 4, 8, 1);
  const col = [];
  const pos = g.attributes.position.array;
  for (let i = 0; i < pos.length; i += 3) {
    const t = (pos[i] + 4) / 8;
    const c = new THREE.Color('#ff3ab0').lerp(new THREE.Color('#3ad6ff'), t);
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.translate(0, 8.6, 0.21);
  return g;
}

export class CityWorld extends Scenery {
  constructor(scene) {
    super(scene);
    const win = this.glow('#ffffff', 1.5, true);
    this.bldg = BUILDINGS.map((b) => this.pool(buildingGeo(b), this.lit, 64));
    this.wins = BUILDINGS.map((b, k) => this.pool(windowsGeo(b, k * 11.3), win, 64));
    this.walk = this.pool(sidewalkGeo(), this.lit, 140);
    this.lamps = this.pool(lampGeo(), this.lit, 40);
    this.lampHeads = this.pool(new THREE.BoxGeometry(0.6, 0.05, 0.26).translate(-1.55, 5.96, 0), this.glow('#ffe2a8', 2.4), 40);
    this.trees = this.pool(plantedTreeGeo(), this.lit, 40);
    this.gantry = this.pool(gantryGeo(), this.lit, 4);
    this.signals = this.pool(merged(signalsGeo()), this.glow('#ffffff', 2.4, true), 4);
    this.boards = this.pool(billboardGeo(), this.lit, 6);
    this.boardFaces = this.pool(billboardFaceGeo(), this.glow('#ffffff', 1.4, true), 6);
  }
  side(i, z, s, h1, h2, h3) {
    this.put(this.walk, s * (H + 1.6), 0, z, s > 0 ? 0 : PI);
    // the front row of buildings (every other slot), a taller row behind
    if (i % 2 === 0) {
      const v = h1 < 0.45 ? 0 : h1 < 0.85 ? 1 : 2;
      const b = BUILDINGS[v];
      const x = s * (H + 3.6 + b.w / 2 + h2 * 1.5);
      this.put(this.bldg[v], x, 0, z, 0, 1, 0.85 + h3 * 0.4, 1);
      this.put(this.wins[v], x, 0, z, 0, 1, 0.85 + h3 * 0.4, 1);
    }
    if (i % 3 === 1) {
      const v = h2 < 0.3 ? 1 : 2;
      const b = BUILDINGS[v];
      const x = s * (H + 18 + b.w / 2 + h3 * 8);
      this.put(this.bldg[v], x, 0, z + 2, 0, 1.1, 0.9 + h1 * 0.8, 1.1);
      this.put(this.wins[v], x, 0, z + 2, 0, 1.1, 0.9 + h1 * 0.8, 1.1);
    }
    if (i % 4 === (s > 0 ? 0 : 2)) {
      this.put(this.lamps, s * (H + 0.9), 0, z, s > 0 ? 0 : PI);
      this.put(this.lampHeads, s * (H + 0.9), 0, z, s > 0 ? 0 : PI);
    }
    if (i % 4 === (s > 0 ? 2 : 0) && h3 > 0.25) this.put(this.trees, s * (H + 2.4), 0, z, h1 * 6);
    if (i % 19 === (s > 0 ? 9 : 3) && i % 2 === 1) {
      this.put(this.boards, s * (H + 6), 0, z, s > 0 ? -0.5 : 0.5);
      this.put(this.boardFaces, s * (H + 6), 0, z, s > 0 ? -0.5 : 0.5);
    }
  }
  slot(i, z) {
    if (i % 25 === 12) {
      this.put(this.gantry, 0, 0, z);
      this.put(this.signals, 0, 0, z);
    }
  }
}

// ---------------------------------------------------------------- DESERT WORLD
function saguaroGeo() {
  const g = '#3f7a3a';
  const d = '#356a32';
  return [
    cyl(0.34, 0.4, 5.2, 10, g, 0, 2.6, 0),
    { geo: new THREE.SphereGeometry(0.34, 10, 6, 0, PI * 2, 0, PI / 2), color: g, m: M(0, 5.2, 0) },
    cyl(0.2, 0.2, 1.1, 8, d, 0.75, 2.2, 0, 0, 0, PI / 2),
    cyl(0.22, 0.22, 1.8, 8, g, 1.3, 3.0, 0),
    { geo: new THREE.SphereGeometry(0.22, 8, 5, 0, PI * 2, 0, PI / 2), color: g, m: M(1.3, 3.9, 0) },
    cyl(0.18, 0.18, 0.9, 8, d, -0.62, 3.0, 0, 0, 0, PI / 2),
    cyl(0.2, 0.2, 1.4, 8, g, -1.05, 3.6, 0),
    { geo: new THREE.SphereGeometry(0.2, 8, 5, 0, PI * 2, 0, PI / 2), color: g, m: M(-1.05, 4.3, 0) },
  ];
}
function mesaGeo() {
  return [
    cyl(6, 8.5, 6, 7, '#b4602e', 0, 3, 0),
    cyl(6.05, 6.05, 1.2, 7, '#c87a40', 0, 6.6, 0),
    cyl(5.4, 6.0, 1.4, 7, '#a85628', 0, 7.9, 0),
    cyl(8.6, 9.6, 0.8, 7, '#c88a52', 0, 0.4, 0),
  ];
}
function poleGeo() {
  return [cyl(0.1, 0.14, 7.6, 6, '#6b4c30', 0, 3.8, 0), box(1.8, 0.12, 0.12, '#6b4c30', 0, 7.0, 0), box(0.06, 0.12, 0.06, '#d8d8d0', 0.75, 7.1, 0), box(0.06, 0.12, 0.06, '#d8d8d0', -0.75, 7.1, 0)];
}
function driftGeo() {
  // a low, wide drift of sand banked against the road edge
  return [
    { geo: new THREE.CylinderGeometry(1.1, 1.1, SLOT + 0.1, 10, 1, false, -PI / 2, PI), color: '#c99a62', m: M(0.4, -0.02, 0, -PI / 2, 0, 0, 1.5, 1, 0.22) },
    { geo: new THREE.CylinderGeometry(0.7, 0.7, SLOT * 0.6, 8, 1, false, -PI / 2, PI), color: '#d4a872', m: M(1.6, -0.02, 0.8, -PI / 2, 0, 0, 1.4, 1, 0.3) },
  ];
}
function stationGeo() {
  const parts = [box(6, 3.4, 5, '#e8dcc8', -4, 1.7, 0), box(6.2, 0.5, 5.2, '#c0392b', -4, 3.65, 0), box(0.1, 1.5, 3.4, '#6a7a8a', -0.98, 1.4, 0)];
  parts.push(box(7, 0.45, 6.4, '#c0392b', 3, 4.6, 0));
  for (const [x, z] of [[0.2, -2.6], [0.2, 2.6], [5.8, -2.6], [5.8, 2.6]]) parts.push(cyl(0.14, 0.14, 4.4, 8, '#d8d8d0', x, 2.2, z));
  for (const z of [-1.2, 1.2]) {
    parts.push(box(0.9, 0.3, 1.4, '#9a9a9a', 3, 0.15, z));
    parts.push(box(0.55, 1.5, 0.45, '#e8e8e0', 3, 1.05, z));
    parts.push(box(0.56, 0.3, 0.46, '#c0392b', 3, 1.7, z));
  }
  parts.push(cyl(0.18, 0.2, 7, 8, '#7a7a7a', -8, 3.5, 3));
  parts.push(box(2.8, 1.6, 0.3, '#f2f0e8', -8, 7.5, 3));
  return parts;
}
function stationGlowGeo() {
  return [box(6.4, 0.05, 5.8, '#fff2c4', 3, 4.35, 0), box(2.6, 1.3, 0.05, '#ff6a3a', -8, 7.5, 3.17), box(0.05, 1.2, 3.0, '#ffe2a0', -0.92, 1.4, 0)];
}
function signGantryGeo() {
  const w = H + 0.9;
  return [cyl(0.16, 0.2, 7.2, 8, '#8a8c90', -w, 3.6, 0), cyl(0.16, 0.2, 7.2, 8, '#8a8c90', w, 3.6, 0), box(w * 2 + 0.6, 0.3, 0.3, '#8a8c90', 0, 6.6, 0), box(4.2, 1.9, 0.15, '#1e6b3a', 1.6, 6.3, 0.1), box(3.8, 0.08, 0.17, '#f2f2ea', 1.6, 6.95, 0.1), box(3.8, 0.08, 0.17, '#f2f2ea', 1.6, 5.65, 0.1), box(2.6, 0.22, 0.17, '#f2f2ea', 1.4, 6.45, 0.1), box(1.8, 0.22, 0.17, '#f2f2ea', 1.0, 6.0, 0.1)];
}

export class DesertWorld extends Scenery {
  constructor(scene) {
    super(scene);
    this.cacti = this.pool(saguaroGeo(), this.lit, 70);
    this.mesas = this.pool(mesaGeo(), this.lit, 24);
    this.rocks = this.pool([rock('#b97a46', 1), rock('#a8683a', 0.6, 0.3)], this.lit, 50);
    this.drift = this.pool(driftGeo(), this.lit, 140);
    this.poles = this.pool(poleGeo(), this.lit, 14);
    this.wires = this.pool(new THREE.BoxGeometry(0.03, 0.03, 1), new THREE.MeshBasicMaterial({ color: 0x2c2a26 }), 28);
    this.weeds = this.pool(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshStandardMaterial({ color: '#9a7446', roughness: 1, wireframe: true }), 24);
    this.stations = this.pool(stationGeo(), this.lit, 4);
    this.stationGlow = this.pool(stationGlowGeo(), this.glow('#ffffff', 1.5, true), 4);
    this.gantry = this.pool(signGantryGeo(), this.lit, 4);
  }
  side(i, z, s, h1, h2, h3, time) {
    this.put(this.drift, s * (H + 0.9), 0, z, s > 0 ? 0 : PI, 1, 0.6 + h3 * 0.8, 1);
    if (h1 < 0.28) this.put(this.cacti, s * (H + 3 + h2 * 12), 0, z + h3 * 2, h3 * 6.3, 0.8 + h2 * 0.5);
    if (h2 > 0.86) this.put(this.rocks, s * (H + 2.6 + h1 * 6), 0, z, h3 * 6, 0.7 + h1);
    if (i % 5 === (s > 0 ? 1 : 3)) this.put(this.mesas, s * (H + 28 + h1 * 26), 0, z, h2 * 6, 0.9 + h3 * 0.9, 0.8 + h2 * 1.1);
    if (h3 > 0.93) {
      // tumbleweeds bowling along beside the road (never across it)
      const roll = (time * 2.2 + h1 * 30) % 14;
      this.put(this.weeds, s * (H + 1.6 + roll), 0.5, z, 0, 1, 1, 1, time * 3 + h2 * 9, s * time * 4);
    }
    if (i % 23 === (s > 0 ? 8 : 19) && h1 > 0.3) {
      this.put(this.stations, s * (H + 9), 0, z, s > 0 ? PI : 0);
      this.put(this.stationGlow, s * (H + 9), 0, z, s > 0 ? PI : 0);
    }
  }
  slot(i, z) {
    if (i % 6 === 0) {
      const x = H + 3.4;
      this.put(this.poles, x, 0, z);
      // the wires run on to the next pole, 36 m ahead
      for (const dx of [-0.75, 0.75]) {
        this.m.compose(this.p.set(x + dx, 6.98, -(z + 18)), this.q.identity(), this.s.set(1, 1, 36));
        this.wires.add(this.m);
      }
    }
    if (i % 25 === 12) this.put(this.gantry, 0, 0, z);
  }
}

// ---------------------------------------------------------------- MOON BASE
function domeGeo() {
  return [
    { geo: new THREE.SphereGeometry(4, 20, 10, 0, PI * 2, 0, PI / 2), color: '#e4e6ec', m: M(0, 0.5, 0) },
    cyl(4.25, 4.35, 0.7, 20, '#9a9ca4', 0, 0.35, 0),
    cyl(1.0, 1.0, 4.5, 12, '#c8cad2', 5.6, 1.1, 0, 0, 0, PI / 2),
    box(1.8, 2.4, 2.4, '#b8bac2', 8.2, 1.2, 0),
    cyl(0.1, 0.1, 3, 6, '#8a8c92', -1.2, 5.6, 0.6),
  ];
}
function domeLightsGeo() {
  const parts = [];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * PI * 2;
    parts.push(box(0.5, 0.35, 0.05, '#ffffff', Math.cos(a) * 3.86, 1.9, Math.sin(a) * 3.86, 0, -a + PI / 2, 0));
  }
  parts.push(box(0.06, 1.2, 1.4, '#ffffff', 9.12, 1.1, 0));
  return parts;
}
function dishGeo() {
  return [
    cyl(0.12, 0.16, 5, 6, '#c8cad0', 0, 2.5, 0),
    box(0.6, 0.6, 0.6, '#9a9ca4', 0, 0.3, 0),
    { geo: new THREE.SphereGeometry(1.5, 14, 6, 0, PI * 2, 0, 0.95), color: '#e8eaee', m: M(0, 5.4, 0, -0.7, 0, 0) },
    cyl(0.03, 0.03, 1.3, 5, '#8a8c92', 0, 5.6, -0.5, -0.7, 0, 0),
  ];
}
function solarGeo() {
  const parts = [];
  for (const x of [-2.2, 0, 2.2]) {
    parts.push(cyl(0.06, 0.06, 1.4, 5, '#8a8c92', x, 0.7, 0));
    parts.push(box(2, 0.08, 1.6, '#1d2b5a', x, 1.45, 0, 0.5));
    parts.push(box(2.06, 0.04, 0.05, '#c8cad0', x, 1.45, 0.76, 0.5));
  }
  return parts;
}
function moonRailGeo() {
  const parts = [box(0.08, 0.08, SLOT, '#b8bcc4', 0, 1.0, 0), box(0.06, 0.06, SLOT, '#9a9ea6', 0, 0.55, 0)];
  for (const z of [-2, 0, 2]) parts.push(box(0.12, 1.05, 0.12, '#8a8e96', 0, 0.52, z));
  return parts;
}
function landerGeo() {
  const parts = [cyl(1.6, 1.6, 1.4, 8, '#c9a23a', 0, 2.4, 0), box(1.8, 1.4, 1.8, '#d8d8dc', 0, 3.8, 0), cyl(0.5, 0.9, 0.8, 10, '#5a5c62', 0, 1.4, 0)];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * PI * 2 + PI / 4;
    parts.push(cyl(0.07, 0.07, 2.8, 5, '#b8bcc4', Math.cos(a) * 2.0, 1.2, Math.sin(a) * 2.0, Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55));
    parts.push(cyl(0.35, 0.35, 0.08, 10, '#b8bcc4', Math.cos(a) * 2.7, 0.04, Math.sin(a) * 2.7));
  }
  return parts;
}

export class MoonWorld extends Scenery {
  constructor(scene) {
    super(scene);
    const cyan = this.glow('#7fd8ff', 2.4);
    this.domes = this.pool(domeGeo(), this.lit, 8);
    this.domeLights = this.pool(domeLightsGeo(), this.glow('#ffe8b8', 1.8), 8);
    this.dishes = this.pool(dishGeo(), this.shiny, 14);
    this.beacons = this.pool(new THREE.SphereGeometry(0.14, 8, 6).translate(0, 6.3, -0.9), this.glow('#ff3a2a', 2.6), 14);
    this.solar = this.pool(solarGeo(), this.shiny, 50);
    this.rocks = this.pool([rock('#7a7a7e', 1), rock('#8e8e92', 0.5, 0.3)], this.lit, 60);
    this.rail = this.pool(moonRailGeo(), this.shiny, 140);
    this.railLights = this.pool(new THREE.BoxGeometry(0.16, 0.1, 0.16).translate(0, 1.1, 0), cyan, 280);
    this.locks = this.pool([{ geo: new THREE.TorusGeometry(H + 1.6, 0.5, 8, 36, PI), color: '#c8ccd4', m: M(0, 0, 0) }, box(1.4, 1.2, 1.4, '#9a9ea6', -(H + 1.6), 0.6, 0), box(1.4, 1.2, 1.4, '#9a9ea6', H + 1.6, 0.6, 0)], this.shiny, 4);
    this.lockGlow = this.pool(new THREE.TorusGeometry(H + 1.6, 0.09, 6, 48, PI).translate(0, 0, 0.52), cyan, 4);
    this.landers = this.pool(landerGeo(), this.shiny, 3);
  }
  side(i, z, s, h1, h2, h3, time) {
    this.put(this.rail, s * (H + 0.6), 0, z);
    for (const dz of [-2, 0, 2]) {
      const on = Math.sin(time * 6 - (z + dz) * 0.35) > 0.2;
      if (on) this.put(this.railLights, s * (H + 0.6), 0, z + dz);
    }
    if (h1 < 0.3) this.put(this.rocks, s * (H + 3 + h2 * 14), 0, z, h3 * 6, 0.6 + h2 * 1.2);
    if (i % 2 === 0 && h2 > 0.5) this.put(this.solar, s * (H + 6 + h3 * 4), 0, z, s > 0 ? -0.2 : 0.2);
    if (h3 > 0.88) {
      this.put(this.dishes, s * (H + 5 + h1 * 6), 0, z, h2 * 6);
      if (Math.sin(time * 3 + h1 * 9) > 0) this.put(this.beacons, s * (H + 5 + h1 * 6), 0, z, h2 * 6);
    }
    if (i % 13 === (s > 0 ? 4 : 10)) {
      this.put(this.domes, s * (H + 14), 0, z, s > 0 ? PI : 0);
      this.put(this.domeLights, s * (H + 14), 0, z, s > 0 ? PI : 0);
    }
    if (i % 31 === (s > 0 ? 20 : 5)) this.put(this.landers, s * (H + 9), 0, z, h1 * 6);
  }
  slot(i, z) {
    if (i % 25 === 12) {
      this.put(this.locks, 0, 0, z);
      this.put(this.lockGlow, 0, 0, z);
    }
  }
}

// ---------------------------------------------------------------- OCEAN WORLD
function stackGeo() {
  return [cyl(1.4, 2.6, 9, 7, '#6b6058', 0, 4.0, 0), cyl(1.45, 1.45, 0.5, 7, '#4a6a32', 0, 8.6, 0), rock('#5a5048', 2.2, 0.1), cyl(2.7, 3.2, 1.0, 7, '#7a6e64', 0, -0.3, 0)];
}
function sailboatGeo() {
  const sail = new THREE.Shape();
  sail.moveTo(0, 0);
  sail.lineTo(0, 5.6);
  sail.lineTo(2.4, 0.2);
  sail.lineTo(0, 0);
  const jib = new THREE.Shape();
  jib.moveTo(0, 0);
  jib.lineTo(0, 4.8);
  jib.lineTo(-1.5, 0.2);
  jib.lineTo(0, 0);
  return [
    box(1.5, 0.7, 4.4, '#f4f4f0', 0, 0.35, 0),
    box(1.0, 0.5, 1.2, '#f4f4f0', 0, 0.35, -2.5, 0, PI / 4, 0),
    box(1.52, 0.16, 4.42, '#1f6fb2', 0, 0.1, 0),
    box(1.0, 0.5, 1.6, '#e8e4da', 0, 0.9, 0.6),
    cyl(0.05, 0.06, 6.4, 6, '#d8d8d0', 0, 3.6, -0.6),
    { geo: new THREE.ShapeGeometry(sail), color: '#fbfbf6', m: M(0, 0.9, -0.5, 0, -PI / 2, 0) },
    { geo: new THREE.ShapeGeometry(sail), color: '#fbfbf6', m: M(0, 0.9, -0.5, 0, PI / 2, 0, -1, 1, 1) },
    { geo: new THREE.ShapeGeometry(jib), color: '#ff7a5a', m: M(0, 0.9, -0.7, 0, -PI / 2, 0) },
    { geo: new THREE.ShapeGeometry(jib), color: '#ff7a5a', m: M(0, 0.9, -0.7, 0, PI / 2, 0, -1, 1, 1) },
  ];
}
function palmGeo(x, z, lean) {
  const parts = [];
  let px = x;
  let py = 0;
  for (let k = 0; k < 4; k++) {
    const nx = px + lean * 0.35;
    parts.push(cyl(0.16, 0.2, 1.6, 6, k % 2 ? '#8a6a42' : '#7a5c38', (px + nx) / 2, py + 0.8, z, 0, 0, -lean * 0.2));
    px = nx;
    py += 1.55;
  }
  for (let f = 0; f < 7; f++) {
    const a = (f / 7) * PI * 2;
    parts.push({ geo: new THREE.ConeGeometry(0.45, 2.6, 4), color: f % 2 ? '#3e8a3a' : '#2f7a32', m: M(px + Math.cos(a) * 1.0, py - 0.2, z + Math.sin(a) * 1.0, Math.sin(a) * 1.9, 0, -Math.cos(a) * 1.9, 1, 1, 0.25) });
  }
  return parts;
}
function islandGeo() {
  return [cyl(3.0, 3.8, 0.7, 14, '#e8d098', 0, 0.1, 0), cyl(2.2, 3.0, 0.4, 14, '#efdcae', 0, 0.55, 0), ...palmGeo(-0.6, 0.4, 1), ...palmGeo(0.9, -0.6, -0.8)];
}
function lighthouseGeo() {
  const parts = [cyl(4.5, 5.5, 2.4, 10, '#5a5048', 0, 0.6, 0)];
  for (let k = 0; k < 6; k++) {
    const r0 = 1.8 - k * 0.12;
    parts.push(cyl(r0 - 0.12, r0, 2.4, 14, k % 2 ? '#f2f0ea' : '#d03a2e', 0, 1.8 + k * 2.4 + 1.2, 0));
  }
  parts.push(cyl(1.5, 1.5, 0.3, 14, '#2a2c30', 0, 16.4, 0));
  parts.push(cyl(0.9, 0.9, 1.8, 10, '#2a2c30', 0, 17.4, 0));
  parts.push({ geo: new THREE.ConeGeometry(1.1, 1.0, 10), color: '#d03a2e', m: M(0, 18.8, 0) });
  return parts;
}
function pierGeo() {
  const w = H + 2.2;
  const parts = [box(w * 2, 0.4, 2.6, '#7a5a3a', 0, 5.6, 0), box(w * 2, 0.8, 0.12, '#6a4c30', 0, 6.2, 1.25), box(w * 2, 0.8, 0.12, '#6a4c30', 0, 6.2, -1.25)];
  for (const x of [-w + 0.3, -H - 0.6, H + 0.6, w - 0.3]) for (const z of [-1.1, 1.1]) parts.push(box(0.36, 7.4, 0.36, '#5a4028', x, 2.0, z));
  return parts;
}

export class OceanWorld extends Scenery {
  constructor(scene) {
    super(scene);
    this.stacks = this.pool(stackGeo(), this.lit, 40);
    this.boats = this.pool(sailboatGeo(), this.lit, 24);
    this.islands = this.pool(islandGeo(), this.lit, 12);
    this.floatsR = this.pool(new THREE.SphereGeometry(0.22, 10, 6), new THREE.MeshStandardMaterial({ color: '#e8382e', roughness: 0.5 }), 280);
    this.floatsW = this.pool(new THREE.SphereGeometry(0.22, 10, 6), new THREE.MeshStandardMaterial({ color: '#f4f4f0', roughness: 0.5 }), 280);
    this.lighthouses = this.pool(lighthouseGeo(), this.lit, 3);
    this.lamps = this.pool(new THREE.SphereGeometry(0.75, 12, 8).translate(0, 17.4, 0), this.glow('#fff2c4', 3), 3);
    this.piers = this.pool(pierGeo(), this.lit, 4);
  }
  side(i, z, s, h1, h2, h3, time) {
    for (const dz of [-1.5, 1.5]) {
      const zz = z + dz;
      const bob = Math.sin(time * 2.2 + zz * 0.6) * 0.07;
      this.put(Math.floor((i * SLOT + dz) / 3) % 2 ? this.floatsR : this.floatsW, s * (H + 0.25), 0.05 + bob, zz);
    }
    if (h1 < 0.18) this.put(this.stacks, s * (H + 10 + h2 * 22), 0, z, h3 * 6, 0.7 + h2 * 0.8, 0.6 + h3 * 0.9);
    if (h2 > 0.84) {
      const bob = Math.sin(time * 1.6 + h1 * 20) * 0.22;
      this.put(this.boats, s * (H + 7 + h1 * 14), -0.2 + bob, z, h3 * 6, 1, 1, 1, Math.sin(time * 1.3 + h3 * 7) * 0.06, Math.sin(time * 1.1 + h2 * 5) * 0.08);
    }
    if (i % 9 === (s > 0 ? 3 : 7) && h3 > 0.35) this.put(this.islands, s * (H + 16 + h1 * 10), 0, z, h2 * 6);
    if (i % 37 === (s > 0 ? 10 : 28)) {
      this.put(this.lighthouses, s * (H + 18), 0, z);
      this.put(this.lamps, s * (H + 18), 0, z, 0, 1 + 0.15 * Math.sin(time * 4));
    }
  }
  slot(i, z) {
    if (i % 25 === 12) this.put(this.piers, 0, 0, z);
  }
}

/** One scenery object per real world, by id. */
export function buildRealWorld(id, scene) {
  switch (id) {
    case 'volcano':
      return new VolcanoWorld(scene);
    case 'autumn':
      return new AutumnWorld(scene);
    case 'city':
      return new CityWorld(scene);
    case 'desert':
      return new DesertWorld(scene);
    case 'moon':
      return new MoonWorld(scene);
    case 'ocean':
      return new OceanWorld(scene);
    default:
      return new SnowWorld(scene);
  }
}
