export const LANES = [-1, 0, 1];
export const LANE_WIDTH = 2.45;
export const TRACK_HALF_WIDTH = 3.9;

export const PHASE = {
  CYAN: 'cyan',
  MAGENTA: 'magenta',
};

// Run timeline in minutes of nominal running (owner's pacing, 2026-11-26).
// Converted to metres with the nominal speed curve below, so content unlocks by
// distance (Daily stays identical for everyone) but lands at these run times.
export const RUN_TIMELINE = {
  slalom: 0.75,
  jumpThenDuck: 1.0,
  pits: 1.5,
  trains: 2.5, // parked light-trains (static, Act 0)
  phase: 4, // first colour gates
  phaseSplit: 5.5,
  phaseWall: 7,
  phaseDouble: 8.5,
  motion: 10, // moving obstacles (sliders first)
  rooftops: 10.25, // ramps up onto train roofs
  oncoming: 10.75, // oncoming light-trains
  drones: 11,
  traffic: 11.5, // hover-cars that change lanes (indicators first)
  gauntlet: 12,
  rearrange: 13,
  glitch: 16, // glitch traps (milestone M5)
  swing: 16.5, // neon swing arms
  popups: 17, // pop-up pillars
  hands: 20, // the Architect's Hands (grab and place, slam)
  handFlick: 21, // troll: flicks a shard line away
  handSweep: 22, // a hand sweeps across all lanes
  fingerWall: 24, // both hands form a wall with one gap
  handPinch: 26, // squeezes the road to two lanes
  collapse: 25, // the neon road breaks into falling slabs (M9)
  deep: 30, // deepest effects (milestone M5)
  encounters: 30.5, // Architect Encounters: 20 s set pieces, one every 90 s
  chaos: 35, // everything mixed at random
};

export const ACTS = [
  { id: 'warmup', name: 'WARM-UP', minute: 0, subtitle: 'DODGE · JUMP · SLIDE' },
  { id: 'phase', name: 'PHASE', minute: RUN_TIMELINE.phase, subtitle: 'COLOUR GATES AHEAD — MATCH YOUR PHASE' },
  { id: 'motion', name: 'MOTION', minute: RUN_TIMELINE.motion, subtitle: 'THE ROAD STARTS TO MOVE' },
  { id: 'glitch', name: 'GLITCH', minute: RUN_TIMELINE.glitch, subtitle: 'THE ARCHITECT STARTS TO CHEAT' },
  { id: 'hands', name: 'THE HANDS', minute: RUN_TIMELINE.hands, subtitle: 'THE ARCHITECT REACHES IN' },
  { id: 'deep', name: 'DEEP DRIFT', minute: RUN_TIMELINE.deep, subtitle: 'NOTHING IS WHERE IT SHOULD BE' },
  { id: 'chaos', name: 'CHAOS', minute: RUN_TIMELINE.chaos, subtitle: 'EVERYTHING, ALL AT ONCE' },
];

// Nominal speed curve: [run seconds, km/h]. Fast climb to 300 km/h in 45 s,
// then a slow climb for the whole 35-minute arc, capped at 500 km/h.
export const SPEED_CURVE_KMH = [
  [0, 150],
  [45, 300],
  [240, 340],
  [600, 390],
  [960, 430],
  [1200, 455],
  [1800, 490],
  [2100, 500],
];

// Seconds between decisions ("tempo"), by run minute. Never below 0.55 s.
export const BEAT_SECONDS_BY_MINUTE = [
  [0, 0.72],
  [4, 0.66],
  [10, 0.62],
  [20, 0.58],
  [30, 0.56],
  [35, 0.55],
];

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
    name: 'PHOTON DECK',
    tag: 'STREET SKATEBOARD',
    perk: 'Balanced handling & gyro stabilization',
    cost: 0,
    fluxMult: 1.0,
    laneSpringMult: 1.0,
    passivePullRadius: 0,
    closeCallMult: 1.0,
  },
  blade: {
    id: 'blade',
    name: 'NOVA CRUISER',
    tag: 'BAMBOO LONGBOARD',
    perk: '+15% Flux Charge from Lumens & shatters',
    cost: 0,
    fluxMult: 1.15,
    laneSpringMult: 1.06,
    passivePullRadius: 0,
    closeCallMult: 1.0,
  },
  prism: {
    id: 'prism',
    name: 'PRISM HOVER',
    tag: 'MAG-LEV HOVERBOARD',
    perk: 'Passive Lumen pull field around craft',
    cost: 120,
    fluxMult: 1.05,
    laneSpringMult: 1.0,
    passivePullRadius: 3.6,
    closeCallMult: 1.0,
  },
  wheel: {
    id: 'wheel',
    name: 'VOLT CARVER',
    tag: 'ELECTRIC SKATEBOARD',
    perk: '+28% snappier lane snaps & +20% Close Calls',
    cost: 220,
    fluxMult: 1.0,
    laneSpringMult: 1.28,
    passivePullRadius: 0,
    closeCallMult: 1.2,
  },
};

// Human runners (GAME-DESIGN §6, milestone M3). Each carries one of the 1.x craft perks;
// the crafts themselves become Drift Board skins.
export const RUNNERS = {
  kai: { id: 'kai', name: 'KAI VEGA', bioUnlock: null, bio: 'A night courier who was mid-delivery when the Architect folded the roads. Kai never stopped running, so Kai never faded. Archive-09 picked the only light still moving.', role: 'Courier, the hero', perk: 'Balanced in every way', perkCraft: 'core', body: 'male', skin: 'dark', hair: 'hair_buzzed', hairTint: '#1c1410', cost: 0 },
  dez: { id: 'dez', name: 'DEZ OKAFOR', bioUnlock: 'ch06_the_faded', bio: 'Built engines in the south docks and raced the harbour loop for money. When the Drift closed, she stripped her bike for a board and kept going. She swears she can hear the Architect breathing in the rails.', role: 'Street racer and mechanic from the south docks', perk: '+15% flux charge', perkCraft: 'blade', body: 'female', skin: 'dark', hair: 'hair_buns', hairTint: '#140d0a', cost: 0 },
  rio: { id: 'rio', name: 'RIO TANAKA', bioUnlock: 'ch06_the_faded', bio: 'Ran rooftops for fun before the city ran on light. Rio reads a road like a wall: every edge is a step. Rio was halfway faded when Archive-09 pulled him back.', role: 'Parkour artist', perk: 'Snappier lane changes, +20% close calls', perkCraft: 'wheel', body: 'male', skin: 'light', hair: 'hair_simpleparted', hairTint: '#0f0c0b', cost: 220 },
  mira: { id: 'mira', name: 'MIRA SOL', bioUnlock: 'ch06_the_faded', bio: "A city-grid hacker who once rerouted a whole district's lights to spell her name. She knows the Architect's code better than anyone, which is why it fears her.", role: 'Hacker who bends light', perk: 'Pulls nearby Lumens in', perkCraft: 'prism', body: 'female', skin: 'light', hair: 'hair_long', hairTint: '#3a1d12', cost: 120 },
  echo: { id: 'echo', name: 'ECHO', bioUnlock: 'ch11_echo', bio: 'The version of you that stopped running. Echo remembers every run you never finished. Freed at 35:00, Echo runs beside you now, glitching at the edges.', role: 'The you that stopped running', perk: 'Balanced · unlocked by the story at 35:00', perkCraft: 'core', body: 'male', skin: 'dark', hair: 'hair_buzzed', hairTint: '#3b2a5a', cost: 0, storyUnlock: 'ch11_echo', glitch: true },
};

// Dressing room (outfits are painted onto the body by the runner shader).
// Skin tones reuse the light/dark body textures with a tint; swatch is the UI colour.
export const SKIN_TONES = [
  { id: 't1', texture: 'light', tint: '#fff4ee', swatch: '#f3d9c9' },
  { id: 't2', texture: 'light', tint: '#ffffff', swatch: '#e6c2a5' },
  { id: 't3', texture: 'light', tint: '#d9ad8c', swatch: '#c79470' },
  { id: 't4', texture: 'dark', tint: '#ffd9c2', swatch: '#9a6745' },
  { id: 't5', texture: 'dark', tint: '#ffffff', swatch: '#774a2f' },
  { id: 't6', texture: 'dark', tint: '#a88f82', swatch: '#4a2d1e' },
];
export const OUTFIT_COLORS = ['#14161f', '#2a2f3d', '#7a7f8c', '#e8eef8', '#1b2a4a', '#0f3b45', '#3a0f2e', '#4b2a6b', '#5a1f1f', '#3c4a2c', '#f2b13c', '#2a4f8f'];
export const ACCENT_COLORS = ['#00f5ff', '#ff2bd6', '#39ff14', '#ffd166', '#c77dff', '#ff6d00', '#ff2b55', '#ffffff'];
export const HAIR_COLORS = ['#0f0c0b', '#1c1410', '#3a1d12', '#6b3e1f', '#b07a43', '#d9c08a', '#e8e8e8', '#ff2bd6', '#00c2d1', '#7a3cff'];
export const HAIR_STYLES = [
  { id: 'hair_buzzed', name: 'BUZZED' },
  { id: 'hair_simpleparted', name: 'PARTED' },
  { id: 'hair_buns', name: 'BUNS' },
  { id: 'hair_long', name: 'LONG' },
  { id: 'none', name: 'NONE' },
];
export const OUTFIT_STYLE_OPTIONS = {
  sleeve: [{ id: 0, name: 'NONE' }, { id: 1, name: 'SHORT' }, { id: 2, name: 'LONG' }],
  pants: [{ id: 0, name: 'SHORTS' }, { id: 1, name: 'LONG' }],
  pattern: [{ id: 0, name: 'PLAIN' }, { id: 1, name: 'PANELS' }, { id: 2, name: 'STRIPES' }, { id: 3, name: 'CAMO' }],
};
// Runner gear (M11): built in code (src/render3d/gear.js), bought with Lumens, coloured per runner.
export const GEAR_ITEMS = {
  cap: { id: 'cap', slot: 'head', name: 'STREET CAP', cost: 90 },
  beanie: { id: 'beanie', slot: 'head', name: 'BEANIE', cost: 70, hidesHair: true },
  helmet: { id: 'helmet', slot: 'head', name: 'RACE HELMET', cost: 240, hidesHair: true },
  headphones: { id: 'headphones', slot: 'head', name: 'HEADPHONES', cost: 150 },
  shades: { id: 'shades', slot: 'face', name: 'SHADES', cost: 80 },
  visor: { id: 'visor', slot: 'face', name: 'CYBER VISOR', cost: 180 },
  mask: { id: 'mask', slot: 'face', name: 'RUNNER MASK', cost: 120 },
  backpack: { id: 'backpack', slot: 'back', name: 'BACKPACK', cost: 110 },
  jetpack: { id: 'jetpack', slot: 'back', name: 'JETPACK', cost: 320 },
  cape: { id: 'cape', slot: 'back', name: 'CAPE', cost: 260 },
  // Hell Ground rewards (M12): not for sale
  crown: { id: 'crown', slot: 'head', name: 'ASHEN CROWN', cost: null, reward: 'tower50' },
  halo: { id: 'halo', slot: 'head', name: 'HALO OF THE SUMMIT', cost: null, reward: 'tower100' },
  wings: { id: 'wings', slot: 'back', name: 'WINGS OF LIGHT', cost: null, reward: 'tower100' },
};
export const TOWER_REWARDS = {
  50: { weapons: ['infernal'], gear: ['crown'], title: 'ASHBORN' },
  100: { weapons: ['lightbringer'], gear: ['halo', 'wings'], title: 'LIGHTBRINGER' },
};
// Face paint (2026-11-30): drawn on the face by the runner shader (code = design number there).
export const FACE_PAINTS = {
  none: { id: 'none', name: 'NONE', code: 0, cost: 0 },
  eyeblack: { id: 'eyeblack', name: 'EYE BLACK', code: 1, cost: 0, color: '#111111' },
  stripes: { id: 'stripes', name: 'WAR STRIPES', code: 2, cost: 0, color: '#d62828' },
  mask: { id: 'mask', name: 'BANDIT MASK', code: 3, cost: 120, color: '#111111' },
  star: { id: 'star', name: 'STAR', code: 6, cost: 140, color: '#ffd23a' },
  glitter: { id: 'glitter', name: 'GLITTER', code: 7, cost: 160, color: '#ff2bd6' },
  tiger: { id: 'tiger', name: 'TIGER', code: 4, cost: 180, color: '#111111' },
  naija: { id: 'naija', name: 'GREEN WHITE GREEN', code: 8, cost: 200, color: '#008751', fixedColor: true },
  split: { id: 'split', name: 'HALF FACE', code: 9, cost: 220, color: '#d62828' },
  circuit: { id: 'circuit', name: 'NEON CIRCUIT', code: 5, cost: 260, color: '#00f5ff' },
  skull: { id: 'skull', name: 'SKULL', code: 10, cost: 300, color: '#f4f4f4' },
};
export const PAINT_COLORS = ['#111111', '#f4f4f4', '#d62828', '#ff7a1a', '#ffd23a', '#39ff14', '#00f5ff', '#2a6fd6', '#ff2bd6', '#7a3cff'];

