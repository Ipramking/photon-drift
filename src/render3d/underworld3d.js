import * as THREE from 'three';
import { DEMON_TYPES, LANE_WIDTH, UNDERWORLD, laneToX } from '../config.js';

/**
 * The Underdrift scene (M9, GAME-DESIGN §15.2), everything built in code:
 * a lava cavern (cracked basalt floor, lava pools, rock walls, rising embers, the exit portal),
 * the demons (imp, brute, wraith) with readable wind-ups, the weapon models, and the escape
 * tunnel. Coordinates match the run: the runner stands at z = 0, demons at world z = -d.z.
 */

const NOISE_GLSL = /* glsl */ `
float hash3(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float noise3(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
// distance to the nearest crack between voronoi cells
float cracks(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  float d1 = 8.0; float d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 o = hash2(i + g);
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return d2 - d1;
}
`;

const WORLD_VERT = /* glsl */ `
varying vec3 vW; varying vec3 vN; varying vec2 vUv;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz; vN = normalize(mat3(modelMatrix) * normal); vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FLOOR_FRAG = /* glsl */ `
uniform float uTime; uniform vec3 uFog; uniform float uFogFar; uniform vec3 uCam;
varying vec3 vW; varying vec3 vN; varying vec2 vUv;
${NOISE_GLSL}
void main() {
  vec2 p = vW.xz;
  float lava = smoothstep(4.9, 5.6, abs(p.x)); // lava pools either side of the arena
  float c = cracks(p * 0.55);
  float c2 = cracks(p * 1.6 + 3.1);
  float pulse = 0.75 + 0.25 * sin(uTime * 2.2 + p.x * 0.7 + p.y * 0.4);
  vec3 rock = vec3(0.05, 0.032, 0.03) * (0.7 + 0.6 * noise3(vec3(p * 2.2, 0.0)));
  vec3 glow = vec3(1.0, 0.36, 0.06) * ((1.0 - smoothstep(0.0, 0.05, c)) * 0.75 + (1.0 - smoothstep(0.0, 0.025, c2)) * 0.18) * pulse;
  // three fighting lanes, faintly etched with embers
  float lx = abs(abs(p.x) - ${(LANE_WIDTH / 2).toFixed(3)});
  float lane = (1.0 - smoothstep(0.0, 0.05, lx)) * (1.0 - smoothstep(-2.0, 22.0, -p.y)) * step(abs(p.x), 4.0);
  vec3 col = rock + glow + vec3(1.0, 0.55, 0.25) * lane * 0.9;
  // flowing lava
  float flow = noise3(vec3(p.x * 0.6, p.y * 0.35 + uTime * 0.6, uTime * 0.2));
  vec3 lavaCol = mix(vec3(0.9, 0.18, 0.02), vec3(1.6, 0.9, 0.25), smoothstep(0.35, 0.9, flow));
  col = mix(col, lavaCol, lava);
  // the arena's edge glows where rock meets lava
  col += vec3(1.0, 0.4, 0.05) * (1.0 - smoothstep(0.0, 0.3, abs(abs(p.x) - 5.0))) * 1.2;
  float fog = smoothstep(uFogFar * 0.35, uFogFar, length(vW - uCam));
  gl_FragColor = vec4(mix(col, uFog, fog), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const ROCK_FRAG = /* glsl */ `
uniform float uTime; uniform vec3 uFog; uniform float uFogFar; uniform vec3 uCam; uniform float uScroll; uniform float uTunnel;
varying vec3 vW; varying vec3 vN; varying vec2 vUv;
${NOISE_GLSL}
void main() {
  vec3 q = vW;
  if (uTunnel > 0.5) q.z += uScroll;
  float n = noise3(q * 0.35) * 0.6 + noise3(q * 1.3) * 0.3 + noise3(q * 4.0) * 0.1;
  vec3 col = vec3(0.06, 0.035, 0.03) * (0.4 + n * 1.2);
  // lava light from below, darkness above
  float below = 1.0 - smoothstep(-1.0, uTunnel > 0.5 ? 3.0 : 10.0, vW.y);
  col += vec3(0.55, 0.12, 0.02) * below * (0.6 + 0.4 * n);
  // glowing veins in the rock
  float v = 1.0 - smoothstep(0.0, 0.04, abs(noise3(q * 0.7 + vec3(0.0, uTime * 0.05, 0.0)) - 0.5));
  col += vec3(1.0, 0.3, 0.04) * v * (0.5 + 0.5 * below);
  if (uTunnel > 0.5) {
    // torches every few metres, rushing past
    float t = fract((vW.z + uScroll) / 9.0);
    float torch = (1.0 - smoothstep(0.0, 0.05, abs(t - 0.5))) * (1.0 - smoothstep(0.4, 1.4, abs(vW.y - 1.6)));
    col += vec3(1.4, 0.6, 0.15) * torch;
  }
  float fog = smoothstep(uFogFar * 0.3, uFogFar, length(vW - uCam));
  gl_FragColor = vec4(mix(col, uFog, fog), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const PORTAL_FRAG = /* glsl */ `
uniform float uTime; uniform float uOpen;
varying vec3 vW; varying vec3 vN; varying vec2 vUv;
${NOISE_GLSL}
void main() {
  vec2 c = vUv - 0.5;
  float r = length(c) * 2.0;
  float a = atan(c.y, c.x);
  float swirl = noise3(vec3(a * 2.0 + uTime * 1.5 - r * 4.0, r * 3.0, uTime * 0.4));
  vec3 fire = mix(vec3(0.6, 0.05, 0.0), vec3(1.6, 0.8, 0.3), swirl);
  vec3 light = vec3(2.2, 2.0, 1.7);
  vec3 col = mix(fire * (0.25 + 0.3 * swirl), mix(fire, light, smoothstep(0.9, 0.0, r)), uOpen);
  float alpha = (1.0 - smoothstep(0.85, 1.0, r)) * (0.55 + 0.45 * uOpen);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const EMBER_VERT = /* glsl */ `
attribute vec4 aSeed; uniform float uTime; uniform float uRise; uniform float uScale;
varying float vA;
void main() {
  vec3 p = position;
  float life = fract(aSeed.x + uTime * (0.08 + aSeed.y * 0.12) * uRise);
  p.y = mix(-1.0, 16.0, life);
  p.x += sin(uTime * (0.6 + aSeed.z) + aSeed.w * 6.0) * 0.6;
  vA = sin(life * 3.14159);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp((0.35 + aSeed.y * 0.6) * uScale / max(0.5, -mv.z), 1.0, 14.0);
  gl_Position = projectionMatrix * mv;
}`;

const EMBER_FRAG = /* glsl */ `
varying float vA;
void main() {
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, r) * vA;
  if (a < 0.02) discard;
  gl_FragColor = vec4(vec3(1.6, 0.6, 0.15) * a, a);
}`;

const DEMON_VERT = /* glsl */ `
varying vec3 vN; varying vec3 vP; varying vec3 vV;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vP = position;
  vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const DEMON_FRAG = /* glsl */ `
uniform vec3 uSkin; uniform vec3 uVein; uniform float uGlow; uniform float uFlash; uniform float uDissolve; uniform float uTime; uniform float uAlpha;
varying vec3 vN; varying vec3 vP; varying vec3 vV;
${NOISE_GLSL}
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(vV);
  float key = clamp(dot(n, normalize(vec3(0.35, 0.8, 0.55))), 0.0, 1.0);
  float under = clamp(-n.y, 0.0, 1.0);
  vec3 col = uSkin * (0.3 + 0.9 * key) + vec3(1.0, 0.35, 0.08) * under * 0.4;
  float nz = noise3(vP * 7.0 + vec3(0.0, uTime * 0.3, 0.0));
  float vein = 1.0 - smoothstep(0.02, 0.07, abs(nz - 0.5));
  col += uVein * vein * (0.7 + 2.2 * uGlow);
  float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.2);
  col += uVein * rim * (0.6 + 1.8 * uGlow);
  col = mix(col, vec3(1.6), uFlash);
  float alpha = uAlpha;
  if (uDissolve > 0.0) {
    float d = noise3(vP * 9.0);
    if (d < uDissolve) discard;
    col += vec3(1.6, 0.6, 0.1) * (1.0 - smoothstep(0.0, 0.1, d - uDissolve)) * 3.0;
  }
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

function demonMaterial(spec, wraith) {
  const skin = new THREE.Color(spec.color).multiplyScalar(wraith ? 0.2 : 0.34);
  return new THREE.ShaderMaterial({
    uniforms: {
      uSkin: { value: skin },
      uVein: { value: new THREE.Color(spec.color) },
      uGlow: { value: 0 },
      uFlash: { value: 0 },
      uDissolve: { value: 0 },
      uTime: { value: 0 },
      uAlpha: { value: wraith ? 0.88 : 1 },
    },
    vertexShader: DEMON_VERT,
    fragmentShader: DEMON_FRAG,
    transparent: wraith,
  });
}

function capsule(r, len) {
  return new THREE.CapsuleGeometry(r, len, 3, 8);
}

/** A limb: a pivot group with a capsule hanging down from it. */
function limb(parent, mat, r, len, x, y, z) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  const m = new THREE.Mesh(capsule(r, len), mat);
  m.position.y = -len / 2 - r * 0.5;
  pivot.add(m);
  parent.add(pivot);
  return pivot;
}

function claws(parent, mat, len, y, size = 1) {
  const g = new THREE.Group();
  g.position.y = y;
  for (const dx of [-0.05, 0, 0.05]) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.025 * size, 0.16 * size, 5), mat);
    c.position.set(dx * size, -0.08 * size, 0.02);
    c.rotation.x = Math.PI + 0.3;
    g.add(c);
  }
  parent.add(g);
  return g;
}

