export const LANES = [-1, 0, 1];
export const LANE_WIDTH = 2.45;
export const TRACK_HALF_WIDTH = 3.9;

export const PHASE = {
  CYAN: 'cyan',
  MAGENTA: 'magenta',
};

export const ESCALATION = {
  movingStartMeters: 350,
  rearrangeStartMeters: 750,
  phantomHandStartMeters: 1200,
  biomeCycleMeters: 320,
  biomeBlendMeters: 48,
  lethalRatio: 0.8, // 8 out of 10 obstacles are instant-kill; 2 out of 10 deal Hull damage
};

export const PHASE_PALETTES = {
  cyber: {
    id: 'cyber',
    name: 'CYBER',
    cost: 0,
    cyan: {
      core: '#e8ffff',
      primary: '#00f5ff',
      glow: 'rgba(0, 245, 255, 0.72)',
      dark: '#004e66',
      label: 'CYAN',
    },
    magenta: {
      core: '#ffe8fb',
      primary: '#ff2bd6',
      glow: 'rgba(255, 43, 214, 0.72)',
      dark: '#66004f',
      label: 'MAGENTA',
    },
  },
  solar: {
    id: 'solar',
    name: 'SOLAR',
    cost: 0,
    cyan: {
      core: '#fffbe0',
      primary: '#ffd60a',
      glow: 'rgba(255, 214, 10, 0.72)',
      dark: '#664f00',
      label: 'SOLAR',
    },
    magenta: {
      core: '#f3e5ff',
      primary: '#b5179e',
      glow: 'rgba(181, 23, 158, 0.75)',
      dark: '#3c096c',
      label: 'ULTRAVIOLET',
    },
  },
  venom: {
    id: 'venom',
    name: 'VENOM',
    cost: 90,
    cyan: {
      core: '#eaffde',
      primary: '#39ff14',
      glow: 'rgba(57, 255, 20, 0.7)',
      dark: '#0f5200',
      label: 'VENOM',
    },
    magenta: {
      core: '#ffe3e8',
      primary: '#ff2a55',
      glow: 'rgba(255, 42, 85, 0.74)',
      dark: '#660018',
      label: 'CRIMSON',
    },
  },
  frostfire: {
    id: 'frostfire',
    name: 'FROSTFIRE',
    cost: 90,
    cyan: {
      core: '#e5f8ff',
      primary: '#38bdf8',
      glow: 'rgba(56, 189, 248, 0.74)',
      dark: '#0b4a6f',
      label: 'FROST',
    },
    magenta: {
      core: '#fff0e0',
      primary: '#ff6d00',
      glow: 'rgba(255, 109, 0, 0.74)',
      dark: '#662b00',
      label: 'BLAZE',
    },
  },
};

export const PHASE_COLORS = PHASE_PALETTES.cyber;

export function getPhasePalette(paletteId = 'cyber') {
  return PHASE_PALETTES[paletteId] || PHASE_PALETTES.cyber;
}

export const CRAFTS = {
  core: {
    id: 'core',
    name: 'PHOTON CORE',
    tag: 'BALANCED ORB',
    perk: 'Balanced handling & gyro stabilization',
    cost: 0,
    fluxMult: 1.0,
    laneSpringMult: 1.0,
    passivePullRadius: 0,
    closeCallMult: 1.0,
  },
  blade: {
    id: 'blade',
    name: 'NOVA BLADE',
    tag: 'CYBER HOVER-JET',
    perk: '+15% Flux Charge from shards & shatters',
    cost: 0,
    fluxMult: 1.15,
    laneSpringMult: 1.06,
    passivePullRadius: 0,
    closeCallMult: 1.0,
  },
  prism: {
    id: 'prism',
    name: 'PRISM MATRIX',
    tag: 'CRYSTAL OCTAHEDRON',
    perk: 'Passive shard pull field around craft',
    cost: 120,
    fluxMult: 1.05,
    laneSpringMult: 1.0,
    passivePullRadius: 3.6,
    closeCallMult: 1.0,
  },
  wheel: {
    id: 'wheel',
    name: 'VOLT WHEEL',
    tag: 'LIGHT-CYCLE DISC',
    perk: '+28% snappier lane snaps & +20% Close Calls',
    cost: 220,
    fluxMult: 1.0,
    laneSpringMult: 1.28,
    passivePullRadius: 0,
    closeCallMult: 1.2,
  },
};

