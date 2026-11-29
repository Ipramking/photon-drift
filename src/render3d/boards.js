import * as THREE from 'three';

/**
 * Real boards (owner 2026-11-29: "I want real board design"), all built in code:
 * a shaped deck (outline, kicktails, concave) with grip tape on top, the wood plies on the edge
 * and a printed graphic underneath, then trucks + urethane wheels, or hover pods, per model.
 * Board space: length along -Z (nose forward), width along X, deck top near y = 0.13.
 */

const SPECS = {
  // street skateboard
  core: {
    length: 0.86, width: 0.23, kick: 0.07, concave: 0.012, thick: 0.016, shape: 'popsicle',
    grip: '#15161a', plies: ['#e8c99a', '#1b1b1f', '#e8c99a', '#00b7c7', '#e8c99a', '#1b1b1f', '#e8c99a'],
    art: { base: ['#05121f', '#002c3d'], ink: '#00f5ff', ink2: '#ff2bd6', word: 'PHOTON' },
    under: 'trucks', wheel: { r: 0.03, w: 0.032, color: '#f2f2ee', core: '#00f5ff' }, truckColor: '#b9bec8', glow: '#00c8d8',
  },
  // bamboo pintail longboard
  blade: {
    length: 1.04, width: 0.24, kick: 0.012, concave: 0.008, thick: 0.014, shape: 'pintail',
    grip: '#1a1a1c', plies: ['#d9b77a', '#c9a465', '#d9b77a', '#c9a465', '#d9b77a'],
    art: { base: ['#d9b77a', '#b98e4f'], ink: '#2a6b8a', ink2: '#9ff7ff', word: 'NOVA', wood: true },
    under: 'trucks', wheel: { r: 0.036, w: 0.04, color: '#7fd8ff', core: '#d6f7ff' }, truckColor: '#2a2d36', glow: '#2f8fd8',
  },
  // mag-lev hoverboard
  prism: {
    length: 0.92, width: 0.27, kick: 0.035, concave: 0.006, thick: 0.03, shape: 'hover',
    grip: '#101014', plies: ['#20222a', '#ff2bd6', '#20222a'],
    art: { base: ['#14081c', '#2a0d33'], ink: '#ff2bd6', ink2: '#ffd6f7', word: 'PRISM', carbon: true },
    under: 'hover', glow: '#ff2bd6',
  },
  // electric skateboard
  wheel: {
    length: 0.96, width: 0.25, kick: 0.04, concave: 0.01, thick: 0.02, shape: 'popsicle',
    grip: '#121314', plies: ['#2b2f2a', '#39ff14', '#2b2f2a'],
    art: { base: ['#07140a', '#0c2412'], ink: '#39ff14', ink2: '#ffe066', word: 'VOLT', carbon: true },
    under: 'electric', wheel: { r: 0.042, w: 0.045, color: '#1d1f22', core: '#39ff14' }, truckColor: '#3a3f46', glow: '#2fd810',
  },
};

/** Half-width multiplier along the board, u in [-1, 1] (+1 = nose). */
function outline(shape, u) {
  const a = Math.abs(u);
  if (shape === 'pintail') {
    // long teardrop: widest a little ahead of the middle, pointed tail
    const t = u > 0 ? Math.sqrt(Math.max(0, 1 - Math.pow((a - 0.1) / 0.9, 2.4))) : Math.max(0, 1 - Math.pow(a, 1.8));
    return Math.max(0.06, Math.min(1, t * 1.03));
  }
  const start = shape === 'hover' ? 0.62 : 0.72;
  if (a <= start) return 1;
  const k = (a - start) / (1 - start);
  return Math.max(0.05, Math.sqrt(Math.max(0, 1 - k * k)));
}

