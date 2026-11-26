import {
  CRAFTS,
  GAME_MODES,
  PHASE_PALETTES,
  QUALITY_PRESETS,
  TRAILS,
  UPGRADES,
  WORLD_THEMES,
  getTodayKey,
} from './config.js';
import { createInitialMissions, applyRunToMissions } from './missions.js';
import { STORY_IDS } from './story.js';

const STORAGE_KEY = 'photon_drift_save_v3';
const LEGACY_KEYS = ['photon_drift_save_v2', 'photon_drift_save_v1'];

export function createDefaultSave() {
  return {
    bestScore: 0,
    bestDistance: 0,
    peakSpeedKmh: 0,
    totalRuns: 0,
    shardsWallet: 0,
    dailyDate: getTodayKey(),
    dailyBestScore: 0,

    selectedMode: 'endless',
    selectedCraft: 'core',
    selectedTrail: 'ribbon',
    selectedPalette: 'cyber',
    selectedTheme: 'auto',

    unlockedCrafts: ['core', 'blade'],
    unlockedTrails: ['ribbon', 'twin'],
    unlockedPalettes: ['cyber', 'solar'],
    unlockedThemes: ['auto', 'neon', 'snow', 'desert'],
    unlockedStoryIds: [],

    upgrades: {
      flux: 0,
      magnet: 0,
      aegis: 0,
      score: 0,
    },

    missions: createInitialMissions(),
    completedMissionIds: [],

    muted: false,
    musicEnabled: true,
    sfxEnabled: true,
    soundtrack: 'neonRush',
    hapticsEnabled: true,
    reducedMotion: false,
    quality: 'auto',
    qualityVersion: 2,
    controlScheme: 'swipe',
  };
}

function safeArray(arr, fallback) {
  return Array.isArray(arr) && arr.length > 0 ? Array.from(new Set([...fallback, ...arr])) : [...fallback];
}

export function loadSave() {
  const def = createDefaultSave();
  try {
    let raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      for (const key of LEGACY_KEYS) {
        const legacy = window.localStorage.getItem(key);
        if (legacy) {
          raw = legacy;
          break;
        }
      }
      if (!raw) return def;
    }

    const p = JSON.parse(raw);
    const today = getTodayKey();
    const sameDay = p.dailyDate === today;

    return {
      ...def,
      bestScore: Number.isFinite(p.bestScore) ? Math.max(0, Math.floor(p.bestScore)) : 0,
      bestDistance: Number.isFinite(p.bestDistance) ? Math.max(0, Math.floor(p.bestDistance)) : 0,
      peakSpeedKmh: Number.isFinite(p.peakSpeedKmh) ? Math.max(0, Math.floor(p.peakSpeedKmh)) : 0,
      totalRuns: Number.isFinite(p.totalRuns) ? Math.max(0, Math.floor(p.totalRuns)) : 0,
      shardsWallet: Number.isFinite(p.shardsWallet) ? Math.max(0, Math.floor(p.shardsWallet)) : 0,
      dailyDate: today,
      dailyBestScore: sameDay && Number.isFinite(p.dailyBestScore) ? Math.max(0, Math.floor(p.dailyBestScore)) : 0,

      selectedMode: GAME_MODES[p.selectedMode] ? p.selectedMode : def.selectedMode,
      selectedCraft: CRAFTS[p.selectedCraft] ? p.selectedCraft : def.selectedCraft,
      selectedTrail: TRAILS[p.selectedTrail] ? p.selectedTrail : def.selectedTrail,
      selectedPalette: PHASE_PALETTES[p.selectedPalette] ? p.selectedPalette : def.selectedPalette,
      selectedTheme: WORLD_THEMES[p.selectedTheme] ? p.selectedTheme : def.selectedTheme,

      unlockedCrafts: safeArray(p.unlockedCrafts, def.unlockedCrafts),
      unlockedTrails: safeArray(p.unlockedTrails, def.unlockedTrails),
      unlockedPalettes: safeArray(p.unlockedPalettes, def.unlockedPalettes),
      unlockedThemes: safeArray(p.unlockedThemes, def.unlockedThemes),
      // Story chapters were rewritten in 2.0; keep only IDs that still exist.
      unlockedStoryIds: Array.isArray(p.unlockedStoryIds)
        ? Array.from(new Set(p.unlockedStoryIds.filter((id) => STORY_IDS.has(id))))
        : [],

      upgrades: {
        flux: Math.min(UPGRADES.flux.maxLevel, Math.max(0, Number(p.upgrades?.flux || 0))),
        magnet: Math.min(UPGRADES.magnet.maxLevel, Math.max(0, Number(p.upgrades?.magnet || 0))),
        aegis: Math.min(UPGRADES.aegis.maxLevel, Math.max(0, Number(p.upgrades?.aegis || 0))),
        score: Math.min(UPGRADES.score.maxLevel, Math.max(0, Number(p.upgrades?.score || 0))),
      },

      missions: Array.isArray(p.missions) && p.missions.length === 3 ? p.missions : def.missions,
      completedMissionIds: Array.isArray(p.completedMissionIds) ? p.completedMissionIds : [],

      muted: Boolean(p.muted),
      musicEnabled: p.musicEnabled !== undefined ? Boolean(p.musicEnabled) : true,
      sfxEnabled: p.sfxEnabled !== undefined ? Boolean(p.sfxEnabled) : true,
      soundtrack: ['neonRush', 'solarEuphoria', 'hyperdrift'].includes(p.soundtrack) ? p.soundtrack : 'neonRush',
      hapticsEnabled: p.hapticsEnabled !== undefined ? Boolean(p.hapticsEnabled) : true,
      reducedMotion: Boolean(p.reducedMotion),
      // 2.0 moved to the WebGL renderer: older saves start on AUTO once.
      quality: p.qualityVersion === 2 && QUALITY_PRESETS[p.quality] ? p.quality : 'auto',
      qualityVersion: 2,
      controlScheme: p.controlScheme === 'buttons' ? 'buttons' : 'swipe',
    };
  } catch {
    return def;
  }
}