export const TRAILS = {
  ribbon: { id: 'ribbon', name: 'PLASMA RIBBON', cost: 0 },
  twin: { id: 'twin', name: 'TWIN AFTERBURN', cost: 0 },
  pulse: { id: 'pulse', name: 'PULSE GATES', cost: 80 },
  starlight: { id: 'starlight', name: 'STARLIGHT WAKE', cost: 140 },
  prism: { id: 'prism', name: 'CHROMATIC PRISM', cost: 200 },
};

// 8 Rich Intertwining 3D Terrains / Biomes
export const BIOMES = [
  {
    id: 'neon',
    index: 0,
    name: 'NEON METROPOLIS',
    subtitle: 'OPTICAL HIGHWAY INITIALIZED',
    terrain: 'neon',
    weather: 'none',
    skyTop: '#040210',
    skyMid: '#13072e',
    skyHorizon: '#3c0d59',
    sunTop: '#ffe45e',
    sunBottom: '#ff2bd6',
    deckNear: '#050210',
    deckFar: '#180932',
    gridColor: '#00f5ff',
    railColor: '#00f5ff',
    cityGlow: '#ff2bd6',
    terrainFill: '#120526',
    terrainStroke: '#9d4edd',
    archColor: '#00f5ff',
    fogColor: '#1f0836',
    musicRootHz: 55,
    tempoBpm: 124,
  },
  {
    id: 'snow',
    index: 1,
    name: 'CRYO TUNDRA',
    subtitle: 'SUB-ZERO GLACIER SECTOR — SNOWFALL DETECTED',
    terrain: 'snow',
    weather: 'snow',
    skyTop: '#030b1c',
    skyMid: '#0b2545',
    skyHorizon: '#2a6f97',
    sunTop: '#e0fbff',
    sunBottom: '#72efdd',
    deckNear: '#071424',
    deckFar: '#163554',
    gridColor: '#a8f9ff',
    railColor: '#72efdd',
    cityGlow: '#48cae4',
    terrainFill: '#112a46',
    terrainStroke: '#caf0f8',
    archColor: '#90e0ef',
    fogColor: '#143656',
    musicRootHz: 58.27,
    tempoBpm: 128,
  },
  {
    id: 'desert',
    index: 2,
    name: 'SOLAR DUNES',
    subtitle: 'ARID PYRAMID EXPANSE — THERMAL WINDS',
    terrain: 'desert',
    weather: 'sand',
    skyTop: '#1a0805',
    skyMid: '#4a1808',
    skyHorizon: '#b84a14',
    sunTop: '#fff3b0',
    sunBottom: '#ff6d00',
    deckNear: '#1a0b05',
    deckFar: '#3d1908',
    gridColor: '#ffb703',
    railColor: '#ff9e00',
    cityGlow: '#ffd166',
    terrainFill: '#2f1207',
    terrainStroke: '#ffb703',
    archColor: '#ff9e00',
    fogColor: '#541e09',
    musicRootHz: 61.74,
    tempoBpm: 132,
  },
  {
    id: 'ocean',
    index: 3,
    name: 'ABYSSAL TIDE',
    subtitle: 'BIOLUMINESCENT SEA BRIDGE — SURGE WAVES',
    terrain: 'ocean',
    weather: 'spray',
    skyTop: '#020c1b',
    skyMid: '#052642',
    skyHorizon: '#0077b6',
    sunTop: '#90e0ef',
    sunBottom: '#00b4d8',
    deckNear: '#031322',
    deckFar: '#07304d',
    gridColor: '#00f5d4',
    railColor: '#00bbf9',
    cityGlow: '#00f5d4',
    terrainFill: '#04223b',
    terrainStroke: '#00f5d4',
    archColor: '#00bbf9',
    fogColor: '#063556',
    musicRootHz: 65.41,
    tempoBpm: 135,
  },
  {
    id: 'lava',
    index: 4,
    name: 'MAGMA CALDERA',
    subtitle: 'VOLCANIC CORE RIFT — MOLTEN EMBERS RISING',
    terrain: 'lava',
    weather: 'embers',
    skyTop: '#140205',
    skyMid: '#3b060c',
    skyHorizon: '#9e1919',
    sunTop: '#ffea00',
    sunBottom: '#ff2a00',
    deckNear: '#140406',
    deckFar: '#360a0d',
    gridColor: '#ff5400',
    railColor: '#ff3b30',
    cityGlow: '#ff9e00',
    terrainFill: '#240507',
    terrainStroke: '#ff5400',
    archColor: '#ff3b30',
    fogColor: '#4f0c0f',
    musicRootHz: 69.3,
    tempoBpm: 138,
  },
  {
    id: 'jungle',
    index: 5,
    name: 'BIOLUME CANOPY',
    subtitle: 'NEON RAINFOREST — SPORE DRIFT ACTIVE',
    terrain: 'jungle',
    weather: 'spores',
    skyTop: '#03120c',
    skyMid: '#092e20',
    skyHorizon: '#146b48',
    sunTop: '#d8f3dc',
    sunBottom: '#39ff14',
    deckNear: '#05140d',
    deckFar: '#0e3625',
    gridColor: '#39ff14',
    railColor: '#2ec4b6',
    cityGlow: '#39ff14',
    terrainFill: '#082418',
    terrainStroke: '#52b788',
    archColor: '#39ff14',
    fogColor: '#0d3d29',
    musicRootHz: 73.42,
    tempoBpm: 140,
  },
  {
    id: 'prism',
    index: 6,
    name: 'PRISM CORRIDOR',
    subtitle: 'CRYSTAL DIMENSION — PHASE RESONANCE HIGH',
    terrain: 'prism',
    weather: 'sparks',
    skyTop: '#0b021a',
    skyMid: '#260647',
    skyHorizon: '#6e0f73',
    sunTop: '#ff99f0',
    sunBottom: '#00f5ff',
    deckNear: '#0d031f',
    deckFar: '#270a4a',
    gridColor: '#ff2bd6',
    railColor: '#ff2bd6',
    cityGlow: '#00f5ff',
    terrainFill: '#1c0538',
    terrainStroke: '#e0aaff',
    archColor: '#ff2bd6',
    fogColor: '#36094f',
    musicRootHz: 77.78,
    tempoBpm: 144,
  },
  {
    id: 'void',
    index: 7,
    name: 'VOID SINGULARITY',
    subtitle: 'EVENT HORIZON — MAXIMUM VELOCITY VECTOR',
    terrain: 'void',
    weather: 'warp',
    skyTop: '#010308',
    skyMid: '#051320',
    skyHorizon: '#0d3b46',
    sunTop: '#ffffff',
    sunBottom: '#39ff14',
    deckNear: '#02050a',
    deckFar: '#08222e',
    gridColor: '#39ff14',
    railColor: '#ffffff',
    cityGlow: '#00f5ff',
    terrainFill: '#04101a',
    terrainStroke: '#00f5ff',
    archColor: '#ffffff',
    fogColor: '#07222e',
    musicRootHz: 82.41,
    tempoBpm: 148,
  },
];

