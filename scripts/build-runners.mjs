// Builds the runner assets shipped with the game (milestone M3) from the CC0 Quaternius
// packs in assets-src/quaternius (git-ignored; see docs/upgrade/README.md):
//   - bodies (male/female) + 4 hairstyles as glTF with 1024px WebP textures
//   - selected animation clips as compact JSON (three.js AnimationClip format)
// Output: public/runners/ (copied into dist/ and the APK).
// Usage: node scripts/build-runners.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'assets-src', 'quaternius');
const UBC = path.join(SRC, 'ubc', 'x', 'Universal Base Characters[Standard]');
const BODY_DIR = path.join(UBC, 'Base Characters', 'Godot - UE');
const TEX_DIR = path.join(UBC, 'Base Characters', 'Textures');
const HAIR_DIR = path.join(UBC, 'Hairstyles', 'Rigged to Head Bone', 'glTF (Godot -Unreal)');
const UAL1_FBX = path.join(SRC, 'ual1', 'x', 'Animation Library[Standard]', 'Unreal Engine', 'AL_Standard.fbx');
const UAL2_GLB = path.join(SRC, 'ual2', 'x', 'Universal Animation Library 2 [Standard]', 'Unreal-Godot', 'UAL2_Standard.glb');
const OUT = path.join(ROOT, 'public', 'runners');

const TEXTURE_SIZE = 1024;

// Clip name in the pack -> name used by the game
const CLIPS_UAL1 = {
  Jog_Fwd_Loop: 'jog',
  Sprint_Loop: 'sprint',
  Jump_Start: 'jumpStart',
  Jump_Loop: 'jumpLoop',
  Jump_Land: 'jumpLand',
  Death01: 'death',
  Idle_Loop: 'idle',
  Dance_Loop: 'dance',
  Crouch_Idle_Loop: 'crouch',
  Hit_Chest: 'hit',
  Roll: 'roll',
  // the Underdrift fights (M9)
  Punch_Jab: 'jab',
  Punch_Cross: 'cross',
  Sword_Attack: 'swordAttack',
  Sword_Idle: 'swordIdle',
  Pistol_Shoot: 'pistolShoot',
  Pistol_Idle_Loop: 'pistolIdle',
  // emotes (2026-11-30)
  Idle_Talking_Loop: 'talk',
  Spell_Simple_Shoot: 'magic',
  Pistol_Aim_Up: 'pointUp',
  Walk_Formal_Loop: 'strut',
};
const CLIPS_UAL2 = {
  Slide_Start: 'slideStart',
  Slide_Loop: 'slideLoop',
  Slide_Exit: 'slideExit',
  Hit_Knockback: 'knockback',
  Yes: 'yes',
  Idle_FoldArms_Loop: 'idleArms',
  Melee_Hook: 'hook',
  Sword_Regular_A: 'slashA',
  Sword_Regular_B: 'slashB',
  Sword_Regular_C: 'slashC',
  Sword_Block: 'block',
  // emotes (2026-11-30)
  Idle_No_Loop: 'no',
  Idle_TalkingPhone_Loop: 'phone',
  Zombie_Walk_Fwd_Loop: 'zombie',
  NinjaJump_Idle_Loop: 'ninja',
  Consume: 'sip',
  OverhandThrow: 'throw',
  Idle_Rail_Call: 'shout',
  LayToIdle: 'getUp',
};

