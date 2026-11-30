import {
  ACTS,
  BOARD_RIDE,
  CRAFTS,
  RUNNERS,
  GAME_MODES,
  PHASE_PALETTES,
  QUALITY_PRESETS,
  TRAILS,
  UPGRADES,
  WORLD_THEMES,
  SKIN_TONES,
  OUTFIT_COLORS,
  ACCENT_COLORS,
  HAIR_COLORS,
  HAIR_STYLES,
  OUTFIT_STYLE_OPTIONS,
  defaultOutfit,
  TRAP_TYPES,
  MEMORY_RUNS,
  MEMORY_STAR_REWARD,
  EVENT_TIERS,
  eventDaysLeft,
  getWeekKey,
  getWeeklyEvent,
  beatSecondsAtDistance,
  getTodayKey,
  minutesToMeters,
  WEAPON_BY_ID,
  WEAPONS,
  HELL_POWERS,
  WEAPON_TRACKS,
  WEAPON_CAPS,
  WEAPON_SPECIALS,
  upgradedWeapon,
  weaponMaxLevel,
  weaponUpgradeCost,
  sanitizeWeaponUps,
  GEAR_ITEMS,
  GEAR_SLOTS,
  TOWER_REWARDS,
  REAL_WORLDS,
  REAL_WORLD_BY_ID,
  EMOTES,
  EMOTE_BY_ID,
  FACE_PAINTS,
  PAINT_COLORS,
} from './config.js';
import { ACHIEVEMENTS, levelFromXp } from './progression.js';
import { TUTORIAL_STEPS } from './patterns.js';
import { GameEngine, createReplayPlayer } from './engine.js';
import { NeonRenderer } from './renderer.js';
import { Renderer3D } from './render3d/Renderer3D.js';
import { setAllOutfits, setOutfit } from './render3d/runner.js';
import { SynthAudio } from './audio.js';
import { HapticsManager } from './haptics.js';
import { attachInputController } from './input.js';
import { getMissionSpec } from './missions.js';
import { STORY_CHAPTERS, formatChapterDepth } from './story.js';
import {
  backupSave,
  ensureAccount,
  fetchBoard,
  fetchVerifiedGhost,
  flushQueue,
  loadLocalGhost,
  onlineEnabled,
  packRun,
  queueRun,
  queuedCount,
  raceGhostState,
  renameOnline,
  restoreWithCode,
  storeLocalGhost,
} from './online.js';
import {
  buyBoardCharge,
  loadSave,
  loadSaveFromString,
  persistSave,
  purchaseUpgrade,
  recordRunResult,
  unlockOrEquipItem,
  upgradeWeapon,
  buyGear,
  buyEmote,
  buyPaint,
  ownsEmote,
  ownsPaint,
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
  lobbyTap: document.getElementById('lobby-tap'),
  btnProfile: document.getElementById('btn-profile'),
  lobbyLevel: document.getElementById('lobby-level'),
  lobbyLevelRing: document.getElementById('lobby-level-ring'),
  lobbyName: document.getElementById('lobby-name'),
  lobbyXp: document.getElementById('lobby-xp'),
  lobbyStreakCount: document.getElementById('lobby-streak-count'),
  dailyDate: document.getElementById('daily-date'),
  dailyRank: document.getElementById('daily-rank'),
  btnMode: document.getElementById('btn-mode'),
  modeChipName: document.getElementById('mode-chip-name'),
  tabRunners: document.getElementById('tab-runners'),
  tabStory: document.getElementById('tab-story'),
  tabRanks: document.getElementById('tab-ranks'),
  badgeStory: document.getElementById('badge-story'),

  // Bottom-Sheet Drawer
  drawerBackdrop: document.getElementById('drawer-backdrop'),
  drawerEyebrow: document.getElementById('drawer-eyebrow'),
  drawerTitle: document.getElementById('drawer-title'),
  drawerShards: document.getElementById('drawer-shards'),
  drawerTabs: document.getElementById('drawer-tabs'),
  drawerBody: document.getElementById('drawer-body'),
  drawerSheetEl: document.getElementById('drawer-sheet'),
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
  hudLumens: document.getElementById('hud-lumens'),
  hellHud: document.getElementById('hell-hud'),
  hellSide: document.getElementById('hell-side'),
  hellEmbers: document.getElementById('hell-embers'),
  hellBuffs: document.getElementById('hell-buffs'),
  fatalChip: document.getElementById('fatal-chip'),
  fatalTime: document.getElementById('fatal-time'),
  fightPad: document.getElementById('fight-pad'),
  rotateHint: document.getElementById('rotate-hint'),
  gravityChip: document.getElementById('gravity-chip'),
  hellCount: document.getElementById('hell-count'),
  hellHint: document.getElementById('hell-hint'),
  escapeHud: document.getElementById('escape-hud'),
  escapeFill: document.getElementById('escape-fill'),
  escapeTime: document.getElementById('escape-time'),
  goBreaks: document.getElementById('go-breaks'),
  goClose: document.getElementById('go-close'),
  goBoosts: document.getElementById('go-boosts'),
  btnRetry: document.getElementById('btn-retry'),
  btnGoHangar: document.getElementById('btn-go-hangar'),
  btnTitleGo: document.getElementById('btn-title-go'),
  btnBoard: document.getElementById('btn-board'),
  boardCount: document.getElementById('board-count'),
  goXpBlock: document.getElementById('go-xp-block'),
  goXpGain: document.getElementById('go-xp-gain'),
  goLevel: document.getElementById('go-level'),
  goXpFill: document.getElementById('go-xp-fill'),
  goXpNotes: document.getElementById('go-xp-notes'),

  // HUD extras (M4)
  storyPortrait: document.getElementById('story-portrait'),
  coachCard: document.getElementById('coach-card'),
  coachStep: document.getElementById('coach-step'),
  coachText: document.getElementById('coach-text'),
  btnSkipTutorial: document.getElementById('btn-skip-tutorial'),

  // First launch (M4)
  overlayWarning: document.getElementById('overlay-warning'),
  btnWarningOk: document.getElementById('btn-warning-ok'),
  overlayIntro: document.getElementById('overlay-intro'),
  introPanel: document.getElementById('intro-panel'),
  introSpeaker: document.getElementById('intro-speaker'),
  introText: document.getElementById('intro-text'),
  introProgress: document.getElementById('intro-progress'),
  btnIntroSkip: document.getElementById('btn-intro-skip'),
  overlayReady: document.getElementById('overlay-ready'),
  btnReadyGo: document.getElementById('btn-ready-go'),
};

