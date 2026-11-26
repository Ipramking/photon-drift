import {
  ACTS,
  CRAFTS,
  GAME_MODES,
  PHASE_PALETTES,
  QUALITY_PRESETS,
  TRAILS,
  UPGRADES,
  WORLD_THEMES,
  minutesToMeters,
} from './config.js';
import { GameEngine } from './engine.js';
import { NeonRenderer } from './renderer.js';
import { Renderer3D } from './render3d/Renderer3D.js';
import { SynthAudio } from './audio.js';
import { HapticsManager } from './haptics.js';
import { attachInputController } from './input.js';
import { getMissionSpec } from './missions.js';
import { STORY_CHAPTERS, formatChapterDepth } from './story.js';
import {
  loadSave,
  persistSave,
  purchaseUpgrade,
  recordRunResult,
  unlockOrEquipItem,
} from './storage.js';

const el = {
  canvas: document.getElementById('game-canvas'),
  hud: document.getElementById('hud'),
  hudModeTag: document.getElementById('hud-mode-tag'),
  hudScore: document.getElementById('hud-score'),
  hudBest: document.getElementById('hud-best'),
  hudCombo: document.getElementById('hud-combo'),
  hudHealth: document.getElementById('hud-health'),
  hudSector: document.getElementById('hud-sector'),
  hudDistance: document.getElementById('hud-distance'),
  hudDistanceUnit: document.getElementById('hud-distance-unit'),
  hudSpeed: document.getElementById('hud-speed'),
  sectorBanner: document.getElementById('sector-banner'),
  sectorBannerTitle: document.getElementById('sector-banner-title'),
  sectorBannerSub: document.getElementById('sector-banner-sub'),
  storyBanner: document.getElementById('story-banner'),
  storySpeaker: document.getElementById('story-speaker'),
  storyText: document.getElementById('story-text'),
  resumeCountdown: document.getElementById('resume-countdown'),
  chipShield: document.getElementById('chip-shield'),
  chipMagnet: document.getElementById('chip-magnet'),
  chipChrono: document.getElementById('chip-chrono'),
  chipMult: document.getElementById('chip-mult'),
  chipGhost: document.getElementById('chip-ghost'),
  chipBoost: document.getElementById('chip-boost'),
  touchPad: document.getElementById('touch-pad'),
  padLeft: document.getElementById('pad-left'),
  padRight: document.getElementById('pad-right'),
  padDuck: document.getElementById('pad-duck'),
  padJump: document.getElementById('pad-jump'),
  fluxHead: document.querySelector('.flux-head'),
  fluxLabel: document.getElementById('flux-label'),
  fluxPct: document.getElementById('flux-pct'),
  fluxFill: document.getElementById('flux-fill'),
  btnPhase: document.getElementById('btn-phase'),
  phaseDot: document.getElementById('phase-dot'),
  phaseLabel: document.getElementById('phase-label'),
  btnMute: document.getElementById('btn-mute'),
  muteLabel: document.getElementById('mute-label'),
  btnPause: document.getElementById('btn-pause'),

  // Home Hub
  overlayTitle: document.getElementById('overlay-title'),
  homeShards: document.getElementById('home-shards'),
  btnHomeSettings: document.getElementById('btn-home-settings'),
  btnPrevCraft: document.getElementById('btn-prev-craft'),
  btnNextCraft: document.getElementById('btn-next-craft'),
  homeCraftName: document.getElementById('home-craft-name'),
  homeCraftPerk: document.getElementById('home-craft-perk'),
  modeSelector: document.getElementById('mode-selector'),
  titleBestScore: document.getElementById('title-best-score'),
  titleBestDist: document.getElementById('title-best-dist'),
  titleDailyBest: document.getElementById('title-daily-best'),
  btnStart: document.getElementById('btn-start'),
  btnOpenHangar: document.getElementById('btn-open-hangar'),
  btnOpenMissions: document.getElementById('btn-open-missions'),
  btnOpenSettings: document.getElementById('btn-open-settings'),
  navHangarSub: document.getElementById('nav-hangar-sub'),
  navMissionsSub: document.getElementById('nav-missions-sub'),
  navSettingsSub: document.getElementById('nav-settings-sub'),

  // Bottom-Sheet Drawer
  drawerBackdrop: document.getElementById('drawer-backdrop'),
  drawerEyebrow: document.getElementById('drawer-eyebrow'),
  drawerTitle: document.getElementById('drawer-title'),
  drawerShards: document.getElementById('drawer-shards'),
  drawerTabs: document.getElementById('drawer-tabs'),
  drawerBody: document.getElementById('drawer-body'),
  btnCloseDrawer: document.getElementById('btn-close-drawer'),

  // Pause
  overlayPause: document.getElementById('overlay-pause'),
  btnResume: document.getElementById('btn-resume'),
  btnRestartPause: document.getElementById('btn-restart-pause'),
  btnFinishZen: document.getElementById('btn-finish-zen'),
  btnToggleSound: document.getElementById('btn-toggle-sound'),
  btnToggleMotion: document.getElementById('btn-toggle-motion'),
  btnTitlePause: document.getElementById('btn-title-pause'),

  // Game Over
  overlayGameOver: document.getElementById('overlay-gameover'),
  gameoverEyebrow: document.getElementById('gameover-eyebrow'),
  gameoverRecord: document.getElementById('gameover-record'),
  gameoverPayout: document.getElementById('gameover-payout'),
  gameoverMissions: document.getElementById('gameover-missions'),
  goScore: document.getElementById('go-score'),
  goBest: document.getElementById('go-best'),
  goDistance: document.getElementById('go-distance'),
  goCombo: document.getElementById('go-combo'),
  goShards: document.getElementById('go-shards'),
  goBreaks: document.getElementById('go-breaks'),
  goClose: document.getElementById('go-close'),
  goBoosts: document.getElementById('go-boosts'),
  btnRetry: document.getElementById('btn-retry'),
  btnGoHangar: document.getElementById('btn-go-hangar'),
  btnTitleGo: document.getElementById('btn-title-go'),
};

let save = loadSave();
let activeDrawer = null; // null | 'hangar' | 'missions' | 'settings'
let activeSubTab = 'craft';

const engine = new GameEngine();
const HAS_WEBGL2 = Renderer3D.isSupported();

/** 3D (WebGL2) renderer unless the player picked LITE or the device can't do WebGL2. */
function wantsRenderer3D(qualityId) {
  const q = QUALITY_PRESETS[qualityId] || QUALITY_PRESETS.auto;
  return HAS_WEBGL2 && q.renderer !== '2d';
}

