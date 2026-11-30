import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { createServer } from '../server.mjs';

const SHOTS_DIR = process.argv[2] || process.env.SHOTS_DIR || path.resolve('tests/.shots');

async function verify() {
  await fs.mkdir(SHOTS_DIR, { recursive: true });

  const server = createServer({ root: process.env.PD_ROOT ? path.resolve(process.env.PD_ROOT) : undefined });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--no-proxy-server'],
  });
  const errors = [];

  try {
    // --- 1. Desktop Verification (1280x800) ---
    const desktopCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await desktopCtx.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`desktop console.error: ${msg.text()}`);
    });
    page.on('pageerror', (err) => errors.push(`desktop pageerror: ${err.message}`));

    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForTimeout(350);

    // First launch: photosensitivity warning -> intro -> tutorial (skipped here) -> lobby.
    let snap = await page.evaluate(() => window.__PHOTON_STATE__());
    assert.equal(snap.firstLaunch, 'warning');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'desktop-warning.png') });
    await page.click('#btn-warning-ok');
    await page.waitForTimeout(400);
    snap = await page.evaluate(() => window.__PHOTON_STATE__());
    assert.equal(snap.firstLaunch, 'intro');
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(SHOTS_DIR, 'desktop-intro.png') });
    await page.click('#btn-intro-skip');
    await page.waitForTimeout(700);
    snap = await page.evaluate(() => window.__PHOTON_STATE__());
    assert.equal(snap.mode, 'tutorial');
    assert.equal(snap.state, 'playing');
    await page.waitForFunction(() => !document.querySelector('#coach-card').classList.contains('hidden'), null, { timeout: 15000 });
    await page.screenshot({ path: path.join(SHOTS_DIR, 'desktop-tutorial.png') });
    await page.click('#btn-skip-tutorial');
    await page.waitForTimeout(400);
    snap = await page.evaluate(() => window.__PHOTON_STATE__());
    assert.equal(snap.state, 'title');
    assert.equal(snap.flags.tutorialDone, true);
    assert.equal(snap.renderer, '3d', 'desktop should use the WebGL renderer');
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(SHOTS_DIR, 'desktop-lobby.png') });

    // Runners (M3): pick Dez and wait for the human model to replace the craft.
    await page.click('#tab-runners');
    await page.waitForTimeout(160);
    await page.click('[data-runner-id="dez"]'); // previews Dez
    snap = await page.evaluate(() => window.__PHOTON_STATE__());
    assert.equal(snap.runnerId, 'dez');
    await page.click('#store-action'); // EQUIP (M11: preview first, then buy or equip)
    await page.click('#btn-close-drawer');
    await page.waitForFunction(() => window.__PHOTON_STATE__().runnerVisible === true, null, { timeout: 30000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(SHOTS_DIR, 'desktop-runner-lobby.png') });

    // Dressing room: clear studio light, change a colour and hair, saved per runner.
    await page.click('#btn-dressing');
    await page.waitForFunction(() => window.__PHOTON_STATE__().dressing === true);
    await page.click('[data-dress-tab="colours"]');
    await page.click('[data-dress="top:#f2b13c"]');
    await page.click('[data-dress-tab="hair"]');
    await page.click('[data-dress="hair:hair_long"]');
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(SHOTS_DIR, 'desktop-dressing-room.png') });
    await page.click('#btn-dress-done');
    snap = await page.evaluate(() => window.__PHOTON_STATE__());
    assert.equal(snap.dressing, false);
    assert.equal(snap.outfits.dez.top, '#f2b13c');
    assert.equal(snap.outfits.dez.hair, 'hair_long');

    // Preview CRYO SNOW biome + Nova Blade live in Hangar!
    await page.click('#btn-open-hangar');
    await page.waitForTimeout(160);
    await page.click('[data-item-id="blade"]');
    await page.click('#store-action');
    await page.click('#btn-close-drawer');
    await page.click('#tab-worlds');
    await page.waitForTimeout(140);
    await page.click('[data-item-id="snow"]');
    await page.waitForTimeout(260);
    snap = await page.evaluate(() => window.__PHOTON_STATE__());
    assert.equal(snap.biomeId, 'snow');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'desktop-snow-hangar.png') });

    // Switch back to Intertwine (auto) & close drawer
    await page.click('[data-item-id="auto"]');
    await page.click('#btn-close-drawer');
    await page.waitForTimeout(140);

    // Story archive, achievements and profile drawers
    await page.click('#tab-story');
    await page.waitForTimeout(160);
    await page.click('#btn-close-drawer');
    await page.click('#btn-open-missions');
    await page.waitForTimeout(140);
    await page.click('.subtab-btn:has-text("ACHIEVEMENTS")');
    await page.waitForTimeout(140);
    await page.click('#btn-close-drawer');
    await page.click('#btn-profile');
    await page.waitForTimeout(160);
    await page.screenshot({ path: path.join(SHOTS_DIR, 'desktop-profile.png') });
    await page.click('#btn-close-drawer');

    // HARDCORE (a switch on ENDLESS since the 2026-11-29 layout pass): one hull cell.
    await page.click('#btn-modes');
    await page.click('#btn-mode'); // HARDCORE switch on the ENDLESS card
    await page.click('#btn-close-drawer');
    await page.click('#btn-start');
    await page.waitForTimeout(350);
    snap = await page.evaluate(() => window.__PHOTON_STATE__());
    assert.equal(snap.state, 'playing');
    assert.equal(snap.mode, 'hardcore');
    assert.equal(snap.maxHealth, 1);
    assert.equal(await page.locator('#hud-health .health-cell').count(), 1);

    // Quit from pause banks the run (AUDIT B5).
    await page.waitForTimeout(1500);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(120);
    const banked = await page.evaluate(() => window.PhotonAndroidBridge.onBackPressed());
    assert.equal(banked, true);
    snap = await page.evaluate(() => window.__PHOTON_STATE__());
    assert.equal(snap.state, 'title');
    assert.equal(snap.renderer, '3d', 'desktop should use the WebGL renderer');
    assert.ok(snap.bestDistance > 0, 'quitting from pause should bank the run');

    // ENDLESS: three hull cells (switch HARDCORE off again).
    await page.click('#btn-modes');
    await page.click('#btn-mode');
    await page.click('#btn-close-drawer');
    await page.click('#btn-start');
    await page.waitForTimeout(350);
    snap = await page.evaluate(() => window.__PHOTON_STATE__());
    assert.equal(snap.maxHealth, 3);
    assert.equal(await page.locator('#hud-health .health-cell').count(), 3);

    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ShiftLeft');
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOTS_DIR, 'desktop-endless-gameplay.png') });

    // WebGL context loss + restore must not break the game (README Lane B8).
    await page.evaluate(() => {
      const gl = document.querySelector('#game-canvas').getContext('webgl2');
      const ext = gl && gl.getExtension('WEBGL_lose_context');
      if (!ext) return;
      ext.loseContext();
      setTimeout(() => ext.restoreContext(), 400);
    });
    await page.waitForTimeout(1500);
    snap = await page.evaluate(() => window.__PHOTON_STATE__());
    assert.equal(snap.renderer, '3d');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'desktop-after-context-restore.png') });

    // Pause -> Resume countdown
    await page.keyboard.press('Escape');
    await page.waitForTimeout(120);
    await page.click('#btn-resume');
    await page.waitForTimeout(150);
    snap = await page.evaluate(() => window.__PHOTON_STATE__());
    assert.ok(snap.resumeCountdown > 0);
    await desktopCtx.close();

    // --- 2. Mobile Verification (390x844, touch) ---
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const mPage = await mobileCtx.newPage();
    mPage.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`mobile console.error: ${msg.text()}`);
    });
    mPage.on('pageerror', (err) => errors.push(`mobile pageerror: ${err.message}`));

    await mPage.goto(baseUrl, { waitUntil: 'networkidle' });
    await mPage.waitForTimeout(320);
    // Phone first launch: play the whole tutorial this time.
    await mPage.tap('#btn-warning-ok');
    await mPage.waitForTimeout(300);
    await mPage.tap('#btn-intro-skip');
    await mPage.waitForTimeout(1200);
    await mPage.screenshot({ path: path.join(SHOTS_DIR, 'mobile-tutorial.png') });
    await mPage.waitForFunction(() => window.__PHOTON_STATE__().ready === true, null, { timeout: 40000 });
    await mPage.screenshot({ path: path.join(SHOTS_DIR, 'mobile-ready.png') });
    await mPage.tap('#btn-ready-go');
    await mPage.waitForTimeout(500);
    await mPage.screenshot({ path: path.join(SHOTS_DIR, 'mobile-lobby.png') });

    const overflowHome = await mPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(overflowHome, false, 'mobile home should not overflow horizontally');

    // Preview SOLAR DESERT biome on mobile!
    await mPage.tap('#tab-worlds');
    await mPage.waitForTimeout(150);
    await mPage.tap('[data-item-id="desert"]');
    await mPage.waitForTimeout(240);
    await mPage.tap('#btn-close-drawer');
    await mPage.waitForTimeout(160);
    await mPage.screenshot({ path: path.join(SHOTS_DIR, 'mobile-desert-home.png') });

    // LITE 2D fallback and back to AUTO 3D.
    await mPage.tap('#btn-home-settings');
    await mPage.waitForTimeout(140);
    await mPage.tap('[data-setting-option="GRAPHICS QUALITY:lite"]');
    await mPage.waitForTimeout(250);
    let ms = await mPage.evaluate(() => window.__PHOTON_STATE__());
    assert.equal(ms.renderer, '2d', 'LITE 2D should switch to the Canvas renderer');
    await mPage.tap('#btn-close-drawer');
    await mPage.waitForTimeout(300);
    await mPage.screenshot({ path: path.join(SHOTS_DIR, 'mobile-lite-home.png') });
    await mPage.tap('#btn-home-settings');
    await mPage.waitForTimeout(140);
    await mPage.tap('[data-setting-option="GRAPHICS QUALITY:auto"]');
    await mPage.waitForTimeout(250);
    ms = await mPage.evaluate(() => window.__PHOTON_STATE__());
    assert.equal(ms.renderer, '3d', 'AUTO should switch back to WebGL');
    await mPage.tap('#btn-close-drawer');
    await mPage.waitForTimeout(140);

    // Enable Mobile Arcade Buttons and launch Endless mode (3 HP, 8/10 Lethal)
    await mPage.tap('#btn-home-settings');
    await mPage.waitForTimeout(140);
    await mPage.tap('[data-setting-option="MOBILE CONTROLS:buttons"]');
    await mPage.tap('#btn-close-drawer');
    await mPage.waitForTimeout(140);

    await mPage.tap('#btn-start');
    await mPage.waitForTimeout(700);
    const overflowHud = await mPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(overflowHud, false, 'mobile HUD should not overflow horizontally');
    await mPage.screenshot({ path: path.join(SHOTS_DIR, 'mobile-desert-gameplay.png') });

    const backHandled = await mPage.evaluate(() => window.PhotonAndroidBridge.onBackPressed());
    assert.equal(backHandled, true);

    // Debug jump: preview later acts (gates at 4:00, the Hands at 20:00, chaos at 35:00).
    for (const [minute, actId] of [[4.2, 'phase'], [20.5, 'hands'], [36, 'chaos']]) {
      await mPage.goto(`${baseUrl}/?debug=1&start=${minute}`, { waitUntil: 'networkidle' });
      await mPage.waitForTimeout(250);
      await mPage.tap('#btn-modes');
      await mPage.tap('[data-mode="zen"]'); // no damage, so the run survives long enough to look at
      await mPage.tap('#btn-start');
      await mPage.waitForTimeout(2600);
      if (actId === 'hands') {
        // wait for the Architect's Hand to actually be on screen
        await mPage.waitForFunction(() => window.__PHOTON_STATE__().phantomHandCount > 0, null, { timeout: 30000 }).catch(() => {});
        await mPage.waitForTimeout(900);
      }
      const s = await mPage.evaluate(() => window.__PHOTON_STATE__());
      assert.equal(s.actId, actId, `start=${minute} should land in act ${actId}`);
      assert.ok(await mPage.locator('.debug-overlay').isVisible(), 'debug overlay visible');
      await mPage.screenshot({ path: path.join(SHOTS_DIR, `mobile-act-${actId}.png`) });
    }

    await mobileCtx.close();

    // Swipes (owner feedback 2026-11-28): one swipe moves exactly one lane, however long.
    const swipeCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await swipeCtx.addInitScript(() => {
      try {
        localStorage.setItem('photon_drift_save_v3', JSON.stringify({ totalRuns: 2, selectedMode: 'zen', flags: { warningSeen: true, introSeen: true, tutorialDone: true } }));
      } catch {}
    });
    const sPage = await swipeCtx.newPage();
    await sPage.goto(`${baseUrl}/?debug=1`, { waitUntil: 'networkidle' });
    await sPage.waitForTimeout(800);
    await sPage.tap('#btn-start');
    await sPage.waitForTimeout(1300);
    const swipe = (dx) =>
      sPage.evaluate(async (dx) => {
        const target = document.getElementById('game-canvas').parentElement;
        const mk = (x, y) => new Touch({ identifier: 3, target, clientX: x, clientY: y });
        target.dispatchEvent(new TouchEvent('touchstart', { touches: [mk(195, 600)], changedTouches: [mk(195, 600)], bubbles: true }));
        for (let i = 1; i <= 16; i++) {
          const p = mk(195 + (dx * i) / 16, 600);
          target.dispatchEvent(new TouchEvent('touchmove', { touches: [p], changedTouches: [p], bubbles: true }));
        }
        target.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [mk(195 + dx, 600)], bubbles: true }));
        return window.__PHOTON_DEBUG__.engine().player.lane;
      }, dx);
    assert.equal(await swipe(-180), -1, 'a long swipe left moves one lane');
    assert.equal(await swipe(45), 0, 'a short swipe right moves one lane');
    assert.equal(await swipe(220), 1, 'a long swipe right moves one lane');
    await swipeCtx.close();

    assert.equal(errors.length, 0, `Browser errors detected:\n${errors.join('\n')}`);
    console.log(JSON.stringify({ ok: true, shotsDir: SHOTS_DIR }, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
}

verify().catch((err) => {
  console.error(err);
  process.exit(1);
});
