import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { DEMON_TYPES, ENEMY_TYPES, HELL, HELL_POWERS, TOWER, UNDERWORLD, WEAPON_BY_ID } from '../config.js';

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
uniform float uTime; uniform vec3 uFog; uniform float uFogFar; uniform vec3 uCam; uniform float uRadius;
varying vec3 vW; varying vec3 vN; varying vec2 vUv;
${NOISE_GLSL}
void main() {
  vec2 p = vW.xz;
  float r = length(p);
  float lava = smoothstep(uRadius - 0.1, uRadius + 0.9, r);
  float c = cracks(p * 0.5);
  float c2 = cracks(p * 1.5 + 3.1);
  float pulse = 0.75 + 0.25 * sin(uTime * 2.2 + p.x * 0.7 + p.y * 0.4);
  vec3 rock = vec3(0.06, 0.04, 0.036) * (0.7 + 0.6 * noise3(vec3(p * 2.0, 0.0)));
  vec3 glow = vec3(1.0, 0.36, 0.06) * ((1.0 - smoothstep(0.0, 0.05, c)) * 0.6 + (1.0 - smoothstep(0.0, 0.025, c2)) * 0.15) * pulse;
  // a rune ring near the edge and a sigil in the middle
  float ring = (1.0 - smoothstep(0.0, 0.07, abs(r - (uRadius - 1.4)))) + (1.0 - smoothstep(0.0, 0.05, abs(r - 4.0))) * 0.7;
  float spokes = (1.0 - smoothstep(0.0, 0.04, abs(fract(atan(p.x, p.y) * 0.954 + 0.5) - 0.5) * r * 0.2)) * step(r, 4.0) * 0.5;
  vec3 col = rock + glow + vec3(1.0, 0.45, 0.12) * (ring + spokes) * (0.55 + 0.2 * pulse);
  float flow = noise3(vec3(p.x * 0.5, p.y * 0.5 + uTime * 0.5, uTime * 0.2));
  vec3 lavaCol = mix(vec3(0.9, 0.18, 0.02), vec3(1.6, 0.9, 0.25), smoothstep(0.35, 0.9, flow));
  col = mix(col, lavaCol, lava);
  col += vec3(1.0, 0.4, 0.05) * (1.0 - smoothstep(0.0, 0.45, abs(r - uRadius))) * 1.3;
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
uniform float uTime; uniform float uOpen; uniform float uPull;
varying vec3 vW; varying vec3 vN; varying vec2 vUv;
${NOISE_GLSL}
void main() {
  // a vortex: spiral arms of fire winding into a tunnel of light; dormant it only smoulders
  vec2 c = vUv - 0.5;
  float r = length(c) * 2.0;
  float a = atan(c.y, c.x);
  float spin = uTime * (0.6 + 2.6 * uOpen + 2.0 * uPull);
  float arms = 0.5 + 0.5 * sin(a * 4.0 + log(max(r, 0.02)) * 7.0 - spin * 2.0);
  float n = noise3(vec3(a * 2.0 + spin - r * 5.0, r * 4.0, uTime * 0.5));
  float swirl = clamp(arms * 0.65 + n * 0.55, 0.0, 1.0);
  // dark red spiral arms over a black void; open, a white-gold tunnel of light burns in the middle
  vec3 voidCol = vec3(0.03, 0.0, 0.0);
  vec3 fire = mix(vec3(0.35, 0.03, 0.0), vec3(1.0, 0.42, 0.08), swirl);
  vec3 light = vec3(1.15, 0.98, 0.72);
  float core = smoothstep(0.6, 0.0, r);
  vec3 dormant = mix(voidCol, fire * 0.5, swirl * 0.8);
  vec3 open = mix(mix(voidCol, fire, 0.35 + 0.65 * swirl), light, core * core * 0.95 + swirl * core * 0.3);
  open += vec3(1.0, 0.6, 0.25) * pow(1.0 - smoothstep(0.0, 0.07, abs(r - 0.92)), 2.0) * 0.6; // hot rim
  vec3 col = mix(dormant, open, uOpen);
  float alpha = (1.0 - smoothstep(0.92, 1.0, r)) * (0.75 + 0.25 * uOpen);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// the seal on the floor under the portal: two rune rings turning opposite ways
const SEAL_FRAG = /* glsl */ `
uniform float uTime; uniform float uOpen;
varying vec3 vW; varying vec3 vN; varying vec2 vUv;
void main() {
  vec2 c = vUv - 0.5;
  float r = length(c) * 2.0;
  float a = atan(c.y, c.x);
  float ring1 = 1.0 - smoothstep(0.0, 0.025, abs(r - 0.92));
  float ring2 = 1.0 - smoothstep(0.0, 0.02, abs(r - 0.62));
  float runes1 = step(0.55, fract((a + uTime * 0.35) * 9.549)) * step(abs(r - 0.78), 0.06) * step(0.3, fract((a + uTime * 0.35) * 2.0 * 9.549));
  float runes2 = step(0.6, fract((a - uTime * 0.5) * 6.366)) * step(abs(r - 0.48), 0.045);
  float spokes = (1.0 - smoothstep(0.0, 0.03, abs(fract(a * 0.955 + uTime * 0.05) - 0.5) - 0.47)) * step(r, 0.6) * step(0.2, r);
  float m = max(max(ring1, ring2), max(runes1, max(runes2, spokes * 0.6)));
  vec3 col = mix(vec3(1.4, 0.35, 0.05), vec3(2.2, 1.7, 1.0), uOpen) * m;
  float alpha = m * (0.25 + 0.75 * uOpen) * (1.0 - smoothstep(0.96, 1.0, r));
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// sparks spiralling into the open portal (all on the GPU: seed -> path)
const SPARK_VERT = /* glsl */ `
attribute vec3 aSeed; uniform float uTime; uniform float uOpen; uniform float uPull; uniform float uScale;
varying float vA;
void main() {
  float life = fract(aSeed.x + uTime * (0.35 + 0.5 * uPull));
  float r = mix(4.6, 0.15, life * life);
  float ang = aSeed.y * 6.2832 + life * (4.0 + aSeed.z * 3.0);
  vec3 p = vec3(cos(ang) * r, sin(ang) * r, (1.0 - life) * (aSeed.z - 0.5) * 1.5);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vA = uOpen * smoothstep(0.0, 0.15, life) * (1.0 - smoothstep(0.85, 1.0, life));
  gl_PointSize = clamp((0.07 + aSeed.z * 0.09) * uScale / max(1.0, -mv.z), 1.5, 14.0);
  gl_Position = projectionMatrix * mv;
}`;
const SPARK_FRAG = /* glsl */ `
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d) * vA;
  if (a < 0.02) discard;
  gl_FragColor = vec4(vec3(1.5, 1.05, 0.5) * a, a);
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
  } else if (id === 'infernal') {
    add(new THREE.CylinderGeometry(0.02, 0.02, 0.26, 8), std('#140a08', 0, 0.3, 0.8), 0, 0.02);
    add(new THREE.BoxGeometry(0.16, 0.025, 0.05), std('#3a1208', 0, 0.8, 0.3), 0, 0.16);
    add(new THREE.BoxGeometry(0.05, 0.86, 0.012), std('#120806', 0.2, 0.7, 0.3), 0, 0.6);
    add(new THREE.BoxGeometry(0.012, 0.86, 0.016), std('#ff5a1f', 3.6), 0.028, 0.6);
    add(new THREE.BoxGeometry(0.012, 0.86, 0.016), std('#ff5a1f', 3.6), -0.028, 0.6);
  } else if (id === 'lightbringer') {
    add(new THREE.CylinderGeometry(0.022, 0.022, 0.28, 8), std('#e8e0c8', 0, 0.9, 0.2), 0, 0.02);
    add(new THREE.TorusGeometry(0.08, 0.014, 8, 20), std('#ffd166', 2.4), 0, 0.17, 0, Math.PI / 2);
    add(new THREE.BoxGeometry(0.06, 1.05, 0.014), std('#fff8e6', 1.2, 0.95, 0.1), 0, 0.72);
    add(new THREE.OctahedronGeometry(0.05, 0), std('#fff2c4', 4), 0, 1.28);
  } else {
    return null; // fists: no model
  }
  // how it sits in the right hand: blades across the fist, guns along the hand (tuned on screenshots)
  g.userData.grip = id === 'pistol' || id === 'cannon' ? [-Math.PI / 2, 0, 0] : [Math.PI / 2, 0, 0];
  return g;
}

