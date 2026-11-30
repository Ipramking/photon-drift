import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { EMOTES, EMOTE_BY_ID, FACE_PAINTS, RUNNERS, SKIN_TONES, defaultOutfit } from '../config.js';

const LOOPING_EMOTES = new Set(EMOTES.filter((e) => e.loop).map((e) => e.id));

// Human runners (milestone M3 + dressing room): CC0 Quaternius bodies + hair + animations
// built by scripts/build-runners.mjs into public/runners. Clothing is painted onto the body
// in a shader (regions measured in the T-pose bind space), so every outfit is customisable.

const BASE = './runners/';
const TARGET_HEIGHT = 1.5; // metres, sized against the 1.2 m hurdles and 0.92 m beam gap
// Where a held weapon sits in the right hand (hand_r bone space, metres / radians).
export const HAND_GRIP = { pos: [0, 0.07, 0.03], rot: [Math.PI / 2, 0, 0] };
const ARM_SPAN = { male: 0.93, female: 0.83 };
const BODY_HEIGHT = { male: 1.81, female: 1.77 };
// eye line in bind-pose metres (measured from the eye meshes): face paint is placed from it
const EYE_Y = { male: 1.699, female: 1.656 };

let loader = null;
const gltfCache = new Map();
const textureCache = new Map();
let clipsPromise = null;

/** Current outfit per runner (from the save) and every live instance, so changes apply everywhere. */
const outfits = {};
const instances = new Set();

function getLoader() {
  if (!loader) loader = new GLTFLoader();
  return loader;
}

function loadGltf(name) {
  if (!gltfCache.has(name)) {
    gltfCache.set(name, new Promise((resolve, reject) => getLoader().load(`${BASE}${name}.gltf`, resolve, undefined, reject)));
  }
  return gltfCache.get(name);
}

function loadTexture(file) {
  if (!textureCache.has(file)) {
    textureCache.set(file, new Promise((resolve, reject) => {
      new THREE.TextureLoader().load(`${BASE}${file}`, (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.flipY = false;
        resolve(t);
      }, undefined, reject);
    }));
  }
  return textureCache.get(file);
}

function loadClips() {
  if (!clipsPromise) {
    clipsPromise = fetch(`${BASE}anims.json`)
      .then((r) => r.json())
      .then((list) => new Map(list.map((json) => [json.name, THREE.AnimationClip.parse(json)])));
  }
  return clipsPromise;
}

export function getOutfit(runnerId) {
  return outfits[runnerId] || defaultOutfit(runnerId);
}

/** Sets a runner's outfit everywhere it is shown (run, lobby, dressing room). */
export function setOutfit(runnerId, outfit) {
  outfits[runnerId] = { ...defaultOutfit(runnerId), ...outfit };
  for (const inst of instances) if (inst.runnerId === runnerId) inst.applyOutfit(outfits[runnerId]);
}

export function setAllOutfits(map = {}) {
  for (const [id, o] of Object.entries(map)) if (RUNNERS[id]) setOutfit(id, o);
}

// ------------------------------------------------------------------ outfit shader

const REGION_GLSL = /* glsl */ `
uniform float uBodyH; uniform float uArmSpan;
uniform float uSleeve; uniform float uPants; uniform float uGloves; uniform float uBoots; uniform float uCollar;
// 0 skin, 1 top, 2 sleeve, 3 bottoms, 4 shoes, 5 gloves
float outfitRegion(vec3 p) {
  float h = p.y / uBodyH;
  float ax = abs(p.x);
  float wrist = uArmSpan * 0.79;
  if (ax > 0.2 && h > 0.66) {
    if (ax > wrist - 0.015) return uGloves > 0.5 ? 5.0 : 0.0;
    float sleeveEnd = uSleeve < 0.5 ? 0.205 : (uSleeve < 1.5 ? 0.36 : wrist);
    return ax < sleeveEnd ? 2.0 : 0.0;
  }
  float shoeTop = uBoots > 0.5 ? 0.135 : 0.062;
  if (h < shoeTop) return 4.0;
  if (h < 0.5) return h > (uPants > 0.5 ? shoeTop : 0.33) ? 3.0 : 0.0;
  if (h < (uCollar > 0.5 ? 0.838 : 0.806)) return 1.0;
  return 0.0;
}
`;

