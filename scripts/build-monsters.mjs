// Hell 2.0 (M10): copies the CC0 monsters (Quaternius: "Animated Monster Pack" and "Cute Animated
// Monsters", both CC0 on OpenGameArt) into public/monsters, with their textures as small WebP.
// The game loads the FBX at runtime (FBXLoader) and repaints them for the Underdrift.
// Sources (git-ignored): assets-src/quaternius/monsters, assets-src/quaternius/cute
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACK = path.join(ROOT, 'assets-src/quaternius/monsters/x/Animated Monster Pack by @Quaternius/FBX');
const CUTE = path.join(ROOT, 'assets-src/quaternius/cute/x/Cute Animated Monsters - Aug 2020');
const OUT = path.join(ROOT, 'public/monsters');

// game model name -> source
const MODELS = {
  Demon: { fbx: path.join(CUTE, 'FBX/Demon.fbx'), tex: path.join(CUTE, 'Textures/Demon_Texture.png') },
  GreenDemon: { fbx: path.join(CUTE, 'FBX/GreenDemon.fbx'), tex: path.join(CUTE, 'Textures/GreenDemon_Texture.png') },
  Cyclops: { fbx: path.join(CUTE, 'FBX/Cyclops.fbx'), tex: path.join(CUTE, 'Textures/Cyclops_Texture.png') },
  Ghost: { fbx: path.join(CUTE, 'FBX/Ghost.fbx'), tex: path.join(CUTE, 'Textures/Ghost_Texture.png') },
  Skull: { fbx: path.join(CUTE, 'FBX/Skull.fbx'), tex: path.join(CUTE, 'Textures/Skull_Texture.png') },
  Skeleton: { fbx: path.join(PACK, 'Skeleton.fbx') },
  Slime: { fbx: path.join(PACK, 'Slime.fbx') },
  Bat: { fbx: path.join(PACK, 'Bat.fbx') },
  // Hell Ground bosses (M12)
  Dragon: { fbx: path.join(PACK, 'Dragon.fbx') },
  YellowDragon: { fbx: path.join(CUTE, 'FBX/YellowDragon.fbx'), tex: path.join(CUTE, 'Textures/YellowDragon_Texture.png') },
  Cthulhu: { fbx: path.join(CUTE, 'FBX/Cthulhu.fbx'), tex: path.join(CUTE, 'Textures/Cthulhu_Texture.png') },
};

fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await browser.newPage();
  for (const [name, src] of Object.entries(MODELS)) {
    fs.copyFileSync(src.fbx, path.join(OUT, `${name}.fbx`));
    if (src.tex) {
      const b64 = fs.readFileSync(src.tex).toString('base64');
      const out = await page.evaluate(async (b64) => {
        const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
        const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const size = Math.min(256, bmp.width);
        const canvas = new OffscreenCanvas(size, size);
        canvas.getContext('2d').drawImage(bmp, 0, 0, size, size);
        const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.9 });
        const ab = new Uint8Array(await blob.arrayBuffer());
        let s = '';
        for (let i = 0; i < ab.length; i += 0x8000) s += String.fromCharCode(...ab.subarray(i, i + 0x8000));
        return btoa(s);
      }, b64);
      fs.writeFileSync(path.join(OUT, `${name}.webp`), Buffer.from(out, 'base64'));
    }
  }
} finally {
  await browser.close();
}
fs.writeFileSync(path.join(OUT, 'LICENSE.txt'), 'Monsters by Quaternius (quaternius.com), CC0 1.0 Universal: "Animated Monster Pack" and "Cute Animated Monsters", via OpenGameArt.\n');
const total = fs.readdirSync(OUT).reduce((s, f) => s + fs.statSync(path.join(OUT, f)).size, 0);
console.log(`monsters: ${fs.readdirSync(OUT).length} files, ${(total / 1024 / 1024).toFixed(2)} MB`);