// ---------------------------------------------------------------- CC0 monsters (Hell 2.0)
const MONSTER_BASE = './monsters/';
const monsterCache = new Map();
// on-screen height (m) per enemy kind
const MONSTER_HEIGHT = { imp: 1.35, skeleton: 1.85, slime: 0.75, caster: 1.3, ghost: 1.6, charger: 1.55, brute: 2.9, shield: 1.95, bat: 1.0, drake: 3.0, wyrm: 4.0, maw: 4.6 };
const ROLE = [
  ['spawn', /spawn/i],
  ['death', /death/i],
  ['hit', /hit/i],
  ['cast', /bite_inplace|attack2/i],
  ['attack', /attack|bite_front/i],
  ['walk', /walk|running|flying/i],
  ['idle', /idle|flying/i],
];

/** Loads (once) a monster FBX; textures are redirected to our small WebP. */
export function loadMonster(model) {
  if (!monsterCache.has(model)) {
    const manager = new THREE.LoadingManager();
    manager.setURLModifier((url) => (/\.(png|jpe?g|tga|bmp)$/i.test(url) ? `${MONSTER_BASE}${model}.webp` : url));
    monsterCache.set(
      model,
      new Promise((resolve, reject) => {
        new FBXLoader(manager).load(
          `${MONSTER_BASE}${model}.fbx`,
          (obj) => {
            const box = new THREE.Box3().setFromObject(obj);
            const clips = {};
            for (const c of obj.animations) {
              const name = c.name.replace(/^.*\|/, '');
              for (const [role, re] of ROLE) {
                if (!clips[role] && re.test(name) && !(role === 'idle' && /walk|running/i.test(name))) clips[role] = c;
              }
            }
            obj.traverse((o) => {
              if (o.isMesh) {
                o.frustumCulled = false;
                o.castShadow = false;
              }
            });
            resolve({ obj, height: Math.max(0.01, box.max.y - box.min.y), minY: box.min.y, clips });
          },
          undefined,
          reject,
        );
      }),
    );
  }
  return monsterCache.get(model);
}

/** Starts loading every monster in the background (a little apart, so no frame takes the whole hit). */
export function preloadMonsters(wait = () => false) {
  const models = [...new Set(Object.values(ENEMY_TYPES).map((t) => t.model))];
  let i = 0;
  const next = () => {
    if (i >= models.length) return;
    if (wait()) {
      setTimeout(next, 400);
      return;
    }
    loadMonster(models[i++])
      .catch((err) => console.warn('[photon-drift] monster failed to load', err))
      .finally(() => setTimeout(next, 120));
  };
  next();
}