function createRenderer(qualityId) {
  if (wantsRenderer3D(qualityId)) {
    try {
      return new Renderer3D(el.canvas);
    } catch (err) {
      console.warn('[photon-drift] WebGL renderer failed, using Lite', err);
      swapCanvas();
    }
  }
  return new NeonRenderer(el.canvas);
}

/** A canvas keeps its first context type, so switching 2D <-> 3D needs a fresh one. */
function swapCanvas() {
  const fresh = el.canvas.cloneNode(false);
  el.canvas.replaceWith(fresh);
  el.canvas = fresh;
}

let renderer = createRenderer(save.quality);

function ensureRendererFor(qualityId) {
  const want3d = wantsRenderer3D(qualityId);
  const is3d = renderer.kind === '3d';
  if (want3d === is3d) return;
  if (renderer.dispose) renderer.dispose();
  swapCanvas();
  renderer = createRenderer(qualityId);
  renderer.resize(window.innerWidth, window.innerHeight);
  forceRender = true;
}
const audio = new SynthAudio({
  muted: save.muted,
  musicEnabled: save.musicEnabled,
  sfxEnabled: save.sfxEnabled,
  soundtrack: save.soundtrack,
});
const haptics = new HapticsManager(save.hapticsEnabled);

function formatInt(n) {
  return Math.floor(n).toLocaleString('en-US');
}

function formatDistance(meters) {
  return meters >= 10000 ? `${(meters / 1000).toFixed(1)} km` : `${formatInt(meters)} m`;
}

// --- Debug tools: ?debug=1 shows a perf overlay; &start=<minutes> jumps a new run
// straight to that point of the timeline (debug runs are never banked). ---
const URL_PARAMS = new URLSearchParams(window.location.search);
const DEBUG = URL_PARAMS.has('debug');
const DEBUG_START_MIN = DEBUG ? Math.max(0, Number(URL_PARAMS.get('start')) || 0) : 0;
let debugEl = null;
const debugFrames = new Float32Array(120);
let debugIdx = 0;
let debugLastAt = 0;

function updateDebugOverlay(now, frameDt, steps, snap) {
  if (!DEBUG) return;
  if (!debugEl) {
    debugEl = document.createElement('div');
    debugEl.className = 'debug-overlay';
    document.body.appendChild(debugEl);
  }
  debugFrames[debugIdx++ % debugFrames.length] = frameDt * 1000;
  if (now - debugLastAt < 250) return;
  debugLastAt = now;
  const samples = Array.from(debugFrames).filter((v) => v > 0).sort((a, b) => a - b);
  if (!samples.length) return;
  const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
  const p95 = samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.95))];
  debugEl.textContent =
    `${Math.round(1000 / avg)} fps · avg ${avg.toFixed(1)} ms · p95 ${p95.toFixed(1)} ms · ticks ${steps}\n` +
    `${snap.speedKmh} km/h · ${(snap.distance / 1000).toFixed(2)} km · ${snap.actName} · ${snap.sectorName}\n` +
    `obstacles ${snap.obstacleCount} · fx ${engine.particles.length} · dpr ${renderer.dpr.toFixed(2)} · ${renderer.width}×${renderer.height}`;
}

function applyAllPreferences() {
  const q = QUALITY_PRESETS[save.quality] || QUALITY_PRESETS.auto;
  ensureRendererFor(q.id);
  renderer.setQuality(q.id);
  renderer.setReducedMotion(save.reducedMotion);
  engine.setMaxParticles(q.maxParticles);
  engine.setPreviewLoadout({
    craft: save.selectedCraft,
    trail: save.selectedTrail,
    palette: save.selectedPalette,
    theme: save.selectedTheme,
    mode: save.selectedMode,
    upgrades: save.upgrades,
  });

  audio.setMuted(save.muted);
  audio.setMusicEnabled(save.musicEnabled);
  audio.setSfxEnabled(save.sfxEnabled);
  audio.setSoundtrack(save.soundtrack);
  haptics.setEnabled(save.hapticsEnabled);

  el.muteLabel.textContent = save.muted ? 'OFF' : 'SFX';
  el.btnMute.classList.toggle('muted', save.muted);
  el.btnToggleSound.textContent = `SOUND: ${save.muted ? 'OFF' : 'ON'}`;
  el.btnToggleMotion.textContent = `REDUCED MOTION: ${save.reducedMotion ? 'ON' : 'OFF'}`;
  el.touchPad.classList.toggle('hidden', save.controlScheme !== 'buttons');
}

function syncHomeUI() {
  const craft = CRAFTS[save.selectedCraft] || CRAFTS.core;
  const pal = PHASE_PALETTES[save.selectedPalette] || PHASE_PALETTES.cyber;
  const q = QUALITY_PRESETS[save.quality] || QUALITY_PRESETS.auto;

  el.homeShards.textContent = formatInt(save.shardsWallet);
  el.drawerShards.textContent = formatInt(save.shardsWallet);
  el.homeCraftName.textContent = `${craft.name} · ${craft.tag}`;
  el.homeCraftPerk.textContent = craft.perk;

  el.titleBestScore.textContent = formatInt(save.bestScore);
  el.titleBestDist.textContent = formatDistance(save.bestDistance);
  el.titleDailyBest.textContent = formatInt(save.dailyBestScore);

  el.navHangarSub.textContent = `${craft.name.split(' ')[0]} · ${pal.name}`;
  el.navMissionsSub.textContent = `${save.unlockedStoryIds.length}/${STORY_CHAPTERS.length} Lore · Lv.${Object.values(save.upgrades).reduce((a, b) => a + b, 0)}`;
  el.navSettingsSub.textContent = `${q.name} · ${save.controlScheme === 'buttons' ? 'Buttons' : 'Swipe'}`;

  for (const btn of el.modeSelector.querySelectorAll('.mode-pill')) {
    btn.classList.toggle('active', btn.dataset.mode === save.selectedMode);
  }
}

function syncScreens() {
  const s = engine.state;
  el.overlayTitle.classList.toggle('hidden', s !== 'title');
  el.overlayPause.classList.toggle('hidden', s !== 'paused');
  el.overlayGameOver.classList.toggle('hidden', s !== 'gameover');
  el.hud.classList.toggle('hidden', s === 'title');
  el.btnFinishZen.classList.toggle('hidden', !(s === 'paused' && engine.mode === 'zen'));
}

// --- Customization Bottom-Sheet Drawer ---

