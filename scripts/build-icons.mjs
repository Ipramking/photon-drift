// Draws the Photon Drift icon in code (headless Edge canvas) and writes every size we need:
//   android-app/icon/  -> launcher (legacy + round), adaptive foreground/background, splash
//   public/icons/      -> PWA icons (192, 512, maskable 512) and the favicon
// Usage: node scripts/build-icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ANDROID_OUT = path.join(ROOT, 'android-app', 'icon');
const PWA_OUT = path.join(ROOT, 'public', 'icons');

// Runs in the browser: draws one layer at `size` px. layer: 'full' | 'fg' | 'bg'.
function draw({ size, layer, round, safe }) {
  const c = new OffscreenCanvas(size, size);
  const g = c.getContext('2d');
  const S = size / 1024;
  g.scale(S, S);
  const W = 1024;

  const background = () => {
    const bg = g.createRadialGradient(512, 420, 40, 512, 520, 760);
    bg.addColorStop(0, '#3a0d5e');
    bg.addColorStop(0.55, '#140629');
    bg.addColorStop(1, '#05020f');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, W);
    // stars
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    g.fillStyle = 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 70; i++) {
      const x = rnd() * W;
      const y = rnd() * 430;
      g.globalAlpha = 0.25 + rnd() * 0.6;
      g.fillRect(x, y, 3 + rnd() * 3, 3 + rnd() * 3);
    }
    g.globalAlpha = 1;
  };

  const foreground = () => {
    g.save();
    // keep the art inside the adaptive-icon safe zone (66% circle) when asked
    if (safe) {
      g.translate(512, 512);
      g.scale(0.78, 0.78);
      g.translate(-512, -512);
    }
    const horizon = 560;
    // synthwave sun with scanline cut-outs
    const sunR = 230;
    const sunY = horizon - 40;
    const sg = g.createLinearGradient(0, sunY - sunR, 0, horizon);
    sg.addColorStop(0, '#fff07a');
    sg.addColorStop(0.45, '#ff9f4a');
    sg.addColorStop(1, '#ff2bd6');
    g.save();
    g.beginPath();
    g.arc(512, sunY, sunR, Math.PI, 0);
    g.lineTo(512 + sunR, horizon);
    g.lineTo(512 - sunR, horizon);
    g.closePath();
    g.clip();
    g.shadowColor = '#ff4fd8';
    g.shadowBlur = 60;
    g.fillStyle = sg;
    g.fillRect(512 - sunR, sunY - sunR, sunR * 2, sunR * 2);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 6; i++) {
      const y = sunY - 30 + i * 28;
      g.fillRect(0, y, W, 6 + i * 3);
    }
    g.restore();
    // neon road in perspective
    g.save();
    g.beginPath();
    g.moveTo(470, horizon);
    g.lineTo(554, horizon);
    g.lineTo(980, 1024);
    g.lineTo(44, 1024);
    g.closePath();
    const rg = g.createLinearGradient(0, horizon, 0, 1024);
    rg.addColorStop(0, '#1b0838');
    rg.addColorStop(1, '#070214');
    g.fillStyle = rg;
    g.fill();
    g.clip();
    g.strokeStyle = 'rgba(0,245,255,0.55)';
    g.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      const t = Math.pow(i / 8, 1.8);
      const y = horizon + t * (1024 - horizon);
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y);
      g.stroke();
    }
    g.restore();
    // rails
    g.shadowColor = '#00f5ff';
    g.shadowBlur = 30;
    g.strokeStyle = '#7ffcff';
    g.lineWidth = 14;
    g.lineCap = 'round';
    for (const [x0, x1] of [[470, 44], [554, 980]]) {
      g.beginPath();
      g.moveTo(x0, horizon);
      g.lineTo(x1, 1024);
      g.stroke();
    }
    // horizon glow
    g.shadowBlur = 0;
    const hz = g.createLinearGradient(0, horizon - 6, 0, horizon + 10);
    hz.addColorStop(0, 'rgba(255,43,214,0)');
    hz.addColorStop(0.5, 'rgba(255,120,230,0.9)');
    hz.addColorStop(1, 'rgba(255,43,214,0)');
    g.fillStyle = hz;
    g.fillRect(120, horizon - 6, 784, 16);
    // runner: a dark silhouette with a neon outline, leaning hard into the sprint
    g.save();
    g.translate(530, 780);
    g.rotate(0.16);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const pose = [
      [[0, -46], [-70, 30], [-150, 46], 38, 0.8], // back leg
      [[10, -214], [-66, -176], [-108, -112], 30, 0.8], // back arm
      [[-4, -46], [16, -214], null, 60, 1], // torso
      [[0, -46], [86, -10], [70, 104], 40, 1], // front leg, knee up
      [[16, -214], [98, -190], [136, -250], 30, 1], // front arm
    ];
    const strokePose = (color, extra, blur) => {
      g.shadowColor = '#00f5ff';
      g.shadowBlur = blur;
      g.strokeStyle = color;
      for (const [a, b, c2, w, alpha] of pose) {
        g.globalAlpha = alpha;
        g.lineWidth = w + extra;
        g.beginPath();
        g.moveTo(a[0], a[1]);
        g.lineTo(b[0], b[1]);
        if (c2) g.lineTo(c2[0], c2[1]);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.fillStyle = color;
      g.beginPath();
      g.arc(36, -278, 46 + extra / 2, 0, Math.PI * 2);
      g.fill();
    };
    // speed streaks behind the runner
    g.shadowColor = '#ff2bd6';
    g.shadowBlur = 20;
    g.strokeStyle = 'rgba(255,90,220,0.85)';
    for (const [y, len] of [[-230, 210], [-150, 260], [-70, 190], [10, 240]]) {
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(-150, y);
      g.lineTo(-150 - len, y + 8);
      g.stroke();
    }
    strokePose('#7ffcff', 16, 40); // neon outline
    strokePose('#0b0520', 0, 0); // dark body
    g.restore();
    g.restore();
  };

  if (layer === 'bg' || layer === 'full') background();
  if (layer === 'fg' || layer === 'full') foreground();
  if (round || layer === 'full-rounded') {
    // nothing: masks are applied below
  }
  return c;
}