function toArrayBuffer(buf) {
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

// Bones that exist on the shipped bodies; tracks for anything else (end bones, 'Rig') are dropped.
const BODY_BONES = new Set(
  JSON.parse(fs.readFileSync(path.join(BODY_DIR, 'Superhero_Male_FullBody.gltf'), 'utf8')).nodes.map((n) => n.name)
);

/** Keeps rotation tracks (and the pelvis height), drops scale/root/positional drift, rounds values. */
function cleanClip(clip, name, positionScale) {
  const tracks = [];
  for (const t of clip.tracks) {
    const [node, prop] = t.name.split('.');
    if (node === 'root' || prop === 'scale' || !BODY_BONES.has(node)) continue;
    if (prop === 'position') {
      if (node !== 'pelvis') continue;
      const values = new Float32Array(t.values.length);
      const v0x = t.values[0]; // lock sideways and forward drift to the first frame
      const v0y = t.values[1];
      for (let i = 0; i < t.values.length; i += 3) {
        // The rig is Z-up (root is rotated -90° on X): z is the hip height. Keep the bounce
        // and the dips (slides, landings), lock sideways (x) and forward (y) drift.
        values[i] = v0x * positionScale;
        values[i + 1] = v0y * positionScale;
        values[i + 2] = t.values[i + 2] * positionScale;
      }
      tracks.push(new THREE.VectorKeyframeTrack(`${node}.position`, t.times, values));
      continue;
    }
    tracks.push(t.clone());
  }
  const out = new THREE.AnimationClip(name, clip.duration, tracks);
  out.optimize();
  const json = THREE.AnimationClip.toJSON(out);
  for (const tr of json.tracks) {
    tr.times = Array.from(tr.times, (v) => Math.round(v * 1000) / 1000);
    tr.values = Array.from(tr.values, (v) => Math.round(v * 10000) / 10000);
  }
  return json;
}

async function buildAnimations() {
  const clips = [];
  const fbx = new FBXLoader().parse(toArrayBuffer(fs.readFileSync(UAL1_FBX)), '');
  for (const c of fbx.animations) {
    const raw = c.name.replace(/^Rig\|/, '');
    if (CLIPS_UAL1[raw]) clips.push(cleanClip(c, CLIPS_UAL1[raw], 1)); // bone tracks are already in metres
  }
  const gltf = await new Promise((resolve, reject) => new GLTFLoader().parse(toArrayBuffer(fs.readFileSync(UAL2_GLB)), '', resolve, reject));
  for (const c of gltf.animations) {
    if (CLIPS_UAL2[c.name]) clips.push(cleanClip(c, CLIPS_UAL2[c.name], 1));
  }
  const missing = [...Object.values(CLIPS_UAL1), ...Object.values(CLIPS_UAL2)].filter((n) => !clips.some((c) => c.name === n));
  if (missing.length) throw new Error(`missing clips: ${missing.join(', ')}`);
  fs.writeFileSync(path.join(OUT, 'anims.json'), JSON.stringify(clips));
  return clips.map((c) => c.name);
}

/** Resizes PNGs to WebP in headless Edge (no native image libraries needed). */
async function makeTextures(jobs) {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    for (const job of jobs) {
      const b64 = fs.readFileSync(job.src).toString('base64');
      const out = await page.evaluate(async ({ b64, size, quality }) => {
        const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
        const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const canvas = new OffscreenCanvas(size, size);
        canvas.getContext('2d').drawImage(bmp, 0, 0, size, size);
        const blob = await canvas.convertToBlob({ type: 'image/webp', quality });
        const ab = new Uint8Array(await blob.arrayBuffer());
        let s = '';
        for (let i = 0; i < ab.length; i += 0x8000) s += String.fromCharCode(...ab.subarray(i, i + 0x8000));
        return btoa(s);
      }, { b64, size: job.size || TEXTURE_SIZE, quality: job.quality ?? 0.86 });
      fs.writeFileSync(path.join(OUT, job.out), Buffer.from(out, 'base64'));
    }
  } finally {
    await browser.close();
  }
}

/** Copies a glTF + .bin, pointing its images at our WebP files and dropping roughness maps. */
function rewriteGltf(srcFile, outName, imageMap) {
  const json = JSON.parse(fs.readFileSync(srcFile, 'utf8'));
  const binUri = json.buffers[0].uri;
  fs.copyFileSync(path.join(path.dirname(srcFile), binUri), path.join(OUT, `${outName}.bin`));
  json.buffers[0].uri = `${outName}.bin`;
  json.images = json.images.map((img) => {
    const mapped = imageMap[img.uri];
    if (!mapped) throw new Error(`${outName}: no mapping for ${img.uri}`);
    return { uri: mapped, mimeType: 'image/webp' };
  });
  for (const m of json.materials || []) {
    if (m.pbrMetallicRoughness) {
      delete m.pbrMetallicRoughness.metallicRoughnessTexture;
      m.pbrMetallicRoughness.metallicFactor = 0.05;
      m.pbrMetallicRoughness.roughnessFactor = 0.55;
    }
  }
  fs.writeFileSync(path.join(OUT, `${outName}.gltf`), JSON.stringify(json));
}