function openDrawer(kind, subTab) {
  activeDrawer = kind;
  if (kind === 'hangar') {
    activeSubTab = subTab || 'craft';
    el.drawerEyebrow.textContent = '3D LIVE PREVIEW';
    el.drawerTitle.textContent = 'HANGAR';
  } else if (kind === 'missions') {
    activeSubTab = subTab || 'missions';
    el.drawerEyebrow.textContent = 'PROGRESSION, STORY & TECH';
    el.drawerTitle.textContent = 'STORY & TECH';
  } else {
    activeSubTab = 'settings';
    el.drawerEyebrow.textContent = 'MOBILE & GRAPHICS';
    el.drawerTitle.textContent = 'CONTROLS & HD';
  }
  el.drawerBackdrop.classList.remove('hidden');
  renderDrawer();
}

function closeDrawer() {
  activeDrawer = null;
  el.drawerBackdrop.classList.add('hidden');
}

function renderDrawer() {
  if (!activeDrawer) return;
  el.drawerShards.textContent = formatInt(save.shardsWallet);
  el.drawerTabs.innerHTML = '';
  el.drawerBody.innerHTML = '';

  if (activeDrawer === 'hangar') {
    el.drawerTabs.classList.remove('hidden');
    const tabs = [
      { id: 'craft', label: 'CRAFT' },
      { id: 'trail', label: 'TRAIL' },
      { id: 'palette', label: 'COLORS' },
      { id: 'theme', label: 'WORLD' },
    ];
    for (const t of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `subtab-btn ${activeSubTab === t.id ? 'active' : ''}`;
      btn.textContent = t.label;
      btn.addEventListener('click', () => {
        audio.playUiTap();
        haptics.trigger('uiTap');
        activeSubTab = t.id;
        renderDrawer();
      });
      el.drawerTabs.appendChild(btn);
    }
    renderHangarGrid(activeSubTab);
  } else if (activeDrawer === 'missions') {
    el.drawerTabs.classList.remove('hidden');
    const tabs = [
      { id: 'missions', label: 'MISSIONS' },
      { id: 'upgrades', label: 'TECH' },
      { id: 'story', label: `STORY (${save.unlockedStoryIds.length}/${STORY_CHAPTERS.length})` },
    ];
    for (const t of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `subtab-btn ${activeSubTab === t.id ? 'active' : ''}`;
      btn.textContent = t.label;
      btn.addEventListener('click', () => {
        audio.playUiTap();
        haptics.trigger('uiTap');
        activeSubTab = t.id;
        renderDrawer();
      });
      el.drawerTabs.appendChild(btn);
    }
    if (activeSubTab === 'missions') renderMissionsList();
    else if (activeSubTab === 'upgrades') renderUpgradesList();
    else renderStoryLog();
  } else {
    el.drawerTabs.classList.add('hidden');
    renderSettingsPanel();
  }
}

function renderHangarGrid(category) {
  const grid = document.createElement('div');
  grid.className = 'item-grid';

  const configMap = {
    craft: { items: Object.values(CRAFTS), unlocked: save.unlockedCrafts, selected: save.selectedCraft },
    trail: { items: Object.values(TRAILS), unlocked: save.unlockedTrails, selected: save.selectedTrail },
    palette: { items: Object.values(PHASE_PALETTES), unlocked: save.unlockedPalettes, selected: save.selectedPalette },
    theme: { items: Object.values(WORLD_THEMES), unlocked: save.unlockedThemes, selected: save.selectedTheme },
  };
  const cfg = configMap[category];
  if (!cfg) return;

  for (const item of cfg.items) {
    const isUnlocked = cfg.unlocked.includes(item.id);
    const isEquipped = cfg.selected === item.id;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `select-card ${isEquipped ? 'equipped' : ''} ${!isUnlocked ? 'locked' : ''}`;
    card.dataset.itemId = item.id;

    let badgeHtml = '';
    if (isEquipped) badgeHtml = '<span class="badge-chip equipped">EQUIPPED</span>';
    else if (isUnlocked) badgeHtml = '<span class="badge-chip owned">SELECT</span>';
    else badgeHtml = `<span class="badge-chip cost">&#9670; ${item.cost}</span>`;

    let extraHtml = '';
    if (category === 'craft') {
      extraHtml = `<div class="select-card-desc">${item.perk}</div>`;
    } else if (category === 'theme') {
      extraHtml = `<div class="select-card-desc">${item.desc}</div>`;
    } else if (category === 'palette') {
      extraHtml = `
        <div class="swatch-pair">
          <span class="swatch-dot" style="background:${item.cyan.primary}"></span>
          <span class="swatch-dot" style="background:${item.magenta.primary}"></span>
          <span class="select-card-desc">${item.cyan.label} / ${item.magenta.label}</span>
        </div>`;
    } else if (category === 'trail') {
      extraHtml = `<div class="select-card-desc">3D plasma wake effect</div>`;
    }

    card.innerHTML = `
      <div class="select-card-top">
        <span class="select-card-name">${item.name}</span>
        ${badgeHtml}
      </div>
      ${extraHtml}
    `;

    card.addEventListener('click', () => {
      const res = unlockOrEquipItem(save, category, item.id);
      if (res.ok) {
        save = res.save;
        if (res.action === 'unlocked') audio.playUnlockChime();
        else audio.playUiTap();
        haptics.trigger(res.action === 'unlocked' ? 'powerup' : 'uiTap');
        applyAllPreferences();
        syncHomeUI();
        renderDrawer();
      } else {
        haptics.trigger('duck');
      }
    });

    grid.appendChild(card);
  }
  el.drawerBody.appendChild(grid);
}

function renderMissionsList() {
  for (const slot of save.missions) {
    const spec = getMissionSpec(slot.id);
    const pct = Math.min(100, Math.round((slot.progress / spec.target) * 100));
    const card = document.createElement('div');
    card.className = 'mission-card';
    card.innerHTML = `
      <div class="mission-top">
        <div>
          <div class="mission-title">${spec.title}</div>
          <div class="mission-desc">${spec.desc}</div>
        </div>
        <span class="badge-chip cost">+&#9670; ${spec.reward}</span>
      </div>
      <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
      <div class="mission-desc">${Math.min(slot.progress, spec.target)} / ${spec.target} (${pct}%)</div>
    `;
    el.drawerBody.appendChild(card);
  }
}