async function render(page, spec) {
  const b64 = await page.evaluate(async ({ spec, drawSrc }) => {
    // eslint-disable-next-line no-new-func
    const fn = new Function(`return (${drawSrc})`)();
    let canvas = fn(spec);
    if (spec.mask) {
      const out = new OffscreenCanvas(spec.size, spec.size);
      const g = out.getContext('2d');
      g.beginPath();
      if (spec.mask === 'circle') g.arc(spec.size / 2, spec.size / 2, spec.size / 2, 0, Math.PI * 2);
      else g.roundRect(0, 0, spec.size, spec.size, spec.size * 0.2);
      g.clip();
      g.drawImage(canvas, 0, 0);
      canvas = out;
    }
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    const ab = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < ab.length; i += 0x8000) s += String.fromCharCode(...ab.subarray(i, i + 0x8000));
    return btoa(s);
  }, { spec, drawSrc: draw.toString() });
  return Buffer.from(b64, 'base64');
}

fs.mkdirSync(ANDROID_OUT, { recursive: true });
fs.mkdirSync(PWA_OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await browser.newPage();
  const jobs = [
    // Android legacy launcher (rounded square) and round launcher, per density
    ...[['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]].flatMap(([d, px]) => [
      { file: path.join(ANDROID_OUT, `ic_launcher_${d}.png`), size: px, layer: 'full', mask: 'rounded' },
      { file: path.join(ANDROID_OUT, `ic_launcher_round_${d}.png`), size: px, layer: 'full', mask: 'circle' },
    ]),
    // Adaptive icon layers (432 px = xxxhdpi 108 dp) and the splash icon
    { file: path.join(ANDROID_OUT, 'ic_launcher_foreground.png'), size: 432, layer: 'fg', safe: true },
    { file: path.join(ANDROID_OUT, 'ic_launcher_background.png'), size: 432, layer: 'bg' },
    { file: path.join(ANDROID_OUT, 'splash_icon.png'), size: 432, layer: 'fg', safe: true },
    // PWA
    { file: path.join(PWA_OUT, 'icon-192.png'), size: 192, layer: 'full', mask: 'rounded' },
    { file: path.join(PWA_OUT, 'icon-512.png'), size: 512, layer: 'full', mask: 'rounded' },
    { file: path.join(PWA_OUT, 'icon-maskable-512.png'), size: 512, layer: 'full', safe: true },
    { file: path.join(PWA_OUT, 'favicon-64.png'), size: 64, layer: 'full', mask: 'rounded' },
    { file: path.join(ROOT, 'docs', 'upgrade', 'icon-preview.png'), size: 512, layer: 'full', mask: 'rounded' },
  ];
  for (const job of jobs) {
    fs.writeFileSync(job.file, await render(page, job));
  }
  console.log(`icons written: ${jobs.length}`);
} finally {
  await browser.close();
}
