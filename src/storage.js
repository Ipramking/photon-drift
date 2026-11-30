import {
  BOARD_RIDE,
  CRAFTS,
  RUNNERS,
  sanitizeOutfit,
  TRAP_IDS,
  GAME_MODES,
  PHASE_PALETTES,
  QUALITY_PRESETS,
  TRAILS,
  UPGRADES,
  WORLD_THEMES,
  WEAPONS,
  WEAPON_CAPS,
  GEAR_ITEMS,
  FACE_PAINTS,
  EMOTE_BY_ID,
  TOWER_REWARDS,
  getTodayKey,
  sanitizeWeaponUps,
  weaponUpgradeCost,
} from './config.js';

// Weapons (M9) priced in Lumens, in the same shape as the other store catalogues
const WEAPON_CATALOG = Object.fromEntries(WEAPONS.map((w) => [w.id, { ...w, cost: w.price }]));
import { createInitialMissions, applyRunToMissions } from './missions.js';
import { STORY_IDS } from './story.js';
import { ACHIEVEMENTS, applyProgression } from './progression.js';

function osPrefersReducedMotion() {
  try {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

const STORAGE_KEY = 'photon_drift_save_v3';
const LEGACY_KEYS = ['photon_drift_save_v2', 'photon_drift_save_v1'];

export function createDefaultSave() {
  return {
    bestScore: 0,
    bestDistance: 0,
    peakSpeedKmh: 0,
    totalRuns: 0,
    shardsWallet: 0,
    embers: 0, // Hell 2.0: earned only in the Underdrift, the only currency for weapons
    hellStats: { fights: 0, wins: 0, deaths: 0, kills: 0, headshots: 0, bestKills: 0, embersEarned: 0 },
    dailyDate: getTodayKey(),
    dailyBestScore: 0,

    selectedMode: 'endless',
    selectedCraft: 'core',
    selectedRunner: 'kai',
    unlockedRunners: ['kai', 'dez'],
    boardCharges: BOARD_RIDE.startCharges,
    outfits: {},
    trapsSeen: [],
    selectedTrail: 'ribbon',
    selectedPalette: 'cyber',
    selectedTheme: 'auto',

    unlockedCrafts: ['core', 'blade'],
    unlockedTrails: ['ribbon', 'twin'],
    unlockedWeapons: ['fists'],
    selectedWeapon: 'fists',
    weaponUps: {}, // Armory levels per weapon (M11)
    towerBest: 0, // Hell Ground: highest floor cleared (M12)
    towerRuns: 0,
    towerTitle: null,
    unlockedGear: [], // runner gear bought (M11)
    unlockedPaints: [], // face paints bought (free ones are always yours)
    unlockedEmotes: [], // emotes bought (free ones are always yours)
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
    soundtrack: 'auto', // 'auto' follows the sector, or a fixed track id (src/audio.js)
    hapticsEnabled: true,
    reducedMotion: osPrefersReducedMotion(),
    quality: 'auto',
    qualityVersion: 2,
    controlScheme: 'swipe',
    controlLayout: 'standard', // 'standard' | 'left' | 'one'
    vertigoFx: 'full', // 'full' | 'reduced' | 'off' (milestone M5)
    frameCap: '60', // '60' smooth | '30' cool (battery and heat) | 'max' (display rate)
    perfOverlay: false, // Settings > PERFORMANCE READOUT (M7)
    memoryStars: {}, // Memory Runs (M8): course id -> stars 0..3
    event: { week: '', tokens: 0, claimed: 0 }, // weekly sector event (M8)
    ghostChoice: 'best', // ghost racing: 'off' | 'best' (your best on this phone) | 'top' (today's #1)
    online: null, // anonymous leaderboard account { id, token, recovery, name }

    // Progression (M4)
    nickname: 'DRIFTER',
    xp: 0,
    level: 1,
    lifetimeShards: 0,
    streak: { count: 0, lastDay: null },
    achievements: {},
    flags: { warningSeen: false, introSeen: false, tutorialDone: false },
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
      // 1.x craft unlocks carry over to the runner with the same perk.
      unlockedRunners: Array.from(new Set([
        ...safeArray(p.unlockedRunners, def.unlockedRunners).filter((id) => RUNNERS[id]),
        ...(Array.isArray(p.unlockedCrafts) ? p.unlockedCrafts : [])
          .map((c) => Object.values(RUNNERS).find((r) => r.perkCraft === c && !r.storyUnlock)?.id)
          .filter(Boolean),
        ...(Array.isArray(p.unlockedStoryIds) && p.unlockedStoryIds.includes('ch11_echo') ? ['echo'] : []),
      ])),
      selectedRunner: RUNNERS[p.selectedRunner] ? p.selectedRunner : def.selectedRunner,
      trapsSeen: Array.isArray(p.trapsSeen) ? Array.from(new Set(p.trapsSeen.filter((id) => TRAP_IDS.has(id)))) : [],
      outfits: p.outfits && typeof p.outfits === 'object'
        ? Object.fromEntries(Object.entries(p.outfits).filter(([id]) => RUNNERS[id]).map(([id, o]) => [id, sanitizeOutfit(id, o)]))
        : {},
      boardCharges: Number.isFinite(p.boardCharges)
        ? Math.max(0, Math.min(BOARD_RIDE.maxCharges, Math.floor(p.boardCharges)))
        : BOARD_RIDE.startCharges,
      unlockedTrails: safeArray(p.unlockedTrails, def.unlockedTrails),
      unlockedWeapons: safeArray(p.unlockedWeapons, def.unlockedWeapons).filter((id) => WEAPON_CATALOG[id]),
      unlockedGear: Array.isArray(p.unlockedGear) ? p.unlockedGear.filter((id) => GEAR_ITEMS[id]) : [],
      unlockedPaints: Array.isArray(p.unlockedPaints) ? p.unlockedPaints.filter((id) => FACE_PAINTS[id]) : [],
      fightMove: p.fightMove === 'buttons' ? 'buttons' : 'stick',
      fightView: p.fightView === 'fpv' ? 'fpv' : 'tpv',
      fightLayout: (() => {
        const out = {};
        if (p.fightLayout && typeof p.fightLayout === 'object') {
          for (const [k, v] of Object.entries(p.fightLayout)) {
            if (!['stick', 'dpad', 'attack', 'jump', 'slide', 'power'].includes(k) || !v) continue;
            if ([v.x, v.y, v.s].every(Number.isFinite)) out[k] = { x: Math.max(0, Math.min(100, v.x)), y: Math.max(0, Math.min(100, v.y)), s: Math.max(0.6, Math.min(1.8, v.s)) };
          }
        }
        return out;
      })(),
      unlockedEmotes: Array.isArray(p.unlockedEmotes) ? p.unlockedEmotes.filter((id) => EMOTE_BY_ID[id]) : [],
      towerBest: Number.isFinite(p.towerBest) ? Math.max(0, Math.min(100, Math.floor(p.towerBest))) : 0,
      towerRuns: Number.isFinite(p.towerRuns) ? Math.max(0, Math.floor(p.towerRuns)) : 0,
      towerTitle: typeof p.towerTitle === 'string' ? p.towerTitle.slice(0, 24) : null,
      weaponUps: Object.fromEntries(WEAPONS.map((w) => [w.id, sanitizeWeaponUps(w.id, p.weaponUps && p.weaponUps[w.id])])),
      selectedWeapon:
        WEAPON_CATALOG[p.selectedWeapon] && (Array.isArray(p.unlockedWeapons) ? p.unlockedWeapons : []).includes(p.selectedWeapon) ? p.selectedWeapon : 'fists',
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
      soundtrack: ['auto', 'neonRush', 'solarEuphoria', 'hyperdrift', 'rainlight', 'sakuraDrift', 'rustRunner', 'stormBreaker', 'glitchCore', 'neonHearts'].includes(p.soundtrack) ? p.soundtrack : 'auto',
      hapticsEnabled: p.hapticsEnabled !== undefined ? Boolean(p.hapticsEnabled) : true,
      reducedMotion: Boolean(p.reducedMotion),
      // 2.0 moved to the WebGL renderer: older saves start on AUTO once.
      quality: p.qualityVersion === 2 && QUALITY_PRESETS[p.quality] ? p.quality : 'auto',
      qualityVersion: 2,
      controlScheme: p.controlScheme === 'buttons' ? 'buttons' : 'swipe',
      controlLayout: ['standard', 'left', 'one'].includes(p.controlLayout) ? p.controlLayout : 'standard',
      vertigoFx: ['full', 'reduced', 'off'].includes(p.vertigoFx) ? p.vertigoFx : 'full',
      frameCap: ['60', '30', 'max'].includes(p.frameCap) ? p.frameCap : '60',
      ghostChoice: ['off', 'best', 'top'].includes(p.ghostChoice) ? p.ghostChoice : 'best',
      perfOverlay: Boolean(p.perfOverlay),
      event:
        p.event && typeof p.event.week === 'string'
          ? { week: p.event.week, tokens: Math.max(0, Math.floor(Number(p.event.tokens) || 0)), claimed: Math.max(0, Math.floor(Number(p.event.claimed) || 0)) }
          : { week: '', tokens: 0, claimed: 0 },
      embers: Number.isFinite(p.embers) ? Math.max(0, Math.floor(p.embers)) : 0,
      hellStats: Object.fromEntries(
        ['fights', 'wins', 'deaths', 'kills', 'headshots', 'bestKills', 'embersEarned'].map((k) => [k, p.hellStats && Number.isFinite(p.hellStats[k]) ? Math.max(0, Math.floor(p.hellStats[k])) : 0]),
      ),
      memoryStars:
        p.memoryStars && typeof p.memoryStars === 'object'
          ? Object.fromEntries(Object.entries(p.memoryStars).filter(([, v]) => Number.isInteger(v) && v >= 0 && v <= 3))
          : {},
      online:
        p.online && typeof p.online.id === 'string' && typeof p.online.token === 'string'
          ? { id: p.online.id, token: p.online.token, recovery: String(p.online.recovery || ''), name: String(p.online.name || '') }
          : null,
      reducedMotion: p.reducedMotion !== undefined ? Boolean(p.reducedMotion) : def.reducedMotion,

      nickname: typeof p.nickname === 'string' && p.nickname.trim() ? p.nickname.trim().slice(0, 16).toUpperCase() : 'DRIFTER',
      xp: Number.isFinite(p.xp) ? Math.max(0, Math.floor(p.xp)) : 0,
      level: Number.isFinite(p.level) ? Math.max(1, Math.floor(p.level)) : 1,
      lifetimeShards: Number.isFinite(p.lifetimeShards) ? Math.max(0, Math.floor(p.lifetimeShards)) : 0,
      streak: {
        count: Number.isFinite(p.streak?.count) ? Math.max(0, Math.floor(p.streak.count)) : 0,
        lastDay: typeof p.streak?.lastDay === 'string' ? p.streak.lastDay : null,
      },
      achievements: p.achievements && typeof p.achievements === 'object'
        ? Object.fromEntries(Object.entries(p.achievements).filter(([id]) => ACHIEVEMENTS.some((a) => a.id === id)))
        : {},
      flags: {
        // Players who already played 1.x skip the first-launch intro and tutorial.
        warningSeen: Boolean(p.flags?.warningSeen),
        introSeen: Boolean(p.flags?.introSeen) || (Number(p.totalRuns) > 0 && !p.flags),
        tutorialDone: Boolean(p.flags?.tutorialDone) || (Number(p.totalRuns) > 0 && !p.flags),
        endingSeen: Boolean(p.flags?.endingSeen),
      },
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
    runner: { catalog: RUNNERS, unlockedKey: 'unlockedRunners', selectedKey: 'selectedRunner' },
    trail: { catalog: TRAILS, unlockedKey: 'unlockedTrails', selectedKey: 'selectedTrail' },
    palette: { catalog: PHASE_PALETTES, unlockedKey: 'unlockedPalettes', selectedKey: 'selectedPalette' },
    theme: { catalog: WORLD_THEMES, unlockedKey: 'unlockedThemes', selectedKey: 'selectedTheme' },
    weapon: { catalog: WEAPON_CATALOG, unlockedKey: 'unlockedWeapons', selectedKey: 'selectedWeapon', currency: 'embers' },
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

  if (item.storyUnlock) return { save, ok: false, reason: 'story_locked' };
  if (item.reward || item.cost === null || item.cost === undefined) return { save, ok: false, reason: 'reward_locked' };
  const cur = cfg.currency || 'shardsWallet';
  if ((save[cur] || 0) < item.cost) {
    return { save, ok: false, reason: cur === 'embers' ? 'insufficient_embers' : 'insufficient_shards', cost: item.cost };
  }

  const next = {
    ...save,
    [cur]: (save[cur] || 0) - item.cost,
    [cfg.unlockedKey]: [...unlocked, itemId],
    [cfg.selectedKey]: itemId,
  };
  persistSave(next);
  return { save: next, ok: true, action: 'unlocked' };
}

/** The Armory (M11): one level on one track of an owned weapon, paid in Embers. */
export function upgradeWeapon(save, weaponId, track) {
  if (!(save.unlockedWeapons || []).includes(weaponId)) return { save, ok: false, reason: 'not_owned' };
  const ups = sanitizeWeaponUps(weaponId, (save.weaponUps || {})[weaponId]);
  if (ups[track] >= ((WEAPON_CAPS[weaponId] || {})[track] || 0)) return { save, ok: false, reason: 'maxed' };
  const cost = weaponUpgradeCost(weaponId, ups);
  if ((save.embers || 0) < cost) return { save, ok: false, reason: 'insufficient_embers', cost };
  const next = { ...save, embers: save.embers - cost, weaponUps: { ...(save.weaponUps || {}), [weaponId]: { ...ups, [track]: ups[track] + 1 } } };
  persistSave(next);
  return { save: next, ok: true, cost };
}

/** Runner gear (M11): bought once with Lumens, worn by any runner. */
export function buyGear(save, id) {
  const item = GEAR_ITEMS[id];
  if (!item) return { save, ok: false, reason: 'invalid' };
  if ((save.unlockedGear || []).includes(id)) return { save, ok: true, action: 'owned' };
  if (item.reward) return { save, ok: false, reason: 'reward_locked' };
  if (save.shardsWallet < item.cost) return { save, ok: false, reason: 'insufficient_shards', cost: item.cost };
  const next = { ...save, shardsWallet: save.shardsWallet - item.cost, unlockedGear: [...(save.unlockedGear || []), id] };
  persistSave(next);
  return { save: next, ok: true, action: 'unlocked' };
}

/** Face paints and emotes you can use: the free ones plus the ones you bought. */
export function ownsPaint(save, id) {
  const p = FACE_PAINTS[id];
  return Boolean(p) && (!p.cost || (save.unlockedPaints || []).includes(id));
}
export function ownsEmote(save, id) {
  const e = EMOTE_BY_ID[id];
  return Boolean(e) && (!e.cost || (save.unlockedEmotes || []).includes(id));
}
function buyCosmetic(save, item, key, id) {
  if (!item) return { save, ok: false, reason: 'invalid' };
  if (!item.cost || (save[key] || []).includes(id)) return { save, ok: true, action: 'owned' };
  if (save.shardsWallet < item.cost) return { save, ok: false, reason: 'insufficient_shards', cost: item.cost };
  const next = { ...save, shardsWallet: save.shardsWallet - item.cost, [key]: [...(save[key] || []), id] };
  persistSave(next);
  return { save: next, ok: true, action: 'unlocked' };
}
export function buyPaint(save, id) {
  return buyCosmetic(save, FACE_PAINTS[id], 'unlockedPaints', id);
}
export function buyEmote(save, id) {
  return buyCosmetic(save, EMOTE_BY_ID[id], 'unlockedEmotes', id);
}

export function buyBoardCharge(save) {
  if ((save.boardCharges || 0) >= BOARD_RIDE.maxCharges) return { save, ok: false, reason: 'maxed' };
  if (save.shardsWallet < BOARD_RIDE.price) return { save, ok: false, reason: 'insufficient_shards', cost: BOARD_RIDE.price };
  const next = { ...save, shardsWallet: save.shardsWallet - BOARD_RIDE.price, boardCharges: (save.boardCharges || 0) + 1 };
  persistSave(next);
  return { save: next, ok: true };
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
  if (snap.mode === 'tutorial') {
    // The tutorial teaches; it doesn't bank shards, missions or records.
    const next = { ...save, flags: { ...(save.flags || {}), tutorialDone: true } };
    persistSave(next);
    return {
      save: next,
      isNewBest: false,
      runShards: 0,
      missionBonusShards: 0,
      totalShardsEarned: 0,
      completedMissions: [],
      xpGained: 0,
      levelUps: [],
      newAchievements: [],
      streakBonus: 0,
      bonusShards: 0,
    };
  }
  const modeSpec = GAME_MODES[snap.mode] || GAME_MODES.endless;
  const runScore = Math.floor(snap.score);
  // records count what you ran in this run (Overdrive and Memory Runs start deep)
  const runDistance = Math.floor(snap.runDistance ?? snap.distance);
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
  const isNewBest = !modeSpec.noRecords && runScore > save.bestScore;
  const today = getTodayKey();
  const prevDaily = save.dailyDate === today ? save.dailyBestScore : 0;
  const isDailyRun = snap.mode === 'daily';

  const mergedStory = Array.from(
    new Set([...(save.unlockedStoryIds || []), ...(snap.unlockedStoryIds || [])])
  );

  const updated = {
    ...save,
    bestScore: modeSpec.noRecords ? save.bestScore : Math.max(save.bestScore, runScore),
    bestDistance: modeSpec.noRecords ? save.bestDistance : Math.max(save.bestDistance, runDistance),
    peakSpeedKmh: Math.max(save.peakSpeedKmh || 0, snap.stats.peakSpeedKmh || 0),
    totalRuns: save.totalRuns + 1,
    shardsWallet: save.shardsWallet + totalShardsEarned,
    // Hell 2.0: Embers and the hell board
    embers: (save.embers || 0) + (snap.stats.embers || 0),
    // Hell Ground (M12): best floor, and the rewards at 50 and 100
    ...(() => {
      if (snap.mode !== 'tower') return {};
      const cleared = snap.towerCleared || 0;
      const out = { towerBest: Math.max(save.towerBest || 0, cleared), towerRuns: (save.towerRuns || 0) + 1 };
      const weapons = new Set(save.unlockedWeapons || ['fists']);
      const gear = new Set(save.unlockedGear || []);
      for (const [floor, rw] of Object.entries(TOWER_REWARDS)) {
        if (cleared < Number(floor)) continue;
        rw.weapons.forEach((w) => weapons.add(w));
        rw.gear.forEach((g) => gear.add(g));
        out.towerTitle = rw.title;
      }
      out.unlockedWeapons = [...weapons];
      out.unlockedGear = [...gear];
      return out;
    })(),
    hellStats: (() => {
      const h = { ...(save.hellStats || {}) };
      const st = snap.stats;
      h.fights = (h.fights || 0) + (st.underworldTrips || 0);
      h.wins = (h.wins || 0) + (st.hellWins || 0);
      h.deaths = (h.deaths || 0) + (snap.lastCrashKind === 'demon' ? 1 : 0);
      h.kills = (h.kills || 0) + (st.demonsDefeated || 0);
      h.headshots = (h.headshots || 0) + (st.headshots || 0);
      h.bestKills = Math.max(h.bestKills || 0, st.bestFightKills || 0);
      h.embersEarned = (h.embersEarned || 0) + (st.embers || 0);
      return h;
    })(),
    dailyDate: today,
    dailyBestScore: isDailyRun ? Math.max(prevDaily, runScore) : prevDaily,
    unlockedStoryIds: mergedStory,
    missions: missionEval.missions,
    completedMissionIds: missionEval.completedHistory,
  };

  // Levels, streak and achievements (M4). Board charges: what was left, +1 per level-up.
  const prog = applyProgression(updated, { ...snap, distance: runDistance, score: runScore }, today, totalShardsEarned);
  const chargesLeft = Number.isFinite(snap.boardChargesLeft) ? snap.boardChargesLeft : save.boardCharges;
  const finalSave = {
    ...prog.save,
    shardsWallet: prog.save.shardsWallet + prog.bonusShards,
    boardCharges: Math.min(BOARD_RIDE.maxCharges, Math.max(0, chargesLeft) + prog.levelUps.length),
  };
  persistSave(finalSave);

  return {
    save: finalSave,
    isNewBest,
    runShards,
    missionBonusShards: missionEval.bonusShards,
    totalShardsEarned: totalShardsEarned + prog.bonusShards,
    completedMissions: missionEval.completedNow,
    xpGained: prog.xpGained,
    levelBefore: prog.levelBefore,
    levelAfter: prog.levelAfter,
    levelUps: prog.levelUps,
    newAchievements: prog.newAchievements,
    streakBonus: prog.streakBonus,
    bonusShards: prog.bonusShards,
  };
}

/** Cloud restore (M6): a backed-up save goes through the same clean-up as a local one. */
export function loadSaveFromString(raw) {
  JSON.parse(raw); // throws on garbage before anything is overwritten
  window.localStorage.setItem(STORAGE_KEY, raw);
  return loadSave();
}