function makeOutfitUniforms(bodyKind) {
  return {
    uBodyH: { value: BODY_HEIGHT[bodyKind] || 1.8 },
    uArmSpan: { value: ARM_SPAN[bodyKind] || 0.9 },
    uSleeve: { value: 2 },
    uPants: { value: 1 },
    uGloves: { value: 0 },
    uBoots: { value: 0 },
    uCollar: { value: 0 },
    uPattern: { value: 1 },
    uTopColor: { value: new THREE.Color() },
    uBottomColor: { value: new THREE.Color() },
    uShoeColor: { value: new THREE.Color() },
    uGloveColor: { value: new THREE.Color() },
    uAccent: { value: new THREE.Color() },
    uAccentGlow: { value: 1 },
    uInflate: { value: 1 },
    uPaint: { value: 0 }, // face paint design (0 none), see FACE_PAINTS in config.js
    uPaintColor: { value: new THREE.Color('#111111') },
    uEyeY: { value: EYE_Y[bodyKind] || 1.68 },
  };
}

/** Rim glow (phase colour) for any runner material, plus the painted outfit for the body. */
function patchMaterial(material, rim, outfitUniforms) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = rim.color;
    shader.uniforms.uRimPower = rim.power;
    shader.uniforms.uOpacityMul = rim.opacity;
    shader.uniforms.uSelfLit = rim.selfLit;
    if (outfitUniforms) Object.assign(shader.uniforms, outfitUniforms);
    let vs = shader.vertexShader;
    let fs = shader.fragmentShader;
    if (outfitUniforms) {
      vs = vs
        .replace('#include <common>', `#include <common>\n${REGION_GLSL}\nuniform float uInflate;\nvarying vec3 vBindPos;\nvarying vec3 vBindNormal;`)
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
  vBindPos = position;
  vBindNormal = normal;
  float reg = outfitRegion(position);
  float puff = reg < 0.5 ? 0.0 : reg < 2.5 ? 0.011 : reg < 3.5 ? 0.008 : reg < 4.5 ? 0.016 : 0.006;
  transformed += normal * puff * uInflate;`
        );
      fs = fs
        .replace(
          '#include <common>',
          `#include <common>\n${REGION_GLSL}
uniform float uPattern; uniform vec3 uTopColor; uniform vec3 uBottomColor; uniform vec3 uShoeColor; uniform vec3 uGloveColor;
uniform vec3 uAccent; uniform float uAccentGlow;
uniform float uPaint; uniform vec3 uPaintColor; uniform float uEyeY;
varying vec3 vBindPos; varying vec3 vBindNormal;
float pAA; // the size of a pixel in face metres, taken once outside any branch (fast to compile everywhere)
float pFill(float d) { return 1.0 - smoothstep(-pAA, pAA, d); }
float pBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float pStar(vec2 p, float r) {
  const vec2 k1 = vec2(0.809016994375, -0.587785252292);
  const vec2 k2 = vec2(-k1.x, k1.y);
  p.x = abs(p.x);
  p -= 2.0 * max(dot(k1, p), 0.0) * k1;
  p -= 2.0 * max(dot(k2, p), 0.0) * k2;
  p.x = abs(p.x);
  p.y -= r;
  vec2 ba = 0.42 * vec2(-k1.y, k1.x) - vec2(0.0, 1.0);
  float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
  return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
}
float oHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float oLine(float v, float w) { float f = fwidth(v) + 1e-4; return 1.0 - smoothstep(w - f, w + f, abs(v)); }`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
  float oReg = outfitRegion(vBindPos);
  float oCloth = step(0.5, oReg);
  float oPipe = 0.0;
  float oPaintGlow = 0.0;
  vec2 f = vec2(vBindPos.x, vBindPos.y - uEyeY);
  pAA = length(fwidth(f)) * 0.75 + 1e-5;
  if (uPaint > 0.5 && oCloth < 0.5) {
    // face paint, in metres from the eye line: eyes at x = ±0.033, nose tip y = -0.04, mouth -0.075, chin -0.12
    float ax = abs(f.x);
    // the face only: stop at the jaw line (it rises towards the ears), not down the neck
    float front = smoothstep(0.12, 0.4, vBindNormal.z) * step(f.y, 0.085) * smoothstep(-0.118 + ax * 0.55, -0.11 + ax * 0.55, f.y) * (1.0 - smoothstep(0.068, 0.078, ax));
    float pm = 0.0;
    float glow = 0.0;
    vec3 pc = uPaintColor;
    float P = uPaint;
    if (P < 1.5) {
      pm = pFill(pBox(vec2(ax - 0.034, f.y + 0.023), vec2(0.015, 0.005)) - 0.002);                       // eye black
    } else if (P < 2.5) {
      float u = ax - 0.042;
      float v = f.y + 0.028 + u * 0.55;
      pm = pFill(max(min(abs(v) - 0.003, abs(v + 0.012) - 0.003), abs(u - 0.006) - 0.022));               // war stripes
    } else if (P < 3.5) {
      pm = pFill(pBox(vec2(f.x, f.y - 0.004), vec2(0.074, 0.012)) - 0.003);                              // bandit mask
    } else if (P < 4.5) {
      // tiger: three whiskers per cheek (unrolled), two brow chevrons, a black nose tip
      float t0 = clamp((ax - 0.044) / 0.028, 0.0, 1.0);
      float t1 = clamp((ax - 0.048) / 0.028, 0.0, 1.0);
      float t2 = clamp((ax - 0.052) / 0.028, 0.0, 1.0);
      pm = max(pm, pFill(abs(f.y + 0.026 - 0.0025 * sin(ax * 260.0)) - 0.0046 * t0) * step(0.02, t0));
      pm = max(pm, pFill(abs(f.y + 0.039 - 0.0025 * sin(ax * 260.0 + 1.0)) - 0.0046 * t1) * step(0.02, t1));
      pm = max(pm, pFill(abs(f.y + 0.052 - 0.0025 * sin(ax * 260.0 + 2.0)) - 0.0046 * t2) * step(0.02, t2));
      float ft = clamp(1.0 - ax / 0.024, 0.0, 1.0);
      pm = max(pm, pFill(abs(f.y - (0.058 - ax * 0.7)) - 0.003 * ft) * step(0.02, ft));
      pm = max(pm, pFill(abs(f.y - (0.042 - ax * 0.7)) - 0.0024 * ft) * step(0.02, ft) * step(0.006, ax));
      float nose = pFill(length(vec2(f.x, f.y + 0.041)) - 0.0065);
      pc = mix(pc, vec3(0.01), nose);
      pm = max(pm, nose);
    } else if (P < 5.5) {
      float d = max(abs(ax - 0.042) - 0.0011, abs(f.y + 0.0465) - 0.0285);                             // neon circuit
      d = min(d, max(abs(f.y + 0.055) - 0.0011, abs(ax - 0.052) - 0.010));
      d = min(d, length(vec2(ax - 0.042, f.y + 0.018)) - 0.0026);
      d = min(d, length(vec2(ax - 0.062, f.y + 0.055)) - 0.0026);
      d = min(d, length(vec2(ax - 0.042, f.y + 0.075)) - 0.0026);
      d = min(d, max(abs(f.y - (0.034 + ax * 0.9)) - 0.0011, abs(ax - 0.011) - 0.011));                // a chevron on the brow
      d = min(d, length(vec2(f.x, f.y - 0.034)) - 0.0026);
      d = min(d, length(vec2(ax - 0.022, f.y - 0.054)) - 0.0022);
      pm = pFill(d);
      glow = 1.0;
    } else if (P < 6.5) {
      pm = pFill(pStar(vec2(f.x - 0.046, f.y + 0.038), 0.012));                                          // star
    } else if (P < 7.5) {
      vec2 cell = floor(f / 0.0034);                                                                     // glitter
      vec2 cp = (fract(f / 0.0034) - 0.5) * 0.0034;
      float hh = oHash(vec3(cell, 3.0));
      float inR = step(-0.056, f.y) * step(f.y, -0.01) * step(ax, 0.062);
      vec2 jit = (vec2(oHash(vec3(cell, 5.0)), oHash(vec3(cell, 7.0))) - 0.5) * 0.0016;
      pm = pFill(length(cp - jit) - 0.0009) * step(0.74, hh) * inR;
      pc = mix(pc, vec3(1.0), oHash(vec3(cell, 9.0)) * 0.5);
      glow = 0.7;
    } else if (P < 8.5) {
      vec2 q = vec2(ax - 0.046, f.y + 0.038);                                                            // green-white-green
      float band = floor((q.x + 0.012) / 0.008);
      pc = abs(band - 1.0) < 0.5 ? vec3(0.9) : vec3(0.0, 0.243, 0.083);
      pm = pFill(pBox(q, vec2(0.012, 0.008)) - 0.001);
    } else if (P < 9.5) {
      pm = smoothstep(-0.0015, 0.0015, f.x);                                                             // half face
    } else {
      pm = 1.0;                                                                                          // skull
      float feat = pFill(length(vec2(ax - 0.033, f.y + 0.001)) - 0.02);
      feat = max(feat, pFill(pBox(vec2(f.x, f.y + 0.04 - ax * 0.6), vec2(0.008 - (f.y + 0.04) * 0.15, 0.007))));
      float mouth = pFill(pBox(vec2(f.x, f.y + 0.077), vec2(0.026, 0.0065)));
      float teeth = mouth * pFill(abs(fract(f.x / 0.0062) - 0.5) * 0.0062 - 0.0008);
      feat = max(feat, teeth);
      feat = max(feat, pFill(abs(f.y + 0.077) - 0.0007) * step(ax, 0.03));
      feat = max(feat, pFill(abs(f.y + 0.05 + (ax - 0.05) * 0.8) - 0.0012) * step(0.042, ax) * step(ax, 0.064));
      pc = mix(pc, vec3(0.008), feat);
    }
    diffuseColor.rgb = mix(diffuseColor.rgb, pc, pm * front);
    oPaintGlow = glow * pm * front;
  }
  if (oCloth > 0.5) {
    vec3 p = vBindPos;
    float h = p.y / uBodyH;
    vec3 base = oReg < 2.5 ? uTopColor : oReg < 3.5 ? uBottomColor : oReg < 4.5 ? uShoeColor : uGloveColor;
    float fabric = 0.9 + 0.1 * oHash(floor(p * 260.0));
    float seam = 0.0;
    if (uPattern > 0.5 && uPattern < 1.5) {
      // panels: chest/waist seams, knee seams, a front zip
      seam = min(1.0, oLine(h - 0.72, 0.0016) + oLine(h - 0.6, 0.0016) + oLine(h - 0.28, 0.0016));
      oPipe = oReg < 1.5 ? oLine(p.x, 0.004) * step(0.5, vBindNormal.z) : 0.0;
    } else if (uPattern > 1.5 && uPattern < 2.5) {
      // racing stripes down the sides of body, sleeves and legs
      float side = abs(vBindNormal.x);
      oPipe = smoothstep(0.82, 0.9, side) * (1.0 - smoothstep(0.95, 0.99, side));
      seam = oLine(abs(p.x) - 0.05, 0.004) * step(0.3, vBindNormal.z) * step(0.5, h);
    } else if (uPattern > 2.5) {
      // digital camo
      base *= 0.72 + 0.5 * oHash(floor(p * vec3(28.0, 22.0, 28.0)));
    }
    if (oReg > 3.5 && oReg < 4.5) {
      // sneakers: a contrasting sole, a toe cap line and a glowing welt
      float sole = 1.0 - smoothstep(0.018, 0.021, h);
      base = mix(base, vec3(dot(base, vec3(0.33)) > 0.5 ? 0.08 : 0.92), sole);
      seam = max(seam, oLine(h - 0.034, 0.0015));
      oPipe = max(oPipe, oLine(h - 0.0215, 0.0012));
    }
    if (oReg > 2.5 && oReg < 3.5) seam = max(seam, oLine(h - 0.5, 0.004)); // waistband
    diffuseColor.rgb = base * fabric * (1.0 - seam * 0.45);
  }`
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, oReg > 3.5 && oReg < 4.5 ? 0.45 : 0.82, oCloth);');
    }
    fs = fs
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimColor;\nuniform float uRimPower;\nuniform float uOpacityMul;\nuniform float uSelfLit;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
  float rimF = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), uRimPower);
  totalEmissiveRadiance += uRimColor * rimF;
  totalEmissiveRadiance += diffuseColor.rgb * uSelfLit; // keeps outfit colours readable in dark sectors${outfitUniforms ? '\n  totalEmissiveRadiance += uAccent * oPipe * uAccentGlow;\n  totalEmissiveRadiance += uPaintColor * oPaintGlow * 1.6;' : ''}`
      )
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a *= uOpacityMul;');
    shader.vertexShader = vs;
    shader.fragmentShader = fs;
  };
  material.customProgramCacheKey = () => (outfitUniforms ? 'runner-outfit' : 'runner-rim');
  material.needsUpdate = true;
}

