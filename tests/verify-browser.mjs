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

    let snap = await page.evaluate(() => window.__PHOTON_STATE__());
    assert.equal(snap.state, 'title');

    // Preview CRYO SNOW biome + Nova Blade live in Hangar!
    await page.click('#btn-open-hangar');
    await page.waitForTimeout(160);
    await page.click('[data-item-id="blade"]');
    await page.click('.subtab-btn:has-text("WORLD")');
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

    // Check Story Log tab inside Story & Tech drawer
    await page.click('#btn-open-missions');
    await page.waitForTimeout(140);
    await page.click('.subtab-btn:has-text("STORY")');
    await page.waitForTimeout(160);
    await page.click('#btn-close-drawer');

    // HARDCORE: one hull cell.
    await page.click('[data-mode="hardcore"]');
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
    assert.ok(snap.bestDistance > 0, 'quitting from pause should bank the run');

    // ENDLESS: three hull cells.
    await page.click('[data-mode="endless"]');
    await page.click('#btn-start');
    await page.waitForTimeout(350);
    snap = await page.evaluate(() => window.__PHOTON_STATE__());
    assert.equal(snap.maxHealth, 3);
    assert.equal(await page.locator('#hud-health .health-cell').count(), 3);

    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ShiftLeft');
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOTS_DIR, 'desktop-endless-gameplay.png') });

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

    const overflowHome = await mPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(overflowHome, false, 'mobile home should not overflow horizontally');

    // Preview SOLAR DESERT biome on mobile!
    await mPage.tap('#btn-open-hangar');
    await mPage.waitForTimeout(150);
    await mPage.tap('.subtab-btn:has-text("WORLD")');
    await mPage.waitForTimeout(140);
    await mPage.tap('[data-item-id="desert"]');
    await mPage.waitForTimeout(240);
    await mPage.tap('#btn-close-drawer');
    await mPage.waitForTimeout(160);
    await mPage.screenshot({ path: path.join(SHOTS_DIR, 'mobile-desert-home.png') });

    // Enable Mobile Arcade Buttons and launch Endless mode (3 HP, 8/10 Lethal)
    await mPage.tap('#btn-open-settings');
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
      await mPage.tap('#btn-start');
      await mPage.waitForTimeout(2600);
      const s = await mPage.evaluate(() => window.__PHOTON_STATE__());
      assert.equal(s.actId, actId, `start=${minute} should land in act ${actId}`);
      assert.ok(await mPage.locator('.debug-overlay').isVisible(), 'debug overlay visible');
      await mPage.screenshot({ path: path.join(SHOTS_DIR, `mobile-act-${actId}.png`) });
    }

    await mobileCtx.close();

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