function renderStoryLog() {
  const unlockedSet = new Set(save.unlockedStoryIds || []);
  for (const ch of STORY_CHAPTERS) {
    const unlocked = unlockedSet.has(ch.id);
    const card = document.createElement('div');
    card.className = 'mission-card';
    card.innerHTML = unlocked
      ? `
        <div class="mission-top">
          <div class="mission-title" style="color:${ch.color}">${ch.speaker} · ${ch.title}</div>
          <span class="badge-chip equipped">${formatChapterDepth(ch)}</span>
        </div>
        <div class="mission-desc" style="color:#e6efff;margin-top:5px;">"${ch.text}"</div>
      `
      : `
        <div class="mission-top">
          <div class="mission-title" style="opacity:0.55">ENCRYPTED TRANSMISSION</div>
          <span class="badge-chip owned">REACH ${formatChapterDepth(ch)}</span>
        </div>
        <div class="mission-desc">Run this deep in a single run to recover this memory.</div>
      `;
    el.drawerBody.appendChild(card);
  }
}

function renderUpgradesList() {
  for (const spec of Object.values(UPGRADES)) {
    const lv = save.upgrades[spec.id] || 0;
    const maxed = lv >= spec.maxLevel;
    const nextCost = maxed ? 0 : spec.costs[lv];
    const canAfford = !maxed && save.shardsWallet >= nextCost;

    const card = document.createElement('div');
    card.className = 'upgrade-card';
    const pips = Array.from({ length: spec.maxLevel }, (_, i) =>
      `<span class="level-pip ${i < lv ? 'filled' : ''}"></span>`
    ).join('');

    card.innerHTML = `
      <div class="upgrade-top">
        <div>
          <div class="upgrade-title">${spec.name} · LV ${lv}/${spec.maxLevel}</div>
          <div class="upgrade-desc">${spec.desc}</div>
        </div>
        <button class="btn-buy" type="button" ${maxed || !canAfford ? 'disabled' : ''}>
          ${maxed ? 'MAXED' : `&#9670; ${nextCost}`}
        </button>
      </div>
      <div class="level-pips">${pips}</div>
    `;

    const buyBtn = card.querySelector('.btn-buy');
    buyBtn.addEventListener('click', () => {
      const res = purchaseUpgrade(save, spec.id);
      if (res.ok) {
        save = res.save;
        audio.playUnlockChime();
        haptics.trigger('powerup');
        applyAllPreferences();
        syncHomeUI();
        renderDrawer();
      }
    });

    el.drawerBody.appendChild(card);
  }
}

function renderSettingsPanel() {
  const rows = [
    {
      title: 'GRAPHICS QUALITY',
      desc: HAS_WEBGL2
        ? 'AUTO keeps the game smooth by adjusting resolution. LITE 2D is the old flat renderer.'
        : 'This device has no WebGL2, so the LITE 2D renderer is used.',
      options: [
        { id: 'auto', label: 'AUTO' },
        { id: 'ultra', label: 'ULTRA' },
        { id: 'high', label: 'HIGH' },
        { id: 'eco', label: 'BATTERY' },
        { id: 'lite', label: 'LITE 2D' },
      ],
      value: save.quality,
      onChange: (val) => {
        save = { ...save, quality: val };
        persistSave(save);
      },
    },
    {
      title: 'MOBILE CONTROLS',
      desc: 'Gesture swipes or dedicated on-screen thumb arcade buttons',
      options: [
        { id: 'swipe', label: 'SWIPE' },
        { id: 'buttons', label: 'BUTTONS' },
      ],
      value: save.controlScheme,
      onChange: (val) => {
        save = { ...save, controlScheme: val };
        persistSave(save);
      },
    },
    {
      title: 'HAPTIC VIBRATION',
      desc: 'Tactile mobile feedback on turns, shatters & boosts',
      options: [
        { id: 'on', label: 'ON' },
        { id: 'off', label: 'OFF' },
      ],
      value: save.hapticsEnabled ? 'on' : 'off',
      onChange: (val) => {
        save = { ...save, hapticsEnabled: val === 'on' };
        persistSave(save);
      },
    },
    {
      title: 'SOUNDTRACK MIX',
      desc: 'Euphoric adaptive rush music — scales energy up to 350 km/h',
      options: [
        { id: 'neonRush', label: 'NEON RUSH' },
        { id: 'solarEuphoria', label: 'SOLAR JOY' },
        { id: 'hyperdrift', label: 'HYPERDRIFT' },
      ],
      value: save.soundtrack,
      onChange: (val) => {
        save = { ...save, soundtrack: val };
        persistSave(save);
        audio.setSoundtrack(val);
        audio.setMusicState({ active: true, mode: 'menu', speedKmh: 140 });
      },
    },
    {
      title: 'SYNTHWAVE MUSIC',
      desc: 'Adaptive procedural electronic soundtrack',
      options: [
        { id: 'on', label: 'ON' },
        { id: 'off', label: 'OFF' },
      ],
      value: save.musicEnabled ? 'on' : 'off',
      onChange: (val) => {
        save = { ...save, musicEnabled: val === 'on' };
        persistSave(save);
      },
    },
    {
      title: 'SOUND EFFECTS',
      desc: 'Shards, phase shatters, boosts & alerts',
      options: [
        { id: 'on', label: 'ON' },
        { id: 'off', label: 'OFF' },
      ],
      value: save.sfxEnabled ? 'on' : 'off',
      onChange: (val) => {
        save = { ...save, sfxEnabled: val === 'on' };
        persistSave(save);
      },
    },
    {
      title: 'REDUCED MOTION',
      desc: 'Calms camera banking, screen shake & edge speedlines',
      options: [
        { id: 'on', label: 'ON' },
        { id: 'off', label: 'OFF' },
      ],
      value: save.reducedMotion ? 'on' : 'off',
      onChange: (val) => {
        save = { ...save, reducedMotion: val === 'on' };
        persistSave(save);
      },
    },
  ];

  for (const row of rows) {
    const div = document.createElement('div');
    div.className = 'setting-row';
    const left = document.createElement('div');
    left.innerHTML = `<div class="setting-title">${row.title}</div><div class="setting-desc">${row.desc}</div>`;
    const group = document.createElement('div');
    group.className = 'seg-group';

    for (const opt of row.options) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `seg-btn ${row.value === opt.id ? 'active' : ''}`;
      b.textContent = opt.label;
      b.dataset.settingOption = `${row.title}:${opt.id}`;
      b.addEventListener('click', () => {
        audio.playUiTap();
        haptics.trigger('uiTap');
        row.onChange(opt.id);
        applyAllPreferences();
        syncHomeUI();
        renderDrawer();
      });
      group.appendChild(b);
    }
    div.appendChild(left);
    div.appendChild(group);
    el.drawerBody.appendChild(div);
  }

  const help = document.createElement('div');
  help.className = 'controls-help';
  help.innerHTML =
    '<strong>HOW TO PLAY:</strong> Swipe L/R (or A/D) to steer · Swipe Up (or W/Space) to Jump · Swipe Down (or S) to Slide/Slam · Tap screen or hit <strong>PHASE</strong> (Shift/E) to match Phase Gate colors and shatter them!';
  el.drawerBody.appendChild(help);
}

// --- Run Lifecycle ---

function launchNewRun() {
  closeDrawer();
  audio.unlock();
  haptics.trigger('uiTap');
  bankRunIfActive();
  engine.startRun({
    mode: save.selectedMode,
    craft: save.selectedCraft,
    trail: save.selectedTrail,
    palette: save.selectedPalette,
    theme: save.selectedTheme,
    upgrades: save.upgrades,
  });
  if (DEBUG_START_MIN > 0) engine.debugJumpTo(minutesToMeters(DEBUG_START_MIN));
  clearPendingRun();
  const startSnap = engine.getSnapshot();
  resetHudCache();
  syncScreens();
  syncHUD(startSnap, performance.now(), true);
  audio.setMusicState({
    active: true,
    mode: 'play',
    speedKmh: startSnap.speedKmh,
    hyper: false,
    boost: false,
    chrono: false,
    comboMult: 1,
  });
}

// --- Run banking (AUDIT B5): a run's shards and story are kept however it ends ---
const PENDING_KEY = 'photon_drift_pending_run_v1';

function runSummary(snap) {
  return {
    mode: snap.mode,
    score: snap.score,
    distance: snap.distance,
    maxCombo: snap.maxCombo,
    multiplier: snap.multiplier,
    unlockedStoryIds: [...(snap.unlockedStoryIds || [])],
    stats: { ...snap.stats },
  };
}

function savePendingRun() {
  if (engine.debugRun || !(engine.state === 'playing' || engine.state === 'paused')) return;
  try {
    window.localStorage.setItem(PENDING_KEY, JSON.stringify(runSummary(engine.getSnapshot())));
  } catch {
    // storage full or blocked: nothing else we can do
  }
}

function clearPendingRun() {
  try {
    window.localStorage.removeItem(PENDING_KEY);
  } catch {
    // ignore
  }
}

function bankPendingRunFromLastSession() {
  try {
    const raw = window.localStorage.getItem(PENDING_KEY);
    if (!raw) return;
    window.localStorage.removeItem(PENDING_KEY);
    const pending = JSON.parse(raw);
    if (pending && pending.stats && Number.isFinite(pending.distance)) {
      save = recordRunResult(save, pending).save;
    }
  } catch {
    // ignore a corrupt checkpoint
  }
}

/** Banks the current run if one is in progress (quit from pause, restart, Back). */
function bankRunIfActive() {
  if (!(engine.state === 'playing' || engine.state === 'paused')) return null;
  clearPendingRun();
  if (engine.debugRun || engine.distance < 1) return null;
  const result = recordRunResult(save, runSummary(engine.getSnapshot()));
  save = result.save;
  return result;
}

function persistStoryUnlock(chapterId) {
  if (engine.debugRun || (save.unlockedStoryIds || []).includes(chapterId)) return;
  save = { ...save, unlockedStoryIds: [...(save.unlockedStoryIds || []), chapterId] };
  persistSave(save);
}

function handleEngineEvents(events) {
  for (const ev of events) {
    if (ev.type === 'storyTransmission' && ev.chapter) persistStoryUnlock(ev.chapter.id);
  }
}

function handleCrashOverlay(snap) {
  audio.setMusicState({ active: false });
  clearPendingRun();
  const result = engine.debugRun
    ? { save, isNewBest: false, totalShardsEarned: 0, missionBonusShards: 0, completedMissions: [] }
    : recordRunResult(save, runSummary(snap));
  save = result.save;
  syncHomeUI();

  el.gameoverEyebrow.textContent = snap.mode === 'zen' ? 'ZEN SESSION BANKED' : 'SIGNAL LOST';
  el.gameoverRecord.classList.toggle('hidden', !result.isNewBest);
  el.gameoverPayout.textContent =
    result.missionBonusShards > 0
      ? `+${formatInt(result.totalShardsEarned)} SHARDS (+${result.missionBonusShards} MISSION BONUS!)`
      : `+${formatInt(result.totalShardsEarned)} SHARDS BANKED`;

  if (result.completedMissions.length > 0) {
    el.gameoverMissions.classList.remove('hidden');
    el.gameoverMissions.innerHTML = result.completedMissions
      .map((m) => `<div class="mission-toast">MISSION COMPLETE: ${m.title} (+${m.reward} &#9670;)</div>`)
      .join('');
    audio.playUnlockChime();
  } else {
    el.gameoverMissions.classList.add('hidden');
    el.gameoverMissions.innerHTML = '';
  }

  el.goScore.textContent = formatInt(snap.score);
  el.goBest.textContent = formatInt(save.bestScore);
  el.goDistance.textContent = formatDistance(snap.distance);
  el.goCombo.textContent = `${snap.maxCombo} (x${snap.multiplier})`;
  el.goShards.textContent = formatInt(snap.stats.shards);
  el.goBreaks.textContent = formatInt(snap.stats.phaseBreaks);
  el.goClose.textContent = formatInt(snap.stats.closeCalls);
  el.goBoosts.textContent = formatInt(snap.stats.boostPads || 0);
  syncScreens();
}

const hudCache = {
  lastNumericAt: 0,
  mode: '',
  score: -1,
  best: -1,
  dist: -1,
  speed: -1,
  sector: '',
  health: '',
  combo: '',
  bannerKey: '',
  countdown: '',
  shield: null,
  boost: null,
  magnet: '',
  chrono: '',
  mult: '',
  ghost: '',
  fluxPct: -1,
  hyper: null,
  phaseKey: '',
};

function resetHudCache() {
  hudCache.lastNumericAt = 0;
  hudCache.mode = '';
  hudCache.score = -1;
  hudCache.best = -1;
  hudCache.dist = -1;
  hudCache.speed = -1;
  hudCache.sector = '';
  hudCache.health = '';
  hudCache.combo = '';
  hudCache.bannerKey = '';
  hudCache.countdown = '';
  hudCache.shield = null;
  hudCache.boost = null;
  hudCache.magnet = '';
  hudCache.chrono = '';
  hudCache.mult = '';
  hudCache.ghost = '';
  hudCache.fluxPct = -1;
  hudCache.hyper = null;
  hudCache.phaseKey = '';
}

function syncHUD(snap, nowMs = performance.now(), force = false) {
  const modeLabel = (GAME_MODES[snap.mode]?.name || 'ENDLESS').toUpperCase();
  if (modeLabel !== hudCache.mode) {
    hudCache.mode = modeLabel;
    el.hudModeTag.textContent = modeLabel;
  }

  // Throttle rapid numeric counters to ~15Hz (eliminates 60fps DOM text layout thrashing!)
  if (force || nowMs - hudCache.lastNumericAt >= 66) {
    hudCache.lastNumericAt = nowMs;
    if (snap.score !== hudCache.score) {
      hudCache.score = snap.score;
      el.hudScore.textContent = formatInt(snap.score);
    }
    const bestVal = Math.max(save.bestScore, snap.score);
    if (bestVal !== hudCache.best) {
      hudCache.best = bestVal;
      el.hudBest.textContent = formatInt(bestVal);
    }
    if (snap.distance !== hudCache.dist) {
      hudCache.dist = snap.distance;
      const km = snap.distance >= 10000;
      el.hudDistance.textContent = km ? (snap.distance / 1000).toFixed(1) : formatInt(snap.distance);
      if (el.hudDistanceUnit) el.hudDistanceUnit.textContent = km ? ' km' : ' m';
    }
    if (snap.speedKmh !== hudCache.speed) {
      hudCache.speed = snap.speedKmh;
      el.hudSpeed.textContent = String(snap.speedKmh);
    }
    const sectorText = `${snap.sectorName} · ${snap.escalationStage}`;
    if (sectorText !== hudCache.sector) {
      hudCache.sector = sectorText;
      el.hudSector.textContent = sectorText;
    }
  }

  // Instant updates for state-critical gameplay HUD elements (dirty-checked!)
  const isZen = snap.mode === 'zen';
  const hKey = isZen ? 'zen' : `${snap.health}/${snap.maxHealth}`;
  if (hKey !== hudCache.health) {
    hudCache.health = hKey;
    el.hudHealth.classList.toggle('hidden', isZen);
    if (!isZen) {
      el.hudHealth.innerHTML = Array.from({ length: snap.maxHealth }, (_, i) => {
        const filled = i < snap.health;
        const low = filled && snap.health === 1;
        return `<span class="health-cell ${filled ? 'filled' : ''} ${low ? 'low' : ''}"></span>`;
      }).join('');
    }
  }

  const comboText = snap.combo >= 2 || snap.multiplier > 1 ? `${snap.combo} COMBO · x${snap.multiplier}` : '';
  if (comboText !== hudCache.combo) {
    hudCache.combo = comboText;
    el.hudCombo.classList.toggle('hidden', !comboText);
    if (comboText) el.hudCombo.textContent = comboText;
  }

  const live = snap.state === 'playing' && snap.resumeCountdown <= 0;
  const showStory = Boolean(snap.activeTransmission && snap.transmissionTimer > 0 && live);
  const showAct = !showStory && snap.actBannerTimer > 0 && live;
  const showSector = !showStory && (showAct || (snap.sectorBannerTimer > 0 && live));
  const bannerKey = showStory
    ? `story:${snap.activeTransmission.id}`
    : showAct
    ? `act:${snap.actId}`
    : showSector
    ? `sector:${snap.sectorId}`
    : 'none';
  if (bannerKey !== hudCache.bannerKey) {
    hudCache.bannerKey = bannerKey;
    el.storyBanner.classList.toggle('hidden', !showStory);
    el.sectorBanner.classList.toggle('hidden', !showSector);
    if (showStory) {
      el.storySpeaker.textContent = `${snap.activeTransmission.speaker} // ${snap.activeTransmission.title}`;
      el.storySpeaker.style.color = snap.activeTransmission.color || '#c77dff';
      el.storyText.textContent = `"${snap.activeTransmission.text}"`;
    } else if (showAct) {
      const actNo = Math.max(0, ACTS.findIndex((a) => a.id === snap.actId));
      el.sectorBannerTitle.textContent = `ACT ${actNo} // ${snap.actName}`;
      el.sectorBannerSub.textContent = snap.actSubtitle;
    } else if (showSector) {
      el.sectorBannerTitle.textContent = `SECTOR // ${snap.sectorName}`;
      el.sectorBannerSub.textContent = snap.sectorSubtitle;
    }
  }

  const cdStr = snap.resumeCountdown > 0 && snap.state === 'playing' ? String(Math.ceil(snap.resumeCountdown)) : '';
  if (cdStr !== hudCache.countdown) {
    hudCache.countdown = cdStr;
    el.resumeCountdown.classList.toggle('hidden', !cdStr);
    if (cdStr) el.resumeCountdown.textContent = cdStr;
  }

  if (snap.shield !== hudCache.shield) {
    hudCache.shield = snap.shield;
    el.chipShield.classList.toggle('hidden', !snap.shield);
  }
  if (snap.boostActive !== hudCache.boost) {
    hudCache.boost = snap.boostActive;
    el.chipBoost.classList.toggle('hidden', !snap.boostActive);
  }
  const magStr = snap.magnetRatio > 0 ? `MAGNET ${Math.ceil(snap.magnetRatio * 100)}%` : '';
  if (magStr !== hudCache.magnet) {
    hudCache.magnet = magStr;
    el.chipMagnet.classList.toggle('hidden', !magStr);
    if (magStr) el.chipMagnet.textContent = magStr;
  }
  const chronoStr = snap.chronoRatio > 0 ? `CHRONO ${Math.ceil(snap.chronoRatio * 100)}%` : '';
  if (chronoStr !== hudCache.chrono) {
    hudCache.chrono = chronoStr;
    el.chipChrono.classList.toggle('hidden', !chronoStr);
    if (chronoStr) el.chipChrono.textContent = chronoStr;
  }
  const multStr = snap.doubleScoreRatio > 0 ? `2X ${Math.ceil(snap.doubleScoreRatio * 100)}%` : '';
  if (multStr !== hudCache.mult) {
    hudCache.mult = multStr;
    el.chipMult.classList.toggle('hidden', !multStr);
    if (multStr) el.chipMult.textContent = multStr;
  }
  const ghostStr = snap.ghostRatio > 0 ? `GHOST ${Math.ceil(snap.ghostRatio * 100)}%` : '';
  if (ghostStr !== hudCache.ghost) {
    hudCache.ghost = ghostStr;
    el.chipGhost.classList.toggle('hidden', !ghostStr);
    if (ghostStr) el.chipGhost.textContent = ghostStr;
  }

  // GPU transform: scaleX(...) on flux fill (zero layout reflow!)
  const pct = Math.max(0, Math.min(100, Math.round(snap.flux)));
  if (pct !== hudCache.fluxPct) {
    hudCache.fluxPct = pct;
    el.fluxFill.style.transform = `scaleX(${(pct / 100).toFixed(3)})`;
    el.fluxPct.textContent = `${pct}%`;
  }
  if (snap.hyperActive !== hudCache.hyper) {
    hudCache.hyper = snap.hyperActive;
    el.fluxFill.classList.toggle('hyper', snap.hyperActive);
    el.fluxHead.classList.toggle('hyper', snap.hyperActive);
    el.fluxLabel.textContent = snap.hyperActive ? 'HYPER-SURGE x2 ACTIVE' : 'FLUX SURGE';
  }

  const phaseKey = `${snap.phaseLabel}|${snap.phaseColor}`;
  if (phaseKey !== hudCache.phaseKey) {
    hudCache.phaseKey = phaseKey;
    el.phaseLabel.textContent = snap.phaseLabel;
    el.btnPhase.style.borderColor = snap.phaseColor;
    el.btnPhase.style.boxShadow = `0 0 14px ${snap.phaseColor}55`;
    el.phaseDot.style.background = snap.phaseColor;
    el.phaseDot.style.boxShadow = `0 0 10px ${snap.phaseColor}`;
  }
}

function toggleMute() {
  save = { ...save, muted: !save.muted };
  persistSave(save);
  applyAllPreferences();
}

function toggleReducedMotion() {
  save = { ...save, reducedMotion: !save.reducedMotion };
  persistSave(save);
  applyAllPreferences();
}

function cycleUnlockedCraft(dir) {
  const unlocked = save.unlockedCrafts;
  if (unlocked.length <= 1) return;
  const idx = unlocked.indexOf(save.selectedCraft);
  const nextIdx = (idx + dir + unlocked.length) % unlocked.length;
  save = { ...save, selectedCraft: unlocked[nextIdx] };
  persistSave(save);
  audio.playUiTap();
  haptics.trigger('uiTap');
  applyAllPreferences();
  syncHomeUI();
}

function handleAction(action) {
  audio.unlock();

  if (action === 'mute') {
    toggleMute();
    return;
  }

  if (action === 'pause') {
    if (activeDrawer) {
      closeDrawer();
      return;
    }
    if (engine.state === 'playing') {
      engine.pause();
      audio.setMusicState({ active: false });
      syncScreens();
    } else if (engine.state === 'paused') {
      engine.resume(true);
      audio.setMusicState({
        active: true,
        bpm: engine.sector.tempoBpm,
        rootHz: engine.sector.musicRootHz,
        hyper: engine.player.hyperSurgeTimer > 0,
      });
      syncScreens();
    }
    return;
  }

  if (action === 'confirm' || action === 'space') {
    if (activeDrawer) return;
    if (engine.state === 'title' || engine.state === 'gameover') {
      launchNewRun();
      return;
    }
    if (engine.state === 'paused' && action === 'confirm') {
      engine.resume(true);
      audio.setMusicState({
        active: true,
        bpm: engine.sector.tempoBpm,
        rootHz: engine.sector.musicRootHz,
        hyper: engine.player.hyperSurgeTimer > 0,
      });
      syncScreens();
      return;
    }
    if (action === 'space' && engine.state === 'playing') {
      engine.jump();
    }
    return;
  }

  if (engine.state !== 'playing') return;

  switch (action) {
    case 'left':
      engine.moveLane(-1);
      break;
    case 'right':
      engine.moveLane(1);
      break;
    case 'jump':
      engine.jump();
      break;
    case 'duckDown':
      engine.duck(true);
      break;
    case 'duckUp':
      engine.releaseDuck();
      break;
    case 'phase':
      engine.togglePhase();
      break;
    default:
      break;
  }
}

// --- Wire DOM Controls ---

el.btnStart.addEventListener('click', launchNewRun);
el.btnRetry.addEventListener('click', launchNewRun);
// Instant pointerdown on PHASE button eliminates mobile tap latency!
el.btnPhase.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  handleAction('phase');
});
el.btnMute.addEventListener('click', toggleMute);
el.btnPause.addEventListener('click', () => handleAction('pause'));
el.btnResume.addEventListener('click', () => handleAction('pause'));
el.btnRestartPause.addEventListener('click', launchNewRun); // launchNewRun banks the paused run first
el.btnFinishZen.addEventListener('click', () => engine.finishRunEarly());
el.btnToggleSound.addEventListener('click', toggleMute);
el.btnToggleMotion.addEventListener('click', toggleReducedMotion);