export function buildDemon(type) {
  const spec = DEMON_TYPES[type] || DEMON_TYPES.imp;
  const wraith = type === 'wraith';
  const brute = type === 'brute';
  const mat = demonMaterial(spec, wraith);
  const hornMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(brute ? '#2a1a14' : '#1a0d0a') });
  const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(wraith ? '#f0c8ff' : '#ffe066').multiplyScalar(2.2), toneMapped: false });
  const group = new THREE.Group();
  const body = new THREE.Group(); // bob, lean and sink happen here
  group.add(body);
  const S = brute ? 1.6 : wraith ? 1.3 : 1.1;
  const legLen = wraith ? 0 : 0.62 * S;
  const hipY = wraith ? 0.55 : legLen + 0.12 * S;
  const parts = { legs: [], arms: [], fore: [] };

  if (wraith) {
    const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.55, 14, 1, true), mat);
    cloak.position.y = hipY + 0.35;
    body.add(cloak);
    const tatters = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.5, 14, 1, true), mat);
    tatters.position.y = hipY - 0.55;
    tatters.rotation.x = Math.PI;
    body.add(tatters);
    parts.cloak = tatters;
  } else {
    for (const s of [-1, 1]) {
      const leg = limb(body, mat, 0.085 * S, legLen * 0.82, s * 0.13 * S, hipY, 0);
      parts.legs.push(leg);
    }
  }
  // torso (hunched forward)
  const torsoY = hipY + (brute ? 0.5 : 0.36) * S;
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.3 * S, 14, 10), mat);
  torso.scale.set(brute ? 1.35 : 1, brute ? 1.15 : 1.25, brute ? 0.95 : 0.8);
  torso.position.y = torsoY;
  body.add(torso);
  parts.torso = torso;
  // head
  const headY = torsoY + (brute ? 0.42 : 0.4) * S;
  const head = new THREE.Group();
  head.position.set(0, headY, brute ? 0.12 : 0.08);
  body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry((brute ? 0.16 : 0.17) * S, 12, 10), mat);
  skull.scale.set(1, 1.05, 1.08);
  head.add(skull);
  if (wraith) {
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.24 * S, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), mat);
    hood.position.y = 0.03;
    hood.rotation.x = -0.35;
    head.add(hood);
  } else {
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.045 * S, (brute ? 0.22 : 0.3) * S, 6), hornMat);
      horn.position.set(s * 0.1 * S, 0.14 * S, -0.02);
      horn.rotation.z = -s * (brute ? 1.1 : 0.5);
      horn.rotation.x = brute ? 0.6 : -0.25;
      head.add(horn);
    }
  }
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03 * S, 6, 5), eyeMat);
    eye.position.set(s * 0.065 * S, 0.02 * S, 0.15 * S);
    eye.scale.set(wraith ? 1.4 : 1, wraith ? 0.45 : 0.8, 0.6);
    head.add(eye);
  }
  parts.head = head;
  // arms: shoulder pivot -> upper arm, elbow pivot -> forearm, claws or fists
  const shY = torsoY + 0.2 * S;
  for (const s of [-1, 1]) {
    const upper = (wraith ? 0.38 : 0.32) * S;
    const sh = limb(body, mat, (brute ? 0.1 : 0.065) * S, upper, s * (brute ? 0.42 : 0.3) * S, shY, 0);
    const elbow = new THREE.Group();
    elbow.position.y = -upper - 0.06 * S;
    sh.add(elbow);
    const fore = limb(elbow, mat, (brute ? 0.095 : 0.055) * S, upper * 0.95, 0, 0, 0);
    if (brute) {
      const fist = new THREE.Mesh(new THREE.SphereGeometry(0.17 * S, 10, 8), mat);
      fist.position.y = -upper - 0.12 * S;
      fore.add(fist);
    } else claws(fore, hornMat, upper, -upper * 0.95 - 0.06 * S, S);
    sh.rotation.z = s * 0.28;
    parts.arms.push(sh);
    parts.fore.push(elbow);
  }
  if (brute) {
    for (const s of [-1, 1]) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06 * S, 0.24 * S, 6), hornMat);
      spike.position.set(s * 0.36 * S, shY + 0.14 * S, -0.04);
      spike.rotation.z = -s * 0.6;
      body.add(spike);
    }
  }
  if (type === 'imp') {
    // a whip tail and little wings
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.7, 6), mat);
    tail.position.set(0, hipY + 0.05, -0.32);
    tail.rotation.x = -1.1;
    body.add(tail);
    parts.tail = tail;
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 3), mat);
      wing.scale.z = 0.12;
      wing.position.set(s * 0.26, torsoY + 0.22, -0.18);
      wing.rotation.z = -s * 0.9;
      body.add(wing);
      (parts.wings || (parts.wings = [])).push(wing);
    }
  }
  // health bar (faces the camera, which looks down -z from behind the runner)
  const bar = new THREE.Group();
  bar.position.y = headY + 0.42 * S;
  const barBg = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.07), new THREE.MeshBasicMaterial({ color: 0x1a0505, transparent: true, opacity: 0.8, depthWrite: false }));
  const barFill = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.07), new THREE.MeshBasicMaterial({ color: new THREE.Color(spec.color).multiplyScalar(1.6), toneMapped: false, depthWrite: false, transparent: true }));
  barFill.position.z = 0.002;
  bar.add(barBg, barFill);
  group.add(bar);

  const anim = { cycle: 0, swing: 0 };
  const sm = (k) => k * k * (3 - 2 * k);
  return {
    type,
    group,
    mat,
    update(d, dt, time) {
      const u = mat.uniforms;
      u.uTime.value = time;
      const walking = d.state === 'approach' || (d.state === 'shift' && !wraith);
      anim.cycle += dt * (walking ? spec.speed * 2.4 : 1.2);
      const walkAmt = walking ? 1 : 0;
      group.position.set(d.x, 0, -d.z);
      // face the runner
      group.rotation.y = Math.atan2(-d.x * 0.25, 4);
      let y = wraith ? 0.25 + Math.sin(time * 2.2 + d.id) * 0.08 : Math.abs(Math.sin(anim.cycle)) * 0.06 * walkAmt;
      let lean = brute ? 0.12 : 0.22; // hunched
      let armX = -0.25 + Math.sin(anim.cycle) * 0.35 * walkAmt; // swing while walking
      let foreX = -0.35;
      let glow = 0;
      let alpha = wraith ? 0.88 : 1;
      if (d.state === 'emerge') {
        const k = Math.min(1, d.t / Math.max(0.01, d.dur));
        y -= (1 - sm(k)) * 2.2;
        glow = 1 - k;
      } else if (d.state === 'windup') {
        // the tell: arms rise back over the head, the body rears up and burns brighter
        const k = Math.min(1, d.t / Math.max(0.01, d.dur));
        armX = -0.25 - sm(k) * 2.5;
        foreX = -0.35 - sm(k) * 0.9;
        lean -= sm(k) * 0.45;
        glow = 0.35 + k * 0.65 + (k > 0.7 ? 0.25 * Math.sin(time * 40) : 0);
      } else if (d.state === 'stagger') {
        lean -= 0.4 * (1 - Math.min(1, d.t / Math.max(0.01, d.dur)));
      } else if (d.state === 'dead') {
        const k = Math.min(1, d.t / 0.9);
        u.uDissolve.value = k;
        y -= k * 0.6;
        lean = 0.6 * k;
      } else if (d.state === 'shift' && wraith) {
        // blink: fades out, shimmers, comes back in your lane
        const k = Math.min(1, d.t / Math.max(0.01, d.dur));
        alpha = 0.88 * Math.abs(Math.cos(k * Math.PI));
        glow = 0.6;
      }
      if (d.struck > 0) {
        // the strike lands: arms slam forward and down
        const k = d.struck / 0.3;
        armX = -0.25 + 1.3 * k;
        foreX = -0.1;
        lean += 0.35 * k;
      }
      if (d.state !== 'dead') u.uDissolve.value = 0;
      body.position.y = y;
      body.rotation.x = lean;
      for (let i = 0; i < parts.arms.length; i++) {
        parts.arms[i].rotation.x = armX + (walking ? (i ? -1 : 1) * Math.sin(anim.cycle) * 0.3 : 0);
        parts.fore[i].rotation.x = foreX;
      }
      for (let i = 0; i < parts.legs.length; i++) parts.legs[i].rotation.x = (i ? -1 : 1) * Math.sin(anim.cycle) * 0.65 * walkAmt;
      if (parts.tail) parts.tail.rotation.z = Math.sin(time * 5 + d.id) * 0.4;
      if (parts.wings) for (let i = 0; i < parts.wings.length; i++) parts.wings[i].rotation.y = (i ? -1 : 1) * (0.2 + Math.sin(time * 14 + d.id) * 0.25);
      if (parts.cloak) parts.cloak.rotation.y = time * 0.8;
      parts.head.rotation.x = -lean * 0.6;
      u.uGlow.value = glow;
      u.uFlash.value = d.flash > 0 ? Math.min(1, d.flash / 0.18) : 0;
      u.uAlpha.value = alpha;
      const hp = Math.max(0, d.hp / Math.max(1, d.maxHp));
      bar.visible = d.state !== 'dead' && d.state !== 'emerge';
      barFill.scale.x = Math.max(0.001, hp);
      barFill.position.x = -0.35 * (1 - hp);
      bar.position.y = (wraith ? 2.1 : brute ? 2.6 : 1.7) + y;
    },
  };
}