let save = loadSave();
let activeDrawer = null; // null | 'hangar' | 'missions' | 'settings'
const emoteState = { open: false, previewing: null }; // the lobby emote picker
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
  if (!DEBUG && !save.perfOverlay) {
    if (debugEl) debugEl.style.display = 'none';
    return;
  }
  if (debugEl) debugEl.style.display = '';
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
  if (!DEBUG) {
    // the owner's readout: what to report from a real phone
    const w = renderer.gl ? renderer.gl.domElement.width : renderer.width;
    const h = renderer.gl ? renderer.gl.domElement.height : renderer.height;
    const worst = samples[samples.length - 1];
    const cool = renderer.thermalCap ? '30 fps cap' : renderer.thermalStep ? `step ${renderer.thermalStep}` : 'none';
    const tier = renderer.kind === '3d' ? (QUALITY_PRESETS[save.quality] || QUALITY_PRESETS.auto).name : 'LITE 2D';
    debugEl.textContent =
      `${Math.round(1000 / avg)} fps · ${avg.toFixed(1)} ms · worst ${worst.toFixed(0)} ms\n` +
      `${w}×${h} (${((w * h) / 1e6).toFixed(2)} MP) · ${tier} · cooling: ${cool}`;
    return;
  }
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
  if (renderer.setVertigoFx) renderer.setVertigoFx(save.vertigoFx || 'full');
  engine.setMaxParticles(q.maxParticles);
  engine.setPreviewLoadout({
    craft: save.selectedCraft,
    runner: save.selectedRunner,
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
  el.hud.classList.toggle('scheme-buttons', save.controlScheme === 'buttons');
  el.hud.classList.toggle('layout-left', save.controlLayout === 'left');
  el.hud.classList.toggle('layout-one', save.controlLayout === 'one');
}

function syncHomeUI() {
  const craft = CRAFTS[save.selectedCraft] || CRAFTS.core;
  const pal = PHASE_PALETTES[save.selectedPalette] || PHASE_PALETTES.cyber;
  const q = QUALITY_PRESETS[save.quality] || QUALITY_PRESETS.auto;

  el.homeShards.textContent = formatInt(save.shardsWallet);
  el.drawerShards.textContent = formatInt(save.shardsWallet);
  void craft;
  const runner = RUNNERS[save.selectedRunner] || RUNNERS.kai;
  el.homeCraftName.textContent = runner.name;
  el.homeCraftPerk.textContent = runner.perk;

  el.titleBestScore.textContent = formatInt(save.bestScore);
  el.titleBestDist.textContent = formatDistance(save.bestDistance);
  if (el.titleDailyBest) el.titleDailyBest.textContent = formatInt(save.dailyBestScore);

  void pal;
  void q;
  const lv = levelFromXp(save.xp || 0);
  el.lobbyLevel.textContent = String(lv.level);
  el.lobbyLevelRing.style.setProperty('--p', (lv.into / lv.needed).toFixed(3));
  el.lobbyName.textContent = save.nickname || 'DRIFTER';
  el.lobbyXp.textContent = `${formatInt(lv.into)} / ${formatInt(lv.needed)} XP`;
  if (el.lobbyStreakCount) el.lobbyStreakCount.textContent = String(save.streak?.count || 0);
  syncEventChip();
  // Compact picker (owner 2026-11-29): ENDLESS / DAILY / ZEN, HARDCORE is a switch on ENDLESS,
  // OVERDRIVE shows once unlocked; TURBO is retired from the picker.
  if (save.selectedMode === 'turbo' || !GAME_MODES[save.selectedMode]) save = { ...save, selectedMode: 'endless' };
  const selMode = save.selectedMode;
  const TAGLINES = {
    endless: '3 hull cells · a fall drops you into the Underdrift',
    hardcore: 'One hit ends it · no repairs · 2x Lumens',
    daily: 'The same track for everyone today',
    zen: 'No damage · explore and read the story',
    overdrive: 'Starts deep · harder · shifted colours',
    tower: `100 floors of demons · 3 cells a floor · your best: floor ${save.towerBest || 0}`,
  };
  el.modeChipName.textContent = TAGLINES[selMode] || GAME_MODES[selMode].desc;
  document.getElementById('mode-button-name').textContent = selMode === 'hardcore' ? 'ENDLESS · HARDCORE' : GAME_MODES[selMode].name;
  document.getElementById('btn-modes').classList.toggle('hell', selMode === 'tower');
  el.badgeStory.textContent = `${save.unlockedStoryIds.length}/${STORY_CHAPTERS.length}`;
  if (!preview && renderer.setLobbyWeapon) renderer.setLobbyWeapon(save.selectedWeapon || 'fists');
  if (renderer.setIdleEmotes) renderer.setIdleEmotes(EMOTES.filter((e) => ownsEmote(save, e.id)).map((e) => e.id));
  const emPill = document.getElementById('home-embers-pill');
  if (emPill) {
    emPill.classList.toggle('hidden', !((save.hellStats && save.hellStats.fights) || save.embers));
    document.getElementById('home-embers').textContent = formatInt(save.embers || 0);
  }

  for (const btn of el.modeSelector ? el.modeSelector.querySelectorAll('.mode-pill') : []) {
    const m = btn.dataset.mode;
    const on = m === selMode || (m === 'endless' && selMode === 'hardcore');
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-checked', String(on));
    const need = GAME_MODES[m] && GAME_MODES[m].requiresStory;
    const hellGround = m === 'tower' && !hellGroundOpen();
    btn.classList.toggle('hidden', (Boolean(need) && !(save.unlockedStoryIds || []).includes(need)) || hellGround);
  }
}

function syncScreens() {
  const s = engine.state;
  if (emoteState.open && (s !== 'title' || activeDrawer || dressingState.open || photoState.open)) setEmotePicker(false);
  el.overlayTitle.classList.toggle('hidden', s !== 'title' || Boolean(firstLaunchStage) || dressingState.open || photoState.open);
  document.getElementById('overlay-photo').classList.toggle('hidden', !photoState.open);
  document.getElementById('overlay-dressing').classList.toggle('hidden', !dressingState.open);
  el.overlayWarning.classList.toggle('hidden', firstLaunchStage !== 'warning');
  el.overlayIntro.classList.toggle('hidden', firstLaunchStage !== 'intro');
  el.overlayReady.classList.toggle('hidden', !readyCardVisible);
  el.hud.classList.toggle('tutorial', engine.mode === 'tutorial');
  el.overlayPause.classList.toggle('hidden', s !== 'paused');
  if (s === 'paused') document.getElementById('pause-mode').textContent = `${(GAME_MODES[engine.mode] || GAME_MODES.endless).name} · RUN SUSPENDED`;
  el.overlayGameOver.classList.toggle('hidden', s !== 'gameover');
  el.hud.classList.toggle('hidden', s === 'title');
  el.btnFinishZen.classList.toggle('hidden', !(s === 'paused' && engine.mode === 'zen'));
}

// --- Customization Bottom-Sheet Drawer ---

function openDrawer(kind, subTab) {
  activeDrawer = kind;
  preview = null;
  const heads = {
    hangar: ['BOARDS · TRAILS · COLOURS', 'GARAGE'],
    armory: ['WEAPONS · UPGRADES · EMBERS', 'ARMORY'],
    worlds: ['SECTORS · REAL WORLDS', 'WORLDS'],
    missions: ['MISSIONS · TECH · ACHIEVEMENTS', 'MISSIONS'],
    runners: ['RUNNERS · OUTFITS', 'WARDROBE'],
    story: ['MEMORY ARCHIVE', 'STORY'],
    ranks: ['RECORDS · DAILY DRIFT', 'RANKS'],
    profile: ['LEVEL · RECORDS · HELL BOARD', 'PROFILE'],
    modes: ['HOW TO PLAY THIS RUN', 'MODES'],
    wallet: ['LUMENS · EMBERS · STREAK', 'WALLET'],
  };
  if (kind === 'hangar') {
    activeSubTab = subTab || 'craft';
  } else if (kind === 'missions') {
    activeSubTab = subTab || 'missions';
  } else if (heads[kind]) {
    activeSubTab = kind;
  }
  if (heads[kind]) {
    el.drawerEyebrow.textContent = heads[kind][0];
    el.drawerTitle.textContent = heads[kind][1];
  } else {
    activeSubTab = 'settings';
    el.drawerEyebrow.textContent = 'SOUND · CONTROLS · GRAPHICS';
    el.drawerTitle.textContent = 'SETTINGS';
  }
  el.drawerBackdrop.classList.remove('hidden');
  renderDrawer();
}

function closeDrawer() {
  activeDrawer = null;
  clearPreview();
  el.drawerBackdrop.classList.add('hidden');
}

function renderStoreBarSoon() {
  queueMicrotask(renderStoreBar);
}

function renderDrawer() {
  if (!activeDrawer) return;
  el.drawerShards.textContent = formatInt(save.shardsWallet);
  el.drawerTabs.innerHTML = '';
  el.drawerBody.innerHTML = '';

  renderStoreBarSoon();
  if (activeDrawer === 'hangar') {
    el.drawerTabs.classList.remove('hidden');
    const tabs = [
      { id: 'craft', label: 'BOARD' },
      { id: 'trail', label: 'TRAIL' },
      { id: 'palette', label: 'COLORS' },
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
    if (activeSubTab === 'craft') renderBoardCharges();
    renderHangarGrid(activeSubTab);
  } else if (activeDrawer === 'missions') {
    el.drawerTabs.classList.remove('hidden');
    const tabs = [
      { id: 'missions', label: 'MISSIONS' },
      { id: 'upgrades', label: 'TECH' },
      { id: 'achievements', label: `ACHIEVEMENTS (${Object.keys(save.achievements || {}).length}/${ACHIEVEMENTS.length})` },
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
    if (activeSubTab === 'missions') {
      renderEventCard();
      renderMissionsList();
    }
    else if (activeSubTab === 'upgrades') renderUpgradesList();
    else renderAchievementsList();
  } else if (activeDrawer === 'runners') {
    el.drawerTabs.classList.add('hidden');
    renderRunnersPanel();
  } else if (activeDrawer === 'story') {
    el.drawerTabs.classList.add('hidden');
    renderStoryArchive();
  } else if (activeDrawer === 'armory') {
    el.drawerTabs.classList.add('hidden');
    renderArmory();
  } else if (activeDrawer === 'worlds') {
    el.drawerTabs.classList.add('hidden');
    renderWorlds();
  } else if (activeDrawer === 'modes') {
    el.drawerTabs.classList.add('hidden');
    renderModesPage();
  } else if (activeDrawer === 'wallet') {
    el.drawerTabs.classList.add('hidden');
    renderWalletPage();
  } else if (activeDrawer === 'ranks' || activeDrawer === 'profile') {
    // the profile holds your records and the hell board
    el.drawerTabs.classList.remove('hidden');
    for (const t of [{ id: 'profile', label: 'PROFILE' }, { id: 'ranks', label: 'RECORDS' }]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `subtab-btn ${activeDrawer === t.id ? 'active' : ''}`;
      btn.textContent = t.label;
      btn.addEventListener('click', () => {
        audio.playUiTap();
        activeDrawer = t.id;
        renderDrawer();
      });
      el.drawerTabs.appendChild(btn);
    }
    if (activeDrawer === 'ranks') renderRanksPanel();
    else renderProfilePanel();
  } else {
    el.drawerTabs.classList.add('hidden');
    renderSettingsPanel();
  }
}

// --- MODES and WALLET pages (owner 2026-11-30: a simpler lobby, pages for the rest) ---

/** MODES: every way to play, one card each. Tap a card to pick it; HARDCORE is a switch on ENDLESS. */
function renderModesPage() {
  const sel = save.selectedMode;
  const best = (d) => `BEST <strong>${formatInt(d)}</strong>`;
  const modes = [
    { id: 'endless', name: 'ENDLESS', desc: '3 hull cells. A fall drops you into the Underdrift: win the fight to come back.', stat: `${best(save.bestScore)} · ${formatDistance(save.bestDistance)}`, on: sel === 'endless' || sel === 'hardcore' },
    { id: 'daily', name: 'DAILY', desc: `The same track for everyone today (${getTodayKey()}).`, stat: `${best(save.dailyBestScore)}` },
    { id: 'zen', name: 'ZEN', desc: 'No damage. Explore the sectors and the real worlds, read the story.', stat: '' },
  ];
  if (hellGroundOpen()) modes.push({ id: 'tower', name: 'HELL GROUND', desc: '100 floors of demons, 3 cells a floor, a boss every 10. How high can you climb?', stat: `BEST FLOOR <strong>${save.towerBest || 0}</strong>`, hell: true });
  const odNeed = GAME_MODES.overdrive && GAME_MODES.overdrive.requiresStory;
  const odOpen = !odNeed || (save.unlockedStoryIds || []).includes(odNeed);
  modes.push({ id: 'overdrive', name: 'OVERDRIVE', desc: odOpen ? 'Starts deep, harder, shifted colours.' : 'Unlocks with the last chapter of the story.', stat: '', locked: !odOpen });
  const list = document.createElement('div');
  list.className = 'mode-cards';
  for (const m of modes) {
    const c = document.createElement('div');
    c.className = `mode-card ${m.on || sel === m.id ? 'on' : ''} ${m.hell ? 'hell' : ''} ${m.locked ? 'locked' : ''}`;
    c.dataset.mode = m.id;
    c.setAttribute('role', 'button');
    c.tabIndex = 0;
    c.innerHTML = `<div class="mode-card-top"><strong>${m.name}</strong>${m.on || sel === m.id ? '<span class="badge-chip equipped">SELECTED</span>' : m.locked ? '<span class="badge-chip">LOCKED</span>' : ''}</div><p>${m.desc}</p>${m.stat ? `<div class="mode-card-stat">${m.stat}</div>` : ''}`;
    if (m.id === 'endless') {
      const hc = document.createElement('button');
      hc.type = 'button';
      hc.id = 'btn-mode';
      hc.className = `hc-toggle ${sel === 'hardcore' ? 'on' : ''}`;
      hc.setAttribute('aria-pressed', String(sel === 'hardcore'));
      hc.innerHTML = '<i aria-hidden="true"></i>HARDCORE · one hit ends it · 2x Lumens';
      hc.addEventListener('click', (e) => {
        e.stopPropagation();
        selectMode(save.selectedMode === 'hardcore' ? 'endless' : 'hardcore');
        renderDrawer();
      });
      c.appendChild(hc);
    }
    const pick = () => {
      if (m.locked) return selectMode(m.id);
      if (selectMode(m.id === 'endless' && sel === 'hardcore' ? 'hardcore' : m.id)) closeDrawer();
    };
    c.addEventListener('click', pick);
    c.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') pick();
    });
    list.appendChild(c);
  }
  el.drawerBody.appendChild(list);
  renderEventCard();
}

/** WALLET: what you have and where it comes from. */
function renderWalletPage() {
  const streak = save.streak?.count || 0;
  card(`<div class="wallet-row"><i class="lm" aria-hidden="true"></i><div><div class="mission-title">LUMENS · ${formatInt(save.shardsWallet)}</div><div class="mission-desc">Earned on every run. Spend them in the Wardrobe, the Garage and on emotes.</div></div></div>`);
  card(`<div class="wallet-row"><i class="em" aria-hidden="true"></i><div><div class="mission-title">EMBERS · ${formatInt(save.embers || 0)}</div><div class="mission-desc">Only from fights in the Underdrift and Hell Ground. Spend them in the Armory.</div></div></div>`);
  card(`<div class="wallet-row"><svg class="wallet-flame" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c1 3 4 5 4 9a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 0-8z"/></svg><div><div class="mission-title">DAILY STREAK · ${streak} DAY${streak === 1 ? '' : 'S'}</div><div class="mission-desc">Play every day for bonus Lumens; the bonus grows with the streak.</div></div></div>`);
  card(`<div class="wallet-row"><span class="wallet-board" aria-hidden="true"></span><div><div class="mission-title">BOARD CHARGES · ${save.boardCharges || 0}</div><div class="mission-desc">Double-tap in a run to ride the Drift Board (it takes one hit). More in the Garage.</div></div></div>`);
}

// --- M4 drawer panels ---

function card(html, extraClass = '') {
  const div = document.createElement('div');
  div.className = `mission-card ${extraClass}`;
  div.innerHTML = html;
  el.drawerBody.appendChild(div);
  return div;
}

const RUNNER_ROSTER = [
  { name: 'KAI VEGA', role: 'Courier, the hero', perk: 'Balanced in every way' },
  { name: 'DEZ OKAFOR', role: 'Street racer and mechanic from the south docks', perk: '+15% flux charge' },
  { name: 'RIO TANAKA', role: 'Parkour artist', perk: 'Snappier lane changes, +20% close calls' },
  { name: 'MIRA SOL', role: 'Hacker who bends light', perk: 'Pulls nearby Lumens in' },
  { name: 'ECHO', role: 'The version of you that stopped running', perk: 'Glitch traps warn earlier · story unlock at 35:00' },
];

void RUNNER_ROSTER;
function renderRunnersPanel() {
  const dress = document.createElement('button');
  dress.type = 'button';
  dress.className = 'btn-secondary archive-intro-btn';
  dress.textContent = 'OPEN THE DRESSING ROOM';
  dress.addEventListener('click', () => openDressingRoom(save.selectedRunner));
  el.drawerBody.appendChild(dress);
  const grid = document.createElement('div');
  grid.className = 'item-grid';
  for (const r of Object.values(RUNNERS)) {
    const unlocked = save.unlockedRunners.includes(r.id);
    const selected = save.selectedRunner === r.id;
    const badge = selected
      ? '<span class="badge-chip equipped">RUNNING</span>'
      : unlocked
        ? '<span class="badge-chip owned">SELECT</span>'
        : r.storyUnlock
          ? '<span class="badge-chip cost">STORY 35:00</span>'
          : `<span class="badge-chip cost"><i class="lm" aria-hidden="true"></i> ${r.cost}</span>`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `select-card runner-card ${selected ? 'equipped' : ''} ${unlocked ? '' : 'locked'}`;
    btn.dataset.runnerId = r.id;
    btn.innerHTML = `<div class="select-card-top"><span class="select-card-name">${r.name}</span>${badge}</div>
      <div class="select-card-desc">${r.role}</div><div class="select-card-desc runner-perk">${r.perk}</div>
      <div class="select-card-desc runner-bio">${!r.bioUnlock || (save.unlockedStoryIds || []).includes(r.bioUnlock) ? r.bio || '' : `Story unlocks at ${formatChapterDepth(STORY_CHAPTERS.find((c) => c.id === r.bioUnlock) || STORY_CHAPTERS[0])} (${(STORY_CHAPTERS.find((c) => c.id === r.bioUnlock) || {}).title || ''})`}</div>`;
    if (preview && preview.kind === 'runner' && preview.id === r.id) btn.classList.add('previewing');
    btn.addEventListener('click', () => setPreview('runner', r.id));
    grid.appendChild(btn);
  }
  el.drawerBody.appendChild(grid);
}

function renderBoardCharges() {
  const charges = save.boardCharges || 0;
  const div = card(`<div class="mission-top"><div class="mission-title">DRIFT BOARD CHARGES · ${charges}/${BOARD_RIDE.maxCharges}</div>
    <button class="seg-btn active" id="buy-board" type="button">BUY 1 · <i class="lm" aria-hidden="true"></i> ${BOARD_RIDE.price}</button></div>
    <div class="mission-desc">Double-tap (or B) during a run to ride your board for ${BOARD_RIDE.seconds} s. It takes one hit for you. Level-ups give a free charge.</div>`);
  div.querySelector('#buy-board').addEventListener('click', () => {
    const res = buyBoardCharge(save);
    if (res.ok) {
      save = res.save;
      audio.playUnlockChime();
      syncHomeUI();
      renderDrawer();
    } else {
      showToast(res.reason === 'maxed' ? 'Board charges are full.' : `Not enough Lumens (needs ${BOARD_RIDE.price}).`);
    }
  });
}

// ---------------------------------------------------------------- weekly sector event (M8)

function currentEvent() {
  const ev = getWeeklyEvent(getWeekKey());
  const mine = save.event && save.event.week === ev.week ? save.event : { week: ev.week, tokens: 0, claimed: 0 };
  return { ...ev, ...mine };
}

/** After a run: add its memory chips to this week's track and pay any tiers reached. */
function bankEventTokens(snap) {
  const got = (snap.stats && snap.stats.tokens) || 0;
  if (!got || engine.debugRun) return '';
  const ev = currentEvent();
  const tokens = ev.tokens + got;
  let claimed = ev.claimed;
  let shards = 0;
  let boards = 0;
  const paid = [];
  while (claimed < EVENT_TIERS.length && tokens >= EVENT_TIERS[claimed].need) {
    shards += EVENT_TIERS[claimed].shards;
    boards += EVENT_TIERS[claimed].boardCharges;
    paid.push(EVENT_TIERS[claimed].label);
    claimed++;
  }
  save = {
    ...save,
    event: { week: ev.week, tokens, claimed },
    shardsWallet: save.shardsWallet + shards,
    boardCharges: Math.min(BOARD_RIDE.maxCharges, (save.boardCharges || 0) + boards),
  };
  persistSave(save);
  if (paid.length) audio.playUnlockChime();
  return `+${got} MEMORY CHIPS (${tokens} THIS WEEK)${paid.length ? ` · EVENT REWARD ${paid.join(', ')}` : ''}`;
}

function syncEventChip() {
  const chip = document.getElementById('event-chip');
  if (!chip) return;
  const ev = currentEvent();
  const next = EVENT_TIERS[Math.min(ev.claimed, EVENT_TIERS.length - 1)];
  chip.innerHTML = `<span class="event-tag">EVENT</span> <strong>${ev.sectorName}</strong> <span class="event-count">${ev.tokens}/${ev.claimed >= EVENT_TIERS.length ? 'DONE' : next.need} ⬢</span>`;
}

function renderEventCard() {
  const ev = currentEvent();
  const tiers = EVENT_TIERS.map((t, i) => `<div class="event-tier ${i < ev.claimed ? 'done' : ''}"><span>${t.need} ⬢</span><span>${t.label}</span><span>${i < ev.claimed ? '✓' : ''}</span></div>`).join('');
  card(`<div class="mission-top"><div class="mission-title" style="color:#ffd166">WEEKLY EVENT · ${ev.sectorName}</div><span class="badge-chip equipped">${eventDaysLeft()} DAYS LEFT</span></div>
    <div class="mission-desc">Golden memory chips appear in ${ev.sectorName} this week, in any mode but Memory Runs (tip: pick it in the Hangar and run it in Zen). You have ${ev.tokens}.</div>
    <div class="event-tiers">${tiers}</div>`);
}

function renderMemoryRuns() {
  const head = document.createElement('div');
  head.className = 'subtab-title';
  head.style.cssText = 'margin:2px 2px 8px;font:800 12px var(--font-mono);letter-spacing:.14em;color:#ffd166';
  const total = Object.values(save.memoryStars || {}).reduce((a, b) => a + b, 0);
  head.textContent = `MEMORY RUNS · ${total}/${MEMORY_RUNS.length * 3} ★`;
  el.drawerBody.appendChild(head);
  const reached = save.bestDistance || 0;
  for (const c of MEMORY_RUNS) {
    const open = reached >= minutesToMeters(c.unlockMinute) - 1;
    const stars = (save.memoryStars || {})[c.id] || 0;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `select-card memory-card ${open ? '' : 'locked'}`;
    b.dataset.course = c.id;
    b.innerHTML = `<div class="select-card-top"><span class="select-card-name">${c.name}</span><span class="memory-stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span></div>
      <div class="select-card-desc">${open ? c.desc : `Reach ${Math.floor(c.unlockMinute)}:${String(Math.round((c.unlockMinute % 1) * 60)).padStart(2, '0')} in one run to recover this memory.`}</div>`;
    b.addEventListener('click', () => {
      if (!open) {
        showToast('Run deeper to recover this memory.');
        return;
      }
      launchMemoryRun(c.id);
    });
    el.drawerBody.appendChild(b);
  }
}

function renderStoryArchive() {
  renderMemoryRuns();
  const watch = document.createElement('button');
  watch.type = 'button';
  watch.className = 'btn-secondary archive-intro-btn';
  watch.textContent = 'WATCH THE INTRO AGAIN';
  watch.addEventListener('click', () => {
    closeDrawer();
    showIntro(null);
  });
  el.drawerBody.appendChild(watch);
  renderStoryLog();
  renderTrickLog();
}

/** The Architect's tricks you have met (glitch traps), with how to beat each one. */
function renderTrickLog() {
  const seen = new Set(save.trapsSeen || []);
  const head = document.createElement('div');
  head.className = 'subtab-title';
  head.style.cssText = 'margin:16px 2px 8px;font:800 12px var(--font-mono);letter-spacing:.14em;color:#9fb3d9';
  head.textContent = `ARCHITECT'S TRICKS · ${seen.size}/${TRAP_TYPES.length} DISCOVERED`;
  el.drawerBody.appendChild(head);
  for (const t of TRAP_TYPES) {
    const card = document.createElement('div');
    card.className = 'mission-card';
    card.innerHTML = seen.has(t.id)
      ? `<div class="mission-top"><div class="mission-title" style="color:#39ff14">${t.name}</div><span class="badge-chip equipped">${t.answer}</span></div><div class="mission-desc">${t.desc}</div>`
      : `<div class="mission-top"><div class="mission-title" style="color:#5d6a85">??? UNKNOWN TRICK</div><span class="badge-chip">DEEPER</span></div><div class="mission-desc" style="color:#5d6a85">Run past ${Math.floor(t.minute)}:00 to meet it.</div>`;
    el.drawerBody.appendChild(card);
  }
}

function renderRanksPanel() {
  const rows = [
    ['BEST SCORE', formatInt(save.bestScore)],
    ['BEST DISTANCE', formatDistance(save.bestDistance)],
    ['TOP SPEED', `${formatInt(save.peakSpeedKmh || 0)} km/h`],
    ['RUNS', formatInt(save.totalRuns)],
    [`DAILY DRIFT ${getTodayKey()}`, formatInt(save.dailyBestScore)],
  ];
  for (const [label, value] of rows) {
    card(`<div class="mission-top"><div class="mission-title">${label}</div><strong class="rank-value">${value}</strong></div>`);
  }
  // the hell board (M10): your Underdrift record
  const hs = save.hellStats || {};
  if ((hs.fights || 0) > 0) {
    const cells = [
      ['FIGHTS', hs.fights],
      ['WON', hs.wins],
      ['LOST', hs.deaths],
      ['DEMONS DOWN', hs.kills],
      ['HEADSHOTS', hs.headshots],
      ['MOST IN ONE FIGHT', hs.bestKills],
      ['EMBERS EARNED', hs.embersEarned],
      ['EMBERS NOW', save.embers || 0],
      ['TOWER BEST FLOOR', save.towerBest || 0],
      ['TOWER CLIMBS', save.towerRuns || 0],
    ];
    card(`<div class="mission-title hell-board-title">THE HELL BOARD</div>
      <div class="hell-board">${cells.map(([k, v]) => `<div><span>${k}</span><strong>${formatInt(v || 0)}</strong></div>`).join('')}</div>`);
  } else {
    card(`<div class="mission-title hell-board-title">THE HELL BOARD</div><div class="mission-desc">Fall into a gap to find the Underdrift. Your fights, kills and headshots show up here.</div>`);
  }
  // ghost racing choice
  const ghostCard = card(`<div class="mission-title">GHOST RACE</div>
    <div class="mission-desc">Race a see-through ghost: your best run on this phone, or today's #1 online (checked by re-running it first).</div>
    <div class="dress-seg ghost-seg" style="margin-top:8px"></div>`);
  const seg = ghostCard.querySelector('.ghost-seg');
  for (const [id, label] of [['off', 'OFF'], ['best', 'MY BEST'], ['top', "TODAY'S #1"]]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `seg-btn ${(save.ghostChoice || 'best') === id ? 'active' : ''}`;
    b.textContent = label;
    b.dataset.ghost = id;
    b.disabled = id === 'top' && !onlineEnabled;
    b.addEventListener('click', () => {
      save = { ...save, ghostChoice: id };
      persistSave(save);
      seg.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x.dataset.ghost === id));
    });
    seg.appendChild(b);
  }
  if (!onlineEnabled) {
    const n = queuedCount();
    card(`<div class="mission-desc">Online rankings switch on when the leaderboard server goes live.${n ? ` ${n} of your runs are saved and will be submitted then.` : ''}</div>`, 'note-card');
    return;
  }
  const boardCard = card('<div class="mission-title">ONLINE RANKS</div><div class="dress-seg board-seg" style="margin:8px 0"></div><div class="board-list mission-desc">Loading…</div>');
  const bseg = boardCard.querySelector('.board-seg');
  const list = boardCard.querySelector('.board-list');
  const show = async (mode) => {
    bseg.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x.dataset.mode === mode));
    list.textContent = 'Loading…';
    const data = await fetchBoard(mode, save.online).catch(() => null);
    if (!data) {
      list.textContent = 'Offline. Your runs are queued and will be sent when you are back online.';
      return;
    }
    const rows = data.top.map((r) => `<div class="board-row"><span>#${r.rank}</span><span>${r.name}${r.verified ? '' : ' ·'}</span><strong>${formatInt(r.score)}</strong></div>`);
    if (data.me && data.me.rank > data.top.length && data.around) {
      rows.push('<div class="board-row gap">…</div>');
      for (const r of data.around) rows.push(`<div class="board-row ${r.me ? 'me' : ''}"><span>#${r.rank}</span><span>${r.name}</span><strong>${formatInt(r.score)}</strong></div>`);
    }
    list.innerHTML = rows.length ? rows.join('') : 'No runs yet today. Be the first.';
  };
  for (const [mode, label] of [['daily', 'DAILY'], ['endless', 'ENDLESS'], ['hardcore', 'HARDCORE']]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'seg-btn';
    b.textContent = label;
    b.dataset.mode = mode;
    b.addEventListener('click', () => show(mode));
    bseg.appendChild(b);
  }
  syncOnlineSoon();
  show('daily');
}

