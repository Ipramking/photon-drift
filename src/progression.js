import { getActForDistance, minutesToMeters, RUN_TIMELINE } from './config.js';

// Player level, XP, achievements and daily streak (GAME-DESIGN §13, milestone M4).
// Pure functions so they can be unit-tested; storage.recordRunResult applies them.

export function xpNeededForLevel(level) {
  return 120 + 60 * (Math.max(1, level) - 1);
}

export function levelFromXp(totalXp) {
  let level = 1;
  let remaining = Math.max(0, Math.floor(totalXp || 0));
  while (remaining >= xpNeededForLevel(level)) {
    remaining -= xpNeededForLevel(level);
    level++;
  }
  return { level, into: remaining, needed: xpNeededForLevel(level) };
}

export function levelUpReward(level) {
  return 20 + 10 * level;
}

/** XP earned by one run. */
export function xpForRun(run) {
  const s = run.stats || {};
  const base =
    Math.floor((run.distance || 0) / 150) +
    (s.shards || 0) +
    (s.phaseBreaks || 0) * 3 +
    (s.closeCalls || 0) * 2 +
    (s.boostPads || 0) * 2 +
    (s.hyperTriggers || 0) * 10;
  const modeMult = run.mode === 'hardcore' ? 1.5 : run.mode === 'zen' ? 0.6 : run.mode === 'tutorial' ? 0 : 1;
  return Math.max(0, Math.round(base * modeMult));
}

const actReached = (minute) => (run) => (run.distance || 0) >= minutesToMeters(minute);

export const ACHIEVEMENTS = [
  { id: 'first_run', title: 'FIRST LIGHT', desc: 'Finish your first run', reward: 50, check: () => true },
  { id: 'km_10', title: 'TEN KILOMETRES', desc: 'Run 10 km in one run', reward: 80, check: (r) => r.distance >= 10000 },
  { id: 'act_phase', title: 'TWO KINDS OF LIGHT', desc: 'Reach the colour gates (4:00)', reward: 120, check: actReached(RUN_TIMELINE.phase) },
  { id: 'act_motion', title: 'MOVING PARTS', desc: 'Reach the moving road (10:00)', reward: 200, check: actReached(RUN_TIMELINE.motion) },
  { id: 'act_glitch', title: 'GLITCH', desc: 'Reach the glitch traps (16:00)', reward: 300, check: actReached(RUN_TIMELINE.glitch) },
  { id: 'act_hands', title: 'THE HANDS', desc: 'Reach the Architect\'s Hands (20:00)', reward: 400, check: actReached(RUN_TIMELINE.hands) },
  { id: 'act_deep', title: 'DEEP DRIFT', desc: 'Reach the deep Drift (30:00)', reward: 600, check: actReached(RUN_TIMELINE.deep) },
  { id: 'act_chaos', title: 'CHAOS RUNNER', desc: 'Survive into Chaos (35:00)', reward: 800, check: actReached(RUN_TIMELINE.chaos) },
  { id: 'breaks_10', title: 'PRISM BREAKER', desc: 'Shatter 10 gates in one run', reward: 150, check: (r) => (r.stats?.phaseBreaks || 0) >= 10 },
  { id: 'close_25', title: 'RAZOR\'S EDGE', desc: '25 close calls in one run', reward: 150, check: (r) => (r.stats?.closeCalls || 0) >= 25 },
  { id: 'combo_28', title: 'OVERDRIVE', desc: 'Reach a x8 combo', reward: 150, check: (r) => (r.maxCombo || 0) >= 28 },
  { id: 'hyper_3', title: 'SURGE ADDICT', desc: 'Trigger 3 Hyper-Surges in one run', reward: 150, check: (r) => (r.stats?.hyperTriggers || 0) >= 3 },
  { id: 'repairs_3', title: 'PATCHED UP', desc: 'Collect 3 Repair Cells in one run', reward: 120, check: (r) => (r.stats?.repairs || 0) >= 3 },
  { id: 'clean_5min', title: 'UNTOUCHED', desc: 'Go 5 minutes without a hit', reward: 250, check: (r) => (r.stats?.bestCleanSeconds || 0) >= 300 },
  { id: 'hardcore_5km', title: 'ONE LIFE', desc: 'Run 5 km in Hardcore', reward: 250, check: (r) => r.mode === 'hardcore' && r.distance >= 5000 },
  { id: 'daily_run', title: 'DAILY DRIFTER', desc: 'Finish a Daily run', reward: 60, check: (r) => r.mode === 'daily' },
  { id: 'streak_7', title: 'SEVEN NIGHTS', desc: 'Play 7 days in a row', reward: 300, check: (r, save) => (save.streak?.count || 0) >= 7 },
  { id: 'tower_10', title: 'TEN FLOORS UP', desc: 'Clear floor 10 of Hell Ground', reward: 150, check: (r, save) => (save.towerBest || 0) >= 10 },
  { id: 'tower_50', title: 'HALFWAY TO THE LIGHT', desc: 'Clear floor 50 of Hell Ground (the Infernal Edge and the Ashen Crown are yours)', reward: 500, check: (r, save) => (save.towerBest || 0) >= 50 },
  { id: 'tower_100', title: 'TOP OF THE TOWER', desc: 'Clear all 100 floors of Hell Ground', reward: 2000, check: (r, save) => (save.towerBest || 0) >= 100 },
  { id: 'underdrift', title: 'INTO THE UNDERDRIFT', desc: 'Fall into the Underdrift and face what waits there', reward: 100, check: (r) => (r.stats && r.stats.underworldTrips) > 0 },
  { id: 'underdrift_win', title: 'WAY OUT', desc: 'Defeat every demon in an Underdrift fight', reward: 150, check: (r) => (r.stats && r.stats.hellWins) > 0 },
  { id: 'headhunter', title: 'HEADHUNTER', desc: 'Land 25 headshots in the Underdrift', reward: 200, check: (r, save) => ((save.hellStats && save.hellStats.headshots) || 0) >= 25 },
  { id: 'shards_1000', title: 'HOARDER', desc: 'Bank 1,000 Lumens in total', reward: 200, check: (r, save) => (save.lifetimeShards || 0) >= 1000 },
];