// Emotes (2026-11-30): clips from the CC0 animation packs. loop clips play for seconds, the rest once.
export const EMOTES = [
  { id: 'dance', name: 'DANCE', cost: 0, loop: true, seconds: 3.2 },
  { id: 'yes', name: 'YES!', cost: 0 },
  { id: 'no', name: 'NO WAY', cost: 0, loop: true, seconds: 2.5 },
  { id: 'shout', name: 'HEY!', cost: 0 },
  { id: 'talk', name: 'CHAT', cost: 90, loop: true, seconds: 2.9 },
  { id: 'phone', name: 'ON THE PHONE', cost: 120, loop: true, seconds: 2.9 },
  { id: 'sip', name: 'SIP', cost: 120 },
  { id: 'pointUp', name: 'TO THE SKY', cost: 140, loop: true, seconds: 2.0 },
  { id: 'throw', name: 'THROW', cost: 150 },
  { id: 'magic', name: 'MAGIC', cost: 180, seconds: 1.3 },
  { id: 'strut', name: 'STRUT', cost: 180, loop: true, seconds: 2.7 },
  { id: 'ninja', name: 'NINJA', cost: 220, loop: true, seconds: 2.4 },
  { id: 'zombie', name: 'ZOMBIE', cost: 240, loop: true, seconds: 2.7 },
  { id: 'getUp', name: 'NAP TIME', cost: 260 },
];
export const EMOTE_BY_ID = Object.fromEntries(EMOTES.map((e) => [e.id, e]));

export const GEAR_SLOTS = [
  { id: 'head', name: 'HEAD' },
  { id: 'face', name: 'FACE' },
  { id: 'back', name: 'BACK' },
];
const OUTFIT_BASE = {
  head: 'none', face: 'none', back: 'none', gearColor: '#1b1d24', paint: 'none', paintColor: '#111111',
  sleeve: 2, pants: 1, gloves: false, boots: false, collar: false, pattern: 1,
  top: '#1b2a4a', bottom: '#14161f', shoes: '#e8eef8', gloveColor: '#14161f', accent: '#00f5ff',
  hair: 'hair_buzzed', hairColor: '#1c1410', skin: 't5',
};
const RUNNER_OUTFITS = {
  kai: { collar: true, top: '#2a4f8f', bottom: '#2a2f3d', shoes: '#e8eef8', accent: '#00f5ff', hair: 'hair_buzzed', hairColor: '#1c1410', skin: 't5' },
  dez: { gloves: true, boots: true, pattern: 2, top: '#3a0f2e', bottom: '#3a0f2e', shoes: '#14161f', gloveColor: '#14161f', accent: '#ff2bd6', hair: 'hair_buns', hairColor: '#0f0c0b', skin: 't6' },
  rio: { sleeve: 1, pattern: 3, top: '#3c4a2c', bottom: '#2a2f3d', shoes: '#f2b13c', accent: '#39ff14', hair: 'hair_simpleparted', hairColor: '#0f0c0b', skin: 't2' },
  mira: { gloves: true, boots: true, collar: true, top: '#e8eef8', bottom: '#4b2a6b', shoes: '#4b2a6b', gloveColor: '#4b2a6b', accent: '#c77dff', hair: 'hair_long', hairColor: '#3a1d12', skin: 't1' },
  echo: { collar: true, top: '#4b2a6b', bottom: '#4b2a6b', shoes: '#4b2a6b', accent: '#c77dff', hair: 'hair_buzzed', hairColor: '#7a3cff', skin: 't5' },
};
export function defaultOutfit(runnerId) {
  return { ...OUTFIT_BASE, ...(RUNNER_OUTFITS[runnerId] || {}) };
}
const HEX = /^#[0-9a-f]{6}$/i;
/** Cleans a saved outfit: unknown keys dropped, bad values replaced by the runner default. */
export function sanitizeOutfit(runnerId, o = {}) {
  const d = defaultOutfit(runnerId);
  const pick = (v, ok) => (ok(v) ? v : undefined);
  const out = { ...d };
  for (const k of ['top', 'bottom', 'shoes', 'gloveColor', 'accent', 'hairColor', 'gearColor', 'paintColor']) out[k] = pick(o[k], (v) => typeof v === 'string' && HEX.test(v)) ?? d[k];
  out.paint = FACE_PAINTS[o.paint] ? o.paint : 'none';
  for (const slot of ['head', 'face', 'back']) out[slot] = GEAR_ITEMS[o[slot]] && GEAR_ITEMS[o[slot]].slot === slot ? o[slot] : 'none';
  for (const k of ['gloves', 'boots', 'collar']) out[k] = typeof o[k] === 'boolean' ? o[k] : d[k];
  out.sleeve = [0, 1, 2].includes(o.sleeve) ? o.sleeve : d.sleeve;
  out.pants = [0, 1].includes(o.pants) ? o.pants : d.pants;
  out.pattern = [0, 1, 2, 3].includes(o.pattern) ? o.pattern : d.pattern;
  out.hair = HAIR_STYLES.some((h) => h.id === o.hair) ? o.hair : d.hair;
  out.skin = SKIN_TONES.some((t) => t.id === o.skin) ? o.skin : d.skin;
  return out;
}

// Board ride (GAME-DESIGN §13): double-tap to ride the Drift Board; it absorbs one hit.
export const BOARD_RIDE = { seconds: 10, startCharges: 3, maxCharges: 9, price: 60 };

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
    name: 'NEON LUMEN',
    subtitle: 'HOME CITY AT MIDNIGHT — THE ROADS NEVER END',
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
  {
    id: 'market',
    index: 8,
    name: 'RAINLIGHT MARKET',
    subtitle: "NIGHT MARKET UNDER NEON RAIN — WATCH THE TRAFFIC",
    terrain: 'market',
    weather: 'rain',
    skyTop: '#05030f',
    skyMid: '#1a0b2e',
    skyHorizon: '#6b1d5c',
    sunTop: '#ffd166',
    sunBottom: '#ff5e8a',
    deckNear: '#07050f',
    deckFar: '#1c1030',
    gridColor: '#ff5e8a',
    railColor: '#ffb000',
    cityGlow: '#00e5ff',
    terrainFill: '#140a24',
    terrainStroke: '#ff5e8a',
    archColor: '#ffb000',
    fogColor: '#241035',
    musicRootHz: 56.6,
    tempoBpm: 126,
  },
  {
    id: 'sakura',
    index: 9,
    name: 'SAKURA PASS',
    subtitle: "NEON BLOSSOM MOUNTAIN ROAD — PETALS ON THE WIND",
    terrain: 'sakura',
    weather: 'petals',
    skyTop: '#0a0418',
    skyMid: '#2b0d3d',
    skyHorizon: '#c2457a',
    sunTop: '#ffe1f0',
    sunBottom: '#ff6fae',
    deckNear: '#0c0512',
    deckFar: '#2a1030',
    gridColor: '#ff9ecf',
    railColor: '#ff6fae',
    cityGlow: '#ffb3d9',
    terrainFill: '#1d0a26',
    terrainStroke: '#ff9ecf',
    archColor: '#ffb3d9',
    fogColor: '#2e0f33',
    musicRootHz: 63.5,
    tempoBpm: 130,
  },
  {
    id: 'canyon',
    index: 10,
    name: 'RUST CANYON',
    subtitle: "RED ROCK AND CHROME MESAS — DUST DEVILS AHEAD",
    terrain: 'canyon',
    weather: 'dust',
    skyTop: '#12040a',
    skyMid: '#3d0f12',
    skyHorizon: '#c4471f',
    sunTop: '#ffd29a',
    sunBottom: '#ff5a1f',
    deckNear: '#120605',
    deckFar: '#33120c',
    gridColor: '#ff8a4c',
    railColor: '#ffb36b',
    cityGlow: '#ff5a1f',
    terrainFill: '#2a0d08',
    terrainStroke: '#ff8a4c',
    archColor: '#ffd29a',
    fogColor: '#3a1410',
    musicRootHz: 67.4,
    tempoBpm: 134,
  },
  {
    id: 'storm',
    index: 11,
    name: 'STORM SPIRE',
    subtitle: "A SKY-HIGHWAY THROUGH THE THUNDERHEADS",
    terrain: 'storm',
    weather: 'rain',
    skyTop: '#02040c',
    skyMid: '#0c1530',
    skyHorizon: '#3a4f80',
    sunTop: '#e8f0ff',
    sunBottom: '#7aa2ff',
    deckNear: '#04060f',
    deckFar: '#121c38',
    gridColor: '#9ec5ff',
    railColor: '#c8dcff',
    cityGlow: '#7aa2ff',
    terrainFill: '#0d1428',
    terrainStroke: '#9ec5ff',
    archColor: '#c8dcff',
    fogColor: '#141d38',
    musicRootHz: 71.3,
    tempoBpm: 139,
  },
  {
    id: 'mirror',
    index: 12,
    name: 'MIRROR FLATS',
    subtitle: "AN ENDLESS SALT MIRROR — WHERE DOES THE SKY END?",
    terrain: 'mirror',
    weather: 'none',
    skyTop: '#0b1020',
    skyMid: '#2a3550',
    skyHorizon: '#b8c4e0',
    sunTop: '#ffffff',
    sunBottom: '#cfd8ff',
    deckNear: '#1a2033',
    deckFar: '#a9b4d0',
    gridColor: '#ffffff',
    railColor: '#e6ecff',
    cityGlow: '#cfd8ff',
    terrainFill: '#8d98b8',
    terrainStroke: '#ffffff',
    archColor: '#ffffff',
    fogColor: '#b8c4e0',
    musicRootHz: 75.6,
    tempoBpm: 141,
  },
  {
    id: 'inverted',
    index: 13,
    name: 'INVERTED LUMEN',
    subtitle: "YOUR CITY, HANGING OVERHEAD — DON'T LOOK UP",
    terrain: 'inverted',
    weather: 'sparks',
    skyTop: '#13072e',
    skyMid: '#3c0d59',
    skyHorizon: '#040210',
    sunTop: '#ff2bd6',
    sunBottom: '#ffe45e',
    deckNear: '#050210',
    deckFar: '#180932',
    gridColor: '#ff2bd6',
    railColor: '#ff2bd6',
    cityGlow: '#00f5ff',
    terrainFill: '#120526',
    terrainStroke: '#00f5ff',
    archColor: '#ff2bd6',
    fogColor: '#0d0420',
    musicRootHz: 77.8,
    tempoBpm: 142,
  },
  {
    id: 'kaleido',
    index: 14,
    name: 'KALEIDO RIFT',
    subtitle: "A SPINNING KALEIDOSCOPE — TRUST THE GATES, NOT YOUR EYES",
    terrain: 'kaleido',
    weather: 'warp',
    skyTop: '#06020f',
    skyMid: '#200a40',
    skyHorizon: '#4b1d8f',
    sunTop: '#7cffcb',
    sunBottom: '#ff2bd6',
    deckNear: '#08030f',
    deckFar: '#1e0b3a',
    gridColor: '#7cffcb',
    railColor: '#c77dff',
    cityGlow: '#7cffcb',
    terrainFill: '#1a0833',
    terrainStroke: '#7cffcb',
    archColor: '#c77dff',
    fogColor: '#1d0a38',
    musicRootHz: 82.4,
    tempoBpm: 144,
  },
  {
    id: 'glitch',
    index: 15,
    name: 'GLITCH CORE',
    subtitle: "THE DRIFT IS BREAKING — MISSING PIECES, BAD DATA",
    terrain: 'glitch',
    weather: 'glitch',
    skyTop: '#000000',
    skyMid: '#0a0a12',
    skyHorizon: '#1f1f3a',
    sunTop: '#39ff14',
    sunBottom: '#ff2b55',
    deckNear: '#020203',
    deckFar: '#10101c',
    gridColor: '#39ff14',
    railColor: '#ff2b55',
    cityGlow: '#39ff14',
    terrainFill: '#08080f',
    terrainStroke: '#39ff14',
    archColor: '#ff2b55',
    fogColor: '#0b0b14',
    musicRootHz: 87.3,
    tempoBpm: 146,
  },
];