function renderAchievementsList() {
  const unlocked = save.achievements || {};
  for (const a of ACHIEVEMENTS) {
    const done = Boolean(unlocked[a.id]);
    card(`<div class="mission-top"><div class="mission-title" style="${done ? '' : 'opacity:0.6'}">${a.title}</div>
      <span class="badge-chip ${done ? 'equipped' : 'owned'}">${done ? 'UNLOCKED' : `+${a.reward} <i class="lm" aria-hidden="true"></i>`}</span></div>
      <div class="mission-desc">${a.desc}</div>`, done ? 'achieved' : '');
  }
}

function renderProfilePanel() {
  const lv = levelFromXp(save.xp || 0);
  card(`<div class="mission-top"><div class="mission-title">LEVEL ${lv.level}</div><span class="badge-chip equipped">${formatInt(lv.into)} / ${formatInt(lv.needed)} XP</span></div>
    <div class="xp-track"><div class="xp-fill" style="transform:scaleX(${(lv.into / lv.needed).toFixed(3)})"></div></div>
    <div class="mission-desc">Every run earns XP. Each level pays shards.</div>`);
  card(`<div class="mission-top"><div class="mission-title">DAILY STREAK</div><span class="badge-chip equipped">${save.streak?.count || 0} DAYS</span></div>
    <div class="mission-desc">Play once a day for bonus shards (up to 140 at 7 days).</div>`);
  const nameCard = card(`<div class="mission-title">RUNNER NAME</div>
    <div class="name-row"><input class="name-input" id="name-input" maxlength="16" autocomplete="off" spellcheck="false" aria-label="Runner name" /><button class="seg-btn active" id="name-save" type="button">SAVE</button></div>`);
  const input = nameCard.querySelector('#name-input');
  input.value = save.nickname || 'DRIFTER';
  nameCard.querySelector('#name-save').addEventListener('click', () => {
    const name = input.value.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 16).toUpperCase() || 'DRIFTER';
    save = { ...save, nickname: name };
    persistSave(save);
    syncHomeUI();
    showToast(`Name saved: ${name}`);
    if (save.online) renameOnline(save.online, name).catch(() => {});
  });
  renderCloudCard();
  const title = document.createElement('div');
  title.className = 'section-label';
  title.textContent = `ACHIEVEMENTS ${Object.keys(save.achievements || {}).length}/${ACHIEVEMENTS.length}`;
  el.drawerBody.appendChild(title);
  renderAchievementsList();
}

// ---------------------------------------------------------------- the hub (M11): preview first, then BUY or EQUIP
let preview = null; // { kind, id }

const PREVIEW_CATALOG = {
  runner: () => ({ items: RUNNERS, owned: save.unlockedRunners, equipped: save.selectedRunner, currency: 'lm' }),
  craft: () => ({ items: CRAFTS, owned: save.unlockedCrafts, equipped: save.selectedCraft, currency: 'lm' }),
  trail: () => ({ items: TRAILS, owned: save.unlockedTrails, equipped: save.selectedTrail, currency: 'lm' }),
  palette: () => ({ items: PHASE_PALETTES, owned: save.unlockedPalettes, equipped: save.selectedPalette, currency: 'lm' }),
  theme: () => ({ items: WORLD_THEMES, owned: save.unlockedThemes, equipped: save.selectedTheme, currency: 'lm' }),
  weapon: () => ({ items: WEAPON_BY_ID, owned: save.unlockedWeapons || ['fists'], equipped: save.selectedWeapon || 'fists', currency: 'em' }),
};

function setPreview(kind, id) {
  audio.playUiTap();
  haptics.trigger('uiTap');
  preview = { kind, id };
  applyPreview();
  renderDrawer();
}

function applyPreview() {
  applyAllPreferences();
  renderer.previewWorld = null;
  if (!preview) {
    if (renderer.setLobbyWeapon) renderer.setLobbyWeapon(save.selectedWeapon || 'fists');
    return;
  }
  const { kind, id } = preview;
  if (kind === 'runner') engine.setPreviewLoadout({ runner: id });
  else if (kind === 'craft') engine.setPreviewLoadout({ craft: id });
  else if (kind === 'trail') engine.setPreviewLoadout({ trail: id });
  else if (kind === 'palette') engine.setPreviewLoadout({ palette: id });
  else if (kind === 'theme') {
    engine.setPreviewLoadout({ theme: id });
    const idx = WORLD_THEMES[id] && WORLD_THEMES[id].fixedBiomeIndex;
    renderer.previewWorld = idx === null || idx === undefined ? null : { biomeIndex: idx };
  } else if (kind === 'world') renderer.previewWorld = { real: id };
  if (renderer.setLobbyWeapon) renderer.setLobbyWeapon(kind === 'weapon' ? id : save.selectedWeapon || 'fists');
}

function clearPreview() {
  if (!preview && !renderer.previewWorld) return;
  preview = null;
  applyPreview();
}

function renderStoreBar() {
  const bar = document.getElementById('store-bar');
  const btn = document.getElementById('store-action');
  const show = Boolean(preview);
  bar.classList.toggle('hidden', !show);
  el.drawerSheetEl.classList.toggle('previewing', ['runners', 'hangar', 'armory', 'worlds'].includes(activeDrawer));
  if (!show) return;
  const { kind, id } = preview;
  if (kind === 'world') {
    const rw = REAL_WORLD_BY_ID[id] || REAL_WORLD_BY_ID.snow;
    document.getElementById('store-bar-name').textContent = rw.name;
    document.getElementById('store-bar-sub').textContent = `A real world your runs pass through (one every few minutes from 2:30). Your ${rw.gearName.toLowerCase()} comes with it.`;
    btn.textContent = 'IN YOUR RUNS';
    btn.disabled = true;
    return;
  }
  const cat = PREVIEW_CATALOG[kind]();
  const item = cat.items[id];
  const owned = cat.owned.includes(id);
  const equipped = cat.equipped === id;
  const price = kind === 'weapon' ? item.price : item.cost;
  document.getElementById('store-bar-name').textContent = item.name;
  document.getElementById('store-bar-sub').textContent = equipped ? 'Equipped' : owned ? 'Yours: tap EQUIP to use it' : item.storyUnlock ? 'Unlocked by the story' : `Previewing · costs ${formatInt(price)} ${cat.currency === 'em' ? 'Embers' : 'Lumens'}`;
  const reward = item.reward ? (item.reward === 'tower100' ? 'FLOOR 100' : 'FLOOR 50') : null;
  btn.disabled = equipped || (!owned && (Boolean(item.storyUnlock) || Boolean(reward)));
  btn.innerHTML = equipped ? 'EQUIPPED' : owned ? 'EQUIP' : item.storyUnlock ? 'STORY' : reward ? `HELL GROUND ${reward}` : `BUY · <i class="${cat.currency}" aria-hidden="true"></i> ${formatInt(price)}`;
  if (reward && !owned) document.getElementById('store-bar-sub').textContent = `A Hell Ground reward: clear ${reward.toLowerCase()} of the tower.`;
}

function storeAction() {
  if (!preview || preview.kind === 'world') return;
  const res = unlockOrEquipItem(save, preview.kind, preview.id);
  if (res.ok) {
    save = res.save;
    if (res.action === 'unlocked') audio.playUnlockChime();
    else audio.playUiTap();
    haptics.trigger(res.action === 'unlocked' ? 'powerup' : 'uiTap');
    applyPreview();
    syncHomeUI();
    renderDrawer();
  } else {
    haptics.trigger('duck');
    if (res.reason === 'insufficient_embers') showToast(`Not enough Embers (needs ${res.cost}). Earn them by defeating demons in the Underdrift.`);
    else if (res.reason === 'insufficient_shards') showToast(`Not enough Lumens (needs ${res.cost}).`);
    else if (res.reason === 'story_locked') showToast('Unlocked by the story.');
  }
}

/** ARMORY: the weapons, then the upgrade tracks of the one you look at. */
function renderArmory() {
  const note = document.createElement('div');
  note.className = 'controls-help';
  note.innerHTML = `Weapons fight in the Underdrift. They cost <strong>EMBERS</strong>, earned only there. You have <i class="em" aria-hidden="true"></i> <strong>${formatInt(save.embers || 0)}</strong>.`;
  el.drawerBody.appendChild(note);
  renderHangarGrid('weapon');
  const id = preview && preview.kind === 'weapon' ? preview.id : save.selectedWeapon || 'fists';
  if (!(save.unlockedWeapons || []).includes(id)) return;
  if (!WEAPON_CAPS[id]) {
    // the Hell Ground weapons come forged: they are never upgraded
    const forged = document.createElement('div');
    forged.className = 'mission-card armory-panel';
    forged.innerHTML = `<div class="mission-title">${WEAPON_BY_ID[id].name} · FORGED IN HELL GROUND</div><div class="mission-desc">A tower reward. It comes at full strength and can't be upgraded.</div>`;
    el.drawerBody.appendChild(forged);
    return;
  }
  const ups = sanitizeWeaponUps(id, (save.weaponUps || {})[id]);
  const w = upgradedWeapon(id, ups);
  const cost = weaponUpgradeCost(id, ups);
  const sp = WEAPON_SPECIALS[id];
  const panel = document.createElement('div');
  panel.className = 'mission-card armory-panel';
  panel.innerHTML = `<div class="mission-title">UPGRADE · ${WEAPON_BY_ID[id].name} · LV ${w.level}/${weaponMaxLevel(id)}</div>
    <div class="mission-desc">Next level costs <i class="em" aria-hidden="true"></i> <strong>${formatInt(cost)}</strong>. Each level costs more than the last.</div>
    ${WEAPON_TRACKS.map((t) => {
      const cap = WEAPON_CAPS[id][t.id];
      const lv = ups[t.id];
      const pips = Array.from({ length: cap }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
      return `<div class="up-row"><div><strong>${t.name}</strong><small>${t.desc}</small><span class="up-pips">${pips}</span></div>
        <button class="seg-btn ${lv < cap ? 'active' : ''}" data-up="${t.id}" type="button" ${lv >= cap ? 'disabled' : ''}>${lv >= cap ? 'MAX' : 'UPGRADE'}</button></div>`;
    }).join('')}
    <div class="up-special ${w.special ? 'on' : ''}"><strong>${sp.name}</strong><small>${sp.desc}</small><em>${w.special ? 'ACTIVE' : 'UNLOCKS WHEN EVERY TRACK IS MAXED'}</em></div>`;
  for (const b of panel.querySelectorAll('[data-up]')) {
    b.addEventListener('click', () => {
      const res = upgradeWeapon(save, id, b.dataset.up);
      if (res.ok) {
        save = res.save;
        audio.playUnlockChime();
        haptics.trigger('powerup');
        syncHomeUI();
        renderDrawer();
      } else if (res.reason === 'insufficient_embers') showToast(`Not enough Embers (needs ${formatInt(res.cost)}).`);
    });
  }
  el.drawerBody.appendChild(panel);
}

/** WORLDS: tap any sector or real world to fly through it live, then equip a sector to always run there. */
function renderWorlds() {
  const note = document.createElement('div');
  note.className = 'controls-help';
  note.innerHTML = 'Tap a world to fly through it. <strong>INTERTWINE</strong> runs through every sector; any other sector you equip is the only one you run in.';
  el.drawerBody.appendChild(note);
  renderHangarGrid('theme');
  const head = document.createElement('div');
  head.className = 'settings-section';
  head.textContent = 'REAL WORLDS';
  el.drawerBody.appendChild(head);
  const grid = document.createElement('div');
  grid.className = 'item-grid';
  for (const rw of REAL_WORLDS) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `select-card ${preview && preview.kind === 'world' && preview.id === rw.id ? 'previewing' : ''}`;
    card.dataset.itemId = `${rw.id}world`;
    card.innerHTML = `<div class="select-card-top"><span class="select-card-name">${rw.name}</span><span class="badge-chip owned">IN RUNS</span></div><div class="select-card-desc">${rw.desc} You ride a <strong>${rw.gearName.toLowerCase()}</strong> here.</div>`;
    card.addEventListener('click', () => setPreview('world', rw.id));
    grid.appendChild(card);
  }
  el.drawerBody.appendChild(grid);
}

