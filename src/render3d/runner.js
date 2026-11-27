import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RUNNERS } from '../config.js';

// Human runners (milestone M3): CC0 Quaternius bodies + hair + animations, built by
// scripts/build-runners.mjs into public/runners. Loaded lazily; until they are ready the
// renderer keeps showing the craft.

const BASE = './runners/';
const TARGET_HEIGHT = 1.5; // metres, sized against the 1.2 m hurdles and 0.92 m beam gap

let loader = null;
const gltfCache = new Map();
const textureCache = new Map();
let clipsPromise = null;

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

/** Adds a fresnel rim (the runner's phase colour) to a standard material so it glows into the bloom. */
function addNeonRim(material, rim) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = rim.color;
    shader.uniforms.uRimPower = rim.power;
    shader.uniforms.uOpacityMul = rim.opacity;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimColor;\nuniform float uRimPower;\nuniform float uOpacityMul;')
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n  float rimF = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), uRimPower);\n  totalEmissiveRadiance += uRimColor * rimF;'
      )
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a *= uOpacityMul;');
  };
  material.customProgramCacheKey = () => 'neon-rim';
  material.needsUpdate = true;
}

/**
 * Creates one runner instance. Returns a controller with `group`, `ready` (promise) and
 * `update(engine, dt, speedT)`.
 */
