import * as THREE from 'three';

/**
 * Runner accessories (M11, owner: "more character customisation"), all built in code.
 * Each piece is modelled in a simple frame: +y up, +z the way the runner faces, metres,
 * origin at the bone it hangs from (head pieces: the Head bone; back pieces: spine_03).
 * runner.js lines that frame up with the bone in the rest pose, so it always sits right.
 */

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: opts.rough ?? 0.6, metalness: opts.metal ?? 0.1, transparent: Boolean(opts.opacity), opacity: opts.opacity ?? 1 });
}
function glow(color, k = 2.2) {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false });
}
function add(g, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.scale.set(sx, sy, sz);
  g.add(m);
  return m;
}

// head pieces: the head is about 0.2 m wide; the Head bone sits at the base of the skull
const HEAD_TOP = 0.11;

const BUILDERS = {
  cap(c, a) {
    const g = new THREE.Group();
    const m = mat(c);
    add(g, new THREE.SphereGeometry(0.098, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), m, 0, HEAD_TOP + 0.01, -0.005, 0, 0, 0, 1, 0.78, 1.08);
    add(g, new THREE.CylinderGeometry(0.095, 0.095, 0.01, 20, 1, false, -Math.PI / 2, Math.PI), m, 0, HEAD_TOP + 0.012, 0.062, 0.12, 0, 0, 1, 1, 1.05);
    add(g, new THREE.SphereGeometry(0.012, 8, 6), glow(a), 0, HEAD_TOP + 0.088, -0.005);
    return g;
  },
  beanie(c, a) {
    const g = new THREE.Group();
    add(g, new THREE.SphereGeometry(0.102, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(c, { rough: 0.95 }), 0, HEAD_TOP, -0.005, 0, 0, 0, 1, 1.05, 1.08);
    add(g, new THREE.TorusGeometry(0.1, 0.016, 8, 24), mat(a, { rough: 0.95 }), 0, HEAD_TOP, -0.005, Math.PI / 2, 0, 0, 1, 1.08, 1);
    add(g, new THREE.SphereGeometry(0.026, 10, 8), mat(a, { rough: 1 }), 0, HEAD_TOP + 0.11, -0.01);
    return g;
  },
  helmet(c, a) {
    const g = new THREE.Group();
    // an open-face race helmet: the shell stops at the brow, a tinted visor flips down over the eyes
    add(g, new THREE.SphereGeometry(0.116, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), mat(c, { rough: 0.25, metal: 0.4 }), 0, HEAD_TOP - 0.008, -0.012, 0, 0, 0, 1, 1.02, 1.1);
    add(g, new THREE.CylinderGeometry(0.118, 0.12, 0.05, 20, 1, true, Math.PI * 0.62, Math.PI * 1.76), mat(c, { rough: 0.25, metal: 0.4 }), 0, HEAD_TOP - 0.03, -0.012);
    add(g, new THREE.CylinderGeometry(0.122, 0.122, 0.034, 20, 1, true, -Math.PI * 0.36, Math.PI * 0.72), new THREE.MeshStandardMaterial({ color: '#0c1016', roughness: 0.05, metalness: 0.8, transparent: true, opacity: 0.8, side: THREE.DoubleSide }), 0, HEAD_TOP - 0.022, 0.0);
    add(g, new THREE.BoxGeometry(0.018, 0.006, 0.24), glow(a), 0, HEAD_TOP + 0.108, -0.012);
    return g;
  },
  headphones(c, a) {
    const g = new THREE.Group();
    const m = mat(c, { rough: 0.35, metal: 0.5 });
    add(g, new THREE.TorusGeometry(0.12, 0.012, 8, 24, Math.PI), m, 0, HEAD_TOP - 0.06, 0);
    for (const s of [-1, 1]) {
      add(g, new THREE.CylinderGeometry(0.045, 0.045, 0.035, 18), m, s * 0.118, HEAD_TOP - 0.07, 0, 0, 0, Math.PI / 2);
      add(g, new THREE.TorusGeometry(0.03, 0.006, 6, 18), glow(a), s * 0.137, HEAD_TOP - 0.07, 0, 0, Math.PI / 2, 0);
    }
    return g;
  },
  shades(c, a) {
    const g = new THREE.Group();
    const lens = new THREE.MeshStandardMaterial({ color: '#05070a', roughness: 0.05, metalness: 0.9 });
    for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.06, 0.032, 0.008), lens, s * 0.038, 0.06, 0.103);
    add(g, new THREE.BoxGeometry(0.16, 0.008, 0.01), mat(c, { metal: 0.6, rough: 0.3 }), 0, 0.075, 0.104);
    for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.006, 0.006, 0.11), mat(c), s * 0.08, 0.07, 0.05);
    add(g, new THREE.BoxGeometry(0.13, 0.003, 0.004), glow(a, 1.6), 0, 0.045, 0.108);
    return g;
  },
  visor(c, a) {
    const g = new THREE.Group();
    add(g, new THREE.CylinderGeometry(0.118, 0.118, 0.034, 24, 1, true, -Math.PI * 0.4, Math.PI * 0.8), new THREE.MeshBasicMaterial({ color: new THREE.Color(a).multiplyScalar(1.4), transparent: true, opacity: 0.75, side: THREE.DoubleSide, toneMapped: false }), 0, 0.065, 0);
    for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.02, 0.04, 0.04), mat(c, { metal: 0.6, rough: 0.3 }), s * 0.11, 0.065, 0.0);
    return g;
  },
  mask(c, a) {
    const g = new THREE.Group();
    // over the nose and mouth
    add(g, new THREE.CylinderGeometry(0.094, 0.086, 0.07, 20, 1, true, -Math.PI * 0.42, Math.PI * 0.84), new THREE.MeshStandardMaterial({ color: new THREE.Color(c), roughness: 0.7, side: THREE.DoubleSide }), 0, 0.035, 0.016);
    for (const s of [-1, 1]) add(g, new THREE.CylinderGeometry(0.011, 0.011, 0.012, 10), glow(a), s * 0.033, 0.03, 0.104, Math.PI / 2, 0, 0);
    return g;
  },
  backpack(c, a) {
    const g = new THREE.Group();
    const m = mat(c, { rough: 0.85 });
    add(g, new THREE.BoxGeometry(0.28, 0.34, 0.13), m, 0, -0.06, -0.17);
    add(g, new THREE.BoxGeometry(0.22, 0.14, 0.05), m, 0, -0.14, -0.25);
    add(g, new THREE.BoxGeometry(0.24, 0.012, 0.012), glow(a), 0, -0.02, -0.237);
    for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.03, 0.3, 0.012), mat('#111318'), s * 0.09, -0.04, -0.085, 0.15, 0, 0);
    return g;
  },
  jetpack(c, a) {
    const g = new THREE.Group();
    const m = mat(c, { rough: 0.3, metal: 0.7 });
    add(g, new THREE.BoxGeometry(0.2, 0.22, 0.08), m, 0, -0.05, -0.15);
    for (const s of [-1, 1]) {
      add(g, new THREE.CylinderGeometry(0.055, 0.06, 0.34, 16), m, s * 0.085, -0.07, -0.21);
      add(g, new THREE.CylinderGeometry(0.035, 0.05, 0.05, 14), mat('#1a1c22', { metal: 0.8 }), s * 0.085, -0.26, -0.21);
      add(g, new THREE.ConeGeometry(0.045, 0.16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(a).multiplyScalar(2), transparent: true, opacity: 0.7, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending }), s * 0.085, -0.36, -0.21, Math.PI, 0, 0);
    }
    return g;
  },
  cape(c, a) {
    const g = new THREE.Group();
    const geo = new THREE.PlaneGeometry(0.46, 0.92, 6, 10);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const t = (0.46 - y) / 0.92; // 0 at the shoulders, 1 at the hem
      pos.setZ(i, -0.05 - t * 0.12 - Math.cos((x / 0.23) * 1.4) * 0.04 * (0.4 + t));
      pos.setX(i, x * (0.75 + t * 0.45));
    }
    geo.computeVertexNormals();
    geo.translate(0, -0.42, -0.1);
    const cape = add(g, geo, new THREE.MeshStandardMaterial({ color: new THREE.Color(c), roughness: 0.8, side: THREE.DoubleSide }));
    cape.userData.cape = true;
    add(g, new THREE.BoxGeometry(0.4, 0.02, 0.02), glow(a, 1.6), 0, 0.02, -0.1);
    return g;
  },
};

