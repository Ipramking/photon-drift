// Lists animations, size and materials of the CC0 monster FBX files (M10 asset survey).
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

globalThis.self = globalThis;
const dirs = ['assets-src/quaternius/monsters/x/Animated Monster Pack by @Quaternius/FBX', 'assets-src/quaternius/cute/x/Cute Animated Monsters - Aug 2020/FBX'];
const pick = new Set((process.argv[2] || '').split(',').filter(Boolean));
for (const dir of dirs) {
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.fbx'))) {
    const name = path.basename(f, '.fbx');
    if (pick.size && !pick.has(name)) continue;
    const buf = fs.readFileSync(path.join(dir, f));
    try {
      const obj = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
      const box = new THREE.Box3().setFromObject(obj);
      const size = box.getSize(new THREE.Vector3());
      let meshes = 0;
      let skinned = 0;
      const mats = new Set();
      obj.traverse((o) => {
        if (o.isMesh) meshes++;
        if (o.isSkinnedMesh) skinned++;
        if (o.material) for (const m of [].concat(o.material)) mats.add(`${m.name}${m.map ? '(tex)' : ''}:${m.color ? m.color.getHexString() : ''}`);
      });
      console.log(`${dir.includes('cute') ? 'cute' : 'pack'}/${name}: size ${size.x.toFixed(1)}x${size.y.toFixed(1)}x${size.z.toFixed(1)} meshes ${meshes} skinned ${skinned}`);
      console.log('   anims:', obj.animations.map((a) => `${a.name.replace(/^.*\|/, '')}(${a.duration.toFixed(2)})`).join(' '));
      console.log('   mats:', [...mats].slice(0, 6).join(' '));
    } catch (e) {
      console.log(name, 'failed', e.message);
    }
  }
}
