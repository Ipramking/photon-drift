import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ANDROID_DIR = path.dirname(fileURLToPath(import.meta.url));
const GAME_ROOT = path.resolve(ANDROID_DIR, '..');
const APP_MAIN = path.join(ANDROID_DIR, 'app', 'src', 'main');
const ASSETS_WWW = path.join(APP_MAIN, 'assets', 'www');
const RES_DIR = path.join(APP_MAIN, 'res');
const BUILD_DIR = path.join(ANDROID_DIR, 'build-out');

const JBR_BIN = 'C:\\Program Files\\Android\\Android Studio\\jbr\\bin';
const SDK_ROOT = path.join(process.env.LOCALAPPDATA || 'C:\\Users\\Ifrenzy\\AppData\\Local', 'Android', 'Sdk');
const BUILD_TOOLS = path.join(SDK_ROOT, 'build-tools', '36.1.0');
const ANDROID_JAR = path.join(SDK_ROOT, 'platforms', 'android-36', 'android.jar');
const DEBUG_KEYSTORE = path.join(process.env.USERPROFILE || 'C:\\Users\\Ifrenzy', '.android', 'debug.keystore');

const AAPT2 = path.join(BUILD_TOOLS, 'aapt2.exe');
const D8 = path.join(BUILD_TOOLS, 'd8.bat');
const ZIPALIGN = path.join(BUILD_TOOLS, 'zipalign.exe');
const APKSIGNER = path.join(BUILD_TOOLS, 'apksigner.bat');
const JAVAC = path.join(JBR_BIN, 'javac.exe');
const JAR = path.join(JBR_BIN, 'jar.exe');

// --- Minimal zero-dependency PNG encoder for crisp glowing Photon Core launcher icons ---
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0;
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderPhotonIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size * 0.5;
  const cy = size * 0.5;
  const maxR = size * 0.5;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5 - cx) / maxR;
      const ny = (y + 0.5 - cy) / maxR;
      const d = Math.hypot(nx, ny);

      // Deep neon obsidian background gradient (#050312 -> #180838)
      let r = 5 + Math.max(0, 1 - d) * 18;
      let g = 3 + Math.max(0, 1 - d) * 7;
      let b = 18 + Math.max(0, 1 - d) * 42;

      // Subtle magenta/cyan outer halo
      const halo = Math.exp(-Math.pow(d / 0.62, 2));
      r += halo * 38;
      g += halo * 160;
      b += halo * 210;

      // Tilted glowing cyan gyro ring 1
      const cos1 = Math.cos(-0.42), sin1 = Math.sin(-0.42);
      const rx1 = nx * cos1 - ny * sin1;
      const ry1 = nx * sin1 + ny * cos1;
      const ring1Dist = Math.abs(Math.hypot(rx1 / 0.78, ry1 / 0.28) - 1);
      if (ring1Dist < 0.14) {
        const k = 1 - ring1Dist / 0.14;
        r += k * 40;
        g += k * 245;
        b += k * 255;
      }

      // Tilted glowing magenta gyro ring 2
      const cos2 = Math.cos(0.65), sin2 = Math.sin(0.65);
      const rx2 = nx * cos2 - ny * sin2;
      const ry2 = nx * sin2 + ny * cos2;
      const ring2Dist = Math.abs(Math.hypot(rx2 / 0.72, ry2 / 0.3) - 1);
      if (ring2Dist < 0.14) {
        const k = 1 - ring2Dist / 0.14;
        r += k * 255;
        g += k * 43;
        b += k * 214;
      }

      // Glowing Photon Core sphere in center
      if (d < 0.44) {
        const coreT = 1 - d / 0.44;
        const spec = Math.exp(-Math.pow(Math.hypot(nx + 0.12, ny + 0.14) / 0.22, 2));
        r = r * 0.2 + 40 + coreT * 180 + spec * 180;
        g = g * 0.2 + 185 + coreT * 70 + spec * 100;
        b = b * 0.2 + 240 + coreT * 30 + spec * 40;
      }

      const idx = (y * size + x) * 4;
      rgba[idx] = Math.max(0, Math.min(255, Math.round(r)));
      rgba[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      rgba[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      rgba[idx + 3] = 255;
    }
  }
  return encodePng(size, size, rgba);
}

function run(exe, args, opts = {}) {
  const env = {
    ...process.env,
    JAVA_HOME: path.dirname(JBR_BIN),
    PATH: `${JBR_BIN};${BUILD_TOOLS};${process.env.PATH || ''}`,
  };
  const isBat = exe.toLowerCase().endsWith('.bat') || exe.toLowerCase().endsWith('.cmd');
  if (isBat) {
    return execFileSync('cmd.exe', ['/c', exe, ...args], { stdio: 'pipe', env, ...opts }).toString('utf8');
  }
  return execFileSync(exe, args, { stdio: 'pipe', env, ...opts }).toString('utf8');
}