el.btnTitlePause.addEventListener('click', () => {
  bankRunIfActive();
  engine.returnToTitle();
  audio.setMusicState({ active: false });
  applyAllPreferences();
  syncHomeUI();
  syncScreens();
});

el.btnTitleGo.addEventListener('click', () => {
  engine.returnToTitle();
  audio.setMusicState({ active: false });
  applyAllPreferences();
  syncHomeUI();
  syncScreens();
});

el.btnGoHangar.addEventListener('click', () => {
  engine.returnToTitle();
  audio.setMusicState({ active: false });
  applyAllPreferences();
  syncHomeUI();
  syncScreens();
  openDrawer('hangar', 'craft');
});

// Home hub selectors & drawers
el.btnPrevCraft.addEventListener('click', () => cycleUnlockedCraft(-1));
el.btnNextCraft.addEventListener('click', () => cycleUnlockedCraft(1));

el.modeSelector.addEventListener('click', (e) => {
  const pill = e.target.closest('.mode-pill');
  if (!pill) return;
  const mode = pill.dataset.mode;
  if (!GAME_MODES[mode]) return;
  save = { ...save, selectedMode: mode };
  persistSave(save);
  audio.playUiTap();
  haptics.trigger('uiTap');
  applyAllPreferences();
  syncHomeUI();
});

