import * as THREE from 'three';
import { BEND } from './bend.js';
import { FRESNEL_FRAG, FRESNEL_VERT } from './shaders.js';

// All models are built in code (GAME-DESIGN §6: everything except the humans).
// Engine space z (forward) maps to three space -z.

export function hdr(hex, k = 1) {
  return new THREE.Color(hex).multiplyScalar(k);
}

export function fresnelMaterial({
  core = '#05060f',
  rim = '#00f5ff',
  power = 2.0,
  opacity = 1,
  rimBoost = 2.4,
  iridescent = false,
  transparent = false,
  additive = false,
  side = THREE.FrontSide,
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCore: { value: new THREE.Color(core) },
      uRim: { value: new THREE.Color(rim) },
      uPower: { value: power },
      uOpacity: { value: opacity },
      uRimBoost: { value: rimBoost },
      uIridescent: { value: iridescent ? 1 : 0 },
      uTime: { value: 0 },
      uBend: BEND,
    },
    vertexShader: FRESNEL_VERT,
    fragmentShader: FRESNEL_FRAG,
    transparent,
    depthWrite: !transparent,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    side,
  });
}

function polylineTube(points, radius, closed = true) {
  const path = new THREE.CurvePath();
  const pts = closed ? [...points, points[0]] : points;
  for (let i = 0; i < pts.length - 1; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
  return new THREE.TubeGeometry(path, pts.length * 10, radius, 6, false);
}

// ------------------------------------------------------------------ crafts

function buildCore() {
  const group = new THREE.Group();
  const shellMat = fresnelMaterial({ core: '#06121d', rim: '#00f5ff', power: 1.7, rimBoost: 3.2 });
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.56, 4), shellMat);
  const heartMat = new THREE.MeshBasicMaterial({ color: hdr('#e8ffff', 2.6) });
  const heart = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 2), heartMat);
  const ringMat = new THREE.MeshBasicMaterial({ color: hdr('#00f5ff', 2.2) });
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.028, 8, 80), ringMat);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.022, 8, 72), ringMat);
  group.add(shell, heart, ringA, ringB);
  return {
    group,
    update(s) {
      shellMat.uniforms.uRim.value.copy(s.color);
      ringMat.color.copy(s.color).multiplyScalar(2.4);
      heartMat.color.copy(s.core).multiplyScalar(2.2 + 0.4 * Math.sin(s.time * 9));
      ringA.rotation.set(1.25 + s.vx * 0.03, s.spin * 0.35, 0.2);
      ringB.rotation.set(0.25, 0, -s.spin * 0.3 + 0.6);
      heart.rotation.y = s.time * 2.0;
    },
  };
}