function syncGameAssets() {
  // Ship the Vite production build (bundled, minified, no CDN), not raw source.
  const dist = path.join(GAME_ROOT, 'dist');
  if (!fs.existsSync(path.join(dist, 'index.html'))) {
    throw new Error('dist/ is missing: run "npm run build" first (or "npm run apk").');
  }
  fs.rmSync(ASSETS_WWW, { recursive: true, force: true });
  fs.cpSync(dist, ASSETS_WWW, { recursive: true });
}

function generateIcons() {
  const densities = [
    ['mipmap-mdpi', 48],
    ['mipmap-hdpi', 72],
    ['mipmap-xhdpi', 96],
    ['mipmap-xxhdpi', 144],
    ['mipmap-xxxhdpi', 192],
  ];
  // M7: the icon is drawn by scripts/build-icons.mjs into android-app/icon/ (runner + sun).
  const ICON_DIR = path.join(ANDROID_DIR, 'icon');
  const art = fs.existsSync(path.join(ICON_DIR, 'ic_launcher_foreground.png'));
  for (const [folder, size] of densities) {
    const dir = path.join(RES_DIR, folder);
    fs.mkdirSync(dir, { recursive: true });
    const d = folder.replace('mipmap-', '');
    if (art) {
      fs.copyFileSync(path.join(ICON_DIR, `ic_launcher_${d}.png`), path.join(dir, 'ic_launcher.png'));
      fs.copyFileSync(path.join(ICON_DIR, `ic_launcher_round_${d}.png`), path.join(dir, 'ic_launcher_round.png'));
    } else {
      fs.writeFileSync(path.join(dir, 'ic_launcher.png'), renderPhotonIcon(size));
      fs.writeFileSync(path.join(dir, 'ic_launcher_round.png'), renderPhotonIcon(size));
    }
  }
  if (art) {
    const nodpi = path.join(RES_DIR, 'drawable-nodpi');
    fs.mkdirSync(nodpi, { recursive: true });
    for (const f of ['ic_launcher_foreground.png', 'ic_launcher_background.png', 'splash_icon.png']) {
      fs.copyFileSync(path.join(ICON_DIR, f), path.join(nodpi, f));
    }
  }
}

/**
 * Normalizes any Windows backslash ('\') separators inside ZIP entry filenames
 * to POSIX forward slashes ('/') so Android's AssetManager.open("www/index.html")
 * resolves every asset cleanly on all Android devices.
 */
function normalizeZipEntrySlashes(zipPath) {
  const buf = fs.readFileSync(zipPath);
  let i = 0;
  let fixedCount = 0;

  while (i + 30 <= buf.length) {
    const sig = buf.readUInt32LE(i);
    if (sig === 0x04034b50) {
      // Local File Header
      const nameLen = buf.readUInt16LE(i + 26);
      const extraLen = buf.readUInt16LE(i + 28);
      const compSize = buf.readUInt32LE(i + 18);
      for (let p = i + 30; p < i + 30 + nameLen; p++) {
        if (buf[p] === 0x5c) {
          buf[p] = 0x2f;
          fixedCount++;
        }
      }
      i += 30 + nameLen + extraLen + compSize;
    } else if (sig === 0x02014b50) {
      // Central Directory Header
      const nameLen = buf.readUInt16LE(i + 28);
      const extraLen = buf.readUInt16LE(i + 30);
      const commentLen = buf.readUInt16LE(i + 32);
      for (let p = i + 46; p < i + 46 + nameLen; p++) {
        if (buf[p] === 0x5c) {
          buf[p] = 0x2f;
          fixedCount++;
        }
      }
      i += 46 + nameLen + extraLen + commentLen;
    } else if (sig === 0x06054b50) {
      // End of Central Directory
      break;
    } else {
      // Fallback scan for next signature (handles data descriptors if any)
      i++;
    }
  }

  fs.writeFileSync(zipPath, buf);
  return fixedCount;
}