/**
 * One runner instance. opts.lobby = idle + emotes; opts.studio = dressing room (idle, soft piping).
 */
export function createRunner(runnerId, opts = {}) {
  const spec = RUNNERS[runnerId] || RUNNERS.kai;
  const group = new THREE.Group();
  const rim = {
    color: { value: new THREE.Color(0, 0, 0) },
    power: { value: 3.0 },
    opacity: { value: opts.ghost ? 0.36 : spec.glitch ? 0.62 : 1 },
    selfLit: { value: opts.studio ? 0 : opts.lobby ? 0.08 : 0.45 },
  };
  const outfitUniforms = makeOutfitUniforms(spec.body);
  outfitUniforms.uAccentGlow.value = opts.studio ? 0.35 : 1.4;
  const state = {
    loaded: false,
    mixer: null,
    actions: {},
    current: null,
    oneShot: null,
    oneShotTimer: 0,
    wasGrounded: true,
    wasDucking: false,
    wasHealth: null,
    idleClock: 0,
    nextEmote: 4,
    idleEmotes: ['dance', 'yes'], // what the lobby runner does on its own (your emotes)
    body: null,
    skeleton: null,
    bodyMaterial: null,
    hairName: null,
    hairMeshes: [],
    browMeshes: [],
    skinFile: null,
  };
  const root = new THREE.Group();
  group.add(root);

  function play(name, fade = 0.18) {
    const next = state.actions[name];
    if (!next || state.current === next) return;
    next.reset().setEffectiveWeight(1).play();
    if (state.current) state.current.crossFadeTo(next, fade, false);
    state.current = next;
  }

  function oneShot(name, seconds, fade = 0.12) {
    if (!state.actions[name]) return;
    state.oneShot = name;
    state.oneShotTimer = seconds;
    play(name, fade);
  }

  function emote(name) {
    const pool = state.idleEmotes.length ? state.idleEmotes : ['dance', 'yes'];
    const pick = name || pool[Math.floor(Math.random() * pool.length)];
    const clip = state.actions[pick];
    if (!clip) return;
    const e = EMOTE_BY_ID[pick];
    const secs = e && e.loop ? e.seconds : Math.max(clip.getClip().duration, (e && e.seconds) || 0);
    if (state.current === clip) clip.reset();
    oneShot(pick, secs, 0.25);
    state.idleClock = 0;
    state.nextEmote = 6 + Math.random() * 6;
  }

  async function setHair(name, tint) {
    if (!state.loaded) return;
    if (state.hairName !== name) {
      for (const m of state.hairMeshes) m.parent?.remove(m);
      state.hairMeshes = [];
      state.hairName = name;
      if (name && name !== 'none') {
        const hairGltf = await loadGltf(name);
        if (state.hairName !== name) return; // changed again while loading
        const hairSrc = cloneSkinned(hairGltf.scene);
        hairSrc.traverse((o) => {
          if (!o.isSkinnedMesh) return;
          const bones = o.skeleton.bones.map((b) => state.skeleton.getBoneByName(b.name) || b);
          o.bind(new THREE.Skeleton(bones, o.skeleton.boneInverses), o.bindMatrix);
          o.frustumCulled = false;
          o.material = o.material.clone();
          patchMaterial(o.material, rim, null);
          state.hairMeshes.push(o);
        });
        for (const m of state.hairMeshes) state.body.add(m);
      }
    }
    const c = new THREE.Color(tint || '#1a1410');
    for (const m of state.hairMeshes) m.material.color = c;
    // eyebrows follow the hair colour (a touch lighter so they still read on dark skin)
    for (const m of state.browMeshes) m.material.color = c.clone().lerp(new THREE.Color('#2a1d16'), 0.35);
  }

  async function applyOutfit(o) {
    const u = outfitUniforms;
    u.uSleeve.value = o.sleeve;
    u.uPants.value = o.pants;
    u.uGloves.value = o.gloves ? 1 : 0;
    u.uBoots.value = o.boots ? 1 : 0;
    u.uCollar.value = o.collar ? 1 : 0;
    u.uPattern.value = o.pattern;
    u.uTopColor.value.set(o.top);
    u.uBottomColor.value.set(o.bottom);
    u.uShoeColor.value.set(o.shoes);
    u.uGloveColor.value.set(o.gloveColor);
    u.uAccent.value.set(o.accent);
    const paint = FACE_PAINTS[o.paint] || FACE_PAINTS.none;
    u.uPaint.value = paint.code;
    u.uPaintColor.value.set(paint.fixedColor ? paint.color : o.paintColor || paint.color || '#111111');
    if (!state.loaded) return;
    const tone = SKIN_TONES.find((t) => t.id === o.skin) || SKIN_TONES[0];
    const skinFile = `${spec.body}_${tone.texture}.webp`;
    if (state.skinFile !== skinFile) {
      state.skinFile = skinFile;
      const tex = await loadTexture(skinFile);
      state.bodyMaterial.map = tex;
      state.bodyMaterial.needsUpdate = true;
    }
    state.bodyMaterial.color.set(tone.tint);
    await setHair(o.hair, o.hairColor);
    setGear(o);
  }

  const ready = Promise.all([loadGltf(spec.body), loadClips()]).then(async ([bodyGltf, clips]) => {
    const body = cloneSkinned(bodyGltf.scene);
    body.traverse((o) => {
      if (o.isSkinnedMesh && !state.skeleton) state.skeleton = o.skeleton;
      if (!o.isMesh) return;
      o.frustumCulled = false;
      o.material = o.material.clone();
      const isBody = o.material.map && o.material.map.image && o.material.map.image.width >= 1024;
      if (spec.glitch || opts.ghost) o.material.transparent = true;
      if (opts.ghost) o.material.depthWrite = false;
      if (isBody) {
        state.bodyMaterial = o.material;
        patchMaterial(o.material, rim, outfitUniforms);
      } else {
        if (/hair/i.test(o.material.name)) state.browMeshes.push(o);
        patchMaterial(o.material, rim, null);
      }
    });
    const box = new THREE.Box3().setFromObject(body);
    const s = TARGET_HEIGHT / Math.max(0.1, box.max.y - box.min.y);
    body.scale.setScalar(s);
    body.position.y = -box.min.y * s;
    body.rotation.y = Math.PI;
    root.add(body);
    state.body = body;

    const mixer = new THREE.AnimationMixer(body);
    for (const [name, clip] of clips) {
      const action = mixer.clipAction(clip);
      if (!/Loop$|^jog$|^sprint$|^idle|^crouch$|^dance$/.test(name) && !LOOPING_EMOTES.has(name)) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      state.actions[name] = action;
    }
    state.mixer = mixer;
    state.loaded = true;
    await applyOutfit(getOutfit(runnerId));
    play(opts.studio ? 'idle' : opts.lobby ? 'idleArms' : 'idle', 0);
    return true;
  });

  // ---- gear (M11): each piece hangs from its bone, lined up with the body in the rest pose
  const gear = { key: '', holders: [] };
  function boneHolder(boneName) {
    const bone = state.skeleton && state.skeleton.getBoneByName(boneName);
    if (!bone) return null;
    const bones = state.skeleton.bones;
    const saved = bones.map((b) => [b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
    state.skeleton.pose();
    group.updateWorldMatrix(true, true);
    const qb = bone.getWorldQuaternion(new THREE.Quaternion());
    const qf = group.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
    const ws = bone.getWorldScale(new THREE.Vector3());
    const gs = group.getWorldScale(new THREE.Vector3());
    const holder = new THREE.Group();
    holder.quaternion.copy(qb.invert().multiply(qf));
    holder.scale.setScalar(gs.x / Math.max(1e-6, ws.x));
    bones.forEach((b, i) => {
      b.position.copy(saved[i][0]);
      b.quaternion.copy(saved[i][1]);
      b.scale.copy(saved[i][2]);
    });
    bone.add(holder);
    return holder;
  }
  function setGear(o) {
    if (!state.loaded || !state.skeleton) return;
    const key = `${o.head}|${o.face}|${o.back}|${o.gearColor}|${o.accent}`;
    if (key === gear.key) return;
    gear.key = key;
    for (const h of gear.holders) h.parent && h.parent.remove(h);
    gear.holders = [];
    let hideHair = false;
    for (const slot of ['head', 'face', 'back']) {
      const piece = buildGear(o[slot], o.gearColor || '#1b1d24', o.accent || '#00f5ff');
      if (!piece) continue;
      const holder = boneHolder(GEAR_SLOT_BONE[slot]);
      if (!holder) continue;
      holder.add(piece);
      gear.holders.push(holder);
      if (GEAR_ITEMS[o[slot]] && GEAR_ITEMS[o[slot]].hidesHair) hideHair = true;
    }
    for (const m of state.hairMeshes) m.visible = !hideHair;
  }

  function fightClip(weapon, step, heavy) {
    if (weapon.kind === 'ranged') return 'pistolShoot';
    if (weapon.id === 'fists') return heavy ? 'hook' : ['jab', 'cross', 'hook'][step] || 'jab';
    return heavy ? 'swordAttack' : ['slashA', 'slashB', 'slashC'][step] || 'slashA';
  }

  function updateHell(hell, p, dt) {
    state.inHell = true;
    const ap = hell.arena && hell.arena.p;
    if (hell.phase === 'fall') {
      state.oneShot = null;
      play('jumpLoop', 0.2);
      return;
    }
    if (hell.phase === 'cut') {
      state.oneShot = null;
      state.oneShotTimer = 0;
      if (state.actions.sprint) state.actions.sprint.timeScale = 1.5;
      play('sprint', 0.25);
      return;
    }
    if (hell.phase === 'lift') {
      // riding the light up to the next floor: arms folded, looking cool
      state.oneShot = null;
      state.oneShotTimer = 0;
      play('idleArms', 0.3);
      return;
    }
    if (!ap) return;
    if (hell.phase === 'won') {
      // a short cheer when the last demon falls (once per arena); moving, jumping or sliding cuts it
      // short and the normal moves take over, so you can run to the portal like you ran the fight
      if (state.wonArena !== hell.arena) {
        state.wonArena = hell.arena;
        oneShot('yes', 1.6, 0.2);
      }
      const moving = Math.hypot(ap.vx, ap.vz) > 0.8 || ap.y > 0.05 || ap.state === 'slide';
      if (moving && state.oneShot === 'yes') {
        state.oneShot = null;
        state.oneShotTimer = 0;
      }
    }
    if (state.wasHealth !== null && p.health < state.wasHealth) oneShot('hit', 0.4, 0.06);
    state.wasHealth = p.health;
    const sw = ap.swing;
    if (sw && sw.seq !== state.lastSwing) {
      state.lastSwing = sw.seq;
      const heavy = sw.kind === 'heavy' || sw.kind === 'slam';
      const name = sw.kind === 'kick' ? 'slideExit' : fightClip(hell.weapon, sw.step, heavy);
      const a = state.actions[name];
      if (a) {
        if (state.current === a) a.reset();
        a.timeScale = heavy ? 1.35 : 1.75;
        oneShot(name, Math.min(0.5, a.getClip().duration / a.timeScale), 0.05);
      }
    }
    if (state.oneShotTimer > 0) return;
    const speed = Math.hypot(ap.vx, ap.vz);
    if (ap.state === 'slide') play('slideLoop', 0.06);
    else if (ap.y > 0.05) play('jumpLoop', 0.08);
    else if (speed > 4.5) play('sprint', 0.15);
    else if (speed > 0.8) play('jog', 0.15);
    else play(hell.weapon.kind === 'ranged' ? 'pistolIdle' : 'swordIdle', 0.2);
    if (state.actions.sprint) state.actions.sprint.timeScale = 1.2;
  }

  const inst = {
    runnerId,
    group,
    spec,
    ready,
    rim,
    outfitUniforms,
    get loaded() {
      return state.loaded;
    },
    emote: (name) => state.loaded && emote(name),
    setIdleEmotes: (ids) => {
      state.idleEmotes = (ids || []).filter((id) => EMOTE_BY_ID[id]);
    },
    /** Photo mode: hold a pose (looping clips keep moving); null lets it go. */
    hold: (name) => {
      if (!state.loaded) return;
      if (name && state.actions[name]) {
        oneShot(name, 1e9, 0.3);
      } else {
        state.oneShotTimer = 0;
        state.idleClock = 0;
      }
    },
    applyOutfit: (o) => applyOutfit(o),
    /** Puts an object in the right hand (Underdrift weapons), or clears it with null. */
    attachToHand(obj) {
      if (!state.loaded) return false;
      const bone = state.skeleton && state.skeleton.getBoneByName('hand_r');
      if (!bone) return false;
      if (state.handItem) bone.remove(state.handItem);
      state.handItem = null;
      if (!obj) return true;
      group.updateWorldMatrix(true, true);
      const ws = new THREE.Vector3();
      const gs = new THREE.Vector3();
      bone.getWorldScale(ws);
      group.getWorldScale(gs);
      const holder = new THREE.Group();
      holder.scale.setScalar(gs.x / Math.max(1e-6, ws.x)); // metres, whatever the rig's units
      const grip = new THREE.Group();
      grip.position.set(...HAND_GRIP.pos);
      grip.rotation.set(...((obj.userData && obj.userData.grip) || HAND_GRIP.rot));
      grip.add(obj);
      holder.add(grip);
      bone.add(holder);
      state.handItem = holder;
      return true;
    },
    dispose() {
      instances.delete(inst);
    },
    update(engine, dt, speedT) {
      if (!state.loaded) return;
      if (opts.lobby || opts.studio) {
        state.idleClock += dt;
        if (state.oneShotTimer > 0) state.oneShotTimer -= dt;
        if (state.oneShotTimer <= 0) {
          play(opts.studio ? 'idle' : 'idleArms', 0.45); // studio: arms down so the outfit shows
          if (opts.lobby && state.idleClock > state.nextEmote) emote();
        }
        state.mixer.update(dt);
        if (spec.glitch) rim.opacity.value = 0.55 + 0.25 * Math.sin(engine.time * 31) * Math.sin(engine.time * 7);
        return;
      }
      const p = engine.player;
      const title = engine.state === 'title';
      const dead = engine.state === 'gameover';
      const ducking = engine.isDucking();
      const boarding = (p.boardTimer || 0) > 0;
      // world gear (M9): on the snowboard the runner rides low and sideways and carves
      const snowboarding = Boolean(engine.world && engine.world.inside && engine.world.gear && !engine.hell && engine.state === 'playing');
      if (state.oneShotTimer > 0) state.oneShotTimer -= dt;
      // Leaving the game-over screen (RUN AGAIN or back to the lobby): drop the held death
      // pose so the new run starts on its feet instead of sprawled in mid-air.
      if (!dead && (state.oneShot === 'death' || state.oneShot === 'yes')) {
        state.oneShot = null;
        state.oneShotTimer = 0;
        state.wasHealth = null;
        state.wasGrounded = true;
        state.wasDucking = false;
        play('jog', 0.12);
      }
      if (title) state.oneShotTimer = 0;

      // The Underdrift (M9): fall, fight (stance, combos, block, hits, victory), tunnel sprint
      const hell = engine.hell && engine.hell.phase !== 'escape' ? engine.hell : null;
      if (hell && !dead) {
        updateHell(hell, p, dt);
        state.wasGrounded = true;
        state.wasDucking = false;
        state.mixer.update(dt);
        root.rotation.z = THREE.MathUtils.clamp(-p.vx * 0.022, -0.22, 0.22);
        root.rotation.y = 0;
        return;
      }
      if (state.inHell) {
        state.inHell = false;
        state.oneShot = null;
        state.oneShotTimer = 0;
        if (state.actions.sprint) state.actions.sprint.timeScale = 1;
      }

      if (dead && engine.courseCleared) {
        // a Memory Run cleared: a happy "yes!" instead of a fall
        if (state.oneShot !== 'yes') oneShot('yes', 99, 0.2);
      } else if (dead) {
        if (state.oneShot !== 'death') oneShot('death', 99, 0.1);
      } else if (title) {
        state.oneShot = null;
        play('jog', 0.3);
      } else {
        if (state.wasHealth !== null && p.health < state.wasHealth) oneShot('knockback', 0.45, 0.06);
        state.wasHealth = p.health;
        const busy = state.oneShotTimer > 0 && state.oneShot !== 'jumpLand';
        if (!busy) {
          if (!p.grounded) {
            if (state.wasGrounded) play(p.vy > 0 ? 'jumpStart' : 'jumpLoop', 0.08);
            else if (state.current === state.actions.jumpStart && state.current.time > 0.35) play('jumpLoop', 0.2);
          } else if (!state.wasGrounded) {
            oneShot('jumpLand', 0.22, 0.06);
          } else if (ducking && snowboarding) {
            play('crouch', 0.1);
          } else if (ducking) {
            if (!state.wasDucking) play('slideStart', 0.06);
            else if (state.current === state.actions.slideStart && state.current.time > 0.25) play('slideLoop', 0.12);
          } else if (state.wasDucking && !snowboarding) {
            oneShot('slideExit', 0.25, 0.08);
          } else if (state.oneShotTimer <= 0) {
            if (boarding || snowboarding) play('crouch', 0.2);
            else play(speedT > 0.45 ? 'sprint' : 'jog', 0.35);
          }
        }
      }
      state.wasGrounded = p.grounded;
      state.wasDucking = ducking;

      // Cadence rises with speed (GAME-DESIGN §2), capped so legs never blur into noise.
      const runRate = title ? 0.9 : Math.min(1.75, 1 + speedT * 0.75);
      for (const name of ['jog', 'sprint']) if (state.actions[name]) state.actions[name].timeScale = runRate;
      state.mixer.update(dt);
      root.rotation.z = snowboarding ? THREE.MathUtils.clamp(-p.vx * 0.045, -0.45, 0.45) : THREE.MathUtils.clamp(-p.vx * 0.022, -0.22, 0.22);
      root.rotation.y = snowboarding ? 0 : THREE.MathUtils.clamp(p.vx * 0.018, -0.25, 0.25);
      root.position.y = snowboarding && ducking ? -0.2 : 0;
      if (spec.glitch) rim.opacity.value = 0.55 + 0.25 * Math.sin(engine.time * 31) * Math.sin(engine.time * 7);
    },
  };
  instances.add(inst);
  return inst;
}

/** Real boards live in boards.js (owner 2026-11-29). */
export { buildBoard } from './boards.js';
import { GEAR_SLOT_BONE, buildGear } from './gear.js';
import { GEAR_ITEMS } from '../config.js';