el.btnOpenHangar.addEventListener('click', () => {
  audio.playUiTap();
  haptics.trigger('uiTap');
  openDrawer('hangar', 'craft');
});
el.btnOpenMissions.addEventListener('click', () => {
  audio.playUiTap();
  haptics.trigger('uiTap');
  openDrawer('missions', 'missions');
});
el.btnOpenSettings.addEventListener('click', () => {
  audio.playUiTap();
  haptics.trigger('uiTap');
  openDrawer('settings');
});
el.btnHomeSettings.addEventListener('click', () => {
  audio.playUiTap();
  haptics.trigger('uiTap');
  openDrawer('settings');
});
el.btnCloseDrawer.addEventListener('click', () => {
  audio.playUiTap();
  closeDrawer();
});
el.drawerBackdrop.addEventListener('click', (e) => {
  if (e.target === el.drawerBackdrop) closeDrawer();
});

// On-screen mobile arcade buttons (instant pointerdown response!)
function bindPadButton(btn, downAction, upAction = null) {
  const onDown = (e) => {
    e.preventDefault();
    handleAction(downAction);
  };
  btn.addEventListener('pointerdown', onDown);
  if (upAction) {
    btn.addEventListener('pointerup', () => handleAction(upAction));
    btn.addEventListener('pointercancel', () => handleAction(upAction));
    btn.addEventListener('pointerleave', () => handleAction(upAction));
  }
}
bindPadButton(el.padLeft, 'left');
bindPadButton(el.padRight, 'right');
bindPadButton(el.padJump, 'jump');
bindPadButton(el.padDuck, 'duckDown', 'duckUp');