// ---------------------------------------------------------------- weapons (built in code)
function std(color, emissive = 0, metal = 0.6, rough = 0.35) {
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), metalness: metal, roughness: rough });
  if (emissive) {
    m.emissive = new THREE.Color(color);
    m.emissiveIntensity = emissive;
  }
  return m;
}

/** Built along +Y (grip at the origin, the business end up), about life size in metres. */
export function buildWeapon(id) {
  const g = new THREE.Group();
  const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, 0, rz);
    g.add(m);
    return m;
  };
  if (id === 'bat') {
    add(new THREE.CylinderGeometry(0.022, 0.018, 0.22, 10), std('#141018', 0, 0.2, 0.8), 0, 0.02);
    add(new THREE.CylinderGeometry(0.048, 0.024, 0.62, 12), std('#2a0a24', 0, 0.3, 0.4), 0, 0.44);
    for (const y of [0.3, 0.45, 0.6]) add(new THREE.TorusGeometry(0.04, 0.008, 6, 14), std('#ff2bd6', 3), 0, y, 0, Math.PI / 2);
    add(new THREE.SphereGeometry(0.048, 10, 8), std('#ff2bd6', 2.2), 0, 0.75);
  } else if (id === 'katana') {
    add(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 8), std('#1a1a22', 0, 0.2, 0.9), 0, 0.02);
    add(new THREE.CylinderGeometry(0.055, 0.055, 0.012, 14), std('#c9a24a', 0, 0.9, 0.3), 0, 0.15);
    const blade = add(new THREE.BoxGeometry(0.028, 0.78, 0.006), std('#d9f2ff', 0.6, 0.95, 0.12), 0.004, 0.55);
    blade.rotation.z = -0.04;
    add(new THREE.BoxGeometry(0.006, 0.78, 0.008), std('#bfe9ff', 3.5), 0.018, 0.55, 0, 0, -0.04);
  } else if (id === 'pistol') {
    add(new THREE.BoxGeometry(0.035, 0.11, 0.05), std('#1b1d24', 0, 0.4, 0.6), 0, 0.02, 0, 0.25);
    add(new THREE.BoxGeometry(0.04, 0.05, 0.21), std('#2a2f3a', 0, 0.8, 0.3), 0, 0.09, 0.06);
    add(new THREE.CylinderGeometry(0.012, 0.012, 0.06, 8), std('#00f5ff', 3), 0, 0.09, 0.18, Math.PI / 2);
    add(new THREE.BoxGeometry(0.042, 0.008, 0.16), std('#00f5ff', 2.5), 0, 0.118, 0.05);
  } else if (id === 'spear') {
    add(new THREE.CylinderGeometry(0.016, 0.016, 1.7, 8), std('#26303a', 0, 0.7, 0.4), 0, 0.45);
    add(new THREE.OctahedronGeometry(0.07, 0), std('#e8ffff', 1.4, 0.9, 0.2), 0, 1.36).scale.set(0.5, 2.2, 0.25);
    for (const y of [1.08, 1.14, 1.2]) add(new THREE.TorusGeometry(0.03, 0.006, 6, 12), std('#7cf7ff', 3.5), 0, y, 0, Math.PI / 2);
  } else if (id === 'cannon') {
    add(new THREE.BoxGeometry(0.045, 0.12, 0.06), std('#1b1d24', 0, 0.4, 0.6), 0, 0.02, 0, 0.25);
    add(new THREE.CylinderGeometry(0.075, 0.09, 0.42, 14), std('#3a3226', 0, 0.85, 0.3), 0, 0.12, 0.14, Math.PI / 2);
    add(new THREE.TorusGeometry(0.08, 0.014, 8, 18), std('#ffe066', 3.2), 0, 0.12, 0.33);
    add(new THREE.TorusGeometry(0.084, 0.01, 8, 18), std('#ffe066', 2.4), 0, 0.12, 0.05);
    add(new THREE.CircleGeometry(0.06, 14), std('#fff2c4', 4), 0, 0.12, 0.351);
  } else {
    return null; // fists: no model
  }
  return g;
}