// Keep SECTORS alias for compatibility
export const SECTORS = BIOMES;

export const WORLD_THEMES = {
  auto: { id: 'auto', name: 'INTERTWINE', desc: 'Weaves through all 16 sectors, calm to deep', cost: 0, fixedBiomeIndex: null },
  neon: { id: 'neon', name: 'NEON CITY', desc: 'Electric synthwave skyline', cost: 0, fixedBiomeIndex: 0 },
  snow: { id: 'snow', name: 'CRYO SNOW', desc: 'Falling snow & ice peaks', cost: 0, fixedBiomeIndex: 1 },
  desert: { id: 'desert', name: 'SOLAR DESERT', desc: 'Golden dunes & pyramids', cost: 0, fixedBiomeIndex: 2 },
  ocean: { id: 'ocean', name: 'ABYSSAL OCEAN', desc: 'Bioluminescent sea waves', cost: 80, fixedBiomeIndex: 3 },
  lava: { id: 'lava', name: 'MAGMA LAVA', desc: 'Molten lava & rising embers', cost: 100, fixedBiomeIndex: 4 },
  jungle: { id: 'jungle', name: 'BIOLUME JUNGLE', desc: 'Neon forest & fireflies', cost: 120, fixedBiomeIndex: 5 },
  void: { id: 'void', name: 'VOID SPACE', desc: 'Event horizon singularity', cost: 160, fixedBiomeIndex: 7 },
  prism: { id: 'prism', name: 'PRISM CORRIDOR', desc: 'Crystal dimension', cost: 140, fixedBiomeIndex: 6 },
  market: { id: 'market', name: 'RAINLIGHT MARKET', desc: 'Night market in neon rain', cost: 90, fixedBiomeIndex: 8 },
  sakura: { id: 'sakura', name: 'SAKURA PASS', desc: 'Blossom mountain road', cost: 110, fixedBiomeIndex: 9 },
  canyon: { id: 'canyon', name: 'RUST CANYON', desc: 'Red rock & chrome mesas', cost: 110, fixedBiomeIndex: 10 },
  storm: { id: 'storm', name: 'STORM SPIRE', desc: 'Highway through thunderheads', cost: 150, fixedBiomeIndex: 11 },
  mirror: { id: 'mirror', name: 'MIRROR FLATS', desc: 'The horizon disappears', cost: 170, fixedBiomeIndex: 12 },
  inverted: { id: 'inverted', name: 'INVERTED LUMEN', desc: 'The city hangs overhead', cost: 180, fixedBiomeIndex: 13 },
  kaleido: { id: 'kaleido', name: 'KALEIDO RIFT', desc: 'A spinning kaleidoscope', cost: 190, fixedBiomeIndex: 14 },
  glitch: { id: 'glitch', name: 'GLITCH CORE', desc: 'The Drift breaking apart', cost: 200, fixedBiomeIndex: 15 },
};

// Health design (GAME-DESIGN §1): every hit costs 1 hull cell; chasms are the
// only instant end. startSpeedBonus is in world units/s (1 unit = 1 m).
export const GAME_MODES = {
  endless: {
    id: 'endless',
    name: 'ENDLESS',
    badge: '3 HULL',
    desc: '3 hull cells · every hit costs 1 · a fall drops you into the Underdrift',
    startSpeedBonus: 0,
    scoreMult: 1.0,
    shardMult: 1.0,
    noCrash: false,
    allowRepair: true,
    maxHealth: 3,
  },
  hardcore: {
    id: 'hardcore',
    name: 'HARDCORE',
    badge: '1 HULL',
    desc: 'One hit ends it · no repairs · 2x Lumens',
    startSpeedBonus: 0,
    scoreMult: 1.5,
    shardMult: 2.0,
    noCrash: false,
    allowRepair: false,
    fixedHealth: true,
    maxHealth: 1,
  },
  turbo: {
    id: 'turbo',
    name: 'TURBO',
    badge: '1.5x LOOT',
    desc: '+45 km/h from the start · 2 hull cells · 1.5x loot',
    startSpeedBonus: 12.5,
    scoreMult: 1.5,
    shardMult: 1.5,
    noCrash: false,
    allowRepair: true,
    maxHealth: 2,
  },
  // Hell Ground (M12): the Tower. Unlocked by your first fall; no track, only floors of demons.
  tower: {
    id: 'tower',
    name: 'HELL GROUND',
    badge: '100 FLOORS',
    desc: 'Climb the tower floor by floor · 3 cells a floor · how high can you get?',
    startSpeedBonus: 0,
    scoreMult: 1,
    shardMult: 0,
    allowRepair: false,
    maxHealth: 3,
    noStory: true,
    noEncounters: true,
    noRecords: true,
    hidden: true,
    tower: true,
  },
  zen: {
    id: 'zen',
    name: 'ZEN DRIFT',
    badge: 'NO DAMAGE',
    desc: 'No damage, no game over · explore and read the story',
    startSpeedBonus: -4.2,
    scoreMult: 0.75,
    shardMult: 0.85,
    noCrash: true,
    allowRepair: true,
    maxHealth: 3,
  },
  // First-launch tutorial: hidden from the mode picker, no damage, fixed 150 km/h.
  tutorial: {
    id: 'tutorial',
    name: 'TUTORIAL',
    badge: 'LEARN',
    desc: 'Learn the moves',
    hidden: true,
    startSpeedBonus: 0,
    fixedSpeed: true,
    scoreMult: 0.5,
    shardMult: 0,
    noCrash: true,
    allowRepair: false,
    maxHealth: 3,
  },
  // Endgame (GAME-DESIGN §9 ch13): after LAST LIGHT, the deep loop remixed: you start at
  // 35:00 with everything mixed, a little faster, in shifted colours. Not ranked.
  overdrive: {
    id: 'overdrive',
    name: 'OVERDRIVE',
    badge: 'ENDGAME',
    desc: 'Starts in the deep loop · harder · shifted colours · unlocked by LAST LIGHT',
    startMinute: 35,
    requiresStory: 'ch13_last_light',
    hueShift: 0.42,
    startSpeedBonus: 5,
    scoreMult: 1.5,
    shardMult: 1.5,
    noCrash: false,
    allowRepair: true,
    maxHealth: 3,
  },
  // Memory Runs (M8): short handcrafted courses; launched from the Story archive, not the picker.
  memory: {
    id: 'memory',
    name: 'MEMORY RUN',
    badge: 'COURSE',
    desc: 'A short handcrafted course with 3 stars to earn',
    hidden: true,
    noRecords: true,
    noStory: true,
    noEncounters: true,
    startSpeedBonus: 0,
    scoreMult: 1,
    shardMult: 1,
    noCrash: false,
    allowRepair: false,
    maxHealth: 3,
  },
  daily: {
    id: 'daily',
    name: 'DAILY',
    badge: 'SEEDED',
    desc: 'Same track for everyone today (UTC) · 3 hull cells',
    startSpeedBonus: 0,
    scoreMult: 1.25,
    shardMult: 1.25,
    noCrash: false,
    allowRepair: true,
    maxHealth: 3,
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
    desc: 'Lv1: start with a shield · Lv2: +1 hull cell · Lv3: +2 hull cells',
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
  magnet: { id: 'magnet', label: 'LUMEN MAGNET', color: '#ffe066' },
  chrono: { id: 'chrono', label: 'CHRONO SLOW', color: '#38bdf8' },
  multiplier: { id: 'multiplier', label: '2X OVERCLOCK', color: '#ff6d00' },
  ghost: { id: 'ghost', label: 'SPECTRAL GHOST', color: '#c77dff' },
  repair: { id: 'repair', label: 'NANO REPAIR', color: '#ff4d8d' },
};

// Graphics tiers. 3D fields drive Renderer 2.0 (WebGL); maxDpr/reflections/mountains/
// arches/weather drive the Lite Canvas renderer (fallback when WebGL2 is missing).
export const QUALITY_PRESETS = {
  auto: {
    id: 'auto', name: 'AUTO', renderer: '3d',
    dprCap: 2.0, scale: 0.85, scaleMin: 0.5, scaleMax: 1.0, dynamic: true,
    bloom: true, bloomLevels: 4, msaa: 0, mirror: true, weatherCount: 420,
    maxDpr: 1.25, reflections: true, mountains: true, arches: true, weather: true, shadowGlow: false,
    maxParticles: 160,
    // Phones (owner, 2026-11-28: "it makes the phone slow and heat up"): fewer pixels and a
    // lower ceiling, so dynamic resolution never climbs to a hot full-resolution render.
    phone: { dprCap: 1.75, scale: 0.8, scaleMax: 0.92, bloomLevels: 3, weatherCount: 280 },
  },
  ultra: {
    id: 'ultra', name: 'ULTRA HD', renderer: '3d',
    dprCap: 2.0, scale: 1.0, dynamic: false,
    bloom: true, bloomLevels: 5, msaa: 4, mirror: true, weatherCount: 720,
    maxDpr: 1.5, reflections: true, mountains: true, arches: true, weather: true, shadowGlow: false,
    maxParticles: 220,
  },
  high: {
    id: 'high', name: 'HIGH', renderer: '3d',
    dprCap: 1.75, scale: 0.85, dynamic: false,
    bloom: true, bloomLevels: 4, msaa: 0, mirror: true, weatherCount: 420,
    maxDpr: 1.25, reflections: true, mountains: true, arches: true, weather: true, shadowGlow: false,
    maxParticles: 140,
  },
  eco: {
    id: 'eco', name: 'BATTERY', renderer: '3d',
    dprCap: 1.5, scale: 0.7, dynamic: false,
    bloom: false, bloomLevels: 0, msaa: 0, mirror: false, weatherCount: 0,
    maxDpr: 1.0, reflections: false, mountains: false, arches: false, weather: false, shadowGlow: false,
    maxParticles: 60,
  },
  lite: {
    id: 'lite', name: 'LITE 2D', renderer: '2d',
    maxDpr: 1.0, reflections: false, mountains: true, arches: true, weather: false, shadowGlow: false,
    maxParticles: 48,
  },
};

// Units: 1 world unit = 1 metre, km/h = m/s × 3.6 (AUDIT B10).
// Speeds follow SPEED_CURVE_KMH: 150 km/h (41.67 m/s) up to 500 km/h (138.89 m/s).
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
  spawnZ: 168, // minimum look-ahead distance (m)
  lookAheadSeconds: 2.1, // obstacles appear ~2 s before you reach them
  maxViewZ: 300,
  despawnZ: -14,
  speedToKmh: 3.6,
  baseSpeed: 41.67, // 150 km/h
  maxSpeed: 138.89, // 500 km/h
  fixedDt: 1 / 120, // fixed simulation step (AUDIT B1/B8)
  maxStepsPerFrame: 10,
  repairPitySeconds: 22, // a Repair Cell arrives ~25 s after a hit
  repairPityLowSeconds: 9, // ...or ~12 s when down to the last cell
  repairOverchargeSeconds: 3,
  hyperSurgeSpeedBonus: 14,
  hyperSurgeDuration: 5.5,
  boostPadSpeedBonus: 11,
  boostPadDuration: 1.5,
  brakePadSpeedDrop: 24, // m/s, for brakePadDuration (speed trap)
  brakePadDuration: 1.1,
  shieldInvulnDuration: 1.4,
  shieldDuration: 14, // a picked-up shield lasts this long (or until it takes a hit)
  shieldStartDuration: 30, // the Aegis upgrade's starting shield
  damageInvulnDuration: 1.35,
  magnetDuration: 8.5,
  magnetRadius: 11.5,
  chronoDuration: 6.0,
  chronoTimeScale: 0.62,
  doubleScoreDuration: 9.0,
  ghostDuration: 5.5,
};