// Keep SECTORS alias for compatibility
export const SECTORS = BIOMES;

export const WORLD_THEMES = {
  auto: { id: 'auto', name: 'INTERTWINE', desc: 'Weaves seamlessly across all 8 terrains', cost: 0, fixedBiomeIndex: null },
  neon: { id: 'neon', name: 'NEON CITY', desc: 'Electric synthwave skyline', cost: 0, fixedBiomeIndex: 0 },
  snow: { id: 'snow', name: 'CRYO SNOW', desc: 'Falling snow & ice peaks', cost: 0, fixedBiomeIndex: 1 },
  desert: { id: 'desert', name: 'SOLAR DESERT', desc: 'Golden dunes & pyramids', cost: 0, fixedBiomeIndex: 2 },
  ocean: { id: 'ocean', name: 'ABYSSAL OCEAN', desc: 'Bioluminescent sea waves', cost: 80, fixedBiomeIndex: 3 },
  lava: { id: 'lava', name: 'MAGMA LAVA', desc: 'Molten lava & rising embers', cost: 100, fixedBiomeIndex: 4 },
  jungle: { id: 'jungle', name: 'BIOLUME JUNGLE', desc: 'Neon forest & fireflies', cost: 120, fixedBiomeIndex: 5 },
  void: { id: 'void', name: 'VOID SPACE', desc: 'Event horizon singularity', cost: 160, fixedBiomeIndex: 7 },
};