function dayBefore(dayKey) {
  const d = new Date(`${dayKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** Streak after playing on `today` (UTC key). Bonus shards only on the first run of a new day. */
export function nextStreak(prev, today) {
  const last = prev?.lastDay || null;
  const count = prev?.count || 0;
  if (last === today) return { streak: { count, lastDay: today }, newDay: false, bonus: 0 };
  const continued = last === dayBefore(today);
  const nextCount = continued ? count + 1 : 1;
  return { streak: { count: nextCount, lastDay: today }, newDay: true, bonus: 20 * Math.min(nextCount, 7) };
}

/**
 * Applies XP, level-ups, streak and achievements for a finished run.
 * Returns the updated save fields plus what to show on the summary screen.
 */
export function applyProgression(save, run, today, shardsEarnedThisRun = 0) {
  if (run.mode === 'tutorial') {
    return { save, xpGained: 0, levelUps: [], newAchievements: [], streakBonus: 0, bonusShards: 0 };
  }
  const before = levelFromXp(save.xp || 0);
  const xpGained = xpForRun(run);
  const xp = (save.xp || 0) + xpGained;
  const after = levelFromXp(xp);
  const levelUps = [];
  let bonusShards = 0;
  for (let lv = before.level + 1; lv <= after.level; lv++) {
    const reward = levelUpReward(lv);
    levelUps.push({ level: lv, reward });
    bonusShards += reward;
  }

  const { streak, bonus: streakBonus } = nextStreak(save.streak, today);
  bonusShards += streakBonus;

  const lifetimeShards = (save.lifetimeShards || 0) + shardsEarnedThisRun + bonusShards;
  const unlocked = { ...(save.achievements || {}) };
  const probe = { ...save, streak, lifetimeShards };
  const newAchievements = [];
  for (const a of ACHIEVEMENTS) {
    if (unlocked[a.id]) continue;
    if (a.check(run, probe)) {
      unlocked[a.id] = today;
      newAchievements.push(a);
      bonusShards += a.reward;
    }
  }

  return {
    save: {
      ...save,
      xp,
      level: after.level,
      streak,
      achievements: unlocked,
      lifetimeShards: lifetimeShards + newAchievements.reduce((s, a) => s + a.reward, 0),
    },
    xpGained,
    levelBefore: before,
    levelAfter: after,
    levelUps,
    newAchievements,
    streakBonus,
    bonusShards,
  };
}

export function actNameForDistance(distance) {
  return getActForDistance(distance).name;
}