function deckGeometry(spec) {
  const NU = 48;
  const NV = 10;
  const L = spec.length / 2;
  const W = spec.width / 2;
  const kickStart = spec.shape === 'pintail' ? 0.85 : 0.68;
  const kickY = (u) => {
    const a = Math.abs(u);
    if (a <= kickStart) return 0;
    const k = (a - kickStart) / (1 - kickStart);
    return spec.kick * Math.pow(k, 1.6);
  };
  const pos = [];
  const uv = [];
  const idx = { top: [], bottom: [], side: [] };
  const grid = (sign, yOff) => {
    const base = pos.length / 3;
    for (let i = 0; i <= NU; i++) {
      const u = -1 + (2 * i) / NU;
      const hw = W * outline(spec.shape, u);
      for (let j = 0; j <= NV; j++) {
        const v = -1 + (2 * j) / NV;
        const x = v * hw;
        const y = kickY(u) + spec.concave * v * v + yOff;
        pos.push(x, y, -u * L);
        uv.push((u + 1) / 2, (v + 1) / 2);
      }
    }
    const list = sign > 0 ? idx.top : idx.bottom;
    for (let i = 0; i < NU; i++) {
      for (let j = 0; j < NV; j++) {
        const a = base + i * (NV + 1) + j;
        const b = a + NV + 1;
        if (sign > 0) list.push(a, a + 1, b, b, a + 1, b + 1);
        else list.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    return base;
  };
  const top = grid(1, 0);
  const bot = grid(-1, -spec.thick);
  // the edge band: the perimeter of the top grid joined to the bottom grid
  const ring = [];
  for (let i = 0; i <= NU; i++) ring.push(i * (NV + 1) + NV);
  for (let i = NU; i >= 0; i--) ring.push(i * (NV + 1));
  const sideBase = pos.length / 3;
  for (let r = 0; r < ring.length; r++) {
    const t = top + ring[r];
    const b = bot + ring[r];
    pos.push(pos[t * 3], pos[t * 3 + 1], pos[t * 3 + 2], pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]);
    uv.push(r / (ring.length - 1), 1, r / (ring.length - 1), 0);
  }
  for (let r = 0; r < ring.length - 1; r++) {
    const a = sideBase + r * 2;
    idx.side.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const all = [...idx.top, ...idx.bottom, ...idx.side];
  geo.setIndex(all);
  geo.addGroup(0, idx.top.length, 0);
  geo.addGroup(idx.top.length, idx.bottom.length, 1);
  geo.addGroup(idx.top.length + idx.bottom.length, idx.side.length, 2);
  geo.computeVertexNormals();
  return { geo, kickY, L, W };
}

const texCache = new Map();
function canvasTex(key, w, h, draw) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

function gripTexture(id, spec) {
  return canvasTex(`grip-${id}`, 512, 128, (g, w, h) => {
    g.fillStyle = spec.grip;
    g.fillRect(0, 0, w, h);
    // grit
    for (let i = 0; i < 9000; i++) {
      const s = 0.6 + Math.random() * 1.2;
      g.fillStyle = `rgba(255,255,255,${Math.random() * 0.07})`;
      g.fillRect(Math.random() * w, Math.random() * h, s, s);
    }
    // a cut-out stripe and the brand line, like real grip art
    g.fillStyle = 'rgba(255,255,255,0.06)';
    g.fillRect(w * 0.47, 0, w * 0.06, h);
    g.save();
    g.translate(w * 0.5, h * 0.5);
    g.rotate(Math.PI / 2);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.font = '900 22px sans-serif';
    g.textAlign = 'center';
    g.fillText(spec.art.word, 0, 8);
    g.restore();
  });
}

function artTexture(id, spec) {
  const a = spec.art;
  return canvasTex(`art-${id}`, 512, 128, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, a.base[0]);
    grad.addColorStop(1, a.base[1]);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    if (a.wood) {
      // bamboo strips
      for (let y = 0; y < h; y += 9) {
        g.fillStyle = `rgba(90,55,20,${0.08 + Math.random() * 0.1})`;
        g.fillRect(0, y, w, 1.5);
      }
      for (let x = 30; x < w; x += 60 + Math.random() * 40) {
        g.fillStyle = 'rgba(90,55,20,0.25)';
        g.fillRect(x, 0, 2, h);
      }
    }
    if (a.carbon) {
      // carbon weave
      for (let y = 0; y < h; y += 6) for (let x = (y / 6) % 2 ? 0 : 6; x < w; x += 12) {
        g.fillStyle = 'rgba(255,255,255,0.05)';
        g.fillRect(x, y, 6, 6);
      }
    }
    // the graphic: a bolt / wave / prism across the board, then the name
    g.lineWidth = 7;
    g.strokeStyle = a.ink;
    g.shadowColor = a.ink;
    g.shadowBlur = 14;
    g.beginPath();
    g.moveTo(w * 0.08, h * 0.78);
    g.lineTo(w * 0.34, h * 0.3);
    g.lineTo(w * 0.46, h * 0.62);
    g.lineTo(w * 0.66, h * 0.18);
    g.lineTo(w * 0.78, h * 0.5);
    g.lineTo(w * 0.94, h * 0.26);
    g.stroke();
    g.lineWidth = 3;
    g.strokeStyle = a.ink2;
    g.stroke();
    g.shadowBlur = 0;
    g.fillStyle = a.ink2;
    g.font = '900 34px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(a.word, w * 0.5, h * 0.5);
  });
}