function buildBlade() {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const outline = [
    [0, 1.35], [0.26, 0.38], [1.06, -0.52], [0.94, -0.7], [0.36, -0.54],
    [0.22, -0.84], [-0.22, -0.84], [-0.36, -0.54], [-0.94, -0.7], [-1.06, -0.52], [-0.26, 0.38],
  ];
  const shape = new THREE.Shape();
  outline.forEach(([x, z], i) => (i === 0 ? shape.moveTo(x, z) : shape.lineTo(x, z)));
  shape.closePath();
  const hullGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.045,
    bevelSegments: 2,
  });
  hullGeo.rotateX(-Math.PI / 2);
  hullGeo.translate(0, -0.07, 0);
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x2c355e, metalness: 0.35, roughness: 0.4, emissive: 0x0b1233 });
  body.add(new THREE.Mesh(hullGeo, hullMat));

  const edgePts = outline.map(([x, z]) => new THREE.Vector3(x * 1.02, 0.03, -z * 1.02));
  const edgeMat = new THREE.MeshBasicMaterial({ color: hdr('#00f5ff', 2.6) });
  body.add(new THREE.Mesh(polylineTube(edgePts, 0.022), edgeMat));

  const canopyMat = fresnelMaterial({ core: '#02040a', rim: '#9ff7ff', power: 2.4, rimBoost: 2.2, opacity: 0.92, transparent: true });
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), canopyMat);
  canopy.scale.set(0.62, 0.7, 1.35);
  canopy.position.set(0, 0.06, -0.12);
  body.add(canopy);

  const nozzleMat = new THREE.MeshStandardMaterial({ color: 0x1c2240, metalness: 0.9, roughness: 0.25 });
  const flameMat = new THREE.MeshBasicMaterial({ color: hdr('#00f5ff', 3), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const flames = [];
  for (const sx of [-0.33, 0.33]) {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.32, 18), nozzleMat);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(sx, 0.02, 0.78);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.7, 14, 1, true), flameMat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(sx, 0.02, 1.18);
    body.add(nozzle, flame);
    flames.push(flame);
  }
  return {
    group,
    update(s) {
      edgeMat.color.copy(s.color).multiplyScalar(2.6);
      flameMat.color.copy(s.color).multiplyScalar(3.2);
      canopyMat.uniforms.uRim.value.copy(s.color).lerp(new THREE.Color(1, 1, 1), 0.4);
      body.rotation.z = THREE.MathUtils.clamp(-s.vx * 0.055, -0.45, 0.45);
      body.rotation.x = THREE.MathUtils.clamp(s.vy * 0.025, -0.22, 0.28);
      for (let i = 0; i < flames.length; i++) {
        const f = 0.85 + 0.25 * Math.sin(s.time * 42 + i * 2.1) + s.boost * 0.6;
        flames[i].scale.set(1, f * (1 + s.speedT * 0.8), 1);
      }
    },
  };
}

function buildPrism() {
  const group = new THREE.Group();
  const outerMat = fresnelMaterial({ core: '#0a0418', rim: '#ff2bd6', power: 1.4, rimBoost: 2.6, iridescent: true });
  const outer = new THREE.Mesh(new THREE.OctahedronGeometry(0.74, 0), outerMat);
  outer.scale.set(1, 1.25, 1);
  const innerMat = new THREE.MeshBasicMaterial({ color: hdr('#ffffff', 2.4) });
  const inner = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), innerMat);
  const bandMat = new THREE.MeshBasicMaterial({ color: hdr('#00f5ff', 2.2) });
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.02, 6, 64), bandMat);
  band.rotation.x = Math.PI / 2;
  group.add(outer, inner, band);
  return {
    group,
    update(s) {
      outerMat.uniforms.uTime.value = s.time;
      outer.rotation.set(Math.sin(s.time * 1.5) * 0.35, s.time * 2.4, 0);
      inner.rotation.set(s.time * 1.7, -s.time * 3.1, 0);
      innerMat.color.copy(s.core).multiplyScalar(2.4);
      bandMat.color.copy(s.color).multiplyScalar(2.2);
      band.rotation.z = s.time * 0.8;
    },
  };
}

function buildWheel() {
  const group = new THREE.Group();
  const lean = new THREE.Group();
  const spin = new THREE.Group();
  group.add(lean);
  lean.add(spin);
  lean.rotation.y = Math.PI / 2;
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0b0d18, metalness: 0.4, roughness: 0.55 });
  spin.add(new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.16, 16, 56), tireMat));
  const rimMat = new THREE.MeshBasicMaterial({ color: hdr('#00f5ff', 2.6) });
  spin.add(new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.04, 8, 72), rimMat));
  const innerRim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.018, 6, 56), rimMat);
  spin.add(innerRim);
  const spokeMat = new THREE.MeshBasicMaterial({ color: hdr('#ffffff', 1.6) });
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.035, 0.035), spokeMat);
    spoke.rotation.z = (i * Math.PI) / 3;
    spin.add(spoke);
  }
  const hubMat = new THREE.MeshBasicMaterial({ color: hdr('#00f5ff', 3) });
  spin.add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), hubMat));
  return {
    group,
    update(s) {
      rimMat.color.copy(s.color).multiplyScalar(2.6);
      hubMat.color.copy(s.color).multiplyScalar(3);
      spin.rotation.z = -s.spin * 0.9;
      lean.rotation.x = THREE.MathUtils.clamp(s.vx * 0.032, -0.42, 0.42);
    },
  };
}

