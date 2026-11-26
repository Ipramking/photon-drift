export const MISSION_CATALOG = [
  {
    id: 'shards_25',
    title: 'SHARD HARVEST',
    desc: 'Collect 25 shards across runs',
    stat: 'shards',
    target: 25,
    reward: 50,
    singleRun: false,
  },
  {
    id: 'distance_350',
    title: 'HORIZON SPRINT',
    desc: 'Travel 3 km in a single run',
    stat: 'distance',
    target: 3000,
    reward: 65,
    singleRun: true,
  },
  {
    id: 'close_calls_4',
    title: 'RAZOR EDGE',
    desc: 'Pull off 4 Close Calls or Clean Leaps',
    stat: 'closeCalls',
    target: 4,
    reward: 70,
    singleRun: false,
  },
  {
    id: 'boost_pads_3',
    title: 'VELOCITY SURGE',
    desc: 'Hit 3 Neon Boost Pads',
    stat: 'boostPads',
    target: 3,
    reward: 60,
    singleRun: false,
  },
  {
    id: 'hyper_1',
    title: 'OVERDRIVE CORE',
    desc: 'Activate Hyper-Surge once',
    stat: 'hyperTriggers',
    target: 1,
    reward: 90,
    singleRun: false,
  },
  {
    id: 'distance_850',
    title: 'SECTOR RUNNER',
    desc: 'Travel 10 km in a single run',
    stat: 'distance',
    target: 10000,
    reward: 110,
    singleRun: true,
  },
  {
    id: 'shards_80',
    title: 'NEON MAGNET',
    desc: 'Collect 80 shards across runs',
    stat: 'shards',
    target: 80,
    reward: 100,
    singleRun: false,
  },
  {
    id: 'combo_12',
    title: 'FLOW STATE',
    desc: 'Reach a 12x Combo in one run',
    stat: 'maxCombo',
    target: 12,
    reward: 95,
    singleRun: true,
  },
  {
    id: 'phase_breaks_4',
    title: 'PRISM BREAKER',
    desc: 'Shatter 4 Phase Gates (they appear after 4 minutes)',
    stat: 'phaseBreaks',
    target: 4,
    reward: 80,
    singleRun: false,
  },
];

export function createInitialMissions() {
  return MISSION_CATALOG.slice(0, 3).map((m) => ({
    id: m.id,
    progress: 0,
    completed: false,
  }));
}

export function getMissionSpec(id) {
  return MISSION_CATALOG.find((m) => m.id === id) || MISSION_CATALOG[0];
}

/**
 * Evaluates run stats against active missions, returns updated mission slots,
 * newly completed missions, and total bonus shard payout.
 */
export function applyRunToMissions(activeMissions, runSummary, completedHistory = []) {
  const historySet = new Set(completedHistory);
  const completedNow = [];
  let bonusShards = 0;

  const updated = activeMissions.map((slot) => {
    const spec = getMissionSpec(slot.id);
    const value = Number(runSummary[spec.stat] || 0);
    const nextProgress = spec.singleRun
      ? Math.max(slot.progress, value)
      : slot.progress + value;

    if (nextProgress >= spec.target) {
      completedNow.push(spec);
      bonusShards += spec.reward;
      historySet.add(spec.id);
      return { id: slot.id, progress: spec.target, completed: true };
    }
    return { id: slot.id, progress: nextProgress, completed: false };
  });

  // Rotate completed slots to fresh missions
  const activeIds = new Set(updated.filter((m) => !m.completed).map((m) => m.id));
  const rotated = updated.map((slot) => {
    if (!slot.completed) return slot;
    const candidate =
      MISSION_CATALOG.find((m) => !activeIds.has(m.id) && !historySet.has(m.id)) ||
      MISSION_CATALOG.find((m) => !activeIds.has(m.id)) ||
      MISSION_CATALOG[0];
    activeIds.add(candidate.id);
    return { id: candidate.id, progress: 0, completed: false };
  });

  return {
    missions: rotated,
    completedNow,
    bonusShards,
    completedHistory: Array.from(historySet),
  };
}