// Hell Ground rewards (M12)
BUILDERS.crown = (c, a) => {
  const g = new THREE.Group();
  const gold = mat('#2a2420', { metal: 0.9, rough: 0.35 });
  add(g, new THREE.CylinderGeometry(0.1, 0.104, 0.05, 20, 1, true), gold, 0, HEAD_TOP + 0.03, -0.005);
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    add(g, new THREE.ConeGeometry(0.018, 0.07, 5), gold, Math.sin(ang) * 0.1, HEAD_TOP + 0.085, Math.cos(ang) * 0.1 - 0.005);
    add(g, new THREE.SphereGeometry(0.009, 6, 5), glow('#ff5a1f', 2.6), Math.sin(ang) * 0.103, HEAD_TOP + 0.03, Math.cos(ang) * 0.103 - 0.005);
  }
  return g;
};
BUILDERS.halo = (c, a) => {
  const g = new THREE.Group();
  add(g, new THREE.TorusGeometry(0.1, 0.012, 10, 36), glow('#fff2c4', 2.8), 0, HEAD_TOP + 0.16, -0.02, Math.PI / 2 - 0.15, 0, 0);
  return g;
};
BUILDERS.wings = (c, a) => {
  const g = new THREE.Group();
  const feather = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2c4').multiplyScalar(1.6), transparent: true, opacity: 0.8, side: THREE.DoubleSide, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending });
  for (const s of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(s * 0.08, 0.02, -0.16);
    wing.rotation.set(0, s * 0.5, s * -0.25);
    for (let i = 0; i < 5; i++) add(wing, new THREE.PlaneGeometry(0.1, 0.55 - i * 0.07), feather, s * (0.07 + i * 0.09), 0.1 - i * 0.05, -i * 0.02, 0, 0, s * (0.5 + i * 0.18));
    g.add(wing);
  }
  return g;
};

export const GEAR_SLOT_BONE = { head: 'Head', face: 'Head', back: 'spine_03' };

/** A piece of gear in its own frame (or null for 'none' / unknown ids). */
export function buildGear(id, color = '#1b1d24', accent = '#00f5ff') {
  const fn = BUILDERS[id];
  if (!fn) return null;
  const g = fn(color, accent);
  g.traverse((o) => {
    if (o.isMesh) {
      o.frustumCulled = false;
      o.castShadow = false;
    }
  });
  return g;
}