export const SCORING = {
  distancePointsPerMeter: 0.6,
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
  // Living Drift (M5). Trains are long (depth is set per train); the roof is a second level.
  train: {
    width: 2.2,
    depth: 26,
    height: 2.9,
    bottomY: 0,
    color: '#00f5ff',
    accent: '#9ff7ff',
  },
  ramp: {
    width: 2.2,
    depth: 10,
    height: 2.9,
    bottomY: 0,
    color: '#39ff14',
    accent: '#9dff8a',
  },
  car: {
    width: 1.9,
    depth: 3.4,
    height: 1.4,
    bottomY: 0.25,
    color: '#ff9e00',
    accent: '#ffd166',
  },
  swing: {
    width: 1.5,
    depth: 0.9,
    height: 1.05,
    bottomY: 0,
    color: '#ff2bd6',
    accent: '#ff9be8',
  },
  popup: {
    width: 1.65,
    depth: 1.45,
    height: 3.2,
    bottomY: 0,
    color: '#ff5a1f',
    accent: '#ffb36b',
  },
};

// The Architect's Hands (M5): obstacles the hands make. A crater is jumped (it costs a cell,
// never the run); a sweep is jumped or slid; fingers are solid; a pinch closes an outer lane.
Object.assign(OBSTACLE_SPECS, {
  crater: { width: 2.25, depth: 5.0, height: 0.2, bottomY: -0.2, color: '#c77dff', accent: '#e0b3ff' },
  sweep: { width: 7.8, depth: 1.4, height: 1.0, bottomY: 0, color: '#c77dff', accent: '#e0b3ff' },
  finger: { width: 1.8, depth: 1.6, height: 4.2, bottomY: 0, color: '#c77dff', accent: '#e0b3ff' },
  pinch: { width: 2.3, depth: 150, height: 3.4, bottomY: 0, color: '#c77dff', accent: '#e0b3ff' },
  flick: { width: 2.0, depth: 1.0, height: 0, bottomY: 0, color: '#c77dff', accent: '#e0b3ff' },
});

// Glitch traps (GAME-DESIGN §8): Level Devil surprises made fair. Each has a tell at least
// 0.6 s before it fires, costs at most one cell, never makes a chasm, and is logged in the
// Story archive the first time you meet it (that first time it is slower and more obvious).
export const TRAP_TYPES = [
  { id: 'fakeSafe', minute: 16, name: 'FAKE SAFE LANE', answer: 'DODGE', desc: 'The lane with the Lumens sprouts a pillar.' },
  { id: 'runaway', minute: 16.25, name: 'RUNAWAY LUMENS', answer: 'NOTHING — IT IS A TROLL', desc: 'A Lumen line scatters as you reach it.' },
  { id: 'crumble', minute: 16.75, name: 'CRUMBLING ROAD', answer: 'JUMP', desc: 'Tiles ahead drop into a shallow pit.' },
  { id: 'ceiling', minute: 17.5, name: 'CEILING DROP', answer: 'SLIDE', desc: 'A gantry falls from above.' },
  { id: 'laneSwap', minute: 18.5, name: 'LANE-SWAP GLITCH', answer: 'RE-READ AND DODGE', desc: 'Two lanes swap what is in them.' },
  { id: 'hologram', minute: 19.5, name: 'HOLOGRAM DECOYS', answer: 'READ IT — FLICKER IS FAKE', desc: 'Flickering obstacles are holograms; the steady one is real.' },
  { id: 'gateFlip', minute: 21, name: 'GATE FLIP', answer: 'PHASE AGAIN', desc: 'A phase gate changes colour at the last moment.' },
  { id: 'speedTrap', minute: 22, name: 'SPEED TRAP', answer: 'ADAPT', desc: 'A hidden brake pad throws your timing.' },
];
export const TRAP_IDS = new Set(TRAP_TYPES.map((t) => t.id));
export const TRAP_SPACING_SECONDS = 3; // never two traps within 3 s

// ---------------------------------------------------------------------------
// Memory Runs (GAME-DESIGN §13, M8): like a City Tour. Each is a fixed course of patterns in
// one sector at one depth; it unlocks once a single run has reached that depth.
// Stars: 1 finish · 2 collect 75% of the shards · 3 no hits. 30 shards per new star.
// ---------------------------------------------------------------------------
export const MEMORY_STAR_REWARD = 30;
export const MEMORY_RUNS = [
  { id: 'firstLight', name: 'FIRST LIGHT', sector: 'neon', minute: 0.6, unlockMinute: 0,
    desc: 'Where it began: dodge, jump, slide, take the bridges.',
    patterns: ['singlePillarLine', 'lowBarrierJump', 'overheadBeamDuck', 'twinPillarsGap', 'boostCorridor', 'slalomPillars', 'jumpThenDuck', 'barrierAndPillar', 'chasmBridge', 'twinPillarsGap', 'chasmJumpArc', 'lowBarrierJump'] },
  { id: 'rooftopRush', name: 'ROOFTOP RUSH', sector: 'neon', minute: 3, unlockMinute: 2.5,
    desc: 'Run the light-trains. Take every ramp you can.',
    patterns: ['trainYard', 'rooftopRun', 'singlePillarLine', 'rooftopRun', 'trainYard', 'lowBarrierJump', 'rooftopRun', 'trainYard', 'rooftopRun'] },
  { id: 'twoLights', name: 'TWO KINDS OF LIGHT', sector: 'market', minute: 4.5, unlockMinute: 4,
    desc: 'Match your colour and walls become doors.',
    patterns: ['phaseAndPillar', 'phaseSplitChoice', 'singlePillarLine', 'phaseWallFull', 'doublePhaseSequence', 'phaseSplitChoice', 'phaseWallFull', 'phaseAndPillar', 'doublePhaseSequence', 'phaseWallFull'] },
  { id: 'movingParts', name: 'MOVING PARTS', sector: 'sakura', minute: 11, unlockMinute: 10,
    desc: 'Oncoming trains, hover-traffic and drones. Read the tells.',
    patterns: ['trafficWeave', 'oncomingTrain', 'droneSweep', 'trafficWeave', 'slalomPillars', 'oncomingTrain', 'droneSweep', 'gauntletMix', 'trafficWeave', 'oncomingTrain'] },
  { id: 'glitchGarden', name: 'GLITCH GARDEN', sector: 'lava', minute: 18, unlockMinute: 16,
    desc: 'Every trick the Architect knows, one after another.',
    patterns: ['trap:fakeSafe', 'singlePillarLine', 'trap:crumble', 'trap:ceiling', 'twinPillarsGap', 'trap:laneSwap', 'trap:hologram', 'lowBarrierJump', 'trap:gateFlip', 'trap:runaway', 'trap:speedTrap'] },
  { id: 'theHands', name: 'THE HANDS', sector: 'storm', minute: 26, unlockMinute: 20,
    desc: 'The Architect reaches in. Slam, sweep, wall, pinch.',
    patterns: ['handSlam', 'handSweep', 'fingerWall', 'handSlam', 'handPinch', 'handSweep', 'fingerWall', 'handFlick', 'handSlam', 'fingerWall'] },
  { id: 'deepDrift', name: 'DEEP DRIFT', sector: 'inverted', minute: 31, unlockMinute: 30,
    desc: 'The city overhead, the lights dying. Keep your nerve.',
    patterns: ['rooftopRun', 'swingArm', 'popupPillars', 'phaseWallFull', 'handSweep', 'trafficWeave', 'swingArm', 'trap:ceiling', 'fingerWall', 'popupPillars'] },
  { id: 'chaosTheory', name: 'CHAOS THEORY', sector: 'kaleido', minute: 37, unlockMinute: 35,
    desc: 'Everything at once, in a spinning kaleidoscope.',
    patterns: ['gauntletMix', 'handSlam', 'trap:laneSwap', 'oncomingTrain', 'swingArm', 'fingerWall', 'trap:gateFlip', 'rooftopRun', 'handPinch', 'popupPillars', 'trafficWeave', 'trap:crumble'] },
];

// ---------------------------------------------------------------------------
// Weekly sector events (M8): each UTC week one sector is featured; golden memory chips appear
// there (placed by distance, no world RNG, so Daily and replays stay identical) and fill a
// reward track.
// ---------------------------------------------------------------------------
export const EVENT_TIERS = [
  { need: 10, shards: 100, boardCharges: 0, label: '+100 LUMENS' },
  { need: 25, shards: 0, boardCharges: 2, label: '+2 BOARD RIDES' },
  { need: 50, shards: 250, boardCharges: 0, label: '+250 LUMENS' },
  { need: 100, shards: 600, boardCharges: 1, label: '+600 LUMENS +1 BOARD RIDE' },
];
// the rotation skips the very first sector (everyone sees it every run anyway)
// only sectors met in the first 20 minutes, so everyone can take part
const EVENT_SECTORS = ['market', 'snow', 'desert', 'ocean', 'sakura', 'canyon', 'jungle', 'lava'];

/** UTC ISO week key, e.g. "2026-W48". */
export function getWeekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function getWeeklyEvent(weekKey = getWeekKey()) {
  const [y, w] = weekKey.split('-W').map(Number);
  const sectorId = EVENT_SECTORS[hash32(y * 53 + w) % EVENT_SECTORS.length];
  const biome = BIOMES.find((b) => b.id === sectorId) || BIOMES[0];
  return { week: weekKey, sectorId, sectorName: biome.name };
}

/** Days left in the current event week (UTC). */
export function eventDaysLeft(date = new Date()) {
  const day = date.getUTCDay() || 7;
  return 8 - day;
}

// Modes with online ranks (M6). Zen and the tutorial are never ranked.
export const RANKED_MODES_CLIENT = ['daily', 'endless', 'hardcore', 'turbo'];