export const GAME_MODES = {
  endless: {
    id: 'endless',
    name: 'ENDLESS',
    badge: '8/10 LETHAL',
    desc: '3 Hull HP · 8/10 Instant-Kill · Full Story',
    startSpeedBonus: 0,
    scoreMult: 1.0,
    shardMult: 1.0,
    noCrash: false,
    allDamageOnly: false,
    maxHealth: 3,
    startDifficulty: 1,
  },
  survival: {
    id: 'survival',
    name: 'SURVIVAL',
    badge: '4 HP MODE',
    desc: 'Health-Bar Endless · All hits cost 1 HP',
    startSpeedBonus: 0,
    scoreMult: 1.0,
    shardMult: 1.1,
    noCrash: false,
    allDamageOnly: true,
    maxHealth: 4,
    startDifficulty: 1,
  },
  turbo: {
    id: 'turbo',
    name: 'TURBO',
    badge: '1.5x LOOT',
    desc: 'High speed start · 8/10 Lethal · 1.5x Loot',
    startSpeedBonus: 16,
    scoreMult: 1.5,
    shardMult: 1.5,
    noCrash: false,
    allDamageOnly: false,
    maxHealth: 2,
    startDifficulty: 2,
  },
  zen: {
    id: 'zen',
    name: 'ZEN DRIFT',
    badge: 'NO CRASH',
    desc: 'Explore all 8 terrains & story with zero deaths',
    startSpeedBonus: -2,
    scoreMult: 0.75,
    shardMult: 0.85,
    noCrash: true,
    allDamageOnly: false,
    maxHealth: 3,
    startDifficulty: 1,
  },
  daily: {
    id: 'daily',
    name: 'DAILY',
    badge: 'SEEDED',
    desc: 'Identical daily track · 8/10 Lethal',
    startSpeedBonus: 4,
    scoreMult: 1.25,
    shardMult: 1.25,
    noCrash: false,
    allDamageOnly: false,
    maxHealth: 3,
    startDifficulty: 1,
  },
};

export const UPGRADES = {
  flux: {
    id: 'flux',
    name: 'FLUX CAPACITOR',
    desc: '+12% Hyper-Surge charge speed per level',
    maxLevel: 5,
    costs: [60, 120, 200, 320, 480],
  },
  magnet: {
    id: 'magnet',
    name: 'MAGNET CORE',
    desc: '+1.8s Magnet duration & wider pull per level',
    maxLevel: 5,
    costs: [50, 110, 190, 300, 450],
  },
  aegis: {
    id: 'aegis',
    name: 'AEGIS LAUNCH',
    desc: 'Lv1: Start runs with Shield · Lv2+: +1 Max Hull HP',
    maxLevel: 3,
    costs: [120, 260, 440],
  },
  score: {
    id: 'score',
    name: 'OVERCLOCK SCORE',
    desc: '+10% total score bonus per level',
    maxLevel: 5,
    costs: [75, 150, 240, 360, 520],
  },
};

export const POWERUP_SPECS = {
  shield: { id: 'shield', label: 'AEGIS SHIELD', color: '#39ff14' },
  magnet: { id: 'magnet', label: 'SHARD MAGNET', color: '#ffe066' },
  chrono: { id: 'chrono', label: 'CHRONO SLOW', color: '#38bdf8' },
  multiplier: { id: 'multiplier', label: '2X OVERCLOCK', color: '#ff6d00' },
  ghost: { id: 'ghost', label: 'SPECTRAL GHOST', color: '#c77dff' },
  repair: { id: 'repair', label: 'NANO REPAIR', color: '#ff4d8d' },
};

export const QUALITY_PRESETS = {
  ultra: {
    id: 'ultra',
    name: 'ULTRA HD',
    maxDpr: 1.5,
    reflections: true,
    mountains: true,
    arches: true,
    weather: true,
    shadowGlow: false,
    maxParticles: 96,
  },
  high: {
    id: 'high',
    name: 'HIGH',
    maxDpr: 1.25,
    reflections: true,
    mountains: true,
    arches: true,
    weather: true,
    shadowGlow: false,
    maxParticles: 64,
  },
  eco: {
    id: 'eco',
    name: 'BATTERY',
    maxDpr: 1.0,
    reflections: false,
    mountains: false,
    arches: false,
    weather: false,
    shadowGlow: false,
    maxParticles: 36,
  },
};