export function createRunner(runnerId) {
  const spec = RUNNERS[runnerId] || RUNNERS.kai;
  const group = new THREE.Group();
  const rim = {
    color: { value: new THREE.Color('#00f5ff') },
    power: { value: 3.0 },
    opacity: { value: spec.glitch ? 0.62 : 1 },
  };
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
    wasInvuln: 0,
    landTimer: 0,
  };
  const root = new THREE.Group();
  group.add(root);

  const ready = Promise.all([loadGltf(spec.body), loadGltf(spec.hair), loadClips(), loadTexture(`${spec.body}_${spec.skin}.webp`)]).then(
    ([bodyGltf, hairGltf, clips, skinTex]) => {
      const body = cloneSkinned(bodyGltf.scene);
      let skeleton = null;
      body.traverse((o) => {
        if (o.isSkinnedMesh && !skeleton) skeleton = o.skeleton;
        if (o.isMesh) {
          o.frustumCulled = false;
          o.material = o.material.clone();
          // the body base colour is the only 1024px map (hair 512, eyes 256)
          if (o.material.map && o.material.map.image && o.material.map.image.width >= 1024) {
            o.material.map = skinTex;
          }
          if (spec.glitch) {
            o.material.transparent = true;
            o.material.depthWrite = true;
          }
          addNeonRim(o.material, rim);
        }
      });
      // Hair is skinned to the same 65-bone rig: rebind it to this body's skeleton.
      const hairSrc = cloneSkinned(hairGltf.scene);
      const hairMeshes = [];
      hairSrc.traverse((o) => {
        if (o.isSkinnedMesh) hairMeshes.push(o);
      });
      for (const hair of hairMeshes) {
        const bones = hair.skeleton.bones.map((b) => skeleton.getBoneByName(b.name) || b);
        hair.bind(new THREE.Skeleton(bones, hair.skeleton.boneInverses), hair.bindMatrix);
        hair.frustumCulled = false;
        hair.material = hair.material.clone();
        if (spec.hairTint) hair.material.color = new THREE.Color(spec.hairTint);
        addNeonRim(hair.material, rim);
        body.add(hair);
      }

      // Normalise size and face down the road (engine +z = three -z).
      const box = new THREE.Box3().setFromObject(body);
      const height = Math.max(0.1, box.max.y - box.min.y);
      const s = TARGET_HEIGHT / height;
      body.scale.setScalar(s);
      body.position.y = -box.min.y * s;
      body.rotation.y = Math.PI;
      root.add(body);

      const mixer = new THREE.AnimationMixer(body);
      for (const [name, clip] of clips) {
        const action = mixer.clipAction(clip);
        if (!/Loop$|^jog$|^sprint$|^idle|^crouch$|^dance$/.test(name)) {
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = true;
        }
        state.actions[name] = action;
      }
      state.mixer = mixer;
      state.loaded = true;
      play('idle', 0);
      return true;
    }
  );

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

  return {
    group,
    spec,
    ready,
    rim,
    get loaded() {
      return state.loaded;
    },
    /** Drives the animation from the engine's player state. */
    update(engine, dt, speedT) {
      if (!state.loaded) return;
      const p = engine.player;
      const title = engine.state === 'title';
      const dead = engine.state === 'gameover';
      const ducking = engine.isDucking();
      const boarding = (p.boardTimer || 0) > 0;

      if (state.oneShotTimer > 0) state.oneShotTimer -= dt;
      if (state.landTimer > 0) state.landTimer -= dt;

      if (dead) {
        if (state.oneShot !== 'death') oneShot('death', 99, 0.1);
      } else if (title) {
        state.oneShot = null;
        play('jog', 0.3);
      } else {
        // hits: a short knockback over the run
        if (state.wasHealth !== null && p.health < state.wasHealth) oneShot('knockback', 0.45, 0.06);
        state.wasHealth = p.health;

        const busy = state.oneShotTimer > 0 && state.oneShot !== 'jumpLand';
        if (!busy) {
          if (!p.grounded) {
            if (state.wasGrounded) play(p.vy > 0 ? 'jumpStart' : 'jumpLoop', 0.08);
            else if (state.current === state.actions.jumpStart && state.current.time > 0.35) play('jumpLoop', 0.2);
          } else if (!state.wasGrounded) {
            oneShot('jumpLand', 0.22, 0.06);
          } else if (ducking) {
            if (!state.wasDucking) play('slideStart', 0.06);
            else if (state.current === state.actions.slideStart && state.current.time > 0.25) play('slideLoop', 0.12);
          } else if (state.wasDucking) {
            oneShot('slideExit', 0.25, 0.08);
          } else if (state.oneShotTimer <= 0) {
            if (boarding) play('crouch', 0.2);
            else play(speedT > 0.45 ? 'sprint' : 'jog', 0.35);
          }
        }
      }
      state.wasGrounded = p.grounded;
      state.wasDucking = ducking;

      // The action gets faster with speed (GAME-DESIGN §2).
      const runRate = title ? 0.9 : 1 + speedT * 0.7;
      for (const name of ['jog', 'sprint']) if (state.actions[name]) state.actions[name].timeScale = runRate;
      state.mixer.update(dt);

      // Lean into lane changes.
      root.rotation.z = THREE.MathUtils.clamp(-p.vx * 0.022, -0.22, 0.22);
      root.rotation.y = THREE.MathUtils.clamp(p.vx * 0.018, -0.25, 0.25);
      if (spec.glitch) rim.opacity.value = 0.55 + 0.25 * Math.sin(engine.time * 31) * Math.sin(engine.time * 7);
    },
  };
}

/** Procedural Drift Board (the old crafts become board skins). */
export function buildBoard(craftId) {
  const colors = { core: '#00f5ff', blade: '#9ff7ff', prism: '#ff2bd6', wheel: '#39ff14' };
  const color = new THREE.Color(colors[craftId] || '#00f5ff');
  const group = new THREE.Group();
  const shape = new THREE.Shape();
  const w = 0.32;
  const l = 0.85;
  shape.moveTo(-w, -l + w);
  shape.quadraticCurveTo(-w, -l, 0, -l);
  shape.quadraticCurveTo(w, -l, w, -l + w);
  shape.lineTo(w, l - w);
  shape.quadraticCurveTo(w, l, 0, l + 0.12);
  shape.quadraticCurveTo(-w, l, -w, l - w);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
  geo.rotateX(-Math.PI / 2);
  const deck = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x12152a, metalness: 0.6, roughness: 0.3, emissive: color.clone().multiplyScalar(0.25) }));
  const glowMat = new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(1.1), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.9), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = -0.04;
  group.add(deck, glow);
  return { group, glowMat };
}
