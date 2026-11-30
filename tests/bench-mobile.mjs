import { chromium } from 'playwright';
import { createServer } from '../server.mjs';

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
    // Skip the first-launch flow and start in Zen with a runner.
    await ctx.addInitScript(() => {
      try {
        localStorage.setItem('photon_drift_save_v3', JSON.stringify({ totalRuns: 1, selectedMode: 'zen', selectedRunner: 'kai', flags: { warningSeen: true, introSeen: true, tutorialDone: true } }));
      } catch {}
    });
    const page = await ctx.newPage();
    // BENCH_QUERY='?debug=1&start=2.9' benches inside the Snow World (M9)
    await page.goto(baseUrl + (process.env.BENCH_QUERY || ''), { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__PHOTON_STATE__().runnerVisible === true, null, { timeout: 30000 }).catch(() => {});
    // BENCH_LOBBY_WAIT=6000: let the lobby's shader prewarm finish first (as a player would)
    await page.waitForTimeout(Number(process.env.BENCH_LOBBY_WAIT || 0));
    await page.tap('#btn-start');
    await page.waitForTimeout(1500);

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