/** A soft round glow (no hard-edged rectangle under the board). */
function softGlow() {
  return canvasTex('soft-glow', 64, 64, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    r.addColorStop(0, 'rgba(255,255,255,0.9)');
    r.addColorStop(0.45, 'rgba(255,255,255,0.35)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, w, h);
  });
}

function plyTexture(id, spec) {
  return canvasTex(`ply-${id}`, 8, 64, (g, w, h) => {
    const n = spec.plies.length;
    for (let i = 0; i < n; i++) {
      g.fillStyle = spec.plies[i];
      g.fillRect(0, (i * h) / n, w, h / n + 1);
    }
  });
}

function addTrucks(group, spec, deck, mats) {
  const wheelSpec = spec.wheel;
  const zs = [deck.L * 0.62, -deck.L * 0.62];
  const yDeck = -spec.thick;
  const wheelY = yDeck - 0.05 - wheelSpec.r * 0.3;
  for (const z of zs) {
    const truck = new THREE.Group();
    truck.position.set(0, 0, z);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.008, 0.08), mats.truck);
    plate.position.y = yDeck - 0.004;
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 0.05), mats.truck);
    base.position.y = yDeck - 0.022;
    const bush = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 10), mats.bushing);
    bush.position.y = yDeck - 0.036;
    const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, spec.width * 0.78, 10), mats.truck);
    hanger.rotation.z = Math.PI / 2;
    hanger.position.y = wheelY + 0.005;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.022, 0.03), mats.truck);
    body.position.y = wheelY + 0.016;
    truck.add(plate, base, bush, hanger, body);
    for (const s of [-1, 1]) {
      const wx = s * (spec.width * 0.39 + wheelSpec.w * 0.5);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(wheelSpec.r, wheelSpec.r, wheelSpec.w, 20), mats.wheel);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, wheelY, 0);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(wheelSpec.r * 0.55, wheelSpec.r * 0.55, wheelSpec.w * 1.04, 16), mats.core);
      core.rotation.z = Math.PI / 2;
      core.position.copy(wheel.position);
      truck.add(wheel, core);
    }
    group.add(truck);
  }
  return wheelY - wheelSpec.r; // lowest point
}

