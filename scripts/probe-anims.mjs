// Lists clips and bone names from the animation files (dev tool, not shipped).
import fs from 'node:fs';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
const [, , file] = process.argv;
const buf = fs.readFileSync(file);
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
const obj = new FBXLoader().parse(ab, '');
const bones = [];
obj.traverse((o) => { if (o.isBone) bones.push(o.name); });
console.log('bones', bones.length, bones.slice(0, 10).join(','));
console.log('clips', obj.animations.length, obj.animations.map((c) => `${c.name}(${c.duration.toFixed(2)}s,${c.tracks.length}tr)`).join(' '));
const box = new THREE.Box3().setFromObject(obj);
console.log('size', box.getSize(new THREE.Vector3()).toArray().map((v) => v.toFixed(2)).join(' x '));