/** One monster on the field: the CC0 model repainted for hell, its animations and its overlays. */
class MonsterView {
  constructor(type, elite) {
    this.type = type;
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    this.mats = [];
    this.mixer = null;
    this.actions = {};
    this.current = null;
    this.loaded = false;
    this.elite = elite;
    this.base = new THREE.Color(elite ? '#ffb020' : '#8a0f00');
    // health bar (turned to the camera each frame)
    this.bar = new THREE.Group();
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.09), new THREE.MeshBasicMaterial({ color: 0x1a0505, transparent: true, opacity: 0.85, depthWrite: false }));
    this.fill = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.09), new THREE.MeshBasicMaterial({ color: new THREE.Color(elite ? '#ffd166' : '#ff3b1f').multiplyScalar(1.6), toneMapped: false, transparent: true, depthWrite: false }));
    this.fill.position.z = 0.002;
    this.bar.add(bg, this.fill);
    this.group.add(this.bar);
    // the tell: a red ring on the floor that fills up as it winds up
    this.dangerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff1a00'), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.danger = new THREE.Mesh(new THREE.RingGeometry(0.2, 1, 40), this.dangerMat);
    this.danger.rotation.x = -Math.PI / 2;
    this.danger.position.y = 0.04;
    this.group.add(this.danger);
    if (type.shield) {
      const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 18), new THREE.MeshStandardMaterial({ color: '#4a3a30', metalness: 0.6, roughness: 0.4, emissive: new THREE.Color('#ff3b1f'), emissiveIntensity: 0.15 }));
      shield.rotation.x = Math.PI / 2;
      shield.position.set(0.25, 1.05, 0.42);
      this.shield = shield;
      this.body.add(shield);
    }
    const h = MONSTER_HEIGHT[type.id] || 1.5;
    this.height = h;
    loadMonster(type.model).then((src) => {
      const inst = cloneSkinned(src.obj);
      const s = h / src.height;
      inst.scale.setScalar(s);
      inst.position.y = -src.minY * s;
      inst.traverse((o) => {
        if (!o.isMesh) return;
        const list = Array.isArray(o.material) ? o.material : [o.material];
        const cloned = list.map((m) => {
          const c = m.clone();
          if (c.color) c.color.multiplyScalar(0.8).lerp(new THREE.Color('#5a0d06'), 0.25);
          if ('emissive' in c) {
            c.emissive = this.base.clone();
            c.emissiveIntensity = elite ? 0.45 : 0.18;
          }
          c.transparent = true;
          this.mats.push(c);
          return c;
        });
        o.material = Array.isArray(o.material) ? cloned : cloned[0];
      });
      this.body.add(inst);
      this.mixer = new THREE.AnimationMixer(inst);
      for (const [role, clip] of Object.entries(src.clips)) {
        const act = this.mixer.clipAction(clip);
        if (role === 'death' || role === 'attack' || role === 'cast' || role === 'hit' || role === 'spawn') {
          act.setLoop(THREE.LoopOnce, 1);
          act.clampWhenFinished = true;
        }
        this.actions[role] = act;
      }
      this.loaded = true;
    });
  }

  play(role, fade = 0.15, restart = false) {
    const a = this.actions[role] || (role === 'cast' ? this.actions.attack : role === 'spawn' ? this.actions.idle : role === 'hit' ? null : this.actions.idle);
    if (!a) return;
    if (this.current === a && !restart) return;
    a.reset().setEffectiveWeight(1).play();
    if (this.current && this.current !== a) this.current.crossFadeTo(a, fade, false);
    this.current = a;
  }

  update(en, dt, time, cam, frozen) {
    const t = en.type;
    const g = this.group;
    g.position.set(en.x, en.y || 0, -en.z);
    this.body.rotation.y = Math.PI - en.face;
    let glow = 0;
    let lift = 0;
    let fade = 1;
    if (this.loaded) {
      switch (en.state) {
        case 'rise':
          this.play('spawn', 0.05);
          lift = t.rise ? 0 : -(1 - Math.min(1, en.t / Math.max(0.01, en.dur))) * this.height;
          break;
        case 'idle':
          this.play('walk', 0.3);
          if (this.current) this.current.timeScale = 0.45;
          break;
        case 'chase':
        case 'blink':
        case 'recover':
          this.play('walk', 0.2);
          if (this.current) this.current.timeScale = 1.1;
          break;
        case 'charge':
          this.play('walk', 0.1);
          if (this.current) this.current.timeScale = 2.2;
          break;
        case 'windup': {
          // the attack plays slowly so the blow lands as the wind-up ends
          const role = t.ranged ? 'cast' : 'attack';
          if (this.current !== (this.actions[role] || this.actions.attack)) {
            this.play(role, 0.08, true);
            const clip = this.current && this.current.getClip();
            if (clip) this.current.timeScale = (clip.duration * 0.55) / Math.max(0.2, en.dur);
          }
          glow = 0.35 + 0.65 * Math.min(1, en.t / Math.max(0.01, en.dur));
          break;
        }
        case 'stagger':
        case 'knock':
          if (this.actions.hit) this.play('hit', 0.05, en.t < dt * 1.5);
          if (en.state === 'knock') this.body.rotation.x = -0.9 * Math.min(1, en.t * 6);
          break;
        case 'dead':
          this.play('death', 0.08);
          fade = 1 - Math.max(0, (en.t - 0.9) / 0.4);
          lift = -Math.max(0, en.t - 0.9) * 0.8;
          break;
        default:
          break;
      }
      if (en.state !== 'knock') this.body.rotation.x = 0;
      if (en.state === 'windup' || en.struck > 0) {
        // after the strike the clip finishes at normal speed
      } else if (this.current && this.current === this.actions.attack && en.state !== 'windup') this.current.timeScale = 1;
      if (this.mixer && !frozen) this.mixer.update(dt);
    }
    if (t.blink && en.state === 'blink') fade = Math.abs(Math.cos((en.t / Math.max(0.01, en.dur)) * Math.PI));
    this.body.position.y = lift + (t.flying ? Math.sin(time * 3 + en.id) * 0.15 : 0);
    // colours: wind-up burns red, a hit flashes white, freeze turns them to ice, elites glow gold
    for (const m of this.mats) {
      if (!('emissive' in m)) continue;
      if (frozen) {
        m.emissive.setRGB(0.3, 0.7, 1.0);
        m.emissiveIntensity = 0.7;
      } else if (en.flash > 0) {
        m.emissive.setRGB(1, 1, 1);
        m.emissiveIntensity = 1.2 * (en.flash / 0.16);
      } else if (glow > 0) {
        m.emissive.setRGB(1, 0.12, 0.02);
        m.emissiveIntensity = glow * 1.4;
      } else {
        m.emissive.copy(this.base);
        m.emissiveIntensity = this.elite ? 0.45 : 0.18;
      }
      m.opacity = fade;
    }
    // the floor tell
    const reach = t.ranged ? 1.2 : t.reach + 0.4;
    this.danger.scale.setScalar(reach);
    this.dangerMat.opacity = en.state === 'windup' ? 0.25 + 0.55 * Math.min(1, en.t / Math.max(0.01, en.dur)) : en.state === 'charge' ? 0.6 : 0;
    // health bar
    const hp = Math.max(0, en.hp / Math.max(1, en.maxHp));
    this.bar.visible = en.state !== 'dead' && en.state !== 'rise' && hp < 1;
    this.fill.scale.x = Math.max(0.001, hp);
    this.fill.position.x = -0.45 * (1 - hp);
    this.bar.position.y = this.height + 0.35 + (en.y || 0);
    this.bar.quaternion.copy(cam.quaternion);
  }

  dispose() {
    if (this.mixer) this.mixer.stopAllAction();
  }
}