// ---------------------------------------------------------------- the scene
export class HellScene {
  constructor() {
    const scene = (this.scene = new THREE.Scene());
    this.fogColor = new THREE.Color('#1a0202');
    scene.background = this.fogColor;
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
    this.hemi = new THREE.HemisphereLight(0xff8a5a, 0x2a0505, 1.25);
    this.key = new THREE.DirectionalLight(0xffe0c0, 1.9);
    this.key.position.set(2.5, 6, 6);
    this.lava = new THREE.PointLight(0xff5a10, 14, 18, 1.6);
    this.lava.position.set(0, 0.6, -3);
    scene.add(this.hemi, this.key, this.lava);
    const common = () => ({ uTime: { value: 0 }, uFog: { value: this.fogColor }, uFogFar: { value: 46 }, uCam: { value: new THREE.Vector3() } });
    this.floorMat = new THREE.ShaderMaterial({ uniforms: common(), vertexShader: WORLD_VERT, fragmentShader: FLOOR_FRAG });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(26, 70), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.z = -22;
    this.arena = new THREE.Group();
    this.arena.add(floor);
    this.rockMat = new THREE.ShaderMaterial({
      uniforms: { ...common(), uScroll: { value: 0 }, uTunnel: { value: 0 } },
      vertexShader: WORLD_VERT,
      fragmentShader: ROCK_FRAG,
      side: THREE.BackSide,
    });
    const cave = new THREE.Mesh(new THREE.CylinderGeometry(14, 16, 34, 40, 1, true), this.rockMat);
    cave.position.set(0, 12, -14);
    this.arena.add(cave);
    // rock spires around the edge
    const spireMat = new THREE.ShaderMaterial({ uniforms: this.rockMat.uniforms, vertexShader: WORLD_VERT, fragmentShader: ROCK_FRAG });
    const spireGeo = new THREE.ConeGeometry(1, 1, 7);
    const spires = [
      [-8.5, -6, 1.4, 7], [8.8, -9, 1.7, 9], [-10, -18, 2.2, 12], [10.5, -22, 2.4, 11], [-7.2, -30, 1.8, 8], [7.5, -33, 2, 10], [-11, 2, 1.6, 6], [11, 1, 1.5, 7],
    ];
    for (const [x, z, r, h] of spires) {
      const m = new THREE.Mesh(spireGeo, spireMat);
      m.scale.set(r, h, r);
      m.position.set(x, h / 2 - 0.4, z);
      this.arena.add(m);
    }
    // the way out: a portal behind the demons that opens when they fall
    this.portalMat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uOpen: { value: 0 } }, vertexShader: WORLD_VERT, fragmentShader: PORTAL_FRAG, ...ADD });
    this.portal = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), this.portalMat);
    this.portal.position.set(0, 3, -27);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.22, 8, 40), std('#2a0a06', 0.0, 0.4, 0.6));
    ring.position.copy(this.portal.position);
    this.portalRing = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.08, 8, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff5a10').multiplyScalar(2), toneMapped: false }));
    this.portalRing.position.copy(this.portal.position);
    this.arena.add(this.portal, ring, this.portalRing);
    // lane danger strips: a demon winding up lights its lane up to you
    this.dangerMat = [];
    this.danger = [];
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff1a00'), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(LANE_WIDTH * 0.82, 1), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(laneToX(i - 1), 0.02, -1);
      this.arena.add(m);
      this.dangerMat.push(mat);
      this.danger.push(m);
    }
    scene.add(this.arena);

    // embers rushing up (in the fall) and drifting up (in the cavern)
    const N = 260;
    const pos = new Float32Array(N * 3);
    const seed = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 22;
      pos[i * 3 + 2] = -Math.random() * 34 + 4;
      seed.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
    }
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    eg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    this.emberMat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uRise: { value: 1 }, uScale: { value: 300 } }, vertexShader: EMBER_VERT, fragmentShader: EMBER_FRAG, ...ADD });
    this.embers = new THREE.Points(eg, this.emberMat);
    this.embers.frustumCulled = false;
    scene.add(this.embers);

    // the escape tunnel (the cut scene)
    this.tunnelMat = new THREE.ShaderMaterial({
      uniforms: { ...common(), uScroll: { value: 0 }, uTunnel: { value: 1 } },
      vertexShader: WORLD_VERT,
      fragmentShader: ROCK_FRAG,
      side: THREE.BackSide,
    });
    const tg = new THREE.CylinderGeometry(3.2, 3.2, 140, 20, 1, true);
    tg.rotateX(Math.PI / 2);
    this.tunnel = new THREE.Mesh(tg, this.tunnelMat);
    this.tunnel.position.set(0, 2.2, -60);
    this.exitMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2d6'), toneMapped: false, transparent: true });
    this.exit = new THREE.Mesh(new THREE.CircleGeometry(3.2, 24), this.exitMat);
    this.exit.position.set(0, 2.2, -128);
    this.tunnelGroup = new THREE.Group();
    this.tunnelGroup.add(this.tunnel, this.exit);
    this.tunnelGroup.visible = false;
    scene.add(this.tunnelGroup);

    // attack effects: a slash arc and a tracer
    this.slashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, ...ADD });
    this.slash = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.25, 24, 1, Math.PI * 0.15, Math.PI * 0.7), this.slashMat);
    this.slash.rotation.x = -Math.PI / 2;
    this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, ...ADD });
    this.tracer = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1), this.tracerMat);
    scene.add(this.slash, this.tracer);
    this.fxT = 1;
    this.lastSwing = 0;

    this.demons = new Map(); // engine demon id -> model
    this.pool = { imp: [], brute: [], wraith: [] };
    this._v = new THREE.Vector3();
  }

  _demonModel(d) {
    let m = this.demons.get(d.id);
    if (!m) {
      m = this.pool[d.type].pop() || buildDemon(d.type);
      this.demons.set(d.id, m);
      this.arena.add(m.group);
    }
    return m;
  }

  /** Forget the last fight's demons (a new trip starts clean). */
  reset() {
    for (const [, m] of this.demons) {
      this.arena.remove(m.group);
      m.mat.uniforms.uDissolve.value = 0;
      this.pool[m.type].push(m);
    }
    this.demons.clear();
    this.lastSwing = 0;
  }

  /**
   * Places the camera and animates the scene. Returns the runner's height in this scene.
   * phase: fall | intro | fight | won | cut
   */
  update(engine, dt, width, height) {
    const h = engine.hell;
    const p = engine.player;
    const time = engine.time;
    const t = h.t;
    if (this._trip !== h.trip) {
      this.reset();
      this._trip = h.trip;
    }
    const cam = this.camera;
    const aspect = width / Math.max(1, height);
    cam.aspect = aspect;
    let runnerY = 0;
    const tunnel = h.phase === 'cut';
    this.arena.visible = !tunnel;
    this.tunnelGroup.visible = tunnel;
    this.emberMat.uniforms.uTime.value = time;
    this.emberMat.uniforms.uRise.value = h.phase === 'fall' ? 5 : 1;
    this.emberMat.uniforms.uScale.value = height * 0.9;
    for (const m of [this.floorMat, this.rockMat, this.tunnelMat, this.portalMat]) m.uniforms.uTime.value = time;

    if (tunnel) {
      // the runner sprints down a black tunnel towards the light
      const k = Math.min(1, t / UNDERWORLD.cutSeconds);
      this.tunnelMat.uniforms.uScroll.value = -t * 22;
      this.exit.position.z = -128 + k * 70;
      this.exitMat.opacity = 0.5 + k * 0.5;
      this.exitMat.color.setRGB(1, 0.95, 0.84).multiplyScalar(1 + k * 3);
      cam.fov = 62;
      cam.position.set(Math.sin(time * 1.3) * 0.15, 1.9, 4.6);
      cam.lookAt(0, 1.4, -8);
      this.tunnelMat.uniforms.uCam.value.copy(cam.position);
      this.tunnelMat.uniforms.uFogFar.value = 60;
      this.lava.position.set(0, 1.6, -4);
      this.lava.intensity = 6;
      this.embers.visible = false;
      cam.updateProjectionMatrix();
      return { runnerX: 0, runnerY: 0, flash: k > 0.82 ? (k - 0.82) / 0.18 : 0 };
    }
    this.embers.visible = true;
    this.lava.intensity = 14;
    this.lava.position.set(p.x * 0.5, 0.6, -3);

    // demons
    const seen = new Set();
    for (const d of h.demons) {
      seen.add(d.id);
      this._demonModel(d).update(d, dt, time);
    }
    for (const [id, m] of this.demons) if (!seen.has(id)) {
      this.arena.remove(m.group);
      this.pool[m.type].push(m);
      this.demons.delete(id);
    }
    // lane danger strips
    for (let i = 0; i < 3; i++) {
      let k = 0;
      let len = 1;
      for (const d of h.demons) {
        if (d.lane !== i - 1) continue;
        if (d.state === 'windup') {
          k = Math.max(k, 0.25 + 0.75 * Math.min(1, d.t / Math.max(0.01, d.dur)));
          len = Math.max(len, d.z);
        } else if (d.struck > 0) {
          k = Math.max(k, d.struck / 0.3);
          len = Math.max(len, d.z);
        }
      }
      this.danger[i].scale.y = len;
      this.danger[i].position.z = -len / 2;
      this.dangerMat[i].opacity = k * (0.55 + 0.2 * Math.sin(time * 30));
    }
    // portal opens when the way out is earned
    const open = h.phase === 'won' ? Math.min(1, t / 1.0) : 0;
    this.portalMat.uniforms.uOpen.value += (open - this.portalMat.uniforms.uOpen.value) * Math.min(1, dt * 6);
    this.portalRing.material.color.setRGB(1, 0.35 + open * 0.6, 0.06 + open * 0.6).multiplyScalar(2 + open * 2);

    // attack effects
    const sw = h.swing;
    if (sw && sw.seq !== this.lastSwing) {
      this.lastSwing = sw.seq;
      this.fxT = 0;
      this.fxRanged = h.weapon.kind === 'ranged';
      this.fxColor = new THREE.Color(h.weapon.color);
      this.fxHeavy = sw.heavy;
      this.fxX = p.x;
      // tracer reaches the first demon in the lane (or the dark)
      let reach = 30;
      for (const d of h.demons) if (d.state !== 'dead' && d.lane === p.lane && d.z < reach) reach = d.z;
      this.fxReach = reach;
    }
    this.fxT += dt;
    const fk = Math.max(0, 1 - this.fxT / 0.16);
    if (this.fxRanged) {
      this.slashMat.opacity = 0;
      this.tracerMat.opacity = fk * 0.95;
      this.tracerMat.color.copy(this.fxColor || this.tracerMat.color).multiplyScalar(2.5);
      this.tracer.scale.set(this.fxHeavy ? 3 : 1.4, this.fxHeavy ? 3 : 1.4, Math.max(0.1, this.fxReach - 0.6));
      this.tracer.position.set(this.fxX + 0.18, 1.25, -(0.6 + this.fxReach) / 2);
    } else {
      this.tracerMat.opacity = 0;
      this.slashMat.opacity = fk * (this.fxHeavy ? 0.6 : 0.42);
      if (this.fxColor) this.slashMat.color.copy(this.fxColor).multiplyScalar(1.6);
      const big = h.weapon.wide ? 2.4 : h.weapon.id === 'spear' ? 1.0 : 1.2;
      this.slash.scale.set(big * 0.8 * (this.fxHeavy ? 1.3 : 1), (h.weapon.id === 'spear' ? 2.6 : 1.1) * (this.fxHeavy ? 1.25 : 1), 1);
      this.slash.position.set(this.fxX, 1.15, -0.9);
      this.slash.rotation.z = (sw ? sw.step - 1 : 0) * 0.5;
    }

    // camera
    const fightCam = this._fightCam || (this._fightCam = { pos: new THREE.Vector3(), look: new THREE.Vector3() });
    const vfovFor = (hfovDeg) => THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(hfovDeg) / 2) / aspect));
    const fightFov = THREE.MathUtils.clamp(vfovFor(aspect < 1 ? 64 : 70), 42, 92);
    const fx = p.x * 0.35;
    fightCam.pos.set(fx, aspect < 1 ? 2.7 : 2.4, aspect < 1 ? 4.6 : 4.0);
    fightCam.look.set(fx, 1.0, -3.5);
    if (h.phase === 'fall') {
      // plunging down a dark shaft; the glowing arena floor rushes up
      const k = Math.min(1, t / UNDERWORLD.fallSeconds);
      runnerY = 26 * Math.pow(1 - k, 1.6);
      cam.position.set(fx + Math.sin(time * 9) * 0.08 * (1 - k), runnerY + 3.8, 4.2);
      cam.lookAt(fx, runnerY - 3, -1.5);
      cam.fov = 70;
    } else if (h.phase === 'intro') {
      const k = Math.min(1, t / 0.9);
      const e = k * k * (3 - 2 * k);
      cam.position.set(fx, THREE.MathUtils.lerp(3.8, fightCam.pos.y, e), THREE.MathUtils.lerp(4.2, fightCam.pos.z, e));
      this._v.set(fx, THREE.MathUtils.lerp(-3, 0.9, e), THREE.MathUtils.lerp(-1.5, -4, e));
      cam.lookAt(this._v);
      cam.fov = THREE.MathUtils.lerp(70, fightFov, e);
    } else {
      // fight / won: steady, the whole three-lane arena in view
      const push = h.phase === 'won' ? Math.min(1, t / 1.1) : 0;
      cam.position.copy(fightCam.pos);
      cam.position.z -= push * 1.5;
      cam.position.y -= push * 0.6;
      cam.lookAt(fightCam.look.x, fightCam.look.y + push * 1.2, fightCam.look.z - push * 8);
      cam.fov = fightFov;
    }
    const shake = engine.shakeIntensity * 0.12;
    if (shake > 0.002) {
      cam.position.x += Math.sin(time * 67) * shake;
      cam.position.y += Math.cos(time * 53) * shake * 0.7;
    }
    cam.updateProjectionMatrix();
    for (const m of [this.floorMat, this.rockMat]) m.uniforms.uCam.value.copy(cam.position);
    return { runnerX: p.x, runnerY, flash: 0 };
  }
}