function renderHangarGrid(category) {
  const grid = document.createElement('div');
  grid.className = 'item-grid';

  const configMap = {
    craft: { items: Object.values(CRAFTS), unlocked: save.unlockedCrafts, selected: save.selectedCraft },
    trail: { items: Object.values(TRAILS), unlocked: save.unlockedTrails, selected: save.selectedTrail },
    palette: { items: Object.values(PHASE_PALETTES), unlocked: save.unlockedPalettes, selected: save.selectedPalette },
    theme: { items: Object.values(WORLD_THEMES), unlocked: save.unlockedThemes, selected: save.selectedTheme },
    weapon: { items: WEAPONS.map((w) => ({ ...w, cost: w.price })), unlocked: save.unlockedWeapons || ['fists'], selected: save.selectedWeapon || 'fists' },
  };
  if (category === 'weapon' && false) {
    const note = document.createElement('div');
    note.className = 'controls-help';
    note.innerHTML = `<strong>THE UNDERDRIFT:</strong> weapons are for the fights after a fall, and they cost <strong>EMBERS</strong>, which you only earn there (one per kill and more for elites and headshots). You have <i class="em" aria-hidden="true"></i> <strong>${formatInt(save.embers || 0)}</strong>.`;
    el.drawerBody.appendChild(note);
  }
  const cfg = configMap[category];
  if (!cfg) return;

  for (const item of cfg.items) {
    const isUnlocked = cfg.unlocked.includes(item.id);
    const isEquipped = cfg.selected === item.id;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `select-card ${isEquipped ? 'equipped' : ''} ${!isUnlocked ? 'locked' : ''}`;
    card.dataset.itemId = item.id;

    if (preview && preview.kind === category && preview.id === item.id) card.classList.add('previewing');
    let badgeHtml = '';
    const lvl = category === 'weapon' && isUnlocked ? upgradedWeapon(item.id, (save.weaponUps || {})[item.id]).level : 0;
    if (isEquipped) badgeHtml = `<span class="badge-chip equipped">${category === 'weapon' ? `LV ${lvl}/${weaponMaxLevel(item.id)} · ` : ''}EQUIPPED</span>`;
    else if (isUnlocked) badgeHtml = `<span class="badge-chip owned">${category === 'weapon' ? `LV ${lvl}/${weaponMaxLevel(item.id)}` : 'OWNED'}</span>`;
    else if (item.reward) badgeHtml = `<span class="badge-chip cost ember">${item.reward === 'tower100' ? 'FLOOR 100' : 'FLOOR 50'}</span>`;
    else badgeHtml = `<span class="badge-chip cost${category === 'weapon' ? ' ember' : ''}"><i class="${category === 'weapon' ? 'em' : 'lm'}" aria-hidden="true"></i> ${item.cost}</span>`;

    let extraHtml = '';
    if (category === 'craft') {
      extraHtml = `<div class="select-card-desc">${item.tag} · board skin</div>`;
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
    } else if (category === 'weapon') {
      const bar = (label, v, text) => `<div class="wstat"><span>${label}</span><i><b style="width:${Math.round(Math.min(1, v) * 100)}%"></b></i><em>${text}</em></div>`;
      extraHtml = `<div class="select-card-desc">${item.desc}</div>
        <div class="wstats" style="--wc:${item.color}">
          ${bar('DAMAGE', item.damage / 4, `${item.damage} · heavy ${item.heavyDamage}`)}
          ${bar('REACH', item.kind === 'ranged' ? 1 : item.range / 5.2, item.kind === 'ranged' ? 'ANY' : `${item.range.toFixed(1)} m`)}
          ${bar('SPEED', 0.3 / item.cooldown, `${(1 / item.cooldown).toFixed(1)}/s`)}
        </div>`;
    }

    card.innerHTML = `
      <div class="select-card-top">
        <span class="select-card-name">${item.name}</span>
        ${badgeHtml}
      </div>
      ${extraHtml}
    `;

    card.addEventListener('click', () => setPreview(category, item.id));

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
        <span class="badge-chip cost">+<i class="lm" aria-hidden="true"></i> ${spec.reward}</span>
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
    card.className = `mission-card ${unlocked ? 'chapter-link' : ''}`;
    if (unlocked) {
      card.setAttribute('role', 'button');
      card.tabIndex = 0;
      card.addEventListener('click', () => renderChapterPage(ch.id));
    }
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

/** Story archive page (Lane S2): one chapter, full width, with next and previous. */
function renderChapterPage(chapterId) {
  const unlocked = STORY_CHAPTERS.filter((c) => (save.unlockedStoryIds || []).includes(c.id));
  const i = unlocked.findIndex((c) => c.id === chapterId);
  const ch = unlocked[i];
  if (!ch) return;
  el.drawerBody.innerHTML = '';
  const n = STORY_CHAPTERS.indexOf(ch) + 1;
  const page = document.createElement('article');
  page.className = 'chapter-page';
  page.style.setProperty('--ch', ch.color || '#c77dff');
  page.innerHTML = `
    <button class="btn-ghost chapter-back" type="button">&lsaquo; ALL CHAPTERS</button>
    <div class="chapter-art"><span class="chapter-portrait">${portraitFor(ch.speaker)}</span><span class="chapter-num">${String(n).padStart(2, '0')}</span></div>
    <div class="chapter-meta">CHAPTER ${n} OF ${STORY_CHAPTERS.length} · ${formatChapterDepth(ch)}</div>
    <h3 class="chapter-title">${ch.title}</h3>
    <div class="chapter-speaker">${ch.speaker}</div>
    <p class="chapter-text">"${ch.text}"</p>
    <div class="chapter-nav">
      <button class="seg-btn" type="button" data-go="-1" ${i <= 0 ? 'disabled' : ''}>&lsaquo; PREVIOUS</button>
      <button class="seg-btn" type="button" data-go="1" ${i >= unlocked.length - 1 ? 'disabled' : ''}>NEXT &rsaquo;</button>
    </div>`;
  page.querySelector('.chapter-back').addEventListener('click', () => openDrawer('story'));
  page.querySelectorAll('[data-go]').forEach((b) =>
    b.addEventListener('click', () => {
      const next = unlocked[i + Number(b.dataset.go)];
      if (next) renderChapterPage(next.id);
    })
  );
  el.drawerBody.appendChild(page);
  audio.playUiTap();
}

/** The ending (Lane S3): shown once, after the run in which LAST LIGHT unlocked. */
let pendingEnding = false;
function showEndingCard() {
  pendingEnding = false;
  if (save.flags && save.flags.endingSeen) return;
  save = { ...save, flags: { ...(save.flags || {}), endingSeen: true } };
  persistSave(save);
  const card = document.createElement('div');
  card.className = 'ending-card';
  card.innerHTML = `
    <div class="ending-inner">
      <div class="eyebrow">CHAPTER 13 · LAST LIGHT</div>
      <h2>THE DRIFT IS A ROAD AGAIN</h2>
      <p>The two halves of the city's mind chose to merge. The loop opened. Lumen keeps its light, and every drifter who stopped can find the way home.</p>
      <p>You don't have to run anymore. You can keep running because you want to.</p>
      <div class="ending-unlock">OVERDRIVE UNLOCKED: the deep loop, remixed</div>
      <button class="btn-primary" type="button">KEEP RUNNING</button>
    </div>`;
  card.querySelector('button').addEventListener('click', () => card.remove());
  document.body.appendChild(card);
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
          ${maxed ? 'MAXED' : `<i class="lm" aria-hidden="true"></i> ${nextCost}`}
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
      title: 'FRAME RATE',
      desc: 'SMOOTH is a steady 60 fps. COOL runs at 30 fps to save battery and keep the phone cool. MAX follows your screen (up to 120 Hz, hotter).',
      options: [
        { id: '60', label: 'SMOOTH 60' },
        { id: '30', label: 'COOL 30' },
        { id: 'max', label: 'MAX' },
      ],
      value: save.frameCap || '60',
      onChange: (val) => {
        save = { ...save, frameCap: val };
        persistSave(save);
      },
    },
    {
      title: 'PERFORMANCE READOUT',
      desc: 'Shows frame rate, resolution and the heat guard on screen. Handy for telling us how your phone runs.',
      options: [
        { id: 'off', label: 'OFF' },
        { id: 'on', label: 'ON' },
      ],
      value: save.perfOverlay ? 'on' : 'off',
      onChange: (val) => {
        save = { ...save, perfOverlay: val === 'on' };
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
      title: 'FIGHT MOVEMENT',
      desc: 'In the Underdrift: a joystick or direction buttons. ARRANGE moves and resizes every fight button.',
      options: [
        { id: 'stick', label: 'JOYSTICK' },
        { id: 'buttons', label: 'BUTTONS' },
        { id: 'arrange', label: 'ARRANGE…' },
      ],
      value: save.fightMove === 'buttons' ? 'buttons' : 'stick',
      onChange: (val) => {
        if (val === 'arrange') {
          setTimeout(openFightEditor, 0);
          return;
        }
        save = { ...save, fightMove: val };
        persistSave(save);
        applyFightLayout();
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
      desc: 'AUTO picks a track for each sector. All tracks speed up with your run.',
      options: [
        { id: 'auto', label: 'AUTO (SECTOR)' },
        { id: 'neonRush', label: 'NEON RUSH' },
        { id: 'solarEuphoria', label: 'SOLAR JOY' },
        { id: 'hyperdrift', label: 'HYPERDRIFT' },
        { id: 'rainlight', label: 'RAINLIGHT' },
        { id: 'sakuraDrift', label: 'SAKURA DRIFT' },
        { id: 'rustRunner', label: 'RUST RUNNER' },
        { id: 'stormBreaker', label: 'STORM BREAKER' },
        { id: 'glitchCore', label: 'GLITCH CORE' },
        { id: 'neonHearts', label: 'NEON HEARTS' },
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
      desc: 'Lumens, phase shatters, boosts & alerts',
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
      title: 'CONTROL LAYOUT',
      desc: 'For on-screen buttons: standard, mirrored for left hands, or everything under one thumb',
      options: [
        { id: 'standard', label: 'STANDARD' },
        { id: 'left', label: 'LEFT-HANDED' },
        { id: 'one', label: 'ONE HAND' },
      ],
      value: save.controlLayout || 'standard',
      onChange: (val) => {
        save = { ...save, controlLayout: val };
        persistSave(save);
      },
    },
    {
      title: 'VERTIGO FX',
      desc: 'How far the Drift twists, rolls and flips deep into a run (flashes are always limited)',
      options: [
        { id: 'full', label: 'FULL' },
        { id: 'reduced', label: 'REDUCED' },
        { id: 'off', label: 'OFF' },
      ],
      value: save.vertigoFx || 'full',
      onChange: (val) => {
        save = { ...save, vertigoFx: val };
        if (renderer.setVertigoFx) renderer.setVertigoFx(val);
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

  const ORDER = ['GRAPHICS', 'CONTROLS', 'SOUND', 'COMFORT'];
  const SECTION = {
    'GRAPHICS QUALITY': 'GRAPHICS',
    'FRAME RATE': 'GRAPHICS',
    'PERFORMANCE READOUT': 'GRAPHICS',
    'MOBILE CONTROLS': 'CONTROLS',
    'CONTROL LAYOUT': 'CONTROLS',
    'HAPTIC VIBRATION': 'CONTROLS',
    'FIGHT MOVEMENT': 'CONTROLS',
    'SOUNDTRACK MIX': 'SOUND',
    'SYNTHWAVE MUSIC': 'SOUND',
    'SOUND EFFECTS': 'SOUND',
    'VERTIGO FX': 'COMFORT',
    'REDUCED MOTION': 'COMFORT',
  };
  rows.sort((a, b) => ORDER.indexOf(SECTION[a.title]) - ORDER.indexOf(SECTION[b.title]));
  let lastSection = null;
  for (const row of rows) {
    if (SECTION[row.title] !== lastSection) {
      lastSection = SECTION[row.title];
      const head = document.createElement('div');
      head.className = 'settings-section';
      head.textContent = lastSection;
      el.drawerBody.appendChild(head);
    }
    const div = document.createElement('div');
    div.className = `setting-row${row.options.length > 5 ? ' wide' : ''}`;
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
    '<strong>HOW TO PLAY:</strong> Swipe left/right (A/D) to dodge · Swipe up (W/Space) to jump yellow ▲ · Swipe down (S) to slide under blue ▼ · Tap (Shift/E) to switch colour and break matching gates. Every hit costs a hull cell. A fall drops you into the Underdrift: tap to attack, swipe up for a heavy hit, left/right to dodge, hold down to block.';
  el.drawerBody.appendChild(help);

  const replay = document.createElement('div');
  replay.className = 'toggle-row replay-row';
  const intro = document.createElement('button');
  intro.type = 'button';
  intro.className = 'btn-ghost';
  intro.textContent = 'REPLAY INTRO';
  intro.addEventListener('click', () => {
    closeDrawer();
    showIntro(null);
  });
  const tut = document.createElement('button');
  tut.type = 'button';
  tut.className = 'btn-ghost';
  tut.textContent = 'REPLAY TUTORIAL';
  tut.addEventListener('click', () => {
    closeDrawer();
    startTutorialRun();
  });
  replay.append(intro, tut);
  el.drawerBody.appendChild(replay);
}

// ---------------------------------------------------------------- Hell 2.0 fight controls (M10)
// A joystick (or direction buttons) and ATTACK / JUMP / SLIDE / POWER, placed where the player
// wants them (Settings → ARRANGE FIGHT BUTTONS). PC: WASD/arrows move, left click or J attack
// (hold = heavy), Space or K jump, L / Shift slide, Q power, E next power. Everything goes through engine.fightStick / fightButton.
const IS_TOUCH = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
const FIGHT_LAYOUT_DEFAULT = {
  stick: { x: 15, y: 72, s: 1 },
  dpad: { x: 15, y: 72, s: 1 },
  attack: { x: 87, y: 74, s: 1 },
  jump: { x: 75, y: 85, s: 1 },
  slide: { x: 89, y: 50, s: 1 },
  power: { x: 75, y: 58, s: 1 },
};
const fightEdit = { open: false, selected: null };

function hasAndroidBridge() {
  return Boolean(window.AndroidBridge && window.AndroidBridge.setOrientation);
}

function setOrientation(kind) {
  if (hasAndroidBridge()) {
    try {
      window.AndroidBridge.setOrientation(kind);
    } catch {}
    return;
  }
  if (!IS_TOUCH || !screen.orientation) return;
  try {
    if (kind === 'landscape') {
      const go = () => screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {});
      if (document.fullscreenElement || !document.documentElement.requestFullscreen) go();
      else document.documentElement.requestFullscreen().then(go).catch(() => {});
    } else if (screen.orientation.unlock) screen.orientation.unlock();
  } catch {}
}

function fightLayout() {
  const saved = save.fightLayout || {};
  const out = {};
  for (const [k, d] of Object.entries(FIGHT_LAYOUT_DEFAULT)) {
    const v = saved[k] || {};
    out[k] = { x: Number.isFinite(v.x) ? v.x : d.x, y: Number.isFinite(v.y) ? v.y : d.y, s: Number.isFinite(v.s) ? v.s : d.s };
  }
  return out;
}

function applyFightLayout() {
  const lay = fightLayout();
  for (const node of el.fightPad.querySelectorAll('.fp-el')) {
    const p = lay[node.dataset.el];
    if (!p) continue;
    node.style.setProperty('--x', p.x);
    node.style.setProperty('--y', p.y);
    node.style.setProperty('--s', p.s);
  }
  const buttons = save.fightMove === 'buttons';
  document.getElementById('fp-stick').classList.toggle('hidden', buttons);
  document.getElementById('fp-dpad').classList.toggle('hidden', !buttons);
}

const stickState = { id: null, keys: new Set(), dpad: new Set() };

function sendStickVector(dx, dy, strong) {
  // dx right, dy up (screen); dir 0 = up, clockwise. Up means "where the camera looks".
  const len = Math.hypot(dx, dy);
  if (len < 0.2) {
    stickState.vec = null;
    engine.fightStick(-1);
    return;
  }
  stickState.vec = [dx, dy, strong];
  const yaw = renderer.fightCameraYaw ? renderer.fightCameraYaw() : 0;
  const ang = Math.atan2(dx, dy) + yaw;
  const dir = ((Math.round(ang / (Math.PI / 8)) % 16) + 16) % 16;
  engine.fightStick(dir, strong ? 2 : 1);
}

/** Every frame in a fight: keep the stick camera-relative while you turn, and aim in first person. */
function syncFightCamera() {
  if (!engine.hell || engine.state !== 'playing') return;
  if (stickState.vec) sendStickVector(...stickState.vec);
  const fighting = engine.hell.phase === 'fight' || engine.hell.phase === 'won';
  if (fighting && save.fightView === 'fpv') {
    const yaw = renderer.fightCameraYaw ? renderer.fightCameraYaw() : 0;
    engine.fightAim(Math.round(yaw / (Math.PI / 16)));
  } else engine.fightAim(-1);
}

function setFightView(v) {
  save = { ...save, fightView: v === 'fpv' ? 'fpv' : 'tpv' };
  persistSave(save);
  if (renderer.setFightView) renderer.setFightView(save.fightView);
  const btn = document.getElementById('fp-view');
  btn.textContent = save.fightView === 'fpv' ? '1ST' : '3RD';
  btn.classList.toggle('on', save.fightView === 'fpv');
  document.getElementById('fp-crosshair').classList.toggle('hidden', save.fightView !== 'fpv');
}

function releaseFightInputs() {
  stickState.vec = null;
  stickState.id = null;
  stickState.keys.clear();
  stickState.dpad.clear();
  const knob = document.getElementById('fp-knob');
  if (knob) knob.style.transform = '';
  if (engine.hell) {
    engine.fightStick(-1);
    engine.fightButton('attack', false);
  }
}

function bindFightPad() {
  const stick = document.getElementById('fp-stick');
  const knob = document.getElementById('fp-knob');
  const moveStick = (ev) => {
    const r = stick.getBoundingClientRect();
    const rad = r.width / 2;
    let dx = (ev.clientX - (r.left + rad)) / rad;
    let dy = (ev.clientY - (r.top + rad)) / rad;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    knob.style.transform = `translate(${dx * rad * 0.55}px, ${dy * rad * 0.55}px)`;
    sendStickVector(dx, -dy, Math.min(1, len) > 0.6);
  };
  stick.addEventListener('pointerdown', (ev) => {
    if (fightEdit.open) return;
    ev.preventDefault();
    stickState.id = ev.pointerId;
    stick.setPointerCapture(ev.pointerId);
    moveStick(ev);
  });
  stick.addEventListener('pointermove', (ev) => {
    if (ev.pointerId === stickState.id) moveStick(ev);
  });
  const endStick = (ev) => {
    if (ev.pointerId !== stickState.id) return;
    stickState.id = null;
    stickState.vec = null;
    knob.style.transform = '';
    engine.fightStick(-1);
  };
  stick.addEventListener('pointerup', endStick);
  stick.addEventListener('pointercancel', endStick);
  // direction buttons
  const dpadVec = () => {
    const d = stickState.dpad;
    sendStickVector((d.has('right') ? 1 : 0) - (d.has('left') ? 1 : 0), (d.has('up') ? 1 : 0) - (d.has('down') ? 1 : 0), true);
  };
  for (const b of document.querySelectorAll('#fp-dpad .fp-d')) {
    b.addEventListener('pointerdown', (ev) => {
      if (fightEdit.open) return;
      ev.preventDefault();
      stickState.dpad.add(b.dataset.d);
      dpadVec();
    });
    const up = () => {
      stickState.dpad.delete(b.dataset.d);
      dpadVec();
    };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('pointerleave', up);
  }
  // action buttons
  const bindBtn = (id, name, hold = false) => {
    const b = document.getElementById(id);
    b.addEventListener('pointerdown', (ev) => {
      if (fightEdit.open) return;
      ev.preventDefault();
      b.classList.add('down');
      engine.fightButton(name, true);
      haptics.trigger('uiTap');
    });
    const up = () => {
      if (!b.classList.contains('down')) return;
      b.classList.remove('down');
      if (hold) engine.fightButton(name, false);
    };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('pointerleave', up);
  };
  bindBtn('fp-attack', 'attack', true);
  bindBtn('fp-jump', 'jump');
  bindBtn('fp-slide', 'slide');
  bindBtn('fp-power', 'power');

  // keyboard (PC)
  const keyDir = () => {
    const k = stickState.keys;
    sendStickVector((k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0), (k.has('u') ? 1 : 0) - (k.has('d') ? 1 : 0), true);
  };
  const KEYS = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
  const inFightNow = () => engine.hell && ['intro', 'fight', 'won'].includes(engine.hell.phase) && engine.state === 'playing';
  window.addEventListener(
    'keydown',
    (ev) => {
      if (!inFightNow()) return;
      if (KEYS[ev.code]) {
        ev.preventDefault();
        if (!ev.repeat) {
          stickState.keys.add(KEYS[ev.code]);
          keyDir();
        }
        return;
      }
      if (ev.code === 'KeyZ' || ev.code === 'KeyC') {
        if (renderer.turnFightCamera) renderer.turnFightCamera(ev.code === 'KeyZ' ? -0.12 : 0.12, 0);
        ev.preventDefault();
        return;
      }
      if (ev.repeat) return;
      if (ev.code === 'KeyV') {
        setFightView(save.fightView === 'fpv' ? 'tpv' : 'fpv');
        ev.preventDefault();
        return;
      }
      if (ev.code === 'KeyJ') engine.fightButton('attack', true);
      else if (ev.code === 'KeyK' || ev.code === 'Space') engine.fightButton('jump');
      else if (ev.code === 'KeyL' || ev.code === 'ShiftLeft') engine.fightButton('slide');
      else if (ev.code === 'KeyQ') engine.fightButton('power');
      else if (ev.code === 'KeyE') engine.fightButton('cycle');
      else return;
      ev.preventDefault();
    },
    true,
  );
  window.addEventListener(
    'keyup',
    (ev) => {
      if (!inFightNow()) return;
      if (KEYS[ev.code]) {
        stickState.keys.delete(KEYS[ev.code]);
        keyDir();
      } else if (ev.code === 'KeyJ') engine.fightButton('attack', false);
    },
    true,
  );

  // the camera: drag anywhere that is not a button (touch), or hold the right mouse button (PC)
  const look = document.getElementById('fp-look');
  const lookDrag = { id: null, x: 0, y: 0 };
  look.addEventListener('contextmenu', (ev) => ev.preventDefault());
  look.addEventListener('pointerdown', (ev) => {
    if (fightEdit.open || !inFightNow()) return;
    if (ev.pointerType === 'mouse' && ev.button !== 2) return; // left click attacks (the stage handler)
    ev.preventDefault();
    lookDrag.id = ev.pointerId;
    lookDrag.x = ev.clientX;
    lookDrag.y = ev.clientY;
    look.setPointerCapture(ev.pointerId);
  });
  look.addEventListener('pointermove', (ev) => {
    if (ev.pointerId !== lookDrag.id) return;
    const k = 3.2 / Math.max(320, Math.min(window.innerWidth, window.innerHeight * 2));
    if (renderer.turnFightCamera) renderer.turnFightCamera((ev.clientX - lookDrag.x) * k, (ev.clientY - lookDrag.y) * k * 0.6);
    lookDrag.x = ev.clientX;
    lookDrag.y = ev.clientY;
  });
  const lookEnd = (ev) => {
    if (ev.pointerId === lookDrag.id) lookDrag.id = null;
  };
  look.addEventListener('pointerup', lookEnd);
  look.addEventListener('pointercancel', lookEnd);
  document.getElementById('fp-view').addEventListener('click', () => {
    setFightView(save.fightView === 'fpv' ? 'tpv' : 'fpv');
    audio.playUiTap();
  });

  // mouse (PC): left button attacks (hold for a heavy)
  const stage = el.canvas.parentElement || el.canvas;
  stage.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType !== 'mouse' || ev.button !== 0 || !inFightNow() || ev.target.closest('button, .fp-el')) return;
    engine.fightButton('attack', true);
  });
  window.addEventListener('pointerup', (ev) => {
    if (ev.pointerType === 'mouse' && ev.button === 0 && inFightNow()) engine.fightButton('attack', false);
  });

  // the layout editor
  let drag = null;
  for (const node of el.fightPad.querySelectorAll('.fp-el')) {
    node.addEventListener('pointerdown', (ev) => {
      if (!fightEdit.open) return;
      ev.preventDefault();
      ev.stopPropagation();
      fightEdit.selected = node.dataset.el;
      for (const n of el.fightPad.querySelectorAll('.fp-el')) n.classList.toggle('selected', n === node);
      const lay = fightLayout();
      document.getElementById('fp-size').textContent = `SIZE ${lay[fightEdit.selected].s < 0.9 ? 'S' : lay[fightEdit.selected].s > 1.1 ? 'L' : 'M'}`;
      drag = { id: ev.pointerId, key: node.dataset.el };
      node.setPointerCapture(ev.pointerId);
    });
    node.addEventListener('pointermove', (ev) => {
      if (!drag || ev.pointerId !== drag.id) return;
      const lay = fightLayout();
      lay[drag.key].x = Math.max(4, Math.min(96, (ev.clientX / window.innerWidth) * 100));
      lay[drag.key].y = Math.max(8, Math.min(94, (ev.clientY / window.innerHeight) * 100));
      save = { ...save, fightLayout: lay };
      applyFightLayout();
    });
    node.addEventListener('pointerup', () => {
      if (drag) persistSave(save);
      drag = null;
    });
  }
  document.getElementById('fp-size').addEventListener('click', () => {
    if (!fightEdit.selected) return;
    const lay = fightLayout();
    const p = lay[fightEdit.selected];
    p.s = p.s < 0.9 ? 1 : p.s < 1.1 ? 1.25 : 0.8;
    document.getElementById('fp-size').textContent = `SIZE ${p.s < 0.9 ? 'S' : p.s > 1.1 ? 'L' : 'M'}`;
    save = { ...save, fightLayout: lay };
    persistSave(save);
    applyFightLayout();
  });
  document.getElementById('fp-mirror').addEventListener('click', () => {
    const lay = fightLayout();
    for (const p of Object.values(lay)) p.x = 100 - p.x;
    save = { ...save, fightLayout: lay };
    persistSave(save);
    applyFightLayout();
  });
  document.getElementById('fp-reset').addEventListener('click', () => {
    save = { ...save, fightLayout: null };
    persistSave(save);
    applyFightLayout();
  });
  document.getElementById('fp-done').addEventListener('click', () => closeFightEditor());
}

function openFightEditor() {
  closeDrawer();
  fightEdit.open = true;
  fightEdit.selected = null;
  document.body.classList.add('fp-editing');
  el.hud.classList.remove('hidden');
  el.fightPad.classList.remove('hidden');
  document.getElementById('fp-editbar').classList.remove('hidden');
  applyFightLayout();
}

function closeFightEditor() {
  fightEdit.open = false;
  document.body.classList.remove('fp-editing');
  document.getElementById('fp-editbar').classList.add('hidden');
  el.fightPad.classList.add('hidden');
  for (const n of el.fightPad.querySelectorAll('.fp-el')) n.classList.remove('selected');
  syncScreens();
}

bindFightPad();
applyFightLayout();
setOrientation('portrait');
setFightView(save.fightView);

// ---------------------------------------------------------------- run clips (M8)
// Nothing is recorded during play (no heat): after a run, its exact replay re-plays the last
// 8 seconds into a canvas recorder, ending on a result card, then it is saved or shared.
let lastRunClip = null;
let clipState = { active: false };
const CLIP_SECONDS = 8;

function clipSupported() {
  return Boolean(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream && renderer.kind === '3d');
}

function startClip(share) {
  if (clipState.active || !lastRunClip || !clipSupported()) return;
  const mime = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
  if (!mime) {
    showToast('This device cannot record video.');
    return;
  }
  const player = createReplayPlayer(lastRunClip.replay);
  player.seek(Math.max(0, lastRunClip.endTick - 120 * CLIP_SECONDS));
  const glc = renderer.gl.domElement;
  const canvas = document.createElement('canvas');
  canvas.width = glc.width & ~1;
  canvas.height = glc.height & ~1;
  const g = canvas.getContext('2d');
  const rec = new MediaRecorder(canvas.captureStream(30), { mimeType: mime, videoBitsPerSecond: 4000000 });
  const chunks = [];
  rec.ondataavailable = (ev) => {
    if (ev.data && ev.data.size) chunks.push(ev.data);
  };
  rec.onstop = () => finishClip();
  clipState = { active: true, stopping: false, player, endTick: lastRunClip.endTick, hold: 0, rec, chunks, canvas, g, share, mime, info: lastRunClip };
  document.body.classList.add('clip-recording');
  rec.start(250);
  audio.playUiTap();
}

function clipFrame(dt) {
  const s = clipState;
  const e = s.player.engine;
  if (e.state === 'playing' && e.runTicks < s.endTick) s.player.advance(dt);
  else {
    s.hold += dt;
    if (e.state === 'gameover') s.player.advance(dt); // let the crash burst play out
  }
  renderer.render(e, dt);
  const { g, canvas } = s;
  const w = canvas.width;
  const h = canvas.height;
  g.drawImage(renderer.gl.domElement, 0, 0, w, h);
  g.save();
  g.textBaseline = 'top';
  g.font = `900 ${Math.round(w * 0.04)}px Orbitron, sans-serif`;
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.shadowColor = '#ff2bd6';
  g.shadowBlur = 10;
  g.fillText('PHOTON DRIFT', Math.round(w * 0.04), Math.round(h * 0.03));
  if (s.hold > 1.0) {
    // result card
    const k = Math.min(1, (s.hold - 1.0) / 0.4);
    g.shadowBlur = 0;
    g.fillStyle = `rgba(4,2,16,${0.72 * k})`;
    g.fillRect(0, 0, w, h);
    g.globalAlpha = k;
    g.textAlign = 'center';
    g.fillStyle = '#7ffcff';
    g.shadowColor = '#00f5ff';
    g.shadowBlur = 18;
    g.font = `900 ${Math.round(w * 0.11)}px Orbitron, sans-serif`;
    g.fillText(formatInt(s.info.score), w / 2, h * 0.38);
    g.font = `700 ${Math.round(w * 0.045)}px Orbitron, sans-serif`;
    g.fillStyle = '#ffffff';
    g.shadowBlur = 0;
    g.fillText(`${formatDistance(s.info.distance)} · ${(GAME_MODES[s.info.mode] || GAME_MODES.endless).name}`, w / 2, h * 0.38 + w * 0.15);
    g.fillStyle = '#ffd166';
    g.fillText(`${save.nickname || 'DRIFTER'} · CAN YOU GO DEEPER?`, w / 2, h * 0.38 + w * 0.23);
  }
  g.restore();
  if (s.hold > 3.0 && !s.stopping) {
    s.stopping = true;
    s.rec.stop();
  }
}

function finishClip() {
  const s = clipState;
  const type = s.mime.split(';')[0];
  const ext = type === 'video/mp4' ? 'mp4' : 'webm';
  const blob = new Blob(s.chunks, { type });
  endClip(true);
  const reader = new FileReader();
  reader.onload = () => deliverMedia(String(reader.result), type, mediaName(ext), s.share);
  reader.readAsDataURL(blob);
}

function endClip() {
  clipState = { active: false };
  document.body.classList.remove('clip-recording');
}

// ---------------------------------------------------------------- photo mode (M8)
const photoState = { open: false, pose: 0, sky: 0 };
const PHOTO_POSES = [
  ['idleArms', 'ARMS CROSSED'],
  ['idle', 'STAND'],
  ['yes', 'YES!'],
  ['dance', 'DANCE'],
  ['crouch', 'CROUCH'],
  ['sprint', 'SPRINT'],
  ['jumpLoop', 'MID-AIR'],
  ['weapon', 'WITH WEAPON'],
];
const PHOTO_SKIES = [
  [0, 'NIGHT'],
  [1.1, 'AURORA'],
  [2.2, 'TOXIC'],
  [3.4, 'DAWN'],
  [4.5, 'DEEP SEA'],
];

/** Photo poses: the fixed ones, then every emote you own. */
function photoPoses() {
  const have = new Set(PHOTO_POSES.map((p) => p[0]));
  return [...PHOTO_POSES, ...EMOTES.filter((e) => !have.has(e.id) && ownsEmote(save, e.id)).map((e) => [e.id, e.name])];
}

function syncPhotoLabels() {
  const poses = photoPoses();
  photoState.pose %= poses.length;
  document.getElementById('photo-pose').textContent = `POSE: ${poses[photoState.pose][1]}`;
  document.getElementById('photo-sky').textContent = `SKY: ${PHOTO_SKIES[photoState.sky][1]}`;
}

function openPhotoMode() {
  if (renderer.kind !== '3d') {
    showToast('Photo mode needs 3D graphics (Settings, Graphics: AUTO).');
    return;
  }
  if (engine.state !== 'title') return;
  closeDrawer();
  photoState.open = true;
  renderer.setPhotoMode(true);
  photoState.pose %= photoPoses().length;
  renderer.photoPose(photoPoses()[photoState.pose][0]);
  renderer.setSkyHue(PHOTO_SKIES[photoState.sky][0]);
  syncPhotoLabels();
  audio.playUiTap();
  syncScreens();
}

function closePhotoMode() {
  photoState.open = false;
  renderer.setPhotoMode(false);
  audio.playUiTap();
  syncScreens();
}

/** Grabs the next lobby frame, stamps it, and hands back a PNG data URL. */
function takePhoto(cb) {
  renderer.capture((gl) => {
    const c = document.createElement('canvas');
    c.width = gl.width;
    c.height = gl.height;
    const g = c.getContext('2d');
    g.drawImage(gl, 0, 0);
    const pad = Math.round(c.width * 0.03);
    g.font = `900 ${Math.round(c.width * 0.035)}px Orbitron, sans-serif`;
    g.textAlign = 'right';
    g.textBaseline = 'bottom';
    g.shadowColor = '#ff2bd6';
    g.shadowBlur = 12;
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.fillText('PHOTON DRIFT', c.width - pad, c.height - pad);
    cb(c.toDataURL('image/png'));
  });
}

/** Saves (or shares) a picture or clip: Android gallery, or a browser download. */
function deliverMedia(dataUrl, mime, name, share = false) {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const bridge = window.AndroidBridge;
  if (bridge && bridge.saveMedia) {
    const res = share && bridge.shareMedia ? bridge.shareMedia(base64, mime, name, 'Photon Drift') : bridge.saveMedia(base64, mime, name);
    if (res === 'error') showToast('Could not save it. Is your storage full?');
    else if (!share) showToast(mime.startsWith('video/') ? 'Saved to Movies/PhotonDrift' : 'Saved to Pictures/PhotonDrift');
    return;
  }
  if (share && navigator.canShare) {
    fetch(dataUrl)
      .then((r) => r.blob())
      .then((blob) => {
        const file = new File([blob], name, { type: mime });
        if (navigator.canShare({ files: [file] })) return navigator.share({ files: [file], title: 'Photon Drift' });
        throw new Error('no share');
      })
      .catch(() => downloadMedia(dataUrl, name));
    return;
  }
  downloadMedia(dataUrl, name);
}

function downloadMedia(dataUrl, name) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  showToast(`Saved ${name}`);
}

function mediaName(ext) {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `PhotonDrift_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${ext}`;
}

// ---------------------------------------------------------------- dressing room
// Clear studio light; outfit, colours, hair and skin per runner, saved in save.outfits.
const dressingState = { open: false, runner: 'kai', tab: 'outfit' };
const DRESS_TABS = [
  { id: 'outfit', label: 'OUTFIT' },
  { id: 'colours', label: 'COLOURS' },
  { id: 'hair', label: 'HAIR' },
  { id: 'skin', label: 'SKIN' },
  { id: 'face', label: 'FACE' },
  { id: 'gear', label: 'GEAR' },
];

function dressOutfit() {
  return (save.outfits && save.outfits[dressingState.runner]) || defaultOutfit(dressingState.runner);
}

function updateOutfit(patchObj) {
  const next = { ...dressOutfit(), ...patchObj };
  save = { ...save, outfits: { ...(save.outfits || {}), [dressingState.runner]: next } };
  persistSave(save);
  setOutfit(dressingState.runner, next);
  haptics.trigger('uiTap');
  renderDressingPanel();
}

function openDressingRoom(runnerId) {
  if (renderer.kind !== '3d') {
    showToast('The dressing room needs 3D graphics (Settings, Graphics: AUTO).');
    return;
  }
  if (engine.state !== 'title') return;
  closeDrawer();
  dressingState.open = true;
  dressingState.runner = RUNNERS[runnerId] ? runnerId : save.selectedRunner;
  dressingState.tab = 'outfit';
  renderer.setDressingRoom(true, dressingState.runner);
  renderer.focusDressing('body');
  audio.playUiTap();
  renderDressingPanel();
  syncScreens();
}

function closeDressingRoom() {
  stripUnboughtGear();
  dressingState.open = false;
  renderer.setDressingRoom(false);
  audio.playUiTap();
  syncScreens();
  syncHomeUI();
}

function cycleDressingRunner(dir) {
  const ids = Object.keys(RUNNERS).filter((id) => save.unlockedRunners.includes(id));
  const idx = Math.max(0, ids.indexOf(dressingState.runner));
  dressingState.runner = ids[(idx + dir + ids.length) % ids.length];
  renderer.setDressingRoom(true, dressingState.runner);
  audio.playUiTap();
  renderDressingPanel();
}

function dressRow(title, child) {
  const row = document.createElement('div');
  row.className = 'dress-row';
  const t = document.createElement('div');
  t.className = 'dress-row-title';
  t.textContent = title;
  row.append(t, child);
  return row;
}

function dressSeg(options, value, onPick, key) {
  const wrap = document.createElement('div');
  wrap.className = 'dress-seg';
  for (const opt of options) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = opt.id === value ? 'on' : '';
    b.textContent = opt.name;
    b.dataset.dress = `${key}:${opt.id}`;
    b.addEventListener('click', () => onPick(opt.id));
    wrap.appendChild(b);
  }
  return wrap;
}

function dressSwatches(colors, value, onPick, key) {
  const wrap = document.createElement('div');
  wrap.className = 'swatches';
  for (const c of colors) {
    const hex = typeof c === 'string' ? c : c.swatch;
    const id = typeof c === 'string' ? c : c.id;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `swatch ${id === value ? 'on' : ''}`;
    b.style.background = hex;
    b.setAttribute('aria-label', `${key} ${hex}`);
    b.dataset.dress = `${key}:${id}`;
    b.addEventListener('click', () => onPick(id));
    wrap.appendChild(b);
  }
  return wrap;
}

function renderDressingPanel() {
  const o = dressOutfit();
  document.getElementById('dress-runner-name').textContent = (RUNNERS[dressingState.runner] || RUNNERS.kai).name;
  const tabs = document.getElementById('dressing-tabs');
  const body = document.getElementById('dressing-body');
  tabs.innerHTML = '';
  body.innerHTML = '';
  for (const t of DRESS_TABS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `dressing-tab ${dressingState.tab === t.id ? 'active' : ''}`;
    b.textContent = t.label;
    b.dataset.dressTab = t.id;
    b.addEventListener('click', () => {
      dressingState.tab = t.id;
      renderer.focusDressing(t.id === 'hair' || t.id === 'skin' || t.id === 'gear' || t.id === 'face' ? 'head' : 'body');
      audio.playUiTap();
      renderDressingPanel();
    });
    tabs.appendChild(b);
  }
  const onOff = [{ id: true, name: 'ON' }, { id: false, name: 'OFF' }];
  if (dressingState.tab === 'outfit') {
    body.append(
      dressRow('SLEEVES', dressSeg(OUTFIT_STYLE_OPTIONS.sleeve, o.sleeve, (v) => updateOutfit({ sleeve: v }), 'sleeve')),
      dressRow('BOTTOMS', dressSeg(OUTFIT_STYLE_OPTIONS.pants, o.pants, (v) => updateOutfit({ pants: v }), 'pants')),
      dressRow('PATTERN', dressSeg(OUTFIT_STYLE_OPTIONS.pattern, o.pattern, (v) => updateOutfit({ pattern: v }), 'pattern')),
      dressRow('BOOTS', dressSeg(onOff, o.boots, (v) => updateOutfit({ boots: v }), 'boots')),
      dressRow('GLOVES', dressSeg(onOff, o.gloves, (v) => updateOutfit({ gloves: v }), 'gloves')),
      dressRow('HIGH COLLAR', dressSeg(onOff, o.collar, (v) => updateOutfit({ collar: v }), 'collar'))
    );
  } else if (dressingState.tab === 'colours') {
    body.append(
      dressRow('TOP', dressSwatches(OUTFIT_COLORS, o.top, (v) => updateOutfit({ top: v }), 'top')),
      dressRow('BOTTOMS', dressSwatches(OUTFIT_COLORS, o.bottom, (v) => updateOutfit({ bottom: v }), 'bottom')),
      dressRow('SHOES', dressSwatches(OUTFIT_COLORS, o.shoes, (v) => updateOutfit({ shoes: v }), 'shoes')),
      dressRow('GLOVES', dressSwatches(OUTFIT_COLORS, o.gloveColor, (v) => updateOutfit({ gloveColor: v }), 'gloveColor')),
      dressRow('GLOW PIPING', dressSwatches(ACCENT_COLORS, o.accent, (v) => updateOutfit({ accent: v }), 'accent'))
    );
  } else if (dressingState.tab === 'hair') {
    body.append(
      dressRow('STYLE', dressSeg(HAIR_STYLES.map((h) => ({ id: h.id, name: h.name })), o.hair, (v) => updateOutfit({ hair: v }), 'hair')),
      dressRow('COLOUR', dressSwatches(HAIR_COLORS, o.hairColor, (v) => updateOutfit({ hairColor: v }), 'hairColor'))
    );
  } else if (dressingState.tab === 'face') {
    // face paint: tap to try it on; one you have not bought shows a BUY bar and comes off when you leave
    const opts = Object.values(FACE_PAINTS).map((p) => ({ id: p.id, name: ownsPaint(save, p.id) ? p.name : `${p.name} · ${p.cost}` }));
    body.append(dressRow('FACE PAINT', dressSeg(opts, o.paint || 'none', (v) => updateOutfit({ paint: v, paintColor: (FACE_PAINTS[v] && FACE_PAINTS[v].color) || o.paintColor }), 'paint')));
    const design = FACE_PAINTS[o.paint] || FACE_PAINTS.none;
    if (design.code && !design.fixedColor) body.append(dressRow('PAINT COLOUR', dressSwatches(PAINT_COLORS, o.paintColor, (v) => updateOutfit({ paintColor: v }), 'paintColor')));
    if (design.code && !ownsPaint(save, design.id)) {
      const bar = document.createElement('div');
      bar.className = 'store-bar';
      bar.innerHTML = `<div class="store-bar-info"><strong>${design.name}</strong><small>Trying it on · costs ${design.cost} Lumens</small></div><button class="btn-primary store-action" type="button" data-buy-paint="${design.id}">BUY · <i class="lm" aria-hidden="true"></i> ${design.cost}</button>`;
      bar.querySelector('button').addEventListener('click', () => {
        const res = buyPaint(save, design.id);
        if (res.ok) {
          save = res.save;
          audio.playUnlockChime();
          haptics.trigger('powerup');
          syncHomeUI();
          renderDressingPanel();
        } else showToast(`Not enough Lumens (needs ${res.cost}).`);
      });
      body.append(bar);
    }
  } else if (dressingState.tab === 'gear') {
    // tap to try it on; anything you have not bought shows a BUY bar and comes off when you leave
    const owned = save.unlockedGear || [];
    for (const slot of GEAR_SLOTS) {
      const opts = [{ id: 'none', name: 'NONE' }, ...Object.values(GEAR_ITEMS).filter((g) => g.slot === slot.id && (!g.reward || owned.includes(g.id))).map((g) => ({ id: g.id, name: owned.includes(g.id) ? g.name : `${g.name} · ${g.cost}` }))];
      body.append(dressRow(slot.name, dressSeg(opts, o[slot.id], (v) => updateOutfit({ [slot.id]: v }), slot.id)));
    }
    body.append(dressRow('GEAR COLOUR', dressSwatches(OUTFIT_COLORS, o.gearColor, (v) => updateOutfit({ gearColor: v }), 'gearColor')));
    const trying = GEAR_SLOTS.map((s) => o[s.id]).filter((id) => GEAR_ITEMS[id] && !owned.includes(id));
    for (const id of trying) {
      const item = GEAR_ITEMS[id];
      const bar = document.createElement('div');
      bar.className = 'store-bar';
      bar.innerHTML = `<div class="store-bar-info"><strong>${item.name}</strong><small>Trying it on · costs ${item.cost} Lumens</small></div><button class="btn-primary store-action" type="button" data-buy-gear="${id}">BUY · <i class="lm" aria-hidden="true"></i> ${item.cost}</button>`;
      bar.querySelector('button').addEventListener('click', () => {
        const res = buyGear(save, id);
        if (res.ok) {
          save = res.save;
          audio.playUnlockChime();
          haptics.trigger('powerup');
          syncHomeUI();
          renderDressingPanel();
        } else showToast(`Not enough Lumens (needs ${res.cost}).`);
      });
      body.append(bar);
    }
  } else {
    body.append(dressRow('SKIN TONE', dressSwatches(SKIN_TONES, o.skin, (v) => updateOutfit({ skin: v }), 'skin')));
  }
}

/** Gear you only tried on comes off when you leave the dressing room. */
function stripUnboughtGear() {
  const owned = save.unlockedGear || [];
  const outfits = { ...(save.outfits || {}) };
  let changed = false;
  for (const [rid, o] of Object.entries(outfits)) {
    const next = { ...o };
    for (const s of GEAR_SLOTS) {
      if (next[s.id] && next[s.id] !== 'none' && !owned.includes(next[s.id])) {
        next[s.id] = 'none';
        changed = true;
      }
    }
    if (next.paint && next.paint !== 'none' && !ownsPaint(save, next.paint)) {
      next.paint = 'none';
      changed = true;
    }
    outfits[rid] = next;
    if (changed) setOutfit(rid, next);
  }
  if (changed) {
    save = { ...save, outfits };
    persistSave(save);
  }
}
// Warning -> intro story -> tutorial run -> lobby. Each step is remembered in save.flags.
let firstLaunchStage = null; // 'warning' | 'intro' | null
let readyCardVisible = false;
const INTRO_PANELS = [
  { speaker: '', text: 'LUMEN. The city that ran on light.', color: '#00f5ff' },
  { speaker: '', text: 'At midnight, the Architect folded every road into one. No exits. No mornings. The Drift.', color: '#ff2bd6' },
  { speaker: '', text: 'Thousands of drifters were on the road. The ones who stopped… faded.', color: '#c77dff' },
  { speaker: 'ARCHIVE-09', text: "You're still moving. Good. Listen: the Drift has an edge, and every kilometre you run brings back something it stole.", color: '#00f5ff' },
  { speaker: '', text: "Don't stop.", color: '#ffffff' },
];
let introIndex = 0;
let introTimer = null;
let introOnDone = null;
let introLastAdvance = 0;

function showIntro(onDone) {
  firstLaunchStage = 'intro';
  introIndex = 0;
  introOnDone = onDone;
  el.introProgress.innerHTML = INTRO_PANELS.map(() => '<i></i>').join('');
  renderIntroPanel();
  syncScreens();
}

function renderIntroPanel() {
  const panel = INTRO_PANELS[introIndex];
  el.introSpeaker.textContent = panel.speaker;
  el.introText.textContent = panel.text;
  el.introPanel.style.setProperty('--accent', panel.color);
  el.introPanel.classList.remove('show');
  void el.introPanel.offsetWidth;
  el.introPanel.classList.add('show');
  Array.from(el.introProgress.children).forEach((dot, i) => dot.classList.toggle('on', i <= introIndex));
  clearTimeout(introTimer);
  introTimer = setTimeout(nextIntroPanel, Math.max(4200, panel.text.length * 80));
}

function nextIntroPanel() {
  if (firstLaunchStage !== 'intro') return;
  const now = performance.now();
  if (now - introLastAdvance < 350) return; // a tap fires both touch and click
  introLastAdvance = now;
  introIndex++;
  if (introIndex >= INTRO_PANELS.length) {
    endIntro();
    return;
  }
  renderIntroPanel();
}

function endIntro() {
  clearTimeout(introTimer);
  firstLaunchStage = null;
  save = { ...save, flags: { ...(save.flags || {}), introSeen: true } };
  persistSave(save);
  syncScreens();
  const done = introOnDone;
  introOnDone = null;
  if (done) done();
}

function runFirstLaunchFlow() {
  const flags = save.flags || {};
  if (!flags.warningSeen) {
    firstLaunchStage = 'warning';
    syncScreens();
    return;
  }
  if (!flags.introSeen) {
    showIntro(runFirstLaunchFlow);
    return;
  }
  if (!flags.tutorialDone) {
    startTutorialRun();
    return;
  }
  firstLaunchStage = null;
  syncScreens();
}

function startTutorialRun() {
  audio.unlock();
  engine.startRun({
    mode: 'tutorial',
    craft: save.selectedCraft,
    runner: save.selectedRunner,
    boardCharges: 0,
    trail: save.selectedTrail,
    palette: save.selectedPalette,
    theme: save.selectedTheme,
    upgrades: save.upgrades,
  });
  clearPendingRun();
  resetHudCache();
  syncScreens();
  syncHUD(engine.getSnapshot(), performance.now(), true);
}

function finishTutorial(skipped = false) {
  if (engine.mode !== 'tutorial' || engine.state === 'title') return;
  save = recordRunResult(save, runSummary(engine.getSnapshot())).save;
  engine.returnToTitle();
  audio.setMusicState({ active: false });
  applyAllPreferences();
  syncHomeUI();
  readyCardVisible = !skipped;
  syncScreens();
}

function inputHintKind() {
  if (save.controlScheme === 'buttons') return 'buttons';
  const finePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
  return finePointer && !('ontouchstart' in window) ? 'keys' : 'touch';
}

function portraitFor(speaker = '') {
  const s = speaker.toUpperCase();
  if (s.includes('ARCHITECT') && s.includes('ARCHIVE')) return '∞';
  if (s.includes('ARCHITECT')) return 'Λ';
  if (s.includes('ECHO')) return 'E';
  if (s.includes('ARCHIVE')) return 'A9';
  return '◆';
}

// --- Run Lifecycle ---

/** Memory Runs (M8): a short handcrafted course from the Story archive. */
let lastCourseId = null;
function launchMemoryRun(courseId) {
  lastCourseId = courseId;
  launchNewRun(courseId);
}

function launchNewRun(courseId = null) {
  if (typeof courseId !== 'string') courseId = null;
  if (!courseId && engine.state === 'gameover' && engine.mode === 'memory' && lastCourseId) courseId = lastCourseId;
  if (!courseId) lastCourseId = null;
  closeDrawer();
  audio.unlock();
  haptics.trigger('uiTap');
  bankRunIfActive();
  engine.startRun({
    ...(DEBUG && Number(URL_PARAMS.get('seed')) ? { seed: Number(URL_PARAMS.get('seed')) >>> 0 } : {}), // debug: a fixed run
    mode: save.selectedMode,
    course: courseId,
    weapon: save.selectedWeapon || 'fists',
    weaponUps: (save.weaponUps || {})[save.selectedWeapon || 'fists'],
    eventWeek: getWeekKey(),
    craft: save.selectedCraft,
    runner: save.selectedRunner,
    boardCharges: save.boardCharges,
    knownTraps: save.trapsSeen || [],
    trail: save.selectedTrail,
    palette: save.selectedPalette,
    theme: save.selectedTheme,
    upgrades: save.upgrades,
  });
  if (DEBUG_START_MIN > 0) engine.debugJumpTo(minutesToMeters(DEBUG_START_MIN));
  attachRaceGhost();
  if (renderer.resetThermal) renderer.resetThermal();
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
    runDistance: snap.runDistance,
    maxCombo: snap.maxCombo,
    multiplier: snap.multiplier,
    unlockedStoryIds: [...(snap.unlockedStoryIds || [])],
    stats: { ...snap.stats },
    boardChargesLeft: engine.mode === snap.mode ? engine.boardCharges : undefined,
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
  afterRunOnline();
  const result = recordRunResult(save, runSummary(engine.getSnapshot()));
  save = result.save;
  return result;
}

function persistStoryUnlock(chapterId) {
  if (engine.debugRun || (save.unlockedStoryIds || []).includes(chapterId)) return;
  save = { ...save, unlockedStoryIds: [...(save.unlockedStoryIds || []), chapterId] };
  // Chapter 11 frees ECHO, the version of you that stopped running.
  for (const r of Object.values(RUNNERS)) {
    if (r.storyUnlock === chapterId && !save.unlockedRunners.includes(r.id)) {
      save = { ...save, unlockedRunners: [...save.unlockedRunners, r.id] };
      showToast(`${r.name} unlocked`);
    }
  }
  persistSave(save);
}

/** First time you meet an Architect trick: log it in the Story archive (GAME-DESIGN §8). */
function persistTrapDiscovery(trapId) {
  const trap = TRAP_TYPES.find((t) => t.id === trapId);
  if (!trap) return;
  showToast(`ARCHITECT TRICK DISCOVERED: ${trap.name} — ${trap.answer}`);
  if (engine.debugRun || (save.trapsSeen || []).includes(trapId)) return;
  save = { ...save, trapsSeen: [...(save.trapsSeen || []), trapId] };
  persistSave(save);
}

// ---------------------------------------------------------------- ranks, ghosts, cloud (M6)

/** Cloud save: back up to your anonymous account; restore on a new phone with the code. */
function renderCloudCard() {
  if (!onlineEnabled) {
    card('<div class="mission-title">CLOUD SAVE</div><div class="mission-desc">Back up your progress and move it to a new phone. Switches on with the online ranks.</div>');
    return;
  }
  const c = card(`<div class="mission-title">CLOUD SAVE</div>
    <div class="mission-desc">${save.online && save.online.recovery ? `Your recovery code: <strong class="recovery-code">${save.online.recovery}</strong> — write it down to restore on a new phone.` : 'Back up your progress and move it to a new phone.'}</div>
    <div class="name-row" style="margin-top:8px"><button class="seg-btn active" id="cloud-backup" type="button">BACK UP NOW</button></div>
    <div class="name-row" style="margin-top:8px"><input class="name-input" id="cloud-code" maxlength="14" placeholder="XXXX-XXXX-XXXX" autocomplete="off" spellcheck="false" aria-label="Recovery code" /><button class="seg-btn" id="cloud-restore" type="button">RESTORE</button></div>`);
  c.querySelector('#cloud-backup').addEventListener('click', async () => {
    const account = await ensureAccount(save, save.nickname || 'DRIFTER').catch(() => null);
    if (!account) return showToast('Offline. Try again when you are connected.');
    if (!save.online) save = { ...save, online: account };
    persistSave(save);
    const ok = await backupSave(account, JSON.stringify({ ...save, online: null })).catch(() => false);
    showToast(ok ? 'Progress backed up.' : 'Backup failed. Try again later.');
    if (ok && activeDrawer === 'profile') openDrawer('profile');
  });
  c.querySelector('#cloud-restore').addEventListener('click', async () => {
    const code = c.querySelector('#cloud-code').value;
    const res = await restoreWithCode(code).catch(() => null);
    if (!res) return showToast('That code did not work.');
    if (res.data) {
      try {
        const restored = loadSaveFromString(res.data);
        save = { ...restored, online: res.account };
      } catch {
        return showToast('The backup could not be read.');
      }
    } else {
      save = { ...save, online: res.account };
    }
    persistSave(save);
    applyAllPreferences();
    syncHomeUI();
    showToast('Progress restored.');
    closeDrawer();
  });
}

/** After every run: queue it for the online ranks (offline-first) and keep your best ghost. */
function afterRunOnline() {
  if (engine.debugRun || engine.mode === 'tutorial') return;
  storeLocalGhost(engine.mode, engine, save.nickname || 'YOU');
  const entry = packRun(engine, getTodayKey());
  if (!entry) return;
  queueRun(entry);
  syncOnlineSoon();
}

let onlineBusy = false;
async function syncOnlineSoon() {
  if (!onlineEnabled || onlineBusy) return;
  onlineBusy = true;
  try {
    const account = await ensureAccount(save, save.nickname || 'DRIFTER');
    if (!account) return;
    if (!save.online) {
      save = { ...save, online: account };
      persistSave(save);
    }
    const results = await flushQueue(account);
    const daily = results.find((r) => r.board && r.board.startsWith('daily:') && r.improved);
    if (daily) showToast(`DAILY DRIFT RANK #${daily.rank}`);
  } catch {
    // offline: the queue keeps the runs for next time
  } finally {
    onlineBusy = false;
  }
}

/** Ghost racing: your best run on this phone, or today's #1 (downloaded and re-simulated first). */
function attachRaceGhost() {
  engine.raceGhost = null;
  if (save.ghostChoice === 'off' || engine.mode === 'zen' || engine.mode === 'tutorial') return;
  if (save.ghostChoice === 'top' && onlineEnabled) {
    const runAt = engine.seed;
    fetchVerifiedGhost(engine.mode, 1, save.online)
      .then((g) => {
        if (g && engine.seed === runAt && engine.state === 'playing') engine.raceGhost = { name: g.name, ...g.ghost, best: g.distance };
      })
      .catch(() => {});
    return;
  }
  const local = loadLocalGhost(engine.mode);
  if (local && local.ghost) engine.raceGhost = { name: 'YOUR BEST', ...local.ghost, best: local.distance };
}


function handleEngineEvents(events) {
  for (const ev of events) {
    if (ev.type === 'storyTransmission' && ev.chapter) {
      persistStoryUnlock(ev.chapter.id);
      if (ev.chapter.id === 'ch13_last_light' && !engine.debugRun) pendingEnding = true;
    }
    if (ev.type === 'tutorialComplete') finishTutorial(false);
    if ((ev.type === 'sectorChange' || ev.type === 'runStart') && ev.sector && audio.setSector) audio.setSector(ev.sector.id);
    if (ev.type === 'trapDiscovered') persistTrapDiscovery(ev.trap);
  }
}

let lastGameOverAt = 0;

function handleCrashOverlay(snap) {
  lastGameOverAt = performance.now();
  audio.setMusicState({ active: false });
  clearPendingRun();
  afterRunOnline();
  if (pendingEnding) setTimeout(showEndingCard, 900);
  const result = engine.debugRun
    ? { save, isNewBest: false, totalShardsEarned: 0, missionBonusShards: 0, completedMissions: [] }
    : recordRunResult(save, runSummary(snap));
  save = result.save;
  syncHomeUI();

  const eventNote = bankEventTokens(snap);
  let memoryNote = '';
  let memoryTitle = '';
  if (snap.mode === 'memory' && snap.courseId && !engine.debugRun) {
    const course = MEMORY_RUNS.find((c) => c.id === snap.courseId);
    const shardShare = snap.courseShardsTotal ? snap.stats.shards / snap.courseShardsTotal : 0;
    const marks = [snap.courseCleared, snap.courseCleared && shardShare >= 0.75, snap.courseCleared && snap.stats.hullHits === 0];
    const stars = marks.filter(Boolean).length;
    const before = (save.memoryStars || {})[snap.courseId] || 0;
    const reward = Math.max(0, stars - before) * MEMORY_STAR_REWARD;
    save = { ...save, memoryStars: { ...(save.memoryStars || {}), [snap.courseId]: Math.max(before, stars) }, shardsWallet: save.shardsWallet + reward };
    persistSave(save);
    memoryNote = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}  ·  finish ${marks[0] ? '✓' : '✗'}  ·  Lumens ${Math.round(shardShare * 100)}% ${marks[1] ? '✓' : '✗'}  ·  no hits ${marks[2] ? '✓' : '✗'}${reward ? `  ·  +${reward} ◆ for new stars` : ''}`;
    if (course) memoryTitle = course.name;
  }
  const goTitle = document.getElementById('gameover-title');
  const towerTitle = snap.mode === 'tower' ? (snap.towerComplete ? 'TOP OF THE TOWER' : `HELL GROUND · FLOOR ${snap.towerFloor}`) : null;
  const hellTitle = towerTitle || (engine.lastCrashKind === 'demon' ? 'LOST IN THE UNDERDRIFT' : engine.lastCrashKind === 'fuel' ? 'YOUR LIGHT RAN OUT' : null);
  if (goTitle) goTitle.textContent = memoryTitle || hellTitle || 'RUN COMPLETE';
  if ((engine.hellTrips || 0) > 0) {
    save = { ...save, hellFights: (save.hellFights || 0) + engine.hellTrips };
    persistSave(save);
  }
  el.gameoverEyebrow.textContent =
    snap.mode === 'memory' ? (snap.courseCleared ? 'MEMORY RECOVERED' : 'MEMORY LOST') : snap.mode === 'zen' ? 'ZEN SESSION BANKED' : 'SIGNAL LOST';
  el.gameoverRecord.classList.toggle('hidden', !result.isNewBest);
  el.gameoverPayout.textContent =
    result.missionBonusShards > 0
      ? `+${formatInt(result.totalShardsEarned)} LUMENS (+${result.missionBonusShards} MISSION BONUS!)`
      : `+${formatInt(result.totalShardsEarned)} LUMENS BANKED`;

  const toasts = [
    ...result.completedMissions.map((m) => `<div class="mission-toast">MISSION COMPLETE: ${m.title} (+${m.reward} <i class="lm" aria-hidden="true"></i>)</div>`),
    ...(result.newAchievements || []).map((a) => `<div class="mission-toast achievement">ACHIEVEMENT: ${a.title} (+${a.reward} <i class="lm" aria-hidden="true"></i>)</div>`),
  ];
  if (toasts.length > 0) {
    el.gameoverMissions.classList.remove('hidden');
    el.gameoverMissions.innerHTML = toasts.join('');
    audio.playUnlockChime();
  } else {
    el.gameoverMissions.classList.add('hidden');
    el.gameoverMissions.innerHTML = '';
  }

  el.goScore.textContent = formatInt(snap.score);
  el.goBest.textContent = formatInt(save.bestScore);
  el.goDistance.textContent = snap.mode === 'tower' ? `FLOOR ${snap.towerCleared}` : formatDistance(snap.runDistance ?? snap.distance);
  el.goDistance.parentElement.querySelector('span').textContent = snap.mode === 'tower' ? 'CLEARED' : 'DISTANCE';
  // the first fall opens Hell Ground (once)
  if ((engine.hellTrips || 0) > 0 && snap.mode !== 'tower' && !(save.flags && save.flags.hellGround)) {
    save = { ...save, flags: { ...(save.flags || {}), hellGround: true } };
    persistSave(save);
    setTimeout(() => showToast('HELL GROUND UNLOCKED: tap MODE in the lobby and climb the 100-floor tower.'), 900);
  }
  if (snap.mode === 'tower') {
    for (const [floor, rw] of Object.entries(TOWER_REWARDS)) {
      if ((snap.towerCleared || 0) >= Number(floor)) setTimeout(() => showToast(`FLOOR ${floor} REWARD: ${rw.weapons.map((w) => WEAPON_BY_ID[w].name).join(', ')} + ${rw.gear.map((g) => GEAR_ITEMS[g].name).join(', ')}`), 1400);
    }
  }
  el.goCombo.textContent = `${snap.maxCombo} (x${snap.multiplier})`;
  el.goShards.textContent = formatInt(snap.stats.shards);
  el.goBreaks.textContent = formatInt(snap.stats.phaseBreaks);
  el.goClose.textContent = formatInt(snap.stats.closeCalls);
  el.goBoosts.textContent = formatInt(snap.stats.boostPads || 0);
  const lvAfter = result.levelAfter || levelFromXp(save.xp || 0);
  el.goXpGain.textContent = `+${formatInt(result.xpGained || 0)} XP`;
  el.goLevel.textContent = `LEVEL ${lvAfter.level}`;
  el.goXpFill.style.transform = `scaleX(${(lvAfter.into / lvAfter.needed).toFixed(3)})`;
  const notes = [];
  for (const up of result.levelUps || []) notes.push(`LEVEL ${up.level}! +${up.reward} <i class="lm" aria-hidden="true"></i>`);
  if (result.streakBonus) notes.push(`DAY ${save.streak?.count || 1} STREAK +${result.streakBonus} <i class="lm" aria-hidden="true"></i>`);
  if (memoryNote) notes.unshift(memoryNote);
  if (eventNote) notes.unshift(eventNote);
  el.goXpNotes.innerHTML = notes.map((n) => `<span>${n}</span>`).join('');
  el.goXpBlock.classList.toggle('hidden', Boolean(engine.debugRun));
  // run clip: keep this run's replay so its last seconds can be re-played into a video
  lastRunClip =
    engine.replay && !engine.debugRun && engine.mode !== 'tutorial'
      ? { replay: JSON.parse(JSON.stringify(engine.replay)), endTick: engine.runTicks, score: snap.score, distance: snap.runDistance ?? snap.distance, mode: snap.mode }
      : null;
  document.getElementById('clip-row').classList.toggle('hidden', !clipSupported() || !lastRunClip);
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
  coach: -2,
  board: '',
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
  hudCache.coach = -2;
  hudCache.board = '';
  hudCache.hell = null;
  hudCache.fighting = null;
  hudCache.crystals = -1;
  hudCache.armor = null;
  hudCache.boss = null;
  hudCache.hellEmbers = -1;
  hudCache.hellBuffs = null;
  hudCache.fatal = -1;
  hudCache.rotate = null;
  hudCache.gravity = null;
  hudCache.lightWorld = null;
  hudCache.hellHint = null;
  hudCache.fuel = -1;
  hudCache.escapeSecs = -1;
}

/** The Underdrift (M9): fight and escape HUD (the run HUD steps back while you fight). */
/** Hell Ground opens once you have found the Underdrift (owner: discover it first). */
function hellGroundOpen() {
  return Boolean((save.flags && save.flags.hellGround) || (save.hellStats && save.hellStats.fights > 0));
}

function syncHellHud(snap) {
  syncFightCamera();
  const phase = snap.state === 'playing' ? snap.hellPhase : null;
  const scene = Boolean(phase) && phase !== 'escape';
  const key = `${phase}|${snap.hellLeft}|${snap.hellTotal}|${snap.weaponId}`;
  if (key !== hudCache.hell) {
    hudCache.hell = key;
    document.body.classList.toggle('in-hell', scene);
    document.body.classList.toggle('in-escape', phase === 'escape');
    el.hellHud.classList.toggle('hidden', !scene || phase === 'fall' || phase === 'cut');
    const fighting = phase === 'intro' || phase === 'fight' || phase === 'won';
    el.fightPad.classList.toggle('hidden', !fighting || fightEdit.open);
    el.hellSide.classList.toggle('hidden', !fighting);
    if (fighting !== hudCache.fighting) {
      hudCache.fighting = fighting;
      if (!fighting) releaseFightInputs();
    }
    if (scene !== hudCache.landscape) {
      hudCache.landscape = scene;
      setOrientation(scene ? 'landscape' : 'portrait');
    }
    el.escapeHud.classList.toggle('hidden', phase !== 'escape');
    el.hellCount.textContent = snap.towerFloor
      ? phase === 'won'
        ? 'THE LIFT IS OPEN · WALK IN'
        : phase === 'lift'
          ? `RISING TO FLOOR ${snap.towerFloor + 1}`
          : `FLOOR ${snap.towerFloor} · WAVE ${snap.towerWave} · ${snap.hellLeft} LEFT`
      : phase === 'won'
        ? 'THE WAY OUT IS OPEN'
        : `DEMONS LEFT ${snap.hellLeft} / ${snap.hellTotal}`;
    document.querySelector('#hell-hud .hell-title').textContent = snap.towerFloor ? 'HELL GROUND' : 'THE UNDERDRIFT';
    const w = WEAPON_BY_ID[snap.weaponId] || WEAPON_BY_ID.fists;
    if (scene) {
      el.phaseLabel.textContent = w.name;
      el.btnPhase.querySelector('small').textContent = 'ATTACK';
      el.btnPhase.style.borderColor = w.color;
      el.btnPhase.style.boxShadow = `0 0 16px ${w.color}66`;
      el.phaseDot.style.background = w.color;
      el.phaseDot.style.boxShadow = `0 0 10px ${w.color}`;
    } else {
      el.btnPhase.querySelector('small').textContent = 'PHASE';
      hudCache.phaseKey = ''; // repaint the phase colours
    }
  }
  if (phase && phase !== 'escape') {
    const em = snap.hellEmbers || 0;
    if (em !== hudCache.hellEmbers) {
      hudCache.hellEmbers = em;
      el.hellEmbers.textContent = formatInt(em);
    }
    const items = snap.hellItems || [];
    const pw = snap.hellPowers || {};
    const buffKey = `${items.join(',')}|${pw.freeze > 0}|${pw.rage > 0}|${pw.phantom > 0}`;
    if (buffKey !== hudCache.hellBuffs) {
      hudCache.hellBuffs = buffKey;
      el.hellBuffs.innerHTML = ['freeze', 'rage', 'phantom'].filter((k) => pw[k] > 0).map((k) => `<span style="color:${HELL_POWERS[k].color}">${HELL_POWERS[k].name}</span>`).join('');
      document.getElementById('fp-power-count').textContent = String(items.length);
      document.getElementById('fp-power-name').textContent = items.length ? HELL_POWERS[items[0]].name : 'POWER';
      document.getElementById('fp-power').classList.toggle('empty', !items.length);
      document.getElementById('fp-power').style.setProperty('--pc', items.length ? HELL_POWERS[items[0]].color : '#666');
    }
  }
  // Hell Ground: armour pips and the boss bar
  const armorKey = snap.towerFloor ? `${snap.towerArmor}/${snap.towerArmorMax}` : '';
  if (armorKey !== hudCache.armor) {
    hudCache.armor = armorKey;
    const box = document.getElementById('tower-armor');
    box.classList.toggle('hidden', !snap.towerArmorMax);
    box.innerHTML = snap.towerArmorMax ? `ARMOUR ${Array.from({ length: snap.towerArmorMax }, (_, i) => `<i class="${i < snap.towerArmor ? 'on' : ''}"></i>`).join('')}` : '';
  }
  const boss = snap.state === 'playing' ? snap.hellBoss : null;
  const bossKey = boss ? `${boss.name}|${Math.ceil(boss.hp)}` : '';
  if (bossKey !== hudCache.boss) {
    hudCache.boss = bossKey;
    document.getElementById('boss-bar').classList.toggle('hidden', !boss);
    if (boss) {
      document.getElementById('boss-name').textContent = boss.name;
      document.getElementById('boss-fill').style.transform = `scaleX(${Math.max(0, boss.hp / boss.max).toFixed(3)})`;
    }
  }
  const fatal = snap.state === 'playing' && snap.fatalFallsLeft > 0 ? Math.ceil(snap.fatalFallsLeft) : 0;
  if (fatal !== hudCache.fatal) {
    hudCache.fatal = fatal;
    el.fatalChip.classList.toggle('hidden', !fatal);
    if (fatal) el.fatalTime.textContent = `${Math.floor(fatal / 60)}:${String(fatal % 60).padStart(2, '0')}`;
  }
  // rotate prompt for phones the game cannot turn itself
  const needRotate = Boolean(phase) && phase !== 'escape' && IS_TOUCH && !hasAndroidBridge() && window.innerHeight > window.innerWidth;
  if (needRotate !== hudCache.rotate) {
    hudCache.rotate = needRotate;
    el.rotateHint.classList.toggle('hidden', !needRotate);
  }
  // the controls, shown at the start of each fight
  const hint = (phase === 'intro' || (phase === 'fight' && snap.hellT < 6)) && (save.hellFights || 0) < 4;
  if (hint !== hudCache.hellHint) {
    hudCache.hellHint = hint;
    el.hellHint.classList.toggle('hidden', !hint);
  }
  if (phase === 'escape') {
    const pct = Math.round(snap.hellFuel * 100);
    if (pct !== hudCache.fuel) {
      hudCache.fuel = pct;
      el.escapeFill.style.transform = `scaleX(${(pct / 100).toFixed(2)})`;
      el.escapeHud.classList.toggle('low', pct < 30);
    }
    const secs = Math.ceil(snap.hellEscapeLeft);
    if (secs !== hudCache.escapeSecs) {
      hudCache.escapeSecs = secs;
      el.escapeTime.textContent = `${secs}s`;
    }
  }
}

function syncHUD(snap, nowMs = performance.now(), force = false) {
  syncHellHud(snap);
  const lightWorld = Boolean(snap.worldId) && snap.state === 'playing';
  if (lightWorld !== hudCache.lightWorld) {
    hudCache.lightWorld = lightWorld;
    document.body.classList.toggle('world-light', lightWorld); // daylight worlds: a scrim behind the HUD
  }
  const flipped = Boolean(snap.gravityFlipped) && snap.state === 'playing';
  if (flipped !== hudCache.gravity) {
    hudCache.gravity = flipped;
    el.gravityChip.classList.toggle('hidden', !flipped);
  }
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
    const cry = snap.hellItemsCount || 0;
    if (cry !== hudCache.crystals) {
      hudCache.crystals = cry;
      document.getElementById('hud-crystals').classList.toggle('hidden', !cry);
      document.getElementById('hud-crystals-n').textContent = String(cry);
    }
    const lum = snap.stats ? snap.stats.shards : 0;
    if (lum !== hudCache.lumens) {
      hudCache.lumens = lum;
      el.hudLumens.textContent = formatInt(lum);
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
      const gs = raceGhostState(engine);
      const ghostEl = document.getElementById('hud-ghost');
      if (ghostEl && snap.courseId) {
        ghostEl.classList.remove('hidden');
        ghostEl.classList.add('ahead');
        ghostEl.textContent = `MEMORY ${Math.round(snap.courseProgress * 100)}%`;
      } else if (ghostEl) {
        ghostEl.classList.toggle('hidden', !gs);
        if (gs) {
          const gap = Math.round(snap.distance - gs.distance);
          ghostEl.textContent = gs.finished && gap > 0 ? `PAST ${gs.name}!` : `${gs.name} ${gap >= 0 ? '+' : '−'}${Math.abs(gap)} m`;
          ghostEl.classList.toggle('ahead', gap >= 0);
        }
      }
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

  const live = snap.state === 'playing' && snap.resumeCountdown <= 0 && snap.mode !== 'tutorial';
  const showStory = Boolean(snap.activeTransmission && snap.transmissionTimer > 0 && live);
  const showAct = !showStory && snap.actBannerTimer > 0 && live;
  const showSector = !showStory && (showAct || (snap.sectorBannerTimer > 0 && live));
  const bannerKey = showStory
    ? `story:${snap.activeTransmission.id}`
    : showAct
    ? `act:${snap.actId}:${snap.bannerOverride || ''}`
    : showSector
    ? `sector:${snap.sectorId}`
    : 'none';
  if (bannerKey !== hudCache.bannerKey) {
    hudCache.bannerKey = bannerKey;
    el.storyBanner.classList.toggle('hidden', !showStory);
    el.sectorBanner.classList.toggle('hidden', !showSector);
    if (showStory) {
      el.storySpeaker.textContent = `${snap.activeTransmission.speaker} // ${snap.activeTransmission.title}`;
      el.storyPortrait.textContent = portraitFor(snap.activeTransmission.speaker);
      el.storyPortrait.style.color = snap.activeTransmission.color || '#c77dff';
      el.storySpeaker.style.color = snap.activeTransmission.color || '#c77dff';
      el.storyText.textContent = `"${snap.activeTransmission.text}"`;
    } else if (showAct) {
      const actNo = Math.max(0, ACTS.findIndex((a) => a.id === snap.actId));
      el.sectorBannerTitle.textContent = snap.bannerOverride ? snap.actName : `ACT ${actNo} // ${snap.actName}`;
      el.sectorBannerSub.textContent = snap.actSubtitle;
    } else if (showSector) {
      el.sectorBannerTitle.textContent = `SECTOR // ${snap.sectorName}`;
      el.sectorBannerSub.textContent = snap.sectorSubtitle;
    }
  }

  const boardKey = `${snap.boardCharges}|${snap.boardRatio > 0}`;
  if (boardKey !== hudCache.board) {
    hudCache.board = boardKey;
    el.boardCount.textContent = String(snap.boardCharges);
    el.btnBoard.classList.toggle('active', snap.boardRatio > 0);
    el.btnBoard.classList.toggle('empty', snap.boardCharges <= 0 && !(snap.boardRatio > 0));
    el.btnBoard.classList.toggle('hidden', snap.mode === 'tutorial');
  }

  const coachIdx = snap.tutorialPrompt ? TUTORIAL_STEPS.indexOf(snap.tutorialPrompt) : -1;
  if (coachIdx !== hudCache.coach) {
    hudCache.coach = coachIdx;
    el.coachCard.classList.toggle('hidden', coachIdx < 0);
    if (coachIdx >= 0) {
      el.coachStep.textContent = `STEP ${coachIdx + 1} / ${TUTORIAL_STEPS.length}`;
      el.coachText.textContent = snap.tutorialPrompt[inputHintKind()] || snap.tutorialPrompt.touch;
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
    if (magStr) el.chipMagnet.style.setProperty('--p', Math.min(1, snap.magnetRatio).toFixed(2));
  }
  const chronoStr = snap.chronoRatio > 0 ? `CHRONO ${Math.ceil(snap.chronoRatio * 100)}%` : '';
  if (chronoStr !== hudCache.chrono) {
    hudCache.chrono = chronoStr;
    el.chipChrono.classList.toggle('hidden', !chronoStr);
    if (chronoStr) el.chipChrono.style.setProperty('--p', Math.min(1, snap.chronoRatio).toFixed(2));
  }
  const multStr = snap.doubleScoreRatio > 0 ? `2X ${Math.ceil(snap.doubleScoreRatio * 100)}%` : '';
  if (multStr !== hudCache.mult) {
    hudCache.mult = multStr;
    el.chipMult.classList.toggle('hidden', !multStr);
    if (multStr) el.chipMult.style.setProperty('--p', Math.min(1, snap.doubleScoreRatio).toFixed(2));
  }
  const ghostStr = snap.ghostRatio > 0 ? `GHOST ${Math.ceil(snap.ghostRatio * 100)}%` : '';
  if (ghostStr !== hudCache.ghost) {
    hudCache.ghost = ghostStr;
    el.chipGhost.classList.toggle('hidden', !ghostStr);
    if (ghostStr) el.chipGhost.style.setProperty('--p', Math.min(1, snap.ghostRatio).toFixed(2));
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
  // The lobby switcher cycles runners since M3 (boards are picked in BOARDS).
  const unlocked = Object.keys(RUNNERS).filter((id) => save.unlockedRunners.includes(id));
  if (unlocked.length <= 1) return;
  const idx = Math.max(0, unlocked.indexOf(save.selectedRunner));
  const nextIdx = (idx + dir + unlocked.length) % unlocked.length;
  save = { ...save, selectedRunner: unlocked[nextIdx] };
  persistSave(save);
  audio.playUiTap();
  haptics.trigger('uiTap');
  applyAllPreferences();
  syncHomeUI();
}

function handleAction(action) {
  audio.unlock();
  if (engine.hell && engine.hell.phase !== 'escape' && engine.state === 'playing' && action !== 'pause' && action !== 'mute') return;
  if (dressingState.open) {
    if (action === 'pause') closeDressingRoom();
    return;
  }
  if (photoState.open) {
    if (action === 'pause') closePhotoMode();
    return;
  }
  if (firstLaunchStage === 'intro') {
    if (action === 'confirm' || action === 'space' || action === 'phase') nextIntroPanel();
    return;
  }
  if (firstLaunchStage === 'warning' || readyCardVisible) return;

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
      // after a game over, ignore Enter/Space for a moment: keys mashed in a fight must not restart the run
      if (engine.state === 'gameover' && performance.now() - lastGameOverAt < 1500) return;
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
    case 'board':
      engine.useBoard();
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
document.getElementById('btn-dressing').addEventListener('click', () => openDressingRoom(save.selectedRunner));
document.getElementById('btn-photo').addEventListener('click', openPhotoMode);
document.getElementById('btn-clip-save').addEventListener('click', () => startClip(false));
document.getElementById('btn-clip-share').addEventListener('click', () => startClip(true));
document.getElementById('photo-exit').addEventListener('click', closePhotoMode);
document.getElementById('photo-pose').addEventListener('click', () => {
  photoState.pose = (photoState.pose + 1) % photoPoses().length;
  renderer.photoPose(photoPoses()[photoState.pose][0]);
  syncPhotoLabels();
  audio.playUiTap();
});
document.getElementById('photo-sky').addEventListener('click', () => {
  photoState.sky = (photoState.sky + 1) % PHOTO_SKIES.length;
  renderer.setSkyHue(PHOTO_SKIES[photoState.sky][0]);
  syncPhotoLabels();
  audio.playUiTap();
});
document.getElementById('photo-zoom-in').addEventListener('click', () => renderer.photoZoom(0.85));
document.getElementById('photo-zoom-out').addEventListener('click', () => renderer.photoZoom(1.18));
document.getElementById('photo-snap').addEventListener('click', () => {
  audio.playUiTap();
  takePhoto((url) => deliverMedia(url, 'image/png', mediaName('png')));
});
document.getElementById('photo-share').addEventListener('click', () => {
  takePhoto((url) => deliverMedia(url, 'image/png', mediaName('png'), true));
});
{
  // drag the photo stage to orbit; the wheel zooms on desktop
  const stage = document.getElementById('photo-stage');
  let last = null;
  stage.addEventListener('pointerdown', (e) => {
    last = { x: e.clientX, y: e.clientY };
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', (e) => {
    if (!last) return;
    renderer.photoOrbit(-(e.clientX - last.x) * 0.008, (e.clientY - last.y) * 0.004);
    last = { x: e.clientX, y: e.clientY };
  });
  const end = () => {
    last = null;
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  stage.addEventListener('wheel', (e) => renderer.photoZoom(e.deltaY > 0 ? 1.08 : 0.92), { passive: true });
}
document.getElementById('btn-modes').addEventListener('click', () => {
  audio.playUiTap();
  haptics.trigger('uiTap');
  openDrawer('modes');
});
document.getElementById('btn-wallet').addEventListener('click', () => {
  audio.playUiTap();
  haptics.trigger('uiTap');
  openDrawer('wallet');
});
document.getElementById('btn-dress-done').addEventListener('click', closeDressingRoom);
document.getElementById('btn-dress-reset').addEventListener('click', () => {
  const fresh = defaultOutfit(dressingState.runner);
  save = { ...save, outfits: { ...(save.outfits || {}), [dressingState.runner]: fresh } };
  persistSave(save);
  setOutfit(dressingState.runner, fresh);
  renderDressingPanel();
});
document.getElementById('btn-dress-prev').addEventListener('click', () => cycleDressingRunner(-1));
document.getElementById('btn-dress-next').addEventListener('click', () => cycleDressingRunner(1));
{
  // drag anywhere on the studio to turn the runner
  const stage = document.getElementById('dressing-stage');
  let lastX = null;
  stage.addEventListener('pointerdown', (e) => {
    lastX = e.clientX;
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', (e) => {
    if (lastX === null) return;
    renderer.rotateDressing((e.clientX - lastX) * 0.012);
    lastX = e.clientX;
  });
  const end = () => {
    lastX = null;
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
}
// Emotes: the button opens a picker; yours play at once, the rest play as a preview with a BUY bar.
function renderEmotePicker() {
  const grid = document.getElementById('emote-grid');
  grid.innerHTML = '';
  for (const e of EMOTES) {
    const owned = ownsEmote(save, e.id);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `emote-chip ${owned ? 'owned' : 'locked'} ${emoteState.previewing === e.id ? 'on' : ''}`;
    b.dataset.emote = e.id;
    b.innerHTML = owned ? `<span>${e.name}</span>` : `<span>${e.name}</span><small><i class="lm" aria-hidden="true"></i> ${e.cost}</small>`;
    b.addEventListener('click', () => {
      if (renderer.emote) renderer.emote(e.id);
      emoteState.previewing = e.id;
      audio.playUiTap();
      renderEmotePicker();
    });
    grid.appendChild(b);
  }
  const e = emoteState.previewing ? EMOTE_BY_ID[emoteState.previewing] : null;
  const foot = document.getElementById('emote-foot');
  const locked = e && !ownsEmote(save, e.id);
  foot.classList.toggle('hidden', !locked);
  if (locked) {
    document.getElementById('emote-foot-name').textContent = e.name;
    document.getElementById('emote-buy').innerHTML = `BUY · <i class="lm" aria-hidden="true"></i> ${e.cost}`;
  }
}
function setEmotePicker(open) {
  emoteState.open = open;
  if (!open) emoteState.previewing = null;
  document.getElementById('emote-picker').classList.toggle('hidden', !open);
  document.getElementById('btn-emote').classList.toggle('on', open);
  if (open) renderEmotePicker();
}
document.getElementById('btn-emote').addEventListener('click', () => {
  setEmotePicker(!emoteState.open);
  audio.playUiTap();
});
document.getElementById('emote-close').addEventListener('click', () => setEmotePicker(false));
document.getElementById('emote-buy').addEventListener('click', () => {
  const id = emoteState.previewing;
  const res = buyEmote(save, id);
  if (res.ok) {
    save = res.save;
    audio.playUnlockChime();
    haptics.trigger('powerup');
    showToast(`${EMOTE_BY_ID[id].name} is yours: it plays in the lobby and in photo mode.`);
    syncHomeUI();
    renderEmotePicker();
  } else showToast(`Not enough Lumens (needs ${res.cost}).`);
});
el.btnNextCraft.addEventListener('click', () => cycleUnlockedCraft(1));

/** Picks a mode (from the MODES page). */
function selectMode(mode) {
  if (!GAME_MODES[mode]) return false;
  const need = GAME_MODES[mode].requiresStory;
  if (need && !(save.unlockedStoryIds || []).includes(need)) {
    showToast('OVERDRIVE unlocks with the last chapter, LAST LIGHT (45:00).');
    audio.playUiTap();
    return false;
  }
  save = { ...save, selectedMode: mode };
  persistSave(save);
  audio.playUiTap();
  haptics.trigger('uiTap');
  applyAllPreferences();
  syncHomeUI();
  return true;
}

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
function bindTab(btn, kind, sub) {
  btn.addEventListener('click', () => {
    audio.playUiTap();
    haptics.trigger('uiTap');
    openDrawer(kind, sub);
  });
}
bindTab(el.tabRunners, 'runners');
bindTab(document.getElementById('tab-armory'), 'armory');
bindTab(document.getElementById('tab-worlds'), 'worlds');
document.getElementById('store-action').addEventListener('click', storeAction);
bindTab(el.tabStory, 'story');
bindTab(el.tabRanks, 'ranks');
bindTab(el.btnProfile, 'profile');
el.lobbyTap.addEventListener('click', () => {
  if (emoteState.open) {
    setEmotePicker(false);
    return;
  }
  launchNewRun();
});
el.btnWarningOk.addEventListener('click', () => {
  save = { ...save, flags: { ...(save.flags || {}), warningSeen: true } };
  persistSave(save);
  firstLaunchStage = null;
  audio.unlock();
  runFirstLaunchFlow();
});
el.overlayIntro.addEventListener('click', (e) => {
  if (e.target === el.btnIntroSkip) return;
  nextIntroPanel();
});
el.btnIntroSkip.addEventListener('click', (e) => {
  e.stopPropagation();
  endIntro();
});
el.btnSkipTutorial.addEventListener('click', () => finishTutorial(true));
el.btnBoard.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  handleAction('board');
});
el.btnReadyGo.addEventListener('click', () => {
  readyCardVisible = false;
  syncScreens();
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
    if (dressingState.open) {
      closeDressingRoom();
      return true;
    }
    if (photoState.open) {
      closePhotoMode();
      return true;
    }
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
setAllOutfits(save.outfits || {});
applyAllPreferences();
syncHomeUI();
syncScreens();
runFirstLaunchFlow();

// ?debug=1 only: force a crash so tests can check the RUN AGAIN path.
if (DEBUG) window.__PHOTON_DEBUG__ = { renderer: () => renderer, engine: () => engine, audio: () => audio, spawn: (id, z) => engine.debugSpawn(id, z), crash: () => engine.state === 'playing' && engine._triggerCrash({ kind: 'debug' }) };
window.__PHOTON_STATE__ = () => ({
  ...engine.getSnapshot(),
  drawer: activeDrawer,
  controlScheme: save.controlScheme,
  quality: save.quality,
  shardsWallet: save.shardsWallet,
  bestDistance: save.bestDistance,
  totalRuns: save.totalRuns,
  renderer: renderer.kind === '3d' ? '3d' : '2d',
  firstLaunch: firstLaunchStage,
  ready: readyCardVisible,
  flags: save.flags,
  xp: save.xp,
  level: levelFromXp(save.xp || 0).level,
  achievements: Object.keys(save.achievements || {}),
  renderScale: renderer.renderScale || 1,
  runnerVisible: renderer.kind === '3d' && renderer.runnerHolder ? renderer.runnerHolder.visible : false,
  dressing: dressingState.open,
  outfits: save.outfits,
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
    syncHellHud(engine.getSnapshot()); // out of a fight: back to portrait, fight pad and hell HUD off
    syncHomeUI();
    syncScreens();
  } catch (recoveryError) {
    console.error('[photon-drift] recovery failed', recoveryError);
  }
  showToast('Something glitched. Your run was saved, back to the lobby.');
}

// Frame pacing (owner, 2026-11-28: heat and battery). A 90/120 Hz screen would otherwise
// make the GPU draw up to twice as often as needed. The run is capped at the chosen rate; the
// lobby, menus, pause and game over are drawn at 30 fps (nothing there needs more); the dive
// into a run stays smooth.
let nextFrameAt = 0;
function frameInterval() {
  if (save.frameCap === 'max') return 0;
  const cap = save.frameCap === '30' ? 30 : 60;
  const live = engine.state === 'playing' || (renderer.lobby && renderer.lobby.swooping);
  let rate = live ? cap : Math.min(cap, 30);
  if (renderer.thermalCap) rate = Math.min(rate, 30);
  return 1000 / rate;
}

function frame(now) {
  if (loopDead) return;
  if (clipState.active) {
    // recording a run clip: the replay drives the renderer instead of the live engine
    const cdt = Math.min(0.1, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    try {
      clipFrame(cdt);
    } catch (err) {
      console.error('[photon-drift] clip failed', err);
      endClip(false);
    }
    window.requestAnimationFrame(frame);
    return;
  }
  const interval = frameInterval();
  if (interval > 0) {
    if (now < nextFrameAt - 1.5) {
      window.requestAnimationFrame(frame);
      return;
    }
    nextFrameAt = now - nextFrameAt > interval ? now + interval : nextFrameAt + interval;
  }
  renderer.frameBudget = interval > 0 ? interval / 1000 : 1 / 60;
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
    if (renderer.handleEvents) renderer.handleEvents(events);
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
      boss: snap.encounterActive,
      beatSec: beatSecondsAtDistance(snap.distance),
    });
    renderer.musicBeat = audio.beatInfo ? audio.beatInfo() : null;
    if (renderer.thermalNotice) {
      showToast(renderer.thermalNotice);
      renderer.thermalNotice = null;
    }
    if (audio.setSector && engine.sector) audio.setSector(engine.hell ? 'underdrift' : engine.sector.id);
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

// PWA (Lane C2.3): on the web the game installs as an app and plays offline. The APK already
// ships every file, so it skips this; so does the Vite dev server.
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.location.hostname !== 'appassets.androidplatform.net' && /^https?:$/.test(window.location.protocol)) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