fs.mkdirSync(OUT, { recursive: true });
const texJobs = [
  { src: path.join(TEX_DIR, 'T_Superhero_Male_Dark.png'), out: 'male_dark.webp' },
  { src: path.join(TEX_DIR, 'T_Superhero_Male_Ligh.png'), out: 'male_light.webp' },
  { src: path.join(TEX_DIR, 'T_Superhero_Male_Normal.png'), out: 'male_normal.webp', quality: 0.92 },
  { src: path.join(TEX_DIR, 'T_Superhero_Female_Dark_BaseColor.png'), out: 'female_dark.webp' },
  { src: path.join(TEX_DIR, 'T_Superhero_Female_Light_BaseColor.png'), out: 'female_light.webp' },
  { src: path.join(TEX_DIR, 'T_Superhero_Female_Normal.png'), out: 'female_normal.webp', quality: 0.92 },
  { src: path.join(TEX_DIR, 'T_Hair_1_BaseColor.png'), out: 'hair1.webp', size: 512 },
  { src: path.join(TEX_DIR, 'T_Hair_1_Normal.png'), out: 'hair1_normal.webp', size: 512, quality: 0.9 },
  { src: path.join(TEX_DIR, 'T_Hair_2_BaseColor.png'), out: 'hair2.webp', size: 512 },
  { src: path.join(TEX_DIR, 'T_Hair_2_Normal.png'), out: 'hair2_normal.webp', size: 512, quality: 0.9 },
  { src: path.join(TEX_DIR, 'T_Eye_Brown.png'), out: 'eye.webp', size: 256 },
  { src: path.join(TEX_DIR, 'T_Eye_Normal.png'), out: 'eye_normal.webp', size: 256, quality: 0.9 },
];

const shared = {
  'T_Hair_1_BaseColor.png': 'hair1.webp',
  'T_Hair_1_BaseColor_png.png': 'hair1.webp',
  'T_Hair_1_Normal.png': 'hair1_normal.webp',
  'T_Hair_1_Normal_png.png': 'hair1_normal.webp',
  'T_Hair_2_BaseColor.png': 'hair2.webp',
  'T_Hair_2_Normal.png': 'hair2_normal.webp',
  'T_Eye_Brown.png': 'eye.webp',
  'T_Eye_Normal.png': 'eye_normal.webp',
  'T_Eye_Normal_png.png': 'eye_normal.webp',
};
rewriteGltf(path.join(BODY_DIR, 'Superhero_Male_FullBody.gltf'), 'male', {
  ...shared,
  'T_Superhero_Male_Dark.png': 'male_dark.webp',
  'T_Superhero_Male_Normal.png': 'male_normal.webp',
  'T_Superhero_Male_Roughness.png': 'male_normal.webp',
});
rewriteGltf(path.join(BODY_DIR, 'Superhero_Female_FullBody.gltf'), 'female', {
  ...shared,
  'T_Superhero_Female_Dark_BaseColor.png': 'female_dark.webp',
  'T_Superhero_Female_Normal.png': 'female_normal.webp',
  'T_Superhero_Female_Roughness.png': 'female_normal.webp',
});
for (const hair of ['Hair_Buzzed', 'Hair_Buns', 'Hair_SimpleParted', 'Hair_Long']) {
  rewriteGltf(path.join(HAIR_DIR, `${hair}.gltf`), hair.toLowerCase(), shared);
}
await makeTextures(texJobs);
const clips = await buildAnimations();

let total = 0;
for (const f of fs.readdirSync(OUT)) total += fs.statSync(path.join(OUT, f)).size;
console.log(`runners built: ${fs.readdirSync(OUT).length} files, ${(total / 1024 / 1024).toFixed(2)} MB; clips: ${clips.join(', ')}`);