Object.assign(OBSTACLE_SPECS, {
  crumble: { width: 2.25, depth: 5.0, height: 0.2, bottomY: -0.2, color: '#39ff14', accent: '#ff2b55' },
  brakePad: { width: 2.1, depth: 4.4, height: 0.1, bottomY: 0, color: '#ff2b55', accent: '#ff9e00' },
});

// Kinds that form a walkable second level (roofs), and kinds that never collide.
export const ROOF_KINDS = new Set(['train']);
export const WALKABLE_KINDS = new Set(['ramp']);

// ---------------------------------------------------------------------------
// Nominal speed curve helpers. Speed is piecewise-linear in time, so distance is
// piecewise-quadratic and speed-at-distance is v = sqrt(v0² + 2a(d − d0)).
// ---------------------------------------------------------------------------
const KMH_TO_MS = 1 / 3.6;

const SPEED_SEGMENTS = (() => {
  const segs = [];
  let d = 0;
  for (let i = 0; i < SPEED_CURVE_KMH.length - 1; i++) {
    const [t0, k0] = SPEED_CURVE_KMH[i];
    const [t1, k1] = SPEED_CURVE_KMH[i + 1];
    const v0 = k0 * KMH_TO_MS;
    const v1 = k1 * KMH_TO_MS;
    const span = t1 - t0;
    const a = (v1 - v0) / span;
    const len = v0 * span + 0.5 * a * span * span;
    segs.push({ t0, t1, v0, v1, a, d0: d, d1: d + len });
    d += len;
  }
  return segs;
})();
const CURVE_END = SPEED_SEGMENTS[SPEED_SEGMENTS.length - 1];

export function nominalDistanceAtSeconds(t) {
  if (t <= 0) return 0;
  for (const s of SPEED_SEGMENTS) {
    if (t < s.t1) {
      const tau = t - s.t0;
      return s.d0 + s.v0 * tau + 0.5 * s.a * tau * tau;
    }
  }
  return CURVE_END.d1 + CURVE_END.v1 * (t - CURVE_END.t1);
}

export function nominalSecondsAtDistance(d) {
  if (d <= 0) return 0;
  for (const s of SPEED_SEGMENTS) {
    if (d < s.d1) {
      const dd = d - s.d0;
      if (Math.abs(s.a) < 1e-9) return s.t0 + dd / s.v0;
      return s.t0 + (Math.sqrt(s.v0 * s.v0 + 2 * s.a * dd) - s.v0) / s.a;
    }
  }
  return CURVE_END.t1 + (d - CURVE_END.d1) / CURVE_END.v1;
}

/** Nominal (curve) speed at a distance, in world units per second. */
export function nominalSpeedAtDistance(d) {
  if (d <= 0) return SPEED_SEGMENTS[0].v0;
  for (const s of SPEED_SEGMENTS) {
    if (d < s.d1) return Math.sqrt(Math.max(0, s.v0 * s.v0 + 2 * s.a * (d - s.d0)));
  }
  return CURVE_END.v1;
}

export function minutesToMeters(minutes) {
  return nominalDistanceAtSeconds(minutes * 60);
}

/** Timeline thresholds in metres, e.g. TIMELINE_METERS.phase ≈ distance at 4:00. */
export const TIMELINE_METERS = Object.fromEntries(
  Object.entries(RUN_TIMELINE).map(([key, minute]) => [key, minutesToMeters(minute)])
);

const ACT_METERS = ACTS.map((act) => ({ ...act, meters: minutesToMeters(act.minute) }));

export function getActForDistance(d) {
  let act = ACT_METERS[0];
  for (let i = 1; i < ACT_METERS.length; i++) {
    if (d >= ACT_METERS[i].meters) act = ACT_METERS[i];
  }
  return act;
}

export function beatSecondsAtDistance(d) {
  const minute = nominalSecondsAtDistance(d) / 60;
  const table = BEAT_SECONDS_BY_MINUTE;
  if (minute <= table[0][0]) return table[0][1];
  for (let i = 0; i < table.length - 1; i++) {
    const [m0, b0] = table[i];
    const [m1, b1] = table[i + 1];
    if (minute < m1) return b0 + ((b1 - b0) * (minute - m0)) / (m1 - m0);
  }
  return table[table.length - 1][1];
}

// ---------------------------------------------------------------------------
// Sector schedule: calm sectors 0–10 min, mid 10–20, deep 20–35, then any
// sector at random (deterministic hash, no RNG). Each lasts ~2 minutes.
// ---------------------------------------------------------------------------
const SECTOR_MINUTES = 2;
const SECTOR_BLEND_METERS = 600;
const SECTOR_GROUPS = [
  // calm (GAME-DESIGN §10 #1–5), mid (#6–9), deep (#10–16); from 35:00 any sector
  { fromMin: 0, toMin: RUN_TIMELINE.motion, ids: ['neon', 'market', 'snow', 'desert', 'ocean'] },
  { fromMin: RUN_TIMELINE.motion, toMin: RUN_TIMELINE.hands, ids: ['sakura', 'canyon', 'jungle', 'lava'] },
  { fromMin: RUN_TIMELINE.hands, toMin: RUN_TIMELINE.chaos, ids: ['storm', 'mirror', 'prism', 'inverted', 'kaleido', 'glitch', 'void'] },
];

const SECTOR_SEGMENTS = (() => {
  const byId = Object.fromEntries(BIOMES.map((b, i) => [b.id, i]));
  const segs = [];
  for (const group of SECTOR_GROUPS) {
    let k = 0;
    for (let m = group.fromMin; m < group.toMin; m += SECTOR_MINUTES, k++) {
      const endMin = Math.min(group.toMin, m + SECTOR_MINUTES);
      segs.push({
        start: minutesToMeters(m),
        end: minutesToMeters(endMin),
        index: byId[group.ids[k % group.ids.length]],
      });
    }
  }
  return segs;
})();
const CHAOS_START_M = minutesToMeters(RUN_TIMELINE.chaos);
const CHAOS_SEG_M = minutesToMeters(RUN_TIMELINE.chaos + SECTOR_MINUTES) - CHAOS_START_M;

function hash32(n) {
  let x = n | 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return (x ^ (x >>> 16)) >>> 0;
}

// Deterministic "random" sector for chaos segment k, never the same twice in a row.
const CHAOS_CACHE = new Map();
function chaosIndexCached(k) {
  let v = CHAOS_CACHE.get(k);
  if (v === undefined) {
    for (let i = CHAOS_CACHE.size; i <= k; i++) {
      const prev = i === 0 ? SECTOR_SEGMENTS[SECTOR_SEGMENTS.length - 1].index : CHAOS_CACHE.get(i - 1);
      let idx = hash32(i * 2654435761 + 97) % BIOMES.length;
      if (idx === prev) idx = (idx + 1 + (hash32(i + 13) % (BIOMES.length - 1))) % BIOMES.length;
      CHAOS_CACHE.set(i, idx);
    }
    v = CHAOS_CACHE.get(k);
  }
  return v;
}

/**
 * Sector (biome) state at a distance. Pass `out` to reuse an object and avoid
 * per-step allocation.
 */
export function getBiomeStateForDistance(distanceMeters, fixedBiomeIndex = null, out = {}) {
  if (fixedBiomeIndex !== null && BIOMES[fixedBiomeIndex]) {
    const b = BIOMES[fixedBiomeIndex];
    out.current = b;
    out.next = b;
    out.blend = 0;
    out.index = fixedBiomeIndex;
    return out;
  }
  const d = Math.max(0, distanceMeters);
  let index;
  let nextIndex;
  let end;
  if (d >= CHAOS_START_M) {
    const k = Math.floor((d - CHAOS_START_M) / CHAOS_SEG_M);
    index = chaosIndexCached(k);
    nextIndex = chaosIndexCached(k + 1);
    end = CHAOS_START_M + (k + 1) * CHAOS_SEG_M;
  } else {
    let i = 0;
    while (i < SECTOR_SEGMENTS.length - 1 && d >= SECTOR_SEGMENTS[i].end) i++;
    const seg = SECTOR_SEGMENTS[i];
    index = seg.index;
    nextIndex = i + 1 < SECTOR_SEGMENTS.length ? SECTOR_SEGMENTS[i + 1].index : chaosIndexCached(0);
    end = seg.end;
  }
  const blendStart = end - SECTOR_BLEND_METERS;
  const blend = d > blendStart && nextIndex !== index ? (d - blendStart) / SECTOR_BLEND_METERS : 0;
  out.current = BIOMES[index];
  out.next = BIOMES[nextIndex];
  out.blend = blend < 0 ? 0 : blend > 1 ? 1 : blend;
  out.index = index;
  return out;
}

/**
 * Architect Encounters (GAME-DESIGN §5): from 30:30 of run time, one every 90 s, lasting 20 s.
 * Laid out by distance, so Daily runs get the same encounters.
 */
const ENCOUNTER_EVERY_SECONDS = 90;
const ENCOUNTER_SECONDS = 20;
export function getEncounterWindow(distanceMeters, out = {}) {
  const t0 = RUN_TIMELINE.encounters * 60;
  const t = nominalSecondsAtDistance(Math.max(0, distanceMeters)) - t0;
  if (t < 0) {
    out.active = false;
    out.k = -1;
    out.progress = 0;
    out.end = 0;
    return out;
  }
  const k = Math.floor(t / ENCOUNTER_EVERY_SECONDS);
  const into = t - k * ENCOUNTER_EVERY_SECONDS;
  out.k = k;
  out.active = into < ENCOUNTER_SECONDS;
  out.progress = Math.min(1, into / ENCOUNTER_SECONDS);
  out.end = nominalDistanceAtSeconds(t0 + k * ENCOUNTER_EVERY_SECONDS + ENCOUNTER_SECONDS);
  return out;
}

// ---------------------------------------------------------------------------
// Vertigo (GAME-DESIGN §7): "dizzy and lost" as you go deeper. Purely visual and laid out
// by distance (Daily looks the same for everyone). Controls never flip, the HUD never rolls,
// obstacles keep their silhouettes, and nothing flashes more than 3 times a second.
// ---------------------------------------------------------------------------
export const VERTIGO_LEVEL_MINUTES = [10, 16, 20, 30, 35]; // V1..V5
const VERTIGO_AMP = [0, 0.6, 1, 1, 1.1, 1.25];

function vertigoWindow(d, period, len, offset, salt) {
  const x = d - offset;
  if (x < 0) return 0;
  const k = Math.floor(x / period);
  if (hash32(k * 7919 + salt) % 4 === 0) return 0; // some windows are skipped (unpredictable)
  const into = x - k * period;
  if (into > len) return 0;
  return Math.pow(Math.sin((into / len) * Math.PI), 0.6); // smooth in and out
}

