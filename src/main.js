import {
  CRAFTS,
  GAME_MODES,
  PHASE_PALETTES,
  QUALITY_PRESETS,
  TRAILS,
  UPGRADES,
  WORLD_THEMES,
} from './config.js';
import { GameEngine } from './engine.js';
import { NeonRenderer } from './renderer.js';
import { SynthAudio } from './audio.js';
import { HapticsManager } from './haptics.js';
import { attachInputController } from './input.js';
import { getMissionSpec } from './missions.js';
import { STORY_CHAPTERS } from './story.js';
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
const renderer = new NeonRenderer(el.canvas);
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

function applyAllPreferences() {
  const q = QUALITY_PRESETS[save.quality] || QUALITY_PRESETS.ultra;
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
  const q = QUALITY_PRESETS[save.quality] || QUALITY_PRESETS.ultra;

  el.homeShards.textContent = formatInt(save.shardsWallet);
  el.drawerShards.textContent = formatInt(save.shardsWallet);
  el.homeCraftName.textContent = `${craft.name} · ${craft.tag}`;
  el.homeCraftPerk.textContent = craft.perk;

  el.titleBestScore.textContent = formatInt(save.bestScore);
  el.titleBestDist.textContent = `${formatInt(save.bestDistance)} m`;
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
          <span class="badge-chip equipped">${ch.meters}m</span>
        </div>
        <div class="mission-desc" style="color:#e6efff;margin-top:5px;">"${ch.text}"</div>
      `
      : `
        <div class="mission-top">
          <div class="mission-title" style="opacity:0.55">ENCRYPTED TRANSMISSION</div>
          <span class="badge-chip owned">REACH ${ch.meters}m</span>
        </div>
        <div class="mission-desc">Travel deeper across intertwined biomes to decrypt this log.</div>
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
      desc: 'Ultra HD enables mirror floor reflections, 3D mountains & arches',
      options: [
        { id: 'ultra', label: 'ULTRA HD' },
        { id: 'high', label: 'HIGH' },
        { id: 'eco', label: 'BATTERY' },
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
  engine.startRun({
    mode: save.selectedMode,
    craft: save.selectedCraft,
    trail: save.selectedTrail,
    palette: save.selectedPalette,
    theme: save.selectedTheme,
    upgrades: save.upgrades,
  });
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

function handleCrashOverlay(snap) {
  audio.setMusicState({ active: false });
  const result = recordRunResult(save, snap);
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
  el.goDistance.textContent = `${formatInt(snap.distance)} m`;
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
      el.hudDistance.textContent = formatInt(snap.distance);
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

  const showStory = Boolean(snap.activeTransmission && snap.transmissionTimer > 0 && snap.state === 'playing' && snap.resumeCountdown <= 0);
  const showSector = !showStory && snap.sectorBannerTimer > 0 && snap.state === 'playing' && snap.resumeCountdown <= 0;
  const bannerKey = showStory
    ? `story:${snap.activeTransmission.id}`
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
    } else if (showSector) {
      el.sectorBannerTitle.textContent = `BIOME 0${snap.sectorId} // ${snap.sectorName}`;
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
el.btnRestartPause.addEventListener('click', launchNewRun);
el.btnFinishZen.addEventListener('click', () => engine.finishRunEarly());
el.btnToggleSound.addEventListener('click', toggleMute);
el.btnToggleMotion.addEventListener('click', toggleReducedMotion);

el.btnTitlePause.addEventListener('click', () => {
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

// Auto-pause when tab/app goes to background (essential for Android WebView lifecycle!)
document.addEventListener('visibilitychange', () => {
  if (document.hidden && engine.state === 'playing') {
    engine.pause();
    audio.setMusicState({ active: false });
    syncScreens();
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
  },
};

function handleResize() {
  renderer.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', handleResize);
handleResize();

attachInputController({ canvas: el.canvas, onAction: handleAction });

applyAllPreferences();
syncHomeUI();
syncScreens();

window.__PHOTON_STATE__ = () => ({
  ...engine.getSnapshot(),
  drawer: activeDrawer,
  controlScheme: save.controlScheme,
  quality: save.quality,
  shardsWallet: save.shardsWallet,
});

// Main animation loop
let lastFrame = performance.now();
let prevState = engine.state;

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;

  engine.step(dt);
  const events = engine.consumeEvents();
  audio.handleEvents(events);
  haptics.handleEvents(events);

  const snap = engine.getSnapshot();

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
  renderer.render(engine);
  window.requestAnimationFrame(frame);
}

window.requestAnimationFrame(frame);