const CRAFT_BUILDERS = { core: buildCore, blade: buildBlade, prism: buildPrism, wheel: buildWheel };

export function buildCraft(id) {
  return (CRAFT_BUILDERS[id] || buildCore)();
}

// ------------------------------------------------------------------ phantom hand

/**
 * The Architect's Hand: 15 capsule "bones" (palm, 4 fingers x 3, thumb x 2) in a
 * single instanced draw, translucent with a fresnel rim, plus light-strings.
 */
export function buildHand() {
  const group = new THREE.Group();
  const capsule = new THREE.CapsuleGeometry(0.5, 1.0, 4, 10);
  const mat = fresnelMaterial({ core: '#14001f', rim: '#c77dff', power: 1.5, rimBoost: 2.8, opacity: 0.9, transparent: true, additive: true });
  const bones = new THREE.InstancedMesh(capsule, mat, 15);
  bones.frustumCulled = false;
  group.add(bones);

  const strings = new THREE.BufferGeometry();
  strings.setAttribute('position', new THREE.BufferAttribute(new Float32Array(5 * 2 * 3), 3));
  const stringMat = new THREE.LineBasicMaterial({ color: hdr('#c77dff', 2), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
  const lines = new THREE.LineSegments(strings, stringMat);
  lines.frustumCulled = false;
  group.add(lines);

  const tmpM = new THREE.Matrix4();
  const tmpQ = new THREE.Quaternion();
  const tmpS = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const mid = new THREE.Vector3();
  let boneIdx = 0;
  const tips = [];

  function setBone(from, to, radius) {
    dir.subVectors(to, from);
    const len = Math.max(0.01, dir.length());
    dir.normalize();
    tmpQ.setFromUnitVectors(up, dir);
    mid.addVectors(from, to).multiplyScalar(0.5);
    tmpS.set(radius / 0.5, len / 2, radius / 0.5);
    tmpM.compose(mid, tmpQ, tmpS);
    bones.setMatrixAt(boneIdx++, tmpM);
  }

  // Finger chain in a vertical plane, curling forward/down by `curl`.
  function finger(base, xOff, lengths, curl, radius, spread = 0) {
    let angle = -Math.PI * 0.42 + spread; // start pointing down-forward
    a.copy(base);
    for (let i = 0; i < lengths.length; i++) {
      angle -= curl * (0.55 + i * 0.25);
      b.set(a.x + xOff * 0.04, a.y + Math.sin(angle) * lengths[i], a.z - Math.cos(angle) * lengths[i]);
      setBone(a.clone(), b.clone(), radius * (1 - i * 0.12));
      a.copy(b);
    }
    tips.push(a.clone());
  }

  return {
    group,
    material: mat,
    /** hand: engine phantom hand; time: seconds; zShift: interpolation shift (engine z). */
    update(hand, time) {
      boneIdx = 0;
      tips.length = 0;
      // Posed hands (slam, sweep, finger wall, pinch, flick) are built at the origin and placed
      // with the group transform; the grab-and-place hand is built in world space as before.
      const posed = Boolean(hand.pose);
      const progress = hand.progress || 0;
      const descend = posed ? 1 : THREE.MathUtils.smoothstep(progress, 0, 0.24);
      const grip = posed ? hand.curl || 0 : THREE.MathUtils.smoothstep(progress, 0.12, 0.3) * (1 - THREE.MathUtils.smoothstep(progress, 0.85, 1.0));
      const sway = posed ? 0 : Math.sin(time * 2.2 + hand.id) * 0.12;
      const px = posed ? 0 : hand.x + sway;
      const py = posed ? 0 : (hand.gripY || 2) + 1.25 + (1 - descend) * 5.5;
      const pz = posed ? 0 : -(hand.anchorZ - 0.4); // three z
      if (posed) {
        group.position.set(hand.px, hand.py, hand.pz);
        group.rotation.set(hand.rx || 0, hand.ry || 0, hand.rz || 0);
        group.scale.setScalar(hand.scale || 1);
      } else {
        group.position.set(0, 0, 0);
        group.rotation.set(0, 0, 0);
        group.scale.setScalar(1);
      }
      lines.visible = !posed || (!hand.rx && !hand.rz);
      const palm = new THREE.Vector3(px, py, pz);
      // palm: a flattened capsule lying along z
      tmpQ.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
      tmpS.set(1.55, 0.95, 0.42);
      tmpM.compose(palm, tmpQ, tmpS);
      bones.setMatrixAt(boneIdx++, tmpM);
      const curl = 0.25 + grip * 0.85;
      const xs = [-0.56, -0.19, 0.19, 0.56];
      const lens = [
        [0.5, 0.38, 0.3],
        [0.58, 0.44, 0.32],
        [0.56, 0.42, 0.31],
        [0.46, 0.34, 0.27],
      ];
      for (let f = 0; f < 4; f++) {
        finger(new THREE.Vector3(px + xs[f], py - 0.08, pz - 0.72), xs[f], lens[f], curl, 0.13, (f - 1.5) * 0.04);
      }
      // thumb from the side, curling inward
      const side = hand.side || 1;
      const tBase = new THREE.Vector3(px + side * 0.78, py - 0.05, pz - 0.2);
      a.copy(tBase);
      const tAngle = Math.PI * (0.62 - grip * 0.25);
      b.set(a.x - side * Math.cos(tAngle) * 0.42, a.y - Math.sin(tAngle) * 0.42, a.z - 0.25);
      setBone(a.clone(), b.clone(), 0.15);
      a.copy(b);
      b.set(a.x - side * 0.22 * (0.5 + grip), a.y - 0.3, a.z - 0.18);
      setBone(a.clone(), b.clone(), 0.13);
      tips.push(b.clone());
      bones.count = boneIdx;
      bones.instanceMatrix.needsUpdate = true;

      const pos = strings.attributes.position.array;
      for (let i = 0; i < 5; i++) {
        const t = tips[i] || palm;
        pos[i * 6] = t.x;
        pos[i * 6 + 1] = t.y;
        pos[i * 6 + 2] = t.z;
        pos[i * 6 + 3] = t.x + (i - 2) * 0.6;
        pos[i * 6 + 4] = t.y + 40;
        pos[i * 6 + 5] = t.z - 6;
      }
      strings.attributes.position.needsUpdate = true;
      const alpha = hand.alpha || 0;
      mat.uniforms.uOpacity.value = 0.9 * alpha;
      stringMat.opacity = 0.55 * alpha;
      mat.uniforms.uTime.value = time;
    },
  };
}

// ------------------------------------------------------------------ drone

export function buildDrone() {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x220712, metalness: 0.8, roughness: 0.3, emissive: 0x1a0008 });
  const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), bodyMat);
  body.scale.set(1.35, 0.5, 1.0);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), new THREE.MeshBasicMaterial({ color: hdr('#ffd166', 3) }));
  eye.position.set(0, -0.05, -0.55);
  const rotorMat = new THREE.MeshBasicMaterial({ color: hdr('#ff4d6d', 2.4) });
  const rotors = [];
  for (const sx of [-0.85, 0.85]) {
    const rotor = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.03, 6, 32), rotorMat);
    rotor.rotation.x = Math.PI / 2;
    rotor.position.set(sx, 0.18, 0);
    group.add(rotor);
    rotors.push(rotor);
  }
  const coneMat = new THREE.MeshBasicMaterial({ color: hdr('#ff2b55', 1.4), transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.0, 24, 1, true), coneMat);
  cone.position.y = -0.5;
  group.add(body, eye, cone);
  return {
    group,
    update(time, id, height) {
      for (const r of rotors) r.rotation.z = time * 18 + id;
      cone.scale.set(0.9, height, 0.9);
      cone.position.y = -height * 0.5;
      body.rotation.y = Math.sin(time * 1.4 + id) * 0.3;
    },
  };
}