/** Vertigo state at a distance: amounts in 0..1 (curve/hill/twist are shader coefficients). */
export function getVertigoState(distanceMeters, out = {}) {
  const d = Math.max(0, distanceMeters);
  const minute = nominalSecondsAtDistance(d) / 60;
  let level = 0;
  for (const m of VERTIGO_LEVEL_MINUTES) if (minute >= m) level++;
  const amp = VERTIGO_AMP[level];
  out.level = level;
  // V1: gentle curves and hills, camera sways into curves, rails pulse towards you
  out.curve = level >= 1 ? 1.6e-4 * amp * Math.sin(d / 950 + 0.7) * (0.6 + 0.4 * Math.sin(d / 2300)) : 0;
  out.hill = level >= 1 ? 1.0e-4 * amp * Math.sin(d / 760 + 2.1) : 0;
  out.railPulse = level >= 1 ? 1 : 0;
  // V2: crests hide what is next, the FOV breathes with the beat, skyline lights stream
  out.crest = level >= 2 ? Math.pow(Math.max(0, Math.sin(d / 1300)), 3) : 0;
  out.breath = level >= 2 ? 1 : 0;
  out.skyStream = level >= 2 ? 1 : 0;
  // V3: barrel-roll tunnels (the road ahead twists up to 180°), phase storms
  const twistSign = hash32(Math.floor(d / 5200) + 11) % 2 ? 1 : -1;
  out.twist = level >= 3 ? vertigoWindow(d, 5200, 800, 1300, 3) * twistSign : 0;
  out.storm = level >= 3 ? vertigoWindow(d, 3400, 650, 300, 5) : 0;
  // V4: the city overhead, blackout runs (only obstacle edges glow, on the beat), mirror skies
  out.inverted = level >= 4 ? vertigoWindow(d, 4300, 900, 2200, 7) : 0;
  out.blackout = level >= 4 ? vertigoWindow(d, 3900, 520, 900, 9) : 0;
  out.mirror = level >= 4 ? vertigoWindow(d, 4700, 800, 3500, 13) : 0;
  // V5: kaleido rifts and datamosh, all mixed at random
  out.kaleido = level >= 5 ? vertigoWindow(d, 3100, 700, 1700, 17) : 0;
  out.glitch = level >= 5 ? vertigoWindow(d, 2600, 260, 600, 19) : 0;
  return out;
}

/** Absolute distance (m) where the next sector blend (and its memory gate) starts. */
export function getNextSectorGate(distanceMeters) {
  const d = Math.max(0, distanceMeters);
  if (d >= CHAOS_START_M) {
    const k = Math.floor((d - CHAOS_START_M) / CHAOS_SEG_M);
    const edge = CHAOS_START_M + (k + 1) * CHAOS_SEG_M - SECTOR_BLEND_METERS;
    return edge > d ? edge : edge + CHAOS_SEG_M;
  }
  for (const seg of SECTOR_SEGMENTS) {
    const edge = seg.end - SECTOR_BLEND_METERS;
    if (edge > d) return edge;
  }
  return CHAOS_START_M + CHAOS_SEG_M - SECTOR_BLEND_METERS;
}

export function getSectorForDistance(distanceMeters) {
  return getBiomeStateForDistance(distanceMeters).current;
}

/** Daily key in UTC, so every player worldwide gets the same Daily track (AUDIT B2). */
export function getTodayKey(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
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

// ---------------------------------------------------------------- M9: the Underdrift (GAME-DESIGN §15.2)
// A fall (chasm or collapsed slab) is a second chance: fall → fight demons → escape tunnel →
// a burning escape run with a light/fuel meter → back to a random sector. Two trips per run.
export const UNDERWORLD = {
  tripsPerRun: 2,
  fallSeconds: 2.0,
  introSeconds: 1.6,
  cutSeconds: 3.6,
  escapeSeconds: 25,
  fuelMax: 100,
  fuelDrainPerSecond: 6.5, // a full tank lasts ~15 s without light cells
  fuelCell: 34,
  fuelEverySeconds: 2.6, // a light cell on the safe line about this often
  collapseTellSeconds: 2.4, // cracks start glowing (and the road rumbles)
  collapseDropSeconds: 0.8, // the slab falls this long before you reach it
};

// Demons: they walk up in a lane, glow and wind up before every strike (fair, like traps).
// heavy: only a heavy hit (swipe up) interrupts them, and their strike breaks a block.
// blink: shimmers, then teleports into your lane instead of walking across.
export const DEMON_TYPES = {
  imp: { id: 'imp', name: 'IMP', hp: 2, speed: 5.5, windup: 0.66, recover: 0.75, points: 400, lumens: 5, color: '#ff5a1f' },
  wraith: { id: 'wraith', name: 'WRAITH', hp: 3, speed: 4.4, windup: 0.74, recover: 0.85, points: 650, lumens: 8, color: '#b03cff', blink: true },
  brute: { id: 'brute', name: 'BRUTE', hp: 5, speed: 3.1, windup: 0.95, recover: 1.15, points: 900, lumens: 12, color: '#ff2b2b', heavy: true },
};

/** Who you fight: two imps early, a brute from 12:00, a wraith from 25:00; the second trip adds one. */
export function underworldRoster(distanceMeters, trip = 1) {
  let roster;
  if (distanceMeters < minutesToMeters(12)) roster = ['imp', 'imp'];
  else if (distanceMeters < minutesToMeters(25)) roster = ['imp', 'brute', 'imp'];
  else roster = ['imp', 'wraith', 'brute', 'imp'];
  if (trip > 1 && roster.length < 4) roster.push(roster.length === 2 ? 'brute' : 'wraith');
  return roster;
}

// Weapons (store, Lumens). Only used in the Underdrift. All models are built in code.
// melee hits the nearest demon in your lane within range; wide also hits the lanes beside you;
// pierce hits two in a row; ranged hits the first demon in your lane at any distance; splash
// also hits demons beside the target.
export const WEAPONS = [
  { id: 'fists', name: 'FISTS', price: 0, kind: 'melee', damage: 1, heavyDamage: 2, range: 2.1, arc: 70, precision: 0.05, cooldown: 0.3, color: '#ffd9b0', desc: 'Jab, cross, hook. Always with you.' },
  { id: 'bat', name: 'NEON BAT', price: 60, kind: 'melee', damage: 2, heavyDamage: 3, range: 2.5, arc: 120, precision: 0.05, cooldown: 0.5, wide: true, color: '#ff2bd6', desc: 'Wide swing: hits the lanes beside you too.' },
  { id: 'katana', name: 'MOONCUT KATANA', price: 150, kind: 'melee', damage: 2, heavyDamage: 4, range: 2.6, arc: 90, precision: 0.12, cooldown: 0.28, color: '#bfe9ff', desc: 'Fast three-cut combo.' },
  { id: 'pistol', name: 'SPARK-9', price: 220, kind: 'ranged', damage: 1, heavyDamage: 2, range: 26, arc: 60, precision: 0.25, cooldown: 0.28, color: '#00f5ff', desc: 'Hits the first demon in your lane at any range.' },
  { id: 'spear', name: 'ARC SPEAR', price: 320, kind: 'melee', damage: 3, heavyDamage: 5, range: 3.8, arc: 40, precision: 0.15, cooldown: 0.55, pierce: true, color: '#7cf7ff', desc: 'Long reach; pierces two demons in a row.' },
  { id: 'cannon', name: 'PHOTON CANNON', price: 500, kind: 'ranged', damage: 4, heavyDamage: 6, range: 26, arc: 60, precision: 0.1, cooldown: 0.85, splash: true, color: '#ffe066', desc: 'Heavy shot that splashes the lanes beside the target.' },
  { id: 'infernal', name: 'INFERNAL EDGE', price: null, reward: 'tower50', kind: 'melee', damage: 4, heavyDamage: 7, range: 3.0, arc: 110, precision: 0.2, cooldown: 0.3, wide: true, color: '#ff5a1f', desc: 'Floor 50 of Hell Ground. Wide burning cuts.' },
  { id: 'lightbringer', name: 'LIGHTBRINGER', price: null, reward: 'tower100', kind: 'melee', damage: 6, heavyDamage: 10, range: 3.6, arc: 130, precision: 0.3, cooldown: 0.26, wide: true, pierce: true, color: '#fff2c4', desc: 'The top of Hell Ground. The light you climbed for.' },
];
export const WEAPON_BY_ID = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));

// The escape run's sector (not in the normal rotation): the caldera, but darker and burning.
export const UNDERDRIFT_BIOME = {
  ...BIOMES.find((b) => b.id === 'lava'),
  id: 'underdrift',
  name: 'THE UNDERDRIFT',
  subtitle: 'ESCAPE BEFORE YOUR LIGHT RUNS OUT',
  skyTop: '#060001',
  skyMid: '#230204',
  skyHorizon: '#760a05',
  sunTop: '#ff8a00',
  sunBottom: '#6e0000',
  deckNear: '#0e0203',
  deckFar: '#2a0506',
  gridColor: '#ff3a00',
  railColor: '#ff4a10',
  cityGlow: '#ff6a00',
  terrainFill: '#160203',
  terrainStroke: '#ff3a00',
  archColor: '#ff2a10',
  fogColor: '#260203',
  musicRootHz: 61.74,
  tempoBpm: 150,
};

// ---------------------------------------------------------------- M9: gravity chambers (GAME-DESIGN §15.5)
// From 14:00, one chamber every 4 minutes of run time: about 18 s running on the ceiling. The view
// flips and, by the owner's rule, so do the gestures: swipe UP = SLIDE, swipe DOWN = JUMP, and
// left/right stay screen-relative. Announced 1.8 s ahead; the road is kept clear around both flips.
// Laid out by distance (Daily is the same for everyone) and never on top of an Encounter.
export const GRAVITY = { firstSeconds: 14 * 60, everySeconds: 240, seconds: 18, warnSeconds: 1.8, calmBefore: 1.2, calmAfter: 0.9 };

function gravityClashes(ts) {
  const te = ts + GRAVITY.seconds;
  const t0 = RUN_TIMELINE.encounters * 60;
  if (te + 8 < t0) return false;
  const j0 = Math.max(0, Math.floor((ts - t0) / ENCOUNTER_EVERY_SECONDS) - 1);
  const j1 = Math.floor((te - t0) / ENCOUNTER_EVERY_SECONDS) + 1;
  for (let j = j0; j <= j1; j++) {
    const es = t0 + j * ENCOUNTER_EVERY_SECONDS;
    if (ts < es + ENCOUNTER_SECONDS + 8 && te + 8 > es) return true;
  }
  return false;
}

function gravityChamber(k) {
  if (k < 0) return null;
  const ts = GRAVITY.firstSeconds + k * GRAVITY.everySeconds;
  if (gravityClashes(ts)) return null;
  return { k, ts, startM: nominalDistanceAtSeconds(ts), endM: nominalDistanceAtSeconds(ts + GRAVITY.seconds) };
}

export function getGravityWindow(distanceMeters, out = {}) {
  const t = nominalSecondsAtDistance(Math.max(0, distanceMeters));
  const c = gravityChamber(Math.round((t - GRAVITY.firstSeconds) / GRAVITY.everySeconds));
  out.active = false;
  out.warn = false;
  out.k = -1;
  if (!c) return out;
  out.k = c.k;
  out.startM = c.startM;
  out.endM = c.endM;
  out.active = distanceMeters >= c.startM && distanceMeters < c.endM;
  out.warn = !out.active && t >= c.ts - GRAVITY.warnSeconds && distanceMeters < c.startM;
  out.progress = out.active ? (distanceMeters - c.startM) / Math.max(1, c.endM - c.startM) : 0;
  return out;
}