function main() {
  console.log('1/6 Syncing Photon Drift web assets into Android assets/www...');
  syncGameAssets();

  console.log('2/6 Generating HD Photon Core Android launcher icons...');
  generateIcons();

  const genDir = path.join(BUILD_DIR, 'gen');
  const objDir = path.join(BUILD_DIR, 'obj');
  const dexDir = path.join(BUILD_DIR, 'dex');
  const resFlat = path.join(BUILD_DIR, 'res.zip');
  fs.mkdirSync(genDir, { recursive: true });
  fs.mkdirSync(objDir, { recursive: true });
  fs.mkdirSync(dexDir, { recursive: true });

  console.log('3/6 Compiling & linking Android resources with aapt2 (SDK 36)...');
  run(AAPT2, ['compile', '--dir', RES_DIR, '-o', resFlat]);

  const baseApk = path.join(BUILD_DIR, 'base.apk');
  run(AAPT2, [
    'link',
    '-o', baseApk,
    '-I', ANDROID_JAR,
    '--manifest', path.join(APP_MAIN, 'AndroidManifest.xml'),
    '-A', path.join(APP_MAIN, 'assets'),
    '--java', genDir,
    '--min-sdk-version', '24',
    '--target-sdk-version', '35',
    '--version-code', '1',
    '--version-name', '1.0.0',
    resFlat,
  ]);

  console.log('4/6 Compiling MainActivity.java with Android Studio JBR javac...');
  const javaFiles = [
    path.join(APP_MAIN, 'java', 'com', 'photondrift', 'game', 'MainActivity.java'),
    path.join(genDir, 'com', 'photondrift', 'game', 'R.java'),
  ];
  run(JAVAC, [
    '--release', '11',
    '-classpath', ANDROID_JAR,
    '-d', objDir,
    ...javaFiles,
  ]);

  console.log('5/6 Converting JVM bytecode to Dalvik classes.dex with d8...');
  const classFiles = [];
  function walkClasses(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walkClasses(full);
      else if (entry.name.endsWith('.class')) classFiles.push(full);
    }
  }
  walkClasses(objDir);
  run(D8, ['--min-api', '24', '--lib', ANDROID_JAR, '--output', dexDir, ...classFiles]);

  // Add classes.dex into APK without recompressing resources.arsc, then normalize Windows '\' -> '/'
  run(JAR, ['u0f', baseApk, '-C', dexDir, 'classes.dex']);
  const fixedSlashes = normalizeZipEntrySlashes(baseApk);
  console.log(`   Normalized ${fixedSlashes} Windows path separators in APK entries to POSIX '/'.`);

  console.log('6/6 Zipaligning & signing APK with Android Studio debug.keystore...');
  const alignedApk = path.join(BUILD_DIR, 'aligned.apk');
  const finalApk = path.join(BUILD_DIR, 'PhotonDrift.apk');
  run(ZIPALIGN, ['-f', '-p', '4', baseApk, alignedApk]);
  run(APKSIGNER, [
    'sign',
    '--ks', DEBUG_KEYSTORE,
    '--ks-key-alias', 'androiddebugkey',
    '--ks-pass', 'pass:android',
    '--key-pass', 'pass:android',
    '--v1-signing-enabled', 'true',
    '--v2-signing-enabled', 'true',
    '--v3-signing-enabled', 'true',
    '--out', finalApk,
    alignedApk,
  ]);

  // Verify alignment, signature, and manifest badging!
  run(ZIPALIGN, ['-c', '-p', '4', finalApk]);
  const verifyOut = run(APKSIGNER, ['verify', '--verbose', finalApk]);
  const badgingOut = run(AAPT2, ['dump', 'badging', finalApk]);
  const stat = fs.statSync(finalApk);

  console.log('\n=== APK BUILD & VERIFICATION SUCCEEDED ===');
  console.log(`APK Path: ${finalApk}`);
  console.log(`APK Size: ${(stat.size / 1024).toFixed(1)} KB`);
  console.log(verifyOut.split('\n').slice(0, 6).join('\n'));
  console.log(badgingOut.split('\n').slice(0, 5).join('\n'));
  publishToDesktop(finalApk, badgingOut);
}

/**
 * Owner rule (2026-11-28): every new APK goes to the Desktop as PhotonDrift-<version>.apk and
 * the older Photon Drift APKs there are deleted, so only the latest build is left.
 */
function publishToDesktop(finalApk, badgingOut) {
  const desktop = path.join(os.homedir(), 'Desktop');
  if (!fs.existsSync(desktop)) return;
  const version = (badgingOut.match(/versionName='([^']+)'/) || [])[1] || 'latest';
  const name = `PhotonDrift-${version}.apk`;
  for (const f of fs.readdirSync(desktop)) {
    if (/^PhotonDrift.*\.apk$/i.test(f) && f !== name) {
      fs.rmSync(path.join(desktop, f), { force: true });
      console.log(`Deleted old APK: ${f}`);
    }
  }
  fs.copyFileSync(finalApk, path.join(desktop, name));
  console.log(`Copied to Desktop: ${name}`);
}

main();