// Background: pause, checkpoint the run (Android may kill the app) and silence audio.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (engine.state === 'playing') {
      engine.pause();
      audio.setMusicState({ active: false });
      syncScreens();
    }
    savePendingRun();
    audio.suspend();
  } else {
    audio.resumeContext();
    forceRender = true;
  }
});

// Android Studio WebView Bridge hook for hardware Back button & native lifecycle
window.PhotonAndroidBridge = {
  onBackPressed() {
    if (activeDrawer) {
      closeDrawer();
      return true;
    }
    if (engine.state === 'playing') {
      engine.pause();
      audio.setMusicState({ active: false });
      syncScreens();
      return true;
    }
    if (engine.state === 'paused' || engine.state === 'gameover') {
      bankRunIfActive();
      engine.returnToTitle();
      audio.setMusicState({ active: false });
      applyAllPreferences();
      syncHomeUI();
      syncScreens();
      return true;
    }
    return false; // Let Android close/background the activity from Home root
  },
  onPauseLifecycle() {
    if (engine.state === 'playing') {
      engine.pause();
      audio.setMusicState({ active: false });
      syncScreens();
    }
    savePendingRun();
    audio.suspend();
  },
};

function handleResize() {
  renderer.resize(window.innerWidth, window.innerHeight);
  forceRender = true;
}
window.addEventListener('resize', handleResize);
handleResize();