/** True when [lo, hi] (metres) touches the clear stretch kept around a gravity flip. */
export function gravityCalm(lo, hi) {
  const t = nominalSecondsAtDistance(Math.max(0, lo));
  const k = Math.round((t - GRAVITY.firstSeconds) / GRAVITY.everySeconds);
  for (let i = k - 1; i <= k + 1; i++) {
    const c = gravityChamber(i);
    if (!c) continue;
    for (const f of [c.startM, c.endM]) {
      const v = nominalSpeedAtDistance(f);
      if (hi >= f - v * GRAVITY.calmBefore && lo <= f + v * GRAVITY.calmAfter) return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------- M9: real worlds (GAME-DESIGN §15.6)
// Every run starts in the neon Drift and runs INTO real 3D worlds (ground, buildings, gear,
// themed obstacles). From 2:30, a world every 3.5 minutes of run time, ~75 s each; the sky
// turns ~300 m ahead, then a seam rolls towards you where the neon road becomes the world.
// Which world comes is picked from the run seed (Daily: the same for everyone). Hitboxes never
// change, so fairness holds; collapsing road stays neon only.
export const WORLDS = { firstSeconds: 150, everySeconds: 210, seconds: 75, skyLeadM: 300 };

export const SNOW_WORLD_BIOME = {
  ...BIOMES.find((b) => b.id === 'snow'),
  id: 'snowworld',
  name: 'SNOW WORLD',
  subtitle: 'POWDER RUN · SNOWBOARD ON',
  real: 'snow',
  terrain: 'snow',
  weather: 'snow',
  skyTop: '#3d7cc9',
  skyMid: '#8fbbe6',
  skyHorizon: '#e4eef7',
  sunTop: '#fffaf0',
  sunBottom: '#ffe9c4',
  deckNear: '#c9d6e6',
  deckFar: '#e8eef5',
  gridColor: '#9fb9d6',
  railColor: '#7fb2e0',
  cityGlow: '#ffffff',
  terrainFill: '#eef3fa',
  terrainStroke: '#c5d6ea',
  archColor: '#a9dcff',
  fogColor: '#dde8f3',
  musicRootHz: 73.42,
  tempoBpm: 120,
};

// Six more real worlds (2026-11-30, plan R4), each with its own ground, sky, scenery, obstacle
// skins and board. Hitboxes stay the same everywhere.
export const VOLCANO_WORLD_BIOME = {
  ...BIOMES.find((b) => b.id === 'lava'),
  id: 'volcanoworld',
  name: 'VOLCANO WORLD',
  subtitle: 'BASALT RUN · HEAT-SHIELD BOARD ON',
  real: 'volcano',
  terrain: 'lava',
  weather: 'embers',
  skyTop: '#1a0d0c',
  skyMid: '#4a1a10',
  skyHorizon: '#b4441c',
  sunTop: '#ffd2a0',
  sunBottom: '#ff7a2a',
  deckNear: '#1c1614',
  deckFar: '#2e221d',
  gridColor: '#ff6a1f',
  railColor: '#ff7a2a',
  cityGlow: '#ff5a1f',
  terrainFill: '#241b17',
  terrainStroke: '#ff7a2a',
  archColor: '#ff7a2a',
  fogColor: '#3a1a12',
  musicRootHz: 55,
  tempoBpm: 134,
};
export const AUTUMN_WORLD_BIOME = {
  ...BIOMES.find((b) => b.id === 'sakura'),
  id: 'autumnworld',
  name: 'AUTUMN WORLD',
  subtitle: 'COUNTRY ROAD · LONGBOARD ON',
  real: 'autumn',
  terrain: 'jungle',
  weather: 'leaves',
  skyTop: '#3f6fb0',
  skyMid: '#9cb8d8',
  skyHorizon: '#f2d3a6',
  sunTop: '#fff1d0',
  sunBottom: '#ffb45c',
  deckNear: '#3a3836',
  deckFar: '#55504a',
  gridColor: '#f0e0b0',
  railColor: '#e08a2a',
  cityGlow: '#ffb45c',
  terrainFill: '#6b4a24',
  terrainStroke: '#e8a040',
  archColor: '#e8a040',
  fogColor: '#e9cfa8',
  musicRootHz: 65.41,
  tempoBpm: 118,
};
export const CITY_WORLD_BIOME = {
  ...BIOMES.find((b) => b.id === 'market'),
  id: 'cityworld',
  name: 'CITY WORLD',
  subtitle: 'DOWNTOWN AT DUSK · SKATEBOARD ON',
  real: 'city',
  terrain: 'market',
  weather: 'none',
  skyTop: '#1c1b4a',
  skyMid: '#6a3d78',
  skyHorizon: '#f08a5d',
  sunTop: '#ffe0b0',
  sunBottom: '#ff8a50',
  deckNear: '#2a2b30',
  deckFar: '#3a3b42',
  gridColor: '#ffffff',
  railColor: '#ffd400',
  cityGlow: '#ffb84a',
  terrainFill: '#2a2c36',
  terrainStroke: '#ffd27a',
  archColor: '#ffd27a',
  fogColor: '#5a3e6a',
  musicRootHz: 61.74,
  tempoBpm: 126,
};
export const DESERT_WORLD_BIOME = {
  ...BIOMES.find((b) => b.id === 'canyon'),
  id: 'desertworld',
  name: 'DESERT WORLD',
  subtitle: 'NOON HIGHWAY · SANDBOARD ON',
  real: 'desert',
  terrain: 'canyon',
  weather: 'sand',
  skyTop: '#2f78c4',
  skyMid: '#7fb6e6',
  skyHorizon: '#f3dcb6',
  sunTop: '#fffbe8',
  sunBottom: '#ffe2a0',
  deckNear: '#6c6a66',
  deckFar: '#8a857c',
  gridColor: '#fff4d6',
  railColor: '#e8b04a',
  cityGlow: '#ffd28a',
  terrainFill: '#c27a40',
  terrainStroke: '#f0c080',
  archColor: '#e8b04a',
  fogColor: '#efd6b0',
  musicRootHz: 69.3,
  tempoBpm: 122,
};
export const MOON_WORLD_BIOME = {
  ...BIOMES.find((b) => b.id === 'void'),
  id: 'moonworld',
  name: 'MOON BASE',
  subtitle: 'LUNAR DECKS · JET BOARD ON',
  real: 'moon',
  terrain: 'inverted',
  weather: 'none',
  skyTop: '#000000',
  skyMid: '#02030a',
  skyHorizon: '#141826',
  sunTop: '#ffffff',
  sunBottom: '#cfd8ff',
  deckNear: '#3a3d44',
  deckFar: '#55585f',
  gridColor: '#9fd8ff',
  railColor: '#4ac8ff',
  cityGlow: '#4ac8ff',
  terrainFill: '#5a5c62',
  terrainStroke: '#9fd8ff',
  archColor: '#4ac8ff',
  fogColor: '#10131c',
  musicRootHz: 51.91,
  tempoBpm: 120,
};
export const OCEAN_WORLD_BIOME = {
  ...BIOMES.find((b) => b.id === 'ocean'),
  id: 'oceanworld',
  name: 'OCEAN WORLD',
  subtitle: 'OPEN SEA · SURFBOARD ON',
  real: 'ocean',
  terrain: 'ocean',
  weather: 'spray',
  skyTop: '#1f6fc4',
  skyMid: '#6fb4ea',
  skyHorizon: '#d6eefa',
  sunTop: '#fffaf0',
  sunBottom: '#fff0c8',
  deckNear: '#0f6f8a',
  deckFar: '#2a9ab4',
  gridColor: '#e8fbff',
  railColor: '#ff5a3a',
  cityGlow: '#ffffff',
  terrainFill: '#126f94',
  terrainStroke: '#bff4ff',
  archColor: '#ff5a3a',
  fogColor: '#cfe8f4',
  musicRootHz: 77.78,
  tempoBpm: 116,
};

export const REAL_WORLDS = [
  { id: 'snow', name: 'SNOW WORLD', gear: 'snowboard', gearName: 'SNOWBOARD', desc: 'Pine forests, cabins, ski lifts and ice arches.', biome: SNOW_WORLD_BIOME },
  { id: 'volcano', name: 'VOLCANO WORLD', gear: 'heatboard', gearName: 'HEAT-SHIELD HOVERBOARD', desc: 'Basalt spires, lava rivers along the road, burnt forests, glowing pits.', biome: VOLCANO_WORLD_BIOME },
  { id: 'autumn', name: 'AUTUMN WORLD', gear: 'longboard', gearName: 'LONGBOARD', desc: 'A country road through red and gold woods, barns, hay bales and pumpkins.', biome: AUTUMN_WORLD_BIOME },
  { id: 'city', name: 'CITY WORLD', gear: 'skateboard', gearName: 'SKATEBOARD', desc: 'Downtown at dusk: towers with lit windows, street lamps, taxis and buses.', biome: CITY_WORLD_BIOME },
  { id: 'desert', name: 'DESERT WORLD', gear: 'sandboard', gearName: 'SANDBOARD', desc: 'A noon highway: cacti, mesas, tumbleweeds and an old gas station.', biome: DESERT_WORLD_BIOME },
  { id: 'moon', name: 'MOON BASE', gear: 'jetboard', gearName: 'JET BOARD', desc: 'Metal decks on the Moon, hab domes, solar arrays and Earth in the sky.', biome: MOON_WORLD_BIOME },
  { id: 'ocean', name: 'OCEAN WORLD', gear: 'surfboard', gearName: 'SURFBOARD', desc: 'The road turns to sea: buoys, sailboats, sea stacks and a lighthouse.', biome: OCEAN_WORLD_BIOME },
];
export const REAL_WORLD_BY_ID = Object.fromEntries(REAL_WORLDS.map((w) => [w.id, w]));

// Each run shuffles the worlds once (from its seed) and goes round that order, so you see every
// world before one repeats and never the same world twice in a row.
let worldOrderSeed = -1;
let worldOrder = REAL_WORLDS;
function worldPick(seed, k) {
  if (seed !== worldOrderSeed) {
    worldOrderSeed = seed;
    const keyed = REAL_WORLDS.map((w, i) => {
      let h = (Math.imul(seed >>> 0, 0x85ebca6b) + Math.imul(i + 1, 0x9e3779b1)) >>> 0;
      for (let r = 0; r < 2; r++) {
        h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
        h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
        h = (h ^ (h >>> 16)) >>> 0;
      }
      return { w, h };
    });
    keyed.sort((p, q) => p.h - q.h);
    worldOrder = keyed.map((x) => x.w);
  }
  return worldOrder[((k % worldOrder.length) + worldOrder.length) % worldOrder.length];
}

/** The real world at (or coming up at) a distance: blend 0..1 for sky and palette, inside = on its ground. */
export function getWorldWindow(distanceMeters, seed = 0, out = {}) {
  const t = nominalSecondsAtDistance(Math.max(0, distanceMeters));
  const k = Math.round((t - WORLDS.firstSeconds - WORLDS.seconds / 2) / WORLDS.everySeconds);
  out.active = false;
  out.inside = false;
  out.blend = 0;
  out.k = k;
  if (k < 0) return out;
  const ts = WORLDS.firstSeconds + k * WORLDS.everySeconds;
  const w = worldPick(seed >>> 0, k);
  out.id = w.id;
  out.name = w.name;
  out.gear = w.gear;
  out.biome = w.biome;
  out.startM = nominalDistanceAtSeconds(ts);
  out.endM = nominalDistanceAtSeconds(ts + WORLDS.seconds);
  const d = distanceMeters;
  const ss = (a, b, x) => {
    const q = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return q * q * (3 - 2 * q);
  };
  out.blend = ss(out.startM - WORLDS.skyLeadM, out.startM + 20, d) * (1 - ss(out.endM - 20, out.endM + WORLDS.skyLeadM, d));
  out.active = out.blend > 0;
  out.inside = d >= out.startM && d < out.endM;
  return out;
}

/** True when a stretch of road [lo, hi] lies in a real world (the generator skips neon-only patterns). */
export function inRealWorld(lo, hi, seed = 0) {
  const w = getWorldWindow(lo, seed);
  return w.k >= 0 && hi >= w.startM - 60 && lo <= w.endM + 60;
}

// ---------------------------------------------------------------- M10: Hell 2.0 (GAME-DESIGN §16)
// A fall never costs health: you drop into an open arena and fight. One more enemy per 500 m you
// ran before the fall (at least 2, at most 40; past that they turn elite). Only a few hunt you at
// once (attack tokens), every strike is telegraphed, and you leave once every enemy is dead.
export const HELL = {
  enemiesPerMeters: 500,
  minEnemies: 2,
  maxEnemies: 40,
  onField: 9, // spawned at once (the rest rise as others fall)
  attackTokens: 3, // at most this many wind up or strike at the same moment
  arenaRadius: 24,
  bounceAfterExit: 4, // seconds after leaving: a fall bounces you back up
  fatalAfterExit: 180, // until then, a fall is fatal; after it, falls send you down again
  player: { speed: 7.2, jumpV: 8.2, gravity: 22, slideSpeed: 13.5, slideTime: 0.42, slideIframes: 0.32, hurtIframes: 0.9, radius: 0.45 },
  heavyHold: 0.32, // seconds holding ATTACK for a heavy
  comboWindow: 0.62,
  escapeSeconds: 12, // the burning sprint back (no fuel death any more)
};

// The demons (CC0 monster packs by Quaternius). fromMin: run minutes before they appear.
export const ENEMY_TYPES = {
  imp: { id: 'imp', name: 'IMP', model: 'Demon', hp: 3, speed: 5.4, aggro: 12, reach: 1.5, windup: 0.55, recover: 0.65, radius: 0.5, scale: 1.0, embers: 2, points: 300, fromMin: 0 },
  skeleton: { id: 'skeleton', name: 'SKELETON', model: 'Skeleton', hp: 4, speed: 4.3, aggro: 11, reach: 1.6, windup: 0.65, recover: 0.75, radius: 0.5, scale: 1.0, embers: 2, points: 350, fromMin: 0, rise: true },
  slime: { id: 'slime', name: 'LAVA SLIME', model: 'Slime', hp: 2, speed: 4.8, aggro: 10, reach: 1.1, windup: 0.45, recover: 0.6, radius: 0.42, scale: 0.75, embers: 1, points: 150, fromMin: 0, small: true },
  caster: { id: 'caster', name: 'SKULL CASTER', model: 'Skull', hp: 3, speed: 3.6, aggro: 15, reach: 14, windup: 0.85, recover: 1.1, radius: 0.5, scale: 1.0, embers: 3, points: 450, fromMin: 3, ranged: { speed: 13, keep: 8 } },
  ghost: { id: 'ghost', name: 'WRAITH', model: 'Ghost', hp: 4, speed: 4.6, aggro: 13, reach: 1.6, windup: 0.6, recover: 0.8, radius: 0.5, scale: 1.1, embers: 3, points: 500, fromMin: 6, blink: true },
  charger: { id: 'charger', name: 'CHARGER', model: 'GreenDemon', hp: 5, speed: 4.4, aggro: 14, reach: 1.7, windup: 0.85, recover: 1.2, radius: 0.55, scale: 1.25, embers: 4, points: 600, fromMin: 9, charge: { range: 11, speed: 15 } },
  brute: { id: 'brute', name: 'CYCLOPS BRUTE', model: 'Cyclops', hp: 10, speed: 3.4, aggro: 12, reach: 2.3, windup: 0.95, recover: 1.25, radius: 0.85, scale: 1.75, embers: 6, points: 900, fromMin: 12, heavy: true },
  shield: { id: 'shield', name: 'BONE GUARD', model: 'Skeleton', hp: 6, speed: 3.8, aggro: 11, reach: 1.6, windup: 0.7, recover: 0.8, radius: 0.55, scale: 1.1, embers: 4, points: 650, fromMin: 16, shield: true, rise: true },
  bat: { id: 'bat', name: 'HELLBAT', model: 'Bat', hp: 2, speed: 6.8, aggro: 16, reach: 1.4, windup: 0.5, recover: 0.7, radius: 0.45, scale: 0.8, embers: 2, points: 300, fromMin: 20, flying: true },
};

/** How many enemies a fall at this distance brings, and how elite they are past the cap. */
export function hellEnemyCount(distanceMeters) {
  const raw = Math.floor(Math.max(0, distanceMeters) / HELL.enemiesPerMeters);
  const count = Math.max(HELL.minEnemies, Math.min(HELL.maxEnemies, raw));
  const eliteShare = Math.min(0.8, Math.max(0, raw - HELL.maxEnemies) / HELL.maxEnemies);
  return { count, eliteShare };
}

// Hell power-ups: found in runs (rare red crystals) and dropped by demons; they only work in hell.
export const HELL_POWERS = {
  freeze: { id: 'freeze', name: 'FREEZE TIME', seconds: 5, color: '#9ff7ff', desc: 'Everyone but you freezes' },
  rage: { id: 'rage', name: 'RAGE', seconds: 8, color: '#ff3b30', desc: 'Double damage' },
  phantom: { id: 'phantom', name: 'PHANTOM', seconds: 5, color: '#c77dff', desc: 'Demons lose track of you' },
  nova: { id: 'nova', name: 'NOVA', seconds: 0, color: '#ffd166', desc: 'A blast all around you' },
  medkit: { id: 'medkit', name: 'MEDKIT', seconds: 0, color: '#39ff14', desc: '+1 hull cell' },
  magnet: { id: 'magnet', name: 'SOUL MAGNET', seconds: 0, color: '#ff9e00', desc: 'Double Embers for this fight' },
};
export const HELL_POWER_IDS = Object.keys(HELL_POWERS);
export const HELL_SLOTS = 3;

// ---------------------------------------------------------------- M11: the Armory (weapon upgrades)
// Four tracks per weapon, paid in Embers. Every level costs more than the last, so maxing takes
// weeks, and the caps differ: not every weapon can be pushed far (owner rule). A weapon maxed on
// every track unlocks its special.
export const WEAPON_TRACKS = [
  { id: 'damage', name: 'DAMAGE', per: 0.12, desc: '+12% damage a level' },
  { id: 'speed', name: 'SPEED', per: 0.07, desc: '7% quicker swings and shots a level' },
  { id: 'reach', name: 'REACH', per: 0.06, desc: '+6% reach a level' },
  { id: 'precision', name: 'PRECISION', per: 0.03, desc: '+3% headshot chance a level' },
];
export const WEAPON_CAPS = {
  fists: { damage: 2, speed: 1, reach: 1, precision: 1 },
  bat: { damage: 3, speed: 2, reach: 2, precision: 1 },
  spear: { damage: 3, speed: 2, reach: 3, precision: 2 },
  katana: { damage: 4, speed: 3, reach: 2, precision: 3 },
  pistol: { damage: 3, speed: 3, reach: 2, precision: 4 },
  cannon: { damage: 5, speed: 3, reach: 3, precision: 4 },
};
export const WEAPON_SPECIALS = {
  fists: { name: 'IRON KNUCKLES', desc: 'The third punch of a combo knocks demons down' },
  bat: { name: 'HOME RUN', desc: 'Heavy swings knock down everything they hit' },
  katana: { name: 'MOONCUT', desc: 'The third cut of a combo deals double' },
  pistol: { name: 'OVERCHARGE', desc: 'Every shot pierces a second demon' },
  spear: { name: 'SKEWER', desc: 'Heavy thrusts pierce three demons' },
  cannon: { name: 'SUPERNOVA', desc: 'The splash is 50% wider' },
};
const WEAPON_UPGRADE_BASE = { fists: 15, bat: 25, katana: 35, pistol: 35, spear: 40, cannon: 50 };

export function weaponMaxLevel(id) {
  return Object.values(WEAPON_CAPS[id] || {}).reduce((s, v) => s + v, 0);
}

/** Cleans a weapon's upgrade levels against its caps. */
export function sanitizeWeaponUps(id, ups = {}) {
  const caps = WEAPON_CAPS[id] || {};
  const out = {};
  for (const t of WEAPON_TRACKS) out[t.id] = Math.max(0, Math.min(caps[t.id] || 0, Math.floor(Number(ups && ups[t.id]) || 0)));
  return out;
}

/** Embers for the next level of any track: it grows with every level the weapon already has. */
export function weaponUpgradeCost(id, ups) {
  const owned = Object.values(sanitizeWeaponUps(id, ups)).reduce((s, v) => s + v, 0);
  return Math.round((WEAPON_UPGRADE_BASE[id] || 30) * Math.pow(1.42, owned));
}

/** The weapon as it fights with its upgrades (and its special, once maxed). */
export function upgradedWeapon(id, ups) {
  const base = WEAPON_BY_ID[id] || WEAPON_BY_ID.fists;
  const u = sanitizeWeaponUps(base.id, ups);
  const caps = WEAPON_CAPS[base.id] || {};
  const special = WEAPON_TRACKS.every((t) => u[t.id] >= (caps[t.id] || 0));
  return {
    ...base,
    damage: base.damage * (1 + 0.12 * u.damage),
    heavyDamage: base.heavyDamage * (1 + 0.12 * u.damage),
    cooldown: base.cooldown * Math.pow(0.93, u.speed),
    range: base.range * (1 + 0.06 * u.reach),
    precision: base.precision + 0.03 * u.precision,
    level: Object.values(u).reduce((s, v) => s + v, 0),
    special,
  };
}

// ---------------------------------------------------------------- M12: Hell Ground (the Tower)
// 100 floors climbed from the pit towards the light. Every attempt starts at floor 1; what counts is
// the highest floor reached. Health refills to 3 cells on every floor; endurance grows (armour that
// soaks hits) and you get stronger with every demon you defeat. A boss every 10 floors, and a much
// steeper climb after floor 50. Floor 50 and floor 100 hand out special weapons and gear.
export const TOWER = { floors: 100, liftSeconds: 2.6, breatherSeconds: 1.6 };

// bosses (CC0 models): a drake, the burning wyrm, and the Maw at the very top
Object.assign(ENEMY_TYPES, {
  drake: { id: 'drake', name: 'EMBER DRAKE', model: 'YellowDragon', hp: 26, speed: 4.2, aggro: 40, reach: 2.6, windup: 0.9, recover: 1.0, radius: 1.1, scale: 1.6, embers: 20, points: 4000, fromMin: 999, boss: true, flying: true },
  wyrm: { id: 'wyrm', name: 'THE BURNING WYRM', model: 'Dragon', hp: 44, speed: 3.6, aggro: 40, reach: 3.0, windup: 1.0, recover: 1.1, radius: 1.5, scale: 2.2, embers: 40, points: 9000, fromMin: 999, boss: true, flying: true },
  maw: { id: 'maw', name: "THE ARCHITECT'S MAW", model: 'Cthulhu', hp: 90, speed: 3.2, aggro: 40, reach: 3.4, windup: 1.0, recover: 1.0, radius: 1.8, scale: 2.6, embers: 120, points: 30000, fromMin: 999, boss: true, flying: true },
});

/** What a floor holds: waves, how strong and fast its demons are, and its boss. */
export function towerFloorSpec(floor) {
  const f = Math.max(1, Math.min(TOWER.floors, floor));
  const steep = Math.max(0, f - 50); // the curve bends hard after 50
  const boss = f % 10 === 0 ? (f === 100 ? 'maw' : f === 50 || f % 20 === 0 ? 'wyrm' : 'drake') : null;
  return {
    floor: f,
    boss,
    waves: boss ? 1 : 1 + Math.floor(f / 20),
    perWave: Math.min(12, 3 + Math.floor(f / 5) + Math.floor(steep / 8)),
    eliteShare: Math.min(0.9, f / 140 + steep / 45),
    hpMult: 1 + f * 0.025 + steep * 0.06,
    speedMult: 1 + Math.min(0.55, f * 0.004 + steep * 0.007),
    armor: Math.min(5, (f >= 5 ? 1 : 0) + Math.floor(f / 15)), // endurance: hits soaked before your hull
  };
}

/** Strength from demons defeated on this climb: +1% damage per kill, up to x2.5. */
export function towerStrength(kills) {
  return 1 + Math.min(1.5, kills * 0.01);
}