export function persistSave(save) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function unlockOrEquipItem(save, category, itemId) {
  const maps = {
    craft: { catalog: CRAFTS, unlockedKey: 'unlockedCrafts', selectedKey: 'selectedCraft' },
    trail: { catalog: TRAILS, unlockedKey: 'unlockedTrails', selectedKey: 'selectedTrail' },
    palette: { catalog: PHASE_PALETTES, unlockedKey: 'unlockedPalettes', selectedKey: 'selectedPalette' },
    theme: { catalog: WORLD_THEMES, unlockedKey: 'unlockedThemes', selectedKey: 'selectedTheme' },
  };
  const cfg = maps[category];
  if (!cfg || !cfg.catalog[itemId]) return { save, ok: false, reason: 'invalid' };

  const item = cfg.catalog[itemId];
  const unlocked = save[cfg.unlockedKey] || [];
  if (unlocked.includes(itemId)) {
    const next = { ...save, [cfg.selectedKey]: itemId };
    persistSave(next);
    return { save: next, ok: true, action: 'equipped' };
  }

  if (save.shardsWallet < item.cost) {
    return { save, ok: false, reason: 'insufficient_shards', cost: item.cost };
  }

  const next = {
    ...save,
    shardsWallet: save.shardsWallet - item.cost,
    [cfg.unlockedKey]: [...unlocked, itemId],
    [cfg.selectedKey]: itemId,
  };
  persistSave(next);
  return { save: next, ok: true, action: 'unlocked' };
}

export function purchaseUpgrade(save, upgradeId) {
  const spec = UPGRADES[upgradeId];
  if (!spec) return { save, ok: false, reason: 'invalid' };
  const currentLevel = save.upgrades?.[upgradeId] || 0;
  if (currentLevel >= spec.maxLevel) return { save, ok: false, reason: 'maxed' };
  const cost = spec.costs[currentLevel];
  if (save.shardsWallet < cost) return { save, ok: false, reason: 'insufficient_shards', cost };

  const next = {
    ...save,
    shardsWallet: save.shardsWallet - cost,
    upgrades: {
      ...save.upgrades,
      [upgradeId]: currentLevel + 1,
    },
  };
  persistSave(next);
  return { save: next, ok: true, level: currentLevel + 1 };
}

export function recordRunResult(save, snap) {
  const modeSpec = GAME_MODES[snap.mode] || GAME_MODES.endless;
  const runScore = Math.floor(snap.score);
  const runDistance = Math.floor(snap.distance);
  const runShards = Math.max(
    0,
    Math.round((snap.stats.shards + snap.stats.phaseBreaks * 2 + Math.floor(runDistance / 400)) * modeSpec.shardMult)
  );

  const missionEval = applyRunToMissions(
    save.missions || createInitialMissions(),
    {
      shards: snap.stats.shards,
      distance: runDistance,
      closeCalls: snap.stats.closeCalls,
      phaseBreaks: snap.stats.phaseBreaks,
      boostPads: snap.stats.boostPads || 0,
      hyperTriggers: snap.stats.hyperTriggers || 0,
      maxCombo: snap.maxCombo,
    },
    save.completedMissionIds || []
  );

  const totalShardsEarned = runShards + missionEval.bonusShards;
  const isNewBest = runScore > save.bestScore;
  const today = getTodayKey();
  const prevDaily = save.dailyDate === today ? save.dailyBestScore : 0;
  const isDailyRun = snap.mode === 'daily';

  const mergedStory = Array.from(
    new Set([...(save.unlockedStoryIds || []), ...(snap.unlockedStoryIds || [])])
  );

  const updated = {
    ...save,
    bestScore: Math.max(save.bestScore, runScore),
    bestDistance: Math.max(save.bestDistance, runDistance),
    peakSpeedKmh: Math.max(save.peakSpeedKmh || 0, snap.stats.peakSpeedKmh || 0),
    totalRuns: save.totalRuns + 1,
    shardsWallet: save.shardsWallet + totalShardsEarned,
    dailyDate: today,
    dailyBestScore: isDailyRun ? Math.max(prevDaily, runScore) : prevDaily,
    unlockedStoryIds: mergedStory,
    missions: missionEval.missions,
    completedMissionIds: missionEval.completedHistory,
  };
  persistSave(updated);

  return {
    save: updated,
    isNewBest,
    runShards,
    missionBonusShards: missionEval.bonusShards,
    totalShardsEarned,
    completedMissions: missionEval.completedNow,
  };
}