// Input listens on the stage (the canvas parent) so swapping canvases keeps controls working.
attachInputController({ canvas: el.canvas.parentElement || el.canvas, onAction: handleAction });

bankPendingRunFromLastSession();
applyAllPreferences();
syncHomeUI();
syncScreens();

window.__PHOTON_STATE__ = () => ({
  ...engine.getSnapshot(),
  drawer: activeDrawer,
  controlScheme: save.controlScheme,
  quality: save.quality,
  shardsWallet: save.shardsWallet,
  bestDistance: save.bestDistance,
  totalRuns: save.totalRuns,
  renderer: renderer.kind === '3d' ? '3d' : '2d',
  renderScale: renderer.renderScale || 1,
});

// --- Main loop: fixed-step simulation, interpolated rendering, throttled when idle ---
let lastFrame = performance.now();
let prevState = engine.state;
var forceRender = true;
let renderDtAcc = 0;
let stateAge = 0;
let errorTimes = [];
let loopDead = false;

function renderBudgetHz() {
  if (engine.state === 'paused') return 0; // frozen scene, drawn once
  if (engine.state === 'title' && activeDrawer) return 20;
  if (engine.state === 'gameover') return stateAge < 2.5 ? 60 : 12;
  return Infinity;
}

function showToast(text) {
  let toast = document.getElementById('pd-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'pd-toast';
    toast.className = 'pd-toast';
    toast.setAttribute('role', 'status');
    document.body.appendChild(toast);
  }
  toast.textContent = text;
  toast.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.remove('show'), 3200);
}

function handleFrameError(err) {
  console.error('[photon-drift] frame error', err);
  const now = performance.now();
  errorTimes = errorTimes.filter((t) => now - t < 5000);
  errorTimes.push(now);
  if (errorTimes.length > 4) {
    loopDead = true;
    showToast('Photon Drift hit a problem. Reload the page to keep playing.');
    return;
  }
  try {
    bankRunIfActive();
    engine.returnToTitle();
    audio.setMusicState({ active: false });
    applyAllPreferences();
    syncHomeUI();
    syncScreens();
  } catch (recoveryError) {
    console.error('[photon-drift] recovery failed', recoveryError);
  }
  showToast('Something glitched. Your run was saved, back to the lobby.');
}

function frame(now) {
  if (loopDead) return;
  const dt = Math.min(0.25, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  try {
    tickFrame(now, dt);
  } catch (err) {
    handleFrameError(err);
  }
  window.requestAnimationFrame(frame);
}

function tickFrame(now, dt) {
  const steps = engine.advance(dt);
  const events = engine.consumeEvents();
  if (events.length) {
    audio.handleEvents(events);
    haptics.handleEvents(events);
    handleEngineEvents(events);
  }

  const snap = engine.getSnapshot();
  if (engine.state !== prevState) {
    stateAge = 0;
    forceRender = true;
  } else {
    stateAge += dt;
  }

  if (engine.state === 'playing') {
    audio.setMusicState({
      active: snap.resumeCountdown <= 0,
      mode: 'play',
      speedKmh: snap.speedKmh,
      hyper: snap.hyperActive,
      boost: snap.boostActive,
      chrono: snap.chronoRatio > 0,
      comboMult: snap.multiplier,
    });
    syncHUD(snap, now, false);
  } else if (prevState === 'playing' && engine.state === 'gameover') {
    syncHUD(snap, now, true);
    handleCrashOverlay(snap);
  } else if (prevState === 'paused' && engine.state === 'gameover') {
    syncHUD(snap, now, true);
    handleCrashOverlay(snap);
  }

  prevState = engine.state;

  renderDtAcc += dt;
  const budget = renderBudgetHz();
  if (forceRender || (budget > 0 && renderDtAcc >= 1 / budget - 0.002)) {
    forceRender = false;
    engine.beginRenderView();
    try {
      renderer.render(engine, Math.min(renderDtAcc, 0.1));
    } finally {
      engine.endRenderView();
    }
    renderDtAcc = 0;
  }
  updateDebugOverlay(now, dt, steps, snap);
}

window.requestAnimationFrame(frame);