// ---------------------------------------------------------------- the scene
export class HellScene {
  constructor() {
    const scene = (this.scene = new THREE.Scene());
    this.fogColor = new THREE.Color('#1a0202');
    scene.background = this.fogColor;
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 220);
    this.hemi = new THREE.HemisphereLight(0xffa07a, 0x2a0505, 1.35);
    this.key = new THREE.DirectionalLight(0xffe0c0, 2.0);
    this.key.position.set(4, 10, 8);
    this.lava = new THREE.PointLight(0xff5a10, 18, 26, 1.5);
    this.lava.position.set(0, 1.2, 0);
    scene.add(this.hemi, this.key, this.lava);
    const common = () => ({ uTime: { value: 0 }, uFog: { value: this.fogColor }, uFogFar: { value: 70 }, uCam: { value: new THREE.Vector3() } });
    this.floorMat = new THREE.ShaderMaterial({ uniforms: { ...common(), uRadius: { value: HELL.arenaRadius } }, vertexShader: WORLD_VERT, fragmentShader: FLOOR_FRAG });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(110, 110), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    this.arena = new THREE.Group();
    this.arena.add(floor);
    this.rockMat = new THREE.ShaderMaterial({ uniforms: { ...common(), uScroll: { value: 0 }, uTunnel: { value: 0 } }, vertexShader: WORLD_VERT, fragmentShader: ROCK_FRAG, side: THREE.BackSide });
    const cave = new THREE.Mesh(new THREE.CylinderGeometry(40, 44, 44, 48, 1, true), this.rockMat);
    cave.position.set(0, 16, 0);
    this.arena.add(cave);
    this.spireMat = new THREE.ShaderMaterial({ uniforms: this.rockMat.uniforms, vertexShader: WORLD_VERT, fragmentShader: ROCK_FRAG });
    const spireGeo = new THREE.ConeGeometry(1, 1, 7);
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2 + (i % 3) * 0.13;
      const r = 31 + (i % 4) * 2.5;
      const m = new THREE.Mesh(spireGeo, this.spireMat);
      const h = 7 + ((i * 37) % 9);
      m.scale.set(1.6 + (i % 3) * 0.5, h, 1.6 + (i % 2) * 0.6);
      m.position.set(Math.sin(ang) * r, h / 2 - 0.5, -Math.cos(ang) * r);
      this.arena.add(m);
    }
    // pillars (from the layout of each fight)
    this.pillarGeo = new THREE.CylinderGeometry(1, 1.15, 5, 10);
    this.pillars = [];
    // the exit portal at the far side, lit when the way out opens
    // The exit portal 2.0: a basalt gate with a fire ring, a vortex, orbiting rune stones, a seal on
    // the floor and sparks drawn in. It wakes with a burst when the last demon falls.
    this.portalGroup = new THREE.Group();
    // normal blending: added on top of the bright lava it only bloomed into a white cloud
    this.portalMat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uOpen: { value: 0 }, uPull: { value: 0 } }, vertexShader: WORLD_VERT, fragmentShader: PORTAL_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.portal = new THREE.Mesh(new THREE.CircleGeometry(2.7, 64), this.portalMat);
    this.portal.position.y = 3;
    this.portalRingMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff5a10').multiplyScalar(2), toneMapped: false });
    this.portalRing = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.2, 10, 64), this.portalRingMat);
    this.portalRing.position.y = 3;
    const gate = new THREE.Group();
    for (const s of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 6.6, 7), this.spireMat);
      col.position.set(s * 3.55, 3.1, -0.2);
      gate.add(col);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.1, 7), this.spireMat);
      cap.position.set(s * 3.55, 6.95, -0.2);
      gate.add(cap);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.7, 1.0), this.spireMat);
    lintel.position.set(0, 6.25, -0.25);
    lintel.rotation.z = 0.03;
    gate.add(lintel);
    this.runeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a1a').multiplyScalar(2), toneMapped: false });
    this.runes = Array.from({ length: 10 }, () => {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), this.runeMat);
      gate.add(m);
      return m;
    });
    this.sealMat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uOpen: { value: 0 } }, vertexShader: WORLD_VERT, fragmentShader: SEAL_FRAG, ...ADD });
    this.seal = new THREE.Mesh(new THREE.CircleGeometry(4.4, 64), this.sealMat);
    this.seal.rotation.x = -Math.PI / 2;
    this.seal.position.set(0, 0.06, 1.6);
    const sparkN = 140;
    const sparkSeed = new Float32Array(sparkN * 3);
    for (let i = 0; i < sparkN * 3; i++) sparkSeed[i] = Math.random();
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sparkN * 3), 3));
    sg.setAttribute('aSeed', new THREE.BufferAttribute(sparkSeed, 3));
    this.sparkMat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uOpen: { value: 0 }, uPull: { value: 0 }, uScale: { value: 300 } }, vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG, ...ADD });
    this.sparks = new THREE.Points(sg, this.sparkMat);
    this.sparks.position.set(0, 3, 0.1);
    this.sparks.frustumCulled = false;
    this.beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb36a'), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.0, 30, 20, 1, true), this.beamMat);
    this.beam.position.set(0, 16, 1.2);
    this.shockMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd27a').multiplyScalar(2), transparent: true, opacity: 0, side: THREE.DoubleSide, ...ADD });
    this.shock = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), this.shockMat);
    this.shock.rotation.x = -Math.PI / 2;
    this.shock.position.set(0, 0.1, 1.6);
    this.portalGroup.add(gate, this.portal, this.portalRing, this.seal, this.sparks, this.beam, this.shock);
    this.arena.add(this.portalGroup);
    this.openT = 9; // seconds since the portal woke (9 = long ago / closed)
    this.wasOpen = false;
    // a path of light on the floor that flows from you to the open portal
    const chev = new THREE.Shape();
    chev.moveTo(-0.45, -0.2);
    chev.lineTo(0, 0.25);
    chev.lineTo(0.45, -0.2);
    chev.lineTo(0.45, 0.02);
    chev.lineTo(0, 0.47);
    chev.lineTo(-0.45, 0.02);
    chev.lineTo(-0.45, -0.2);
    const chevGeo = new THREE.ShapeGeometry(chev);
    chevGeo.rotateX(-Math.PI / 2);
    this.guideMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd27a').multiplyScalar(2), transparent: true, opacity: 0.85, side: THREE.DoubleSide, ...ADD });
    this.guide = new THREE.InstancedMesh(chevGeo, this.guideMat, 18);
    this.guide.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.guide.count = 0;
    this.guide.frustumCulled = false;
    this.arena.add(this.guide);
    this._gm = new THREE.Matrix4();
    this._gq = new THREE.Quaternion();
    this._gs = new THREE.Vector3();
    this._gp = new THREE.Vector3();
    // Hell Ground: the lift is a disc of light that carries you up a shaft of rings
    this.lift = new THREE.Group();
    this.liftMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe2a8').multiplyScalar(2.2), transparent: true, opacity: 0.9, side: THREE.DoubleSide, ...ADD });
    const disc = new THREE.Mesh(new THREE.RingGeometry(0.4, 1.9, 48), this.liftMat);
    disc.rotation.x = -Math.PI / 2;
    const discCore = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32), this.liftMat);
    discCore.rotation.x = -Math.PI / 2;
    this.liftRingMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd27a').multiplyScalar(2), transparent: true, opacity: 0.8, ...ADD });
    this.liftRings = Array.from({ length: 8 }, () => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.05, 6, 48), this.liftRingMat);
      m.rotation.x = Math.PI / 2;
      this.lift.add(m);
      return m;
    });
    this.liftBeamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc98a'), transparent: true, opacity: 0.08, side: THREE.DoubleSide, ...ADD });
    const liftBeam = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 40, 32, 1, true), this.liftBeamMat);
    liftBeam.position.y = 10;
    this.lift.add(disc, discCore, liftBeam);
    this.lift.visible = false;
    scene.add(this.lift);
    // first person: the weapon in view (third person shows the runner)
    this.camYaw = 0; // where the fight camera looks (engine angle: 0 = forward, clockwise)
    this.camPitch = 0;
    this.view = 'tpv';
    this.viewModel = null;
    this.viewModelId = null;
    this._vmQ = new THREE.Quaternion();
    this._vmV = new THREE.Vector3();
    scene.add(this.arena);

    // embers
    const N = 300;
    const pos = new Float32Array(N * 3);
    const seed = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * 36;
      pos[i * 3] = Math.sin(ang) * r;
      pos[i * 3 + 2] = Math.cos(ang) * r;
      seed.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
    }
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    eg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    this.emberMat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uRise: { value: 1 }, uScale: { value: 300 } }, vertexShader: EMBER_VERT, fragmentShader: EMBER_FRAG, ...ADD });
    this.embers = new THREE.Points(eg, this.emberMat);
    this.embers.frustumCulled = false;
    scene.add(this.embers);

    // the escape tunnel (cut scene)
    this.tunnelMat = new THREE.ShaderMaterial({ uniforms: { ...common(), uScroll: { value: 0 }, uTunnel: { value: 1 } }, vertexShader: WORLD_VERT, fragmentShader: ROCK_FRAG, side: THREE.BackSide });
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

    // attack effects: a slash arc (turned to your facing) and a tracer
    this.slashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, ...ADD });
    this.slashPivot = new THREE.Group();
    this.slash = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.3, 28, 1, Math.PI / 2 - 0.9, 1.8), this.slashMat);
    this.slash.rotation.x = -Math.PI / 2;
    this.slashPivot.add(this.slash);
    this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, ...ADD });
    this.tracer = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1), this.tracerMat);
    this.ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb35a'), transparent: true, opacity: 0, side: THREE.DoubleSide, ...ADD });
    this.slamRing = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 40), this.ringMat);
    this.slamRing.rotation.x = -Math.PI / 2;
    scene.add(this.slashPivot, this.tracer, this.slamRing);
    this.fxT = 1;
    this.lastSwing = 0;

    // fire bolts and pick-ups
    this.boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a1a').multiplyScalar(2.2), toneMapped: false });
    this.bolts = Array.from({ length: 24 }, () => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), this.boltMat);
      m.visible = false;
      scene.add(m);
      return m;
    });
    this.dropGeo = new THREE.OctahedronGeometry(0.32, 0);
    this.dropMeshes = [];
    this.weaponDrops = new Map(); // a boss's weapon (Hell Ground) floats over its glow: weapon id -> model

    this.views = new Map(); // enemy id -> MonsterView
    this._camPos = new THREE.Vector3(0, 8, 24);
    this._look = new THREE.Vector3();
    this._v = new THREE.Vector3();
    this.pauseLoads = false; // the renderer pauses monster loads while you run
    preloadMonsters(() => this.pauseLoads);
  }

  reset() {
    for (const [, v] of this.views) {
      this.arena.remove(v.group);
      v.dispose();
    }
    this.views.clear();
    this.lastSwing = 0;
    this.camYaw = 0;
    this.camPitch = 0;
    this.openT = 9;
    this.wasOpen = false;
  }

  /** Builds one hidden monster per model (after they load) so fights never compile a shader. */
  warmMonsters() {
    if (this.warmViews) return this.warmViews;
    const seen = new Set();
    this.warmViews = [];
    for (const t of Object.values(ENEMY_TYPES)) {
      if (seen.has(t.model)) continue;
      seen.add(t.model);
      const v = new MonsterView(t, false);
      v.group.position.set(0, -40, 0); // out of sight, under the floor
      this.arena.add(v.group);
      this.warmViews.push(v);
    }
    return this.warmViews;
  }

  /** Everything that is hidden until needed, shown for a compile pass (returns how to undo it). */
  showAllForCompile() {
    const hidden = [this.tunnelGroup, this.lift, this.bolts[0], this.guide, this.shock].filter((o) => o && !o.visible);
    for (const o of hidden) o.visible = true;
    return () => {
      for (const o of hidden) o.visible = false;
    };
  }

  /** Drag to turn the fight camera (yaw and a little pitch). */
  turnCamera(dYaw, dPitch = 0) {
    this.camYaw += dYaw;
    this.camPitch = Math.max(-0.35, Math.min(0.55, this.camPitch + dPitch));
  }

  setView(v) {
    this.view = v === 'fpv' ? 'fpv' : 'tpv';
  }

  _syncPillars(a) {
    if (this._pillarKey === a.layoutIndex) return;
    this._pillarKey = a.layoutIndex;
    for (const m of this.pillars) this.arena.remove(m);
    this.pillars = a.pillars.map((pl) => {
      const m = new THREE.Mesh(this.pillarGeo, this.spireMat);
      m.scale.set(pl.r, 1, pl.r);
      m.position.set(pl.x, 2.4, -pl.z);
      this.arena.add(m);
      return m;
    });
  }

  /** Places the camera and animates the scene. Returns where the runner stands in it. */
  update(engine, dt, width, height) {
    const h = engine.hell;
    const a = h.arena;
    const ap = a.p;
    const time = engine.time;
    const t = h.t;
    if (this._trip !== h.trip) {
      this.reset();
      this._trip = h.trip;
    }
    const cam = this.camera;
    const aspect = width / Math.max(1, height);
    cam.aspect = aspect;
    const tunnel = h.phase === 'cut';
    this.arena.visible = !tunnel;
    this.tunnelGroup.visible = tunnel;
    this.emberMat.uniforms.uTime.value = time;
    this.emberMat.uniforms.uRise.value = h.phase === 'fall' ? 5 : 1;
    this.emberMat.uniforms.uScale.value = height * 0.9;
    for (const m of [this.floorMat, this.rockMat, this.tunnelMat, this.portalMat, this.sealMat, this.sparkMat]) m.uniforms.uTime.value = time;
    this.sparkMat.uniforms.uScale.value = height * 0.9;
    let flash = 0;

    // Hell Ground: the higher you climb, the warmer and brighter the air (towards the light)
    const climb = h.tower && engine.tower ? Math.min(1, engine.tower.floor / 100) : 0;
    this.fogColor.setRGB(0.1 + climb * 0.16, 0.008 + climb * 0.09, 0.008 + climb * 0.03);
    this.hemi.intensity = 1.35 + climb * 0.6;
    if (tunnel) {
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
      for (const b of this.bolts) b.visible = false;
      cam.updateProjectionMatrix();
      // a flash as you go through the portal, and another as the tunnel spits you out
      const through = t < 0.35 ? (1 - t / 0.35) * 0.7 : 0;
      return { x: 0, y: 0, z: 0, face: 0, flash: Math.max(through, k > 0.82 ? (k - 0.82) / 0.18 : 0) };
    }
    this.embers.visible = true;
    this.lava.intensity = 18;
    this.lava.position.set(ap.x, 1.2, -ap.z);
    this._syncPillars(a);
    const frozen = a.freezeT > 0;

    // monsters
    const seen = new Set();
    let made = 0; // at most two new monsters a frame (they rise out of the ground anyway): no hitch when a wave appears
    for (const en of a.enemies) {
      seen.add(en.id);
      let v = this.views.get(en.id);
      if (!v) {
        if (made >= 2) continue;
        made++;
        v = new MonsterView(en.type, en.elite);
        this.views.set(en.id, v);
        this.arena.add(v.group);
      }
      v.update(en, dt, time, cam, frozen && en.state !== 'dead');
    }
    for (const [id, v] of this.views) {
      if (seen.has(id)) continue;
      this.arena.remove(v.group);
      v.dispose();
      this.views.delete(id);
    }

    // fire bolts
    for (let i = 0; i < this.bolts.length; i++) {
      const b = a.projectiles[i];
      const m = this.bolts[i];
      m.visible = Boolean(b);
      if (b) m.position.set(b.x, b.y, -b.z);
    }
    // pick-ups
    while (this.dropMeshes.length < a.drops.length) {
      const m = new THREE.Mesh(this.dropGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
      this.arena.add(m);
      this.dropMeshes.push(m);
    }
    for (const w of this.weaponDrops.values()) w.visible = false;
    for (let i = 0; i < this.dropMeshes.length; i++) {
      const d = a.drops[i];
      const m = this.dropMeshes[i];
      m.visible = Boolean(d);
      if (!d) continue;
      // cells are green, power-ups wear their colour, a boss's weapon glows gold with the weapon over it
      const weapon = d.kind === 'weapon' ? WEAPON_BY_ID[d.weapon] : null;
      const power = d.kind === 'power' ? HELL_POWERS[d.power] : null;
      const color = d.kind === 'cell' ? '#39ff14' : weapon ? '#ffd166' : power ? power.color : '#ffffff';
      m.material.color.set(color).multiplyScalar(2);
      const bob = Math.sin(time * 4 + d.id) * 0.12;
      m.position.set(d.x, (weapon ? 0.35 : 0.7) + bob, -d.z);
      m.rotation.y = time * 2.5;
      m.scale.setScalar(weapon ? 1.5 : 1);
      if (weapon) {
        let model = this.weaponDrops.get(weapon.id);
        if (model === undefined) {
          model = buildWeapon(weapon.id);
          if (model) {
            model.scale.setScalar(1.6);
            this.arena.add(model);
          }
          this.weaponDrops.set(weapon.id, model);
        }
        if (model) {
          model.visible = true;
          model.position.set(d.x, 1.1 + bob, -d.z);
          model.rotation.set(0.35, time * 1.8, 0);
        }
      }
    }

    // the exit
    const open = a.exitOpen ? 1 : 0;
    if (open && !this.wasOpen) {
      this.openT = 0; // the last demon fell: the portal wakes
      flash = 0.45;
    }
    this.wasOpen = Boolean(open);
    this.openT += dt;
    this.portalGroup.position.set(a.exit.x, 0, -a.exit.z - 1.2);
    const toExit = Math.hypot(a.exit.x - ap.x, a.exit.z - ap.z);
    const pull = open ? Math.max(0, 1 - toExit / 6) : 0;
    const ou = this.portalMat.uniforms;
    ou.uOpen.value += (open - ou.uOpen.value) * Math.min(1, dt * 3);
    ou.uPull.value += (pull - ou.uPull.value) * Math.min(1, dt * 4);
    this.sealMat.uniforms.uOpen.value = ou.uOpen.value;
    this.sparkMat.uniforms.uOpen.value = ou.uOpen.value;
    this.sparkMat.uniforms.uPull.value = ou.uPull.value;
    // the ring pops open with an overshoot, then breathes; faster when you are close
    const pop = this.openT < 0.9 ? 1 + 0.35 * Math.sin((this.openT / 0.9) * Math.PI) * (1 - this.openT / 0.9) : 1;
    const ringScale = (0.82 + 0.18 * ou.uOpen.value) * pop * (1 + 0.03 * Math.sin(time * (3 + pull * 6)));
    this.portalRing.scale.setScalar(ringScale);
    this.portal.scale.setScalar(ringScale);
    this.portalRing.rotation.z = time * (0.3 + pull);
    this.portalRingMat.color.setRGB(1, 0.35 + open * 0.5, 0.06 + open * 0.3).multiplyScalar(1.3 + open * 0.9 + pull * 0.6);
    this.runeMat.color.setRGB(1, 0.45 + 0.4 * ou.uOpen.value, 0.1 + 0.3 * ou.uOpen.value).multiplyScalar(1.2 + ou.uOpen.value * 0.7);
    this.portalGroup.visible = h.phase !== 'lift'; // you have gone through it
    this.runes.forEach((m, i) => {
      const ang = (i / this.runes.length) * Math.PI * 2 + time * (0.4 + 1.6 * ou.uOpen.value + pull * 2);
      const rr = 3.45 + 0.12 * Math.sin(time * 2 + i);
      m.position.set(Math.cos(ang) * rr, 3 + Math.sin(ang) * rr, 0.15);
      m.rotation.set(time * 2 + i, time * 3, 0);
    });
    this.beamMat.opacity = ou.uOpen.value * (0.07 + 0.03 * Math.sin(time * 5) + pull * 0.05);
    // the shockwave across the floor when it wakes
    const sk = Math.min(1, this.openT / 0.8);
    this.shock.scale.setScalar(1 + sk * 13);
    this.shockMat.opacity = this.openT < 0.8 ? (1 - sk) * 0.9 : 0;
    // the path of light from you to the portal
    let gn = 0;
    if (open && h.phase === 'won' && toExit > 2.6) {
      const dx = (a.exit.x - ap.x) / toExit;
      const dz = (a.exit.z - ap.z) / toExit;
      this._gq.setFromAxisAngle(this._gp.set(0, 1, 0), Math.atan2(dx, dz) + Math.PI);
      const step = 1.5;
      const flow = (time * 3) % step;
      for (let s = 1.2 + flow; s < toExit - 2 && gn < 18; s += step) {
        const fade = Math.min(1, s / 2.5) * Math.min(1, (toExit - 2 - s) / 2.5);
        this._gs.setScalar(0.65 + 0.35 * fade);
        this._gm.compose(this._gp.set(ap.x + dx * s, 0.07, -(ap.z + dz * s)), this._gq, this._gs);
        this.guide.setMatrixAt(gn++, this._gm);
      }
    }
    this.guide.count = gn;
    this.guide.instanceMatrix.needsUpdate = true;
    this.guideMat.opacity = 0.55 + 0.3 * Math.sin(time * 6);

    // attack effects
    const sw = ap.swing;
    if (sw && sw.seq !== this.lastSwing) {
      this.lastSwing = sw.seq;
      this.fxT = 0;
      this.fxKind = sw.kind;
      this.fxRanged = a.weapon.kind === 'ranged' && (sw.kind === 'light' || sw.kind === 'heavy');
      this.fxColor = new THREE.Color(a.weapon.color);
      this.fxFace = ap.face;
      const target = a.enemies.find((en) => en.id === sw.target);
      this.fxFrom = new THREE.Vector3(ap.x, 1.25, -ap.z);
      this.fxTo = target ? new THREE.Vector3(target.x, 1.0 * (target.type.scale || 1), -target.z) : new THREE.Vector3(ap.x + Math.sin(ap.face) * 20, 1.2, -(ap.z + Math.cos(ap.face) * 20));
    }
    this.fxT += dt;
    const fk = Math.max(0, 1 - this.fxT / 0.16);
    if (this.fxRanged) {
      this.slashMat.opacity = 0;
      this.tracerMat.opacity = fk * 0.95;
      this.tracerMat.color.copy(this.fxColor).multiplyScalar(2.5);
      const len = this.fxFrom.distanceTo(this.fxTo);
      this.tracer.position.copy(this.fxFrom).lerp(this.fxTo, 0.5);
      this.tracer.lookAt(this.fxTo);
      this.tracer.scale.set(this.fxKind === 'heavy' ? 3 : 1.4, this.fxKind === 'heavy' ? 3 : 1.4, Math.max(0.1, len));
    } else {
      this.tracerMat.opacity = 0;
      this.slashMat.opacity = this.fxKind === 'slam' ? 0 : fk * (this.fxKind === 'heavy' ? 0.6 : 0.42);
      if (this.fxColor) this.slashMat.color.copy(this.fxColor).multiplyScalar(1.6);
      const reach = a.weapon.range * (this.fxKind === 'heavy' ? 1.25 : 1);
      this.slashPivot.position.set(ap.x, 1.1, -ap.z);
      this.slashPivot.rotation.y = -this.fxFace;
      this.slash.scale.setScalar(Math.max(0.8, reach * 0.75));
      this.slash.rotation.z = ((sw ? sw.step : 0) - 1) * 0.35;
    }
    // slam ring
    const slamK = this.fxKind === 'slam' && ap.y < 0.05 ? Math.max(0, 1 - this.fxT / 0.4) : 0;
    this.ringMat.opacity = slamK * 0.8;
    this.slamRing.position.set(ap.x, 0.06, -ap.z);
    this.slamRing.scale.setScalar(0.5 + (1 - slamK) * 2.4);

    // camera: fixed heading, behind and above the runner (the stick is screen-relative)
    const landscape = aspect >= 1;
    let runnerY = ap.y;
    const fpv = this.view === 'fpv' && (h.phase === 'fight' || h.phase === 'won');
    this.lift.visible = h.phase === 'lift';
    if (h.phase === 'lift') {
      // riding up to the next floor on a disc of light: rings rush down the shaft, the arena falls
      // away below, the camera circles you, and a flash carries you onto the next floor
      const k = Math.min(1, t / TOWER.liftSeconds);
      if (t < dt * 1.5) flash = 0.6; // through the portal
      this.arena.position.y = -k * k * 30;
      this.emberMat.uniforms.uRise.value = -4;
      runnerY = 0;
      this.lift.position.set(ap.x, 0.03, -ap.z);
      this.liftRings.forEach((m, i) => {
        const y = ((i * 3 - t * 16) % 24 + 24) % 24 - 4;
        m.position.y = y;
        m.scale.setScalar(1 + 0.15 * Math.sin(time * 4 + i));
      });
      this.liftRingMat.opacity = 0.75 * Math.min(1, t * 3);
      this.liftMat.opacity = 0.9 * (0.8 + 0.2 * Math.sin(time * 10));
      const orbit = this.camYaw + Math.PI + t * 0.9;
      cam.position.set(ap.x + Math.sin(orbit) * 5.5, 2.6 + k * 1.2, -(ap.z + Math.cos(orbit) * 5.5));
      cam.lookAt(ap.x, 1.3, -ap.z);
      cam.fov = 58;
      if (t > TOWER.liftSeconds - 0.3) flash = Math.max(flash, (t - (TOWER.liftSeconds - 0.3)) / 0.3);
    } else if (h.phase === 'fall') {
      this.arena.position.y = 0;
      const k = Math.min(1, t / UNDERWORLD.fallSeconds);
      runnerY = 26 * Math.pow(1 - k, 1.6);
      cam.position.set(ap.x + Math.sin(time * 9) * 0.08 * (1 - k), runnerY + 5.5, -ap.z + 6);
      cam.lookAt(ap.x, runnerY - 3, -ap.z - 2);
      cam.fov = 70;
    } else if (fpv) {
      // first person: eyes at head height, looking where you turn the camera
      this.arena.position.y = 0;
      const eye = 1.6 + ap.y;
      const cp = Math.cos(this.camPitch * 0.9);
      cam.position.set(ap.x, eye, -ap.z);
      this._camPos.copy(cam.position);
      this._look.set(ap.x + Math.sin(this.camYaw) * cp * 10, eye - Math.sin(this.camPitch * 0.9) * 10 - 0.6, -(ap.z + Math.cos(this.camYaw) * cp * 10));
      cam.lookAt(this._look);
      cam.fov = landscape ? 72 : 80;
    } else {
      // third person: behind you on an orbit you can turn (drag), tilted a little by the pitch
      this.arena.position.y = 0;
      const back = (landscape ? 8.6 : 12) * (1 - this.camPitch * 0.25);
      const up = (landscape ? 7.4 : 11) * (1 + this.camPitch * 0.9);
      const fx = Math.sin(this.camYaw);
      const fz = Math.cos(this.camYaw);
      this._v.set(ap.x - fx * back, up, -(ap.z - fz * back));
      const intro = h.phase === 'intro' ? Math.min(1, t / 0.9) : 1;
      const e = intro * intro * (3 - 2 * intro);
      if (h.phase === 'intro') this._camPos.set(ap.x - fx * (6 + (back - 6) * e), 5.5 + (up - 5.5) * e, -(ap.z - fz * (6 + (back - 6) * e)));
      else this._camPos.lerp(this._v, Math.min(1, dt * 9));
      cam.position.copy(this._camPos);
      const ahead = landscape ? 3.5 : 4.5;
      this._look.set(ap.x + fx * ahead, 0.8, -(ap.z + fz * ahead));
      cam.lookAt(this._look);
      cam.fov = (landscape ? 52 : 62) + pull * 5;
    }
    this._syncViewModel(fpv, a, ap, cam, time, dt);
    const shake = engine.shakeIntensity * 0.12;
    if (shake > 0.002) {
      cam.position.x += Math.sin(time * 67) * shake;
      cam.position.y += Math.cos(time * 53) * shake * 0.7;
    }
    cam.updateProjectionMatrix();
    for (const m of [this.floorMat, this.rockMat]) m.uniforms.uCam.value.copy(cam.position);
    return { x: ap.x, y: runnerY, z: ap.z, face: ap.face, flash, fpv };
  }

  /** First person: the weapon held in view, bobbing as you move and swinging with your attacks. */
  _syncViewModel(fpv, a, ap, cam, time, dt) {
    const id = fpv ? a.weapon.id : null;
    if (id !== this.viewModelId) {
      if (this.viewModel) this.scene.remove(this.viewModel);
      this.viewModel = null;
      this.viewModelId = id;
      if (id) {
        let model = id === 'fists' ? null : buildWeapon(id);
        if (!model) {
          // fists: two gloves
          model = new THREE.Group();
          const glove = new THREE.MeshStandardMaterial({ color: '#2a2d36', roughness: 0.6, emissive: new THREE.Color('#ff5a1f'), emissiveIntensity: 0.15 });
          for (const s of [-1, 1]) {
            const g = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.16), glove);
            g.position.set(s * 0.26, 0, 0);
            model.add(g);
          }
        }
        const holder = new THREE.Group();
        holder.add(model);
        if (id !== 'fists') model.rotation.set(-1.0, 0, 0.35);
        this.viewModel = holder;
        this.scene.add(holder);
      }
    }
    if (!this.viewModel) return;
    const speed = Math.hypot(ap.vx, ap.vz);
    const bob = Math.sin(time * 9) * 0.02 * Math.min(1, speed / 4);
    const sw = Math.max(0, 1 - this.fxT / 0.22);
    const swing = Math.sin(sw * Math.PI);
    const ranged = a.weapon.kind === 'ranged';
    // place it in camera space: right, down, forward
    this._vmV.set(ranged ? 0.22 : 0.3, -0.28 + bob + (ranged ? swing * 0.03 : swing * 0.06), -0.55 - (ranged ? -swing * 0.06 : swing * 0.12));
    this._vmV.applyQuaternion(cam.quaternion).add(cam.position);
    this.viewModel.position.copy(this._vmV);
    this.viewModel.quaternion.copy(cam.quaternion);
    this.viewModel.rotateZ(ranged ? 0 : -swing * 1.4);
    this.viewModel.rotateX(ranged ? swing * 0.35 : -swing * 0.5);
  }
}