export function buildBoard(craftId) {
  const id = SPECS[craftId] ? craftId : 'core';
  const spec = SPECS[id];
  const group = new THREE.Group();
  const deck = deckGeometry(spec);
  const topMat = new THREE.MeshStandardMaterial({ map: gripTexture(id, spec), roughness: 0.95, metalness: 0 });
  const artMat = new THREE.MeshStandardMaterial({ map: artTexture(id, spec), roughness: spec.art.carbon ? 0.35 : 0.6, metalness: spec.art.carbon ? 0.3 : 0 });
  const plyMat = new THREE.MeshStandardMaterial({ map: plyTexture(id, spec), roughness: 0.7 });
  const deckMesh = new THREE.Mesh(deck.geo, [topMat, artMat, plyMat]);
  group.add(deckMesh);
  const glowColor = new THREE.Color(spec.glow || '#00f5ff');
  let lowest = -spec.thick;
  if (spec.under === 'trucks' || spec.under === 'electric') {
    const mats = {
      truck: new THREE.MeshStandardMaterial({ color: spec.truckColor, metalness: 0.85, roughness: 0.3 }),
      bushing: new THREE.MeshStandardMaterial({ color: '#ff7a1a', roughness: 0.6 }),
      wheel: new THREE.MeshStandardMaterial({ color: spec.wheel.color, roughness: 0.45 }),
      core: new THREE.MeshBasicMaterial({ color: new THREE.Color(spec.wheel.core).multiplyScalar(2), toneMapped: false }),
    };
    lowest = addTrucks(group, spec, deck, mats);
    if (spec.under === 'electric') {
      // battery case and the motor housing on the back truck
      const case_ = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.62, 0.028, deck.L * 0.8), new THREE.MeshStandardMaterial({ color: '#1a1d1f', metalness: 0.4, roughness: 0.5 }));
      case_.position.y = -spec.thick - 0.016;
      const led = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.5, 0.004, 0.012), mats.core);
      led.position.set(0, -spec.thick - 0.031, deck.L * 0.1);
      const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.07, 14), new THREE.MeshStandardMaterial({ color: '#2a2e33', metalness: 0.8, roughness: 0.3 }));
      motor.rotation.z = Math.PI / 2;
      motor.position.set(spec.width * 0.18, -spec.thick - 0.06, deck.L * 0.62 - 0.05);
      group.add(case_, led, motor);
    }
  } else {
    // hover: two lift pods with glowing rings, foot straps on top
    const podMat = new THREE.MeshStandardMaterial({ color: '#1c1e26', metalness: 0.85, roughness: 0.25 });
    const ringMat = new THREE.MeshBasicMaterial({ color: glowColor.clone().multiplyScalar(2.4), toneMapped: false });
    for (const z of [deck.L * 0.55, -deck.L * 0.55]) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.04, 24), podMat);
      pod.position.set(0, -spec.thick - 0.02, z);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.008, 8, 28), ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, -spec.thick - 0.042, z);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.05, 20), ringMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, -spec.thick - 0.041, z);
      group.add(pod, ring, lens);
    }
    const strapMat = new THREE.MeshStandardMaterial({ color: '#2a2a30', roughness: 0.8 });
    for (const z of [deck.L * 0.3, -deck.L * 0.3]) {
      const strap = new THREE.Mesh(new THREE.TorusGeometry(spec.width * 0.36, 0.012, 6, 16, Math.PI), strapMat);
      strap.scale.y = 0.35;
      strap.position.set(0, 0.002, z);
      group.add(strap);
    }
    lowest = -spec.thick - 0.045;
  }
  // a soft glow under the board (it is still the Drift)
  const glowMat = new THREE.MeshBasicMaterial({ color: glowColor, map: softGlow(), transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(spec.width * 2.6, spec.length * 1.25), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = lowest - 0.02;
  group.add(glow);
  // lift everything so the wheels (or pods) sit on y = 0 and scale up a little for the camera
  const inner = new THREE.Group();
  while (group.children.length) inner.add(group.children[0]);
  inner.position.y = -lowest;
  inner.scale.setScalar(1.15);
  group.add(inner);
  return { group, glowMat, deckTop: (-lowest) * 1.15 };
}
