import { createRequire } from 'node:module';
import { createServer } from '../server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/Ifrenzy/pw-verify/node_modules/playwright');

async function bench() {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--no-proxy-server', '--enable-precise-memory-info'],
  });

  try {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      hasTouch: true,
      isMobile: true,
    });
    const page = await ctx.newPage();
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.tap('[data-mode="zen"]');
    await page.tap('#btn-start');

    const metrics = await page.evaluate(async () => {
      const frameTimes = [];
      let last = performance.now();
      const startMem = performance.memory ? performance.memory.usedJSHeapSize : 0;

      await new Promise((resolve) => {
        function tick(now) {
          frameTimes.push(now - last);
          last = now;
          if (frameTimes.length >= 120) resolve();
          else requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });

      const endMem = performance.memory ? performance.memory.usedJSHeapSize : 0;
      const sorted = [...frameTimes].sort((a, b) => a - b);
      const avg = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
      const p95 = sorted[Math.floor(sorted.length * 0.95)];
      const max = sorted[sorted.length - 1];
      const canvas = document.getElementById('game-canvas');
      return {
        canvasPx: `${canvas.width}x${canvas.height} (${((canvas.width * canvas.height) / 1e6).toFixed(2)} MP)`,
        avgFrameMs: Number(avg.toFixed(2)),
        p95FrameMs: Number(p95.toFixed(2)),
        maxFrameMs: Number(max.toFixed(2)),
        fpsEstimate: Number((1000 / avg).toFixed(1)),
        heapStartMB: Number((startMem / 1048576).toFixed(2)),
        heapEndMB: Number((endMem / 1048576).toFixed(2)),
        heapDeltaMB: Number(((endMem - startMem) / 1048576).toFixed(2)),
      };
    });

    console.log(JSON.stringify(metrics, null, 2));
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }
}

bench().catch((e) => {
  console.error(e);
  process.exit(1);
});