// Base speed scales smoothly from 130 km/h up to 350 km/h (83.33 u/s * 4.2 = 350 km/h)!
export const PHYSICS = {
  orbRadius: 0.56,
  standingHeight: 1.12,
  duckHeight: 0.48,
  laneSpring: 19,
  jumpVelocity: 17.6,
  gravity: -49,
  slamVelocity: -42,
  coyoteTime: 0.11,
  jumpBufferTime: 0.14,
  duckDuration: 0.58,
  spawnZ: 168,
  despawnZ: -14,
  speedToKmh: 4.2,
  baseSpeed: 31,          // ~130 km/h start
  maxSpeed: 83.34,        // 350 km/h max base speed!
  speedAccelPerMeter: 0.024, // smoothly hits 350 km/h around ~2180m!
  hyperSurgeSpeedBonus: 14,
  hyperSurgeDuration: 5.5,
  boostPadSpeedBonus: 11,
  boostPadDuration: 1.5,
  shieldInvulnDuration: 1.4,
  damageInvulnDuration: 1.35,
  magnetDuration: 8.5,
  magnetRadius: 11.5,
  chronoDuration: 6.0,
  chronoTimeScale: 0.62,
  doubleScoreDuration: 9.0,
  ghostDuration: 5.5,
};

export const SCORING = {
  distancePointsPerMeter: 1.2,
  shardBasePoints: 25,
  phaseShatterPoints: 150,
  closeCallPoints: 75,
  boostPadPoints: 100,
  comboThresholds: [0, 6, 15, 28],
  comboMultipliers: [1, 2, 4, 8],
  comboDecaySeconds: 4.5,
  fluxPerShard: 4.2,
  fluxPerShatter: 17,
  fluxPerCloseCall: 11,
  fluxPerBoostPad: 15,
  fluxMax: 100,
};

export const OBSTACLE_SPECS = {
  pillar: {
    width: 1.65,
    depth: 1.45,
    height: 3.7,
    bottomY: 0,
    color: '#ff3864',
    accent: '#ff9a3c',
  },
  barrier: {
    width: 2.05,
    depth: 0.9,
    height: 1.2,
    bottomY: 0,
    color: '#ff8c24',
    accent: '#ffe066',
  },
  beam: {
    width: 2.25,
    depth: 1.15,
    height: 2.0,
    bottomY: 0.92,
    color: '#ff2b6e',
    accent: '#ff70c8',
  },
  phaseGate: {
    width: 2.25,
    depth: 0.85,
    height: 3.5,
    bottomY: 0,
  },
  drone: {
    width: 1.45,
    depth: 1.2,
    height: 1.35,
    bottomY: 0.2,
    color: '#ff4d4d',
    accent: '#ffd166',
  },
  gap: {
    width: 2.25,
    depth: 5.6,
    height: 0.2,
    bottomY: -0.2,
    color: '#ff2255',
    accent: '#ffaa33',
  },
  boostPad: {
    width: 2.1,
    depth: 4.4,
    height: 0.1,
    bottomY: 0,
    color: '#00f5ff',
    accent: '#39ff14',
  },
};

export function getBiomeStateForDistance(distanceMeters, fixedBiomeIndex = null) {
  if (fixedBiomeIndex !== null && BIOMES[fixedBiomeIndex]) {
    const b = BIOMES[fixedBiomeIndex];
    return { current: b, next: b, blend: 0, index: fixedBiomeIndex };
  }
  const cycle = ESCALATION.biomeCycleMeters;
  const rawIdx = Math.floor(distanceMeters / cycle);
  const idx = rawIdx % BIOMES.length;
  const nextIdx = (idx + 1) % BIOMES.length;
  const within = distanceMeters % cycle;
  const blendStart = cycle - ESCALATION.biomeBlendMeters;
  const blend = within > blendStart ? (within - blendStart) / ESCALATION.biomeBlendMeters : 0;
  return {
    current: BIOMES[idx],
    next: BIOMES[nextIdx],
    blend: Math.max(0, Math.min(1, blend)),
    index: idx,
  };
}

export function getSectorForDistance(distanceMeters) {
  return getBiomeStateForDistance(distanceMeters).current;
}

export function getTodayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailySeed(dateKey = getTodayKey()) {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function laneToX(lane) {
  return lane * LANE_WIDTH;
}