// ------------------------------------------------------------------ power-ups

/** "2X" for the Overclock coin, drawn once. */
let coinTex = null;
function overclockTexture() {
  if (coinTex) return coinTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 10, 64, 64, 64);
  grad.addColorStop(0, '#ffb15a');
  grad.addColorStop(1, '#b84300');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#ffe2b0';
  g.lineWidth = 6;
  g.beginPath();
  g.arc(64, 64, 54, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#fff6e0';
  g.font = '900 64px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('2X', 64, 68);
  coinTex = new THREE.CanvasTexture(c);
  coinTex.colorSpace = THREE.SRGBColorSpace;
  return coinTex;
}

export function buildPowerup(kind, color) {
  const group = new THREE.Group();
  const spin = new THREE.Group();
  group.add(spin);
  const ringMat = new THREE.MeshBasicMaterial({ color: hdr(color, 2.4) });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 8, 56), ringMat);
  spin.add(ring);
  const glowMat = new THREE.MeshBasicMaterial({ color: hdr(color, 2.2) });
  const white = new THREE.MeshBasicMaterial({ color: hdr('#ffffff', 2.6) });
  let extra = null; // per-kind animation
  if (kind === 'shield') {
    // AEGIS SHIELD: a heater shield with a glowing rim and a chevron on its face
    const s = new THREE.Shape();
    s.moveTo(0, 0.42);
    s.quadraticCurveTo(0.2, 0.4, 0.34, 0.32);
    s.lineTo(0.32, 0.02);
    s.quadraticCurveTo(0.28, -0.26, 0, -0.44);
    s.quadraticCurveTo(-0.28, -0.26, -0.32, 0.02);
    s.lineTo(-0.34, 0.32);
    s.quadraticCurveTo(-0.2, 0.4, 0, 0.42);
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 }), fresnelMaterial({ core: '#06240a', rim: color, power: 1.3, rimBoost: 3 }));
    body.position.z = -0.04;
    const chev = new THREE.Shape();
    chev.moveTo(-0.17, 0.08);
    chev.lineTo(0, -0.1);
    chev.lineTo(0.17, 0.08);
    chev.lineTo(0.17, 0.17);
    chev.lineTo(0, -0.01);
    chev.lineTo(-0.17, 0.17);
    chev.lineTo(-0.17, 0.08);
    for (const z of [0.09, -0.09]) {
      const m = new THREE.Mesh(new THREE.ShapeGeometry(chev), glowMat);
      m.position.z = z;
      if (z < 0) m.rotation.y = Math.PI;
      spin.add(m);
    }
    spin.add(body);
  } else if (kind === 'magnet') {
    // LUMEN MAGNET: a horseshoe magnet with white-hot poles, field arcs flickering between them
    const bodyMat = fresnelMaterial({ core: '#3a2a00', rim: color, power: 1.2, rimBoost: 2.8 });
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.1, 10, 28, Math.PI), bodyMat);
    arc.position.y = 0.06;
    const legs = [-0.26, 0.26].map((x) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.26, 12), bodyMat);
      leg.position.set(x, -0.07, 0);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.1, 12), white);
      tip.position.set(x, -0.25, 0);
      spin.add(leg, tip);
      return tip;
    });
    const field = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.012, 6, 24, Math.PI), new THREE.MeshBasicMaterial({ color: hdr(color, 3), transparent: true, opacity: 0.8 }));
    field.rotation.z = Math.PI;
    field.position.y = -0.3;
    spin.add(arc, field);
    void legs;
    extra = (t) => {
      field.material.opacity = 0.35 + 0.45 * Math.abs(Math.sin(t * 7));
      field.scale.y = 0.6 + 0.4 * Math.abs(Math.sin(t * 3.5));
    };
  } else if (kind === 'chrono') {
    // CHRONO SLOW: an hourglass of light that turns over, sand trickling through
    const glass = fresnelMaterial({ core: '#021826', rim: color, power: 1.1, rimBoost: 2.6 });
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.32, 16, 1, true), glass);
    top.rotation.x = Math.PI;
    top.position.y = 0.16;
    const bot = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.32, 16, 1, true), glass);
    bot.position.y = -0.16;
    const capMat = new THREE.MeshBasicMaterial({ color: hdr(color, 1.6) });
    const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.05, 20), capMat);
    capT.position.y = 0.34;
    const capB = capT.clone();
    capB.position.y = -0.34;
    for (const x of [-0.24, 0.24]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.66, 6), capMat);
      post.position.x = x;
      spin.add(post);
    }
    const sand = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.12, 14), white);
    sand.position.y = -0.27;
    const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), white);
    stream.position.y = -0.08;
    const glassGroup = new THREE.Group();
    glassGroup.add(top, bot, capT, capB, sand, stream);
    spin.add(glassGroup);
    extra = (t) => {
      // turns over every 2.4 s
      const cyc = (t % 2.4) / 2.4;
      glassGroup.rotation.z = cyc > 0.8 ? ((cyc - 0.8) / 0.2) * Math.PI : 0;
      stream.visible = cyc <= 0.8;
    };
  } else if (kind === 'multiplier') {
    // 2X OVERCLOCK: a spinning "2X" coin with a hot rim
    const face = new THREE.MeshBasicMaterial({ map: overclockTexture(), color: hdr('#ffffff', 1.4) });
    const rim = new THREE.MeshBasicMaterial({ color: hdr(color, 2.4) });
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.09, 36), [rim, face, face]);
    coin.rotation.x = Math.PI / 2;
    spin.add(coin);
  } else if (kind === 'ghost') {
    // SPECTRAL GHOST: a little see-through ghost with a wavy hem and two dark eyes
    const mat = new THREE.MeshBasicMaterial({ color: hdr(color, 1.6), transparent: true, opacity: 0.62, depthWrite: false });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat);
    head.position.y = 0.1;
    const skirtGeo = new THREE.CylinderGeometry(0.28, 0.3, 0.38, 24, 1, true);
    const pos = skirtGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) < 0) pos.setY(i, pos.getY(i) + 0.05 * Math.sin(Math.atan2(pos.getX(i), pos.getZ(i)) * 6));
    }
    const skirt = new THREE.Mesh(skirtGeo, mat);
    skirt.position.y = -0.09;
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#12001f' });
    for (const x of [-0.1, 0.1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), eyeMat);
      eye.position.set(x, 0.14, 0.24);
      eye.scale.set(0.8, 1.2, 0.5);
      spin.add(eye);
    }
    spin.add(head, skirt);
    extra = (t) => {
      head.position.y = 0.1 + Math.sin(t * 3) * 0.04;
      skirt.position.y = -0.09 + Math.sin(t * 3) * 0.04;
    };
  } else if (kind === 'repair') {
    // The Repair Cell: a hex cell with a bright plus, unlike any other pickup.
    const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.18, 6), fresnelMaterial({ core: '#2a0614', rim: color, power: 1.4, rimBoost: 3 }));
    cell.rotation.x = Math.PI / 2;
    const plusMat = new THREE.MeshBasicMaterial({ color: hdr('#ffffff', 3) });
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.13, 0.22), plusMat);
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.5, 0.22), plusMat);
    spin.add(cell, h, v);
  } else {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), fresnelMaterial({ core: '#ffffff', rim: color, power: 1.2, rimBoost: 2.6 }));
    spin.add(core);
  }
  return {
    group,
    kind,
    update(time, id) {
      if (extra) extra(time + id);
      // flat pickups (shield, coin, ghost, hourglass) sway to keep their face to you; the rest turn
      const faces = kind === 'ghost' || kind === 'chrono' || kind === 'shield' || kind === 'multiplier';
      spin.rotation.y = faces ? Math.sin(time * 1.6 + id) * 0.6 : time * 2.2 + id;
      ring.rotation.x = Math.PI / 2 + Math.sin(time * 2.5 + id) * 0.4;
      const pulse = 1 + 0.08 * Math.sin(time * 9 + id);
      group.scale.setScalar(pulse);
    },
  };
}
