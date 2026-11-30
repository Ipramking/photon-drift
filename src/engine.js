import {
  BIOMES,
  BOARD_RIDE,
  CRAFTS,
  GAME_MODES,
  LANES,
  PHASE,
  PHYSICS,
  POWERUP_SPECS,
  RUNNERS,
  SCORING,
  HELL,
  UNDERWORLD,
  HELL_POWER_IDS,
  HELL_POWERS,
  HELL_SLOTS,
  WEAPON_BY_ID,
  WORLD_THEMES,
  sanitizeWeaponUps,
  getEncounterWindow,
  getGravityWindow,
  gravityCalm,
  getWorldWindow,
  inRealWorld,
  getActForDistance,
  getBiomeStateForDistance,
  getDailySeed,
  getTodayKey,
  minutesToMeters,
  MEMORY_RUNS,
  getWeeklyEvent,
  getPhasePalette,
  laneToX,
  nominalSpeedAtDistance,
} from './config.js';
import { createRng } from './rng.js';
import { TUTORIAL_STEPS, buildTutorialWave, debugBuildPattern, generateWave, resetPatternIds } from './patterns.js';
import { STORY_CHAPTERS, getNextTriggeredChapter } from './story.js';
import {
  applySectorOverride,
  collectFuel,
  enterUnderworld,
  fallOutcome,
  startTower,
  hellButton,
  hellStick,
  hellAim,
  sinceHellExit,
  inHellScene,
  placeFuelCells,
  tickEscape,
  tickUnderworld,
} from './underworld.js';

const TRAIL_LENGTH = 48;
const FX_SEED_SALT = 0x9e3779b9;
const PICKUP_HALF_DEPTH = 1.45;
const DEMO_SECTOR_SECONDS = 12;
const DEMO_BLEND_SECONDS = 2.5;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(t) {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

/**
 * Photon Drift simulation. Runs on a fixed 120 Hz step (AUDIT B1/B8) with render
 * interpolation; the world RNG only builds the track and a separate fx RNG drives
 * particles, so a seed always produces the same track (AUDIT B2).
 */
export class GameEngine {
  constructor(seed = Date.now()) {
    this.seed = seed;
    this.rng = createRng(seed);
    this.fxRng = createRng((seed ^ FX_SEED_SALT) >>> 0);
    this.state = 'title';
    this.events = [];
    this.particles = [];
    this._particlePool = [];
    this.popups = [];
    this.trail = [];
    this.phantomHands = [];
    this.time = 0;
    this.demoDistance = 0;

    // Fixed-step bookkeeping + interpolation for the renderer.
    this.accumulator = 0;
    this.tickCount = 0;
    this.renderAlpha = 1;
    this.lastTickDz = 0;
    this.renderZShift = 0;
    this._savedX = 0;
    this._savedY = 0;

    this.mode = 'endless';
    this.craftId = 'core'; // board skin since M3
    this.weapon = 'fists'; // Underdrift weapon (M9)
    this.runnerId = 'kai';
    this.boardCharges = BOARD_RIDE.startCharges;
    this.trailId = 'ribbon';
    this.paletteId = 'cyber';
    this.themeId = 'auto';
    this.upgrades = { flux: 0, magnet: 0, aegis: 0, score: 0 };
    this.resumeCountdown = 0;
    this.maxParticles = 220;

    this.biomeState = { current: BIOMES[0], next: BIOMES[0], blend: 0, index: 0 };
    this._bounds = { minX: 0, maxX: 0, minY: 0, maxY: 0, centerY: 0 };
    this._snap = {};

    this._initRunState();
  }

  setPreviewLoadout({ craft, runner, trail, palette, theme, mode, upgrades } = {}) {
    if (craft && CRAFTS[craft]) this.craftId = craft;
    if (runner && RUNNERS[runner]) this.runnerId = runner;
    if (trail) this.trailId = trail;
    if (palette) this.paletteId = palette;
    if (theme && WORLD_THEMES[theme]) {
      this.themeId = theme;
      if (this.state === 'title') this._applyDemoBiome();
    }
    if (mode && GAME_MODES[mode]) this.mode = mode;
    if (upgrades) this.upgrades = { ...this.upgrades, ...upgrades };
  }

  setMaxParticles(limit) {
    this.maxParticles = Math.max(40, limit || 220);
  }

  /** Perks come from the runner (each carries one of the 1.x craft perks). */
  getCraftSpec() {
    const runner = RUNNERS[this.runnerId];
    return CRAFTS[runner?.perkCraft] || CRAFTS[this.craftId] || CRAFTS.core;
  }

  /** Starts a 10 s Drift Board ride that absorbs one hit (double-tap / B). */
  useBoard() {
    this._rec(8);
    const p = this.player;
    if (this.state !== 'playing' || this.resumeCountdown > 0 || p.boardTimer > 0 || this.boardCharges <= 0 || inHellScene(this)) return false;
    this.boardCharges--;
    this.stats.boardRides += 1;
    p.boardTimer = BOARD_RIDE.seconds;
    this._spawnRing(p.x, 0.1, 0, '#00f5ff');
    this._spawnPopup('DRIFT BOARD!', p.x, p.y + 1.9, '#9ff7ff');
    this._emit('boardStart', { charges: this.boardCharges });
    return true;
  }

  getModeSpec() {
    return GAME_MODES[this.mode] || GAME_MODES.endless;
  }

  getPalette() {
    return getPhasePalette(this.paletteId);
  }

  _themeFixedIndex() {
    if (this.course) {
      const i = BIOMES.findIndex((b) => b.id === this.course.sector);
      if (i >= 0) return i;
    }
    return (WORLD_THEMES[this.themeId] || WORLD_THEMES.auto).fixedBiomeIndex;
  }

  _initRunState() {
    const modeSpec = this.getModeSpec();

    this.distance = 0;
    this.score = 0;
    this.speed = PHYSICS.baseSpeed + modeSpec.startSpeedBonus;
    this.viewZ = PHYSICS.spawnZ;
    this.motionScale = 1;

    getBiomeStateForDistance(0, this._themeFixedIndex(), this.biomeState);
    this.sector = this.biomeState.current;
    this.sectorIndex = this.biomeState.index;
    this.act = getActForDistance(0);
    this.actBannerTimer = 0;

    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.multiplier = 1;
    this.flux = 0;

    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.flashAlpha = 0;
    this.flashColor = this.getPalette().cyan.primary;
    this.sectorBannerTimer = 0;
    this.resumeCountdown = 0;

    this.triggeredStoryIds = new Set();
    this.triggeredStoryList = [];
    this.activeTransmission = null;
    this.transmissionTimer = 0;

    // Health (GAME-DESIGN §1): every hit costs 1 cell; Aegis Lv2/Lv3 add cells.
    const aegisLv = Number(this.upgrades?.aegis || 0);
    const bonusCells = modeSpec.fixedHealth ? 0 : aegisLv >= 3 ? 2 : aegisLv >= 2 ? 1 : 0;
    const maxHealth = modeSpec.maxHealth + bonusCells;

    this.player = {
      lane: 0,
      x: 0,
      prevX: 0,
      vx: 0,
      y: 0,
      prevY: 0,
      vy: 0,
      grounded: true,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      duckTimer: 0,
      duckHeld: false,
      scaleX: 1,
      scaleY: 1,
      phase: PHASE.CYAN,
      health: maxHealth,
      maxHealth,
      shield: aegisLv >= 1,
      shieldTimer: aegisLv >= 1 ? PHYSICS.shieldStartDuration : 0,
      shieldMax: PHYSICS.shieldStartDuration,
      invulnTimer: 0,
      magnetTimer: 0,
      chronoTimer: 0,
      doubleScoreTimer: 0,
      ghostTimer: 0,
      boostTimer: 0,
      brakeTimer: 0,
      hyperSurgeTimer: 0,
      boardTimer: 0,
      spinAngle: 0,
      slamming: false,
      groundY: 0, // height of what is under the runner (0 = road, train roofs, ramps)
    };

    this.stats = {
      shards: 0,
      phaseBreaks: 0,
      closeCalls: 0,
      surgeBlasts: 0,
      boostPads: 0,
      hyperTriggers: 0,
      zenHits: 0,
      hullHits: 0,
      repairs: 0,
      boardRides: 0,
      handEventsSeen: 0,
      bestCleanSeconds: 0,
      biomesVisited: 1,
      peakSpeedKmh: Math.round(this.speed * PHYSICS.speedToKmh),
      runSeconds: 0,
    };

    // Repair Cell pity timer (GAME-DESIGN §1).
    this.repairPityTimer = -1;
    this.pendingAssistRepair = false;
    this._assistId = -1;

    for (const pt of this.particles) this._particlePool.push(pt);
    this.obstacles = [];
    this.collectibles = [];
    this.phantomHands = [];
    this.particles = [];
    this.popups = [];
    this.trail = [];

    // Track generation state: depends only on absolute distance + world RNG.
    this.nextWaveAbs = 70;
    this.encounter = null;
    this.encounterActive = false;
    this.encounterProgress = 0;
    this.bannerOverride = null;
    this.waveIndex = 0;
    this.entryLanes = [0];
    this.prevTail = Infinity;
    this.prevPatternId = null;
    this.runTicks = 0;
    this.lastTrapAbs = -Infinity;
    this.glitchFx = 0;
    // Habits the Architect learns (endless runs only; Daily never uses them)
    this.laneTime = [0, 0, 0];
    this.shardsTaken = 0;
    this.shardsMissed = 0;
    this.habits = { favLane: 0, followsShards: 0 };

    this.accumulator = 0;
    this.renderAlpha = 1;
    this.lastTickDz = 0;
    this.renderZShift = 0;
    this.debugRun = false;
    this.world = null; // real worlds (M9): { id, gear, biome, startM, endM, blend, inside }
    this._worldInside = false;
    this.gravityFlipped = false; // gravity chambers (M9): up = slide, down = jump, left/right swap
    this.gravityWarnK = -1;
    this.hell = null; // the Underdrift (M9)
    this.hellTrips = 0;
    this.lastHellExitAt = null; // run seconds when you last came out (repeat-fall rule)
    this._lastStickKey = undefined;
    this._lastAimKey = undefined;
    this.lastCrashKind = null;
    this.tower = null; // Hell Ground climb (M12)
    this.towerComplete = false;
    this.hellItems = []; // hell power-ups carried (only work in the Underdrift)
    this.sectorOverride = null;
    this.cleanSeconds = 0;
    // Tutorial state (mode 'tutorial')
    this.tutorialPrompt = null;
    this.tutorialStepIndex = -1;
    this.tutorialComplete = false;
    this.tutorialScriptDone = false;
  }

  /**
   * Debug only (?debug=1&start=<minutes>): jumps a fresh run to a distance so later
   * acts can be previewed. Debug runs are never banked or saved.
   */
  /** Debug only: clear the road and drop one named pattern ahead (screenshots, tuning). */
  debugSpawn(patternId, z = 130) {
    const built = debugBuildPattern(patternId, { rng: this.rng, baseZ: z, speed: this.speed });
    if (!built) return false;
    this.obstacles = built.obstacles;
    this.collectibles = built.collectibles;
    this.phantomHands = [];
    this.nextWaveAbs = this.distance + z + 400;
    return true;
  }

  debugJumpTo(meters) {
    this.debugRun = true;
    this.distance = meters;
    this.nextWaveAbs = meters + 70;
    this.entryLanes = [0];
    this.prevTail = Infinity;
    this.prevPatternId = null;
    this.obstacles = [];
    this.collectibles = [];
    this.phantomHands = [];
    this.speed = nominalSpeedAtDistance(meters) + this.getModeSpec().startSpeedBonus;
    for (const ch of STORY_CHAPTERS) if (ch.meters <= meters) this.triggeredStoryIds.add(ch.id);
    getBiomeStateForDistance(meters, this._themeFixedIndex(), this.biomeState);
    this.sector = this.biomeState.current;
    this.sectorIndex = this.biomeState.index;
    this.act = getActForDistance(meters);
    this.actBannerTimer = 3.4;
    this._fillUpcomingWaves();
  }

  startRun(seedOrOpts = Date.now()) {
    let seed = Date.now();
    if (typeof seedOrOpts === 'number') {
      seed = seedOrOpts;
    } else if (seedOrOpts && typeof seedOrOpts === 'object') {
      if (seedOrOpts.mode && GAME_MODES[seedOrOpts.mode]) this.mode = seedOrOpts.mode;
      if (seedOrOpts.craft && CRAFTS[seedOrOpts.craft]) this.craftId = seedOrOpts.craft;
      this.weapon = seedOrOpts.weapon && WEAPON_BY_ID[seedOrOpts.weapon] ? seedOrOpts.weapon : 'fists';
      this.weaponUps = sanitizeWeaponUps(this.weapon, seedOrOpts.weaponUps); // Armory levels (M11)
      if (seedOrOpts.runner && RUNNERS[seedOrOpts.runner]) this.runnerId = seedOrOpts.runner;
      if (Number.isFinite(seedOrOpts.boardCharges)) this.boardCharges = Math.max(0, Math.floor(seedOrOpts.boardCharges));
      if (seedOrOpts.trail) this.trailId = seedOrOpts.trail;
      if (seedOrOpts.palette) this.paletteId = seedOrOpts.palette;
      if (seedOrOpts.theme && WORLD_THEMES[seedOrOpts.theme]) this.themeId = seedOrOpts.theme;
      if (seedOrOpts.upgrades) this.upgrades = { ...this.upgrades, ...seedOrOpts.upgrades };
      if (Array.isArray(seedOrOpts.knownTraps)) this.knownTraps = new Set(seedOrOpts.knownTraps);
      this.course = seedOrOpts.course ? MEMORY_RUNS.find((c) => c.id === seedOrOpts.course) || null : null;
      this.eventWeek = typeof seedOrOpts.eventWeek === 'string' ? seedOrOpts.eventWeek : null;
      if (this.course) this.mode = 'memory';
      else if (this.mode === 'memory') this.mode = 'endless';
      if (typeof seedOrOpts.seed === 'number') {
        seed = seedOrOpts.seed;
      } else if (this.mode === 'daily') {
        seed = getDailySeed();
      }
    } else if (this.mode === 'daily') {
      seed = getDailySeed();
    }

    this.seed = seed;
    this.rng = createRng(seed);
    this.fxRng = createRng((seed ^ FX_SEED_SALT) >>> 0);
    resetPatternIds();
    this._initRunState();
    // Replay (M6): everything that shapes the run, then every input with its tick. The engine
    // is deterministic, so this reproduces the run exactly: ghosts and leaderboard checks.
    this.replay = {
      v: 1,
      seed,
      mode: this.mode,
      day: this.mode === 'daily' ? getTodayKey() : null,
      craft: this.craftId,
      runner: this.runnerId,
      boardCharges: this.boardCharges,
      theme: this.themeId,
      upgrades: { ...this.upgrades },
      knownTraps: [...(this.knownTraps || [])],
      eventWeek: this.eventWeek || null,
      course: this.course ? this.course.id : null,
      weapon: this.weapon,
      weaponUps: { ...(this.weaponUps || {}) },
      actions: [],
    };
    this.eventSectorId = this.eventWeek && !this.course && this.mode !== 'tutorial' ? getWeeklyEvent(this.eventWeek).sectorId : null;
    this.ghost = { d: [], x: [], y: [], f: [] };
    this.state = 'playing';
    this.sectorBannerTimer = 2.4;
    const startMinute = this.course ? this.course.minute : this.getModeSpec().startMinute || 0;
    this.startDistance = 0;
    this.coursePatternIdx = 0;
    this.coursePatternLog = [];
    this.courseEndAbs = Infinity;
    this.courseShardsTotal = 0;
    this.courseCleared = false;
    if (startMinute > 0) {
      this.startDistance = minutesToMeters(startMinute);
      // Overdrive starts deep: earlier chapters count as heard, waves start from there
      const m = minutesToMeters(startMinute);
      this.distance = m;
      this.nextWaveAbs = m + 70;
      this.speed = nominalSpeedAtDistance(m) + this.getModeSpec().startSpeedBonus;
      for (const ch of STORY_CHAPTERS) if (ch.meters <= m) this.triggeredStoryIds.add(ch.id);
      getBiomeStateForDistance(m, this._themeFixedIndex(), this.biomeState);
      this.sector = this.biomeState.current;
      this.sectorIndex = this.biomeState.index;
      this.act = getActForDistance(m);
    }
    if (this.getModeSpec().tower) startTower(this); // Hell Ground: no track, straight to floor 1
    else this._fillUpcomingWaves();
    this._emit('runStart', { sector: this.sector, mode: this.mode });
  }

  pause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.resumeCountdown = 0;
      this._emit('pause');
    }
  }

  resume(withCountdown = false) {
    if (this.state === 'paused') {
      this.state = 'playing';
      this.resumeCountdown = withCountdown ? 2.1 : 0;
      this.accumulator = 0;
      this._emit('resume', { countdown: withCountdown });
    }
  }

  togglePause(withCountdown = false) {
    if (this.state === 'playing') this.pause();
    else if (this.state === 'paused') this.resume(withCountdown);
  }

  finishRunEarly() {
    if (this.state === 'playing' || this.state === 'paused') {
      this.state = 'gameover';
      this.resumeCountdown = 0;
      this._emit('runFinish', { score: Math.floor(this.score), distance: Math.floor(this.distance) });
    }
  }

  returnToTitle() {
    this._initRunState();
    this.state = 'title';
    this._applyDemoBiome();
  }

  // --- Player controls ---

  /** Fight stick (Hell 2.0): dir 0..15 clockwise from up, -1 to let go; mag 1 walk / 2 run. */
  fightStick(dir, mag = 2) {
    const d = dir < 0 ? -1 : Math.max(0, Math.min(15, Math.round(dir)));
    const m = mag >= 2 ? 2 : 1;
    const key = d < 0 ? -1 : d * 2 + m;
    if (key === this._lastStickKey) return;
    this._lastStickKey = key;
    this._rec(d < 0 ? 99 : 100 + d * 2 + (m - 1));
    if (this.state !== 'playing') return;
    hellStick(this, d, m);
  }

  /** First-person aim (fight camera): dir 0..31 clockwise from forward, -1 = off (third person). */
  fightAim(dir) {
    const d = dir < 0 ? -1 : ((Math.round(dir) % 32) + 32) % 32;
    if (d === this._lastAimKey) return;
    this._lastAimKey = d;
    this._rec(d < 0 ? 182 : 150 + d);
    if (this.state !== 'playing') return;
    hellAim(this, d);
  }

  /** Fight buttons: attack (down/up), jump, slide, power, cycle. */
  fightButton(name, down = true) {
    const code = FIGHT_CODES[name + (name === 'attack' ? (down ? 'Down' : 'Up') : '')];
    if (!code) return;
    this._rec(code);
    if (this.state !== 'playing') return;
    hellButton(this, name, down);
  }

  _rec(code) {
    if (this.replay && this.state === 'playing') this.replay.actions.push(this.runTicks, code);
  }

  moveLane(delta) {
    this._rec(delta < 0 ? 1 : 2);
    if (this.state !== 'playing' || this.resumeCountdown > 0) return false;
    if (inHellScene(this)) return false;
    if (this.gravityFlipped) delta = -delta; // the view is upside down: screen-left stays left
    const nextLane = clamp(this.player.lane + delta, LANES[0], LANES[LANES.length - 1]);
    if (nextLane === this.player.lane) return false;
    this.player.lane = nextLane;
    this._emit('laneShift', { lane: nextLane, delta, gear: this.world && this.world.inside ? this.world.gear : null });
    return true;
  }

  jump() {
    this._rec(3);
    if (this.state !== 'playing' || this.resumeCountdown > 0) return false;
    if (inHellScene(this)) return false;
    if (this.gravityFlipped) return this._slide(false); // swipe up = slide on the ceiling
    return this._jumpNow();
  }

  _jumpNow() {
    this.player.jumpBufferTimer = PHYSICS.jumpBufferTime;
    return this._tryConsumeJump();
  }

  _tryConsumeJump() {
    const p = this.player;
    if (p.jumpBufferTimer > 0 && (p.grounded || p.coyoteTimer > 0)) {
      p.vy = PHYSICS.jumpVelocity;
      p.grounded = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.duckTimer = 0;
      p.scaleX = 0.76;
      p.scaleY = 1.32;
      this._spawnBurst(p.x, p.y + 0.25, 0, this._activeOrbColor(), 10, 5.5);
      this._emit('jump');
      return true;
    }
    return false;
  }

  duck(held = false) {
    this._rec(held ? 4 : 5);
    if (this.state !== 'playing' || this.resumeCountdown > 0) return false;
    if (inHellScene(this)) return false;
    if (this.gravityFlipped) return this._jumpNow(); // swipe down = jump on the ceiling
    return this._slide(held);
  }

  _slide(held) {
    const p = this.player;
    p.duckHeld = held;
    if (!p.grounded && p.y > p.groundY + 0.15) {
      p.vy = Math.min(p.vy, PHYSICS.slamVelocity);
      p.slamming = true;
      p.duckTimer = PHYSICS.duckDuration * 0.7;
      p.scaleX = 0.72;
      p.scaleY = 1.36;
      this._emit('slam');
      return true;
    }
    const wasDucking = p.duckTimer > 0;
    p.duckTimer = PHYSICS.duckDuration;
    if (!wasDucking) {
      p.scaleX = 1.38;
      p.scaleY = 0.45;
      this._emit('duck');
    }
    return true;
  }

  releaseDuck() {
    this._rec(6);
    this.player.duckHeld = false;
  }

  togglePhase() {
    this._rec(7);
    if (this.state !== 'playing' || this.resumeCountdown > 0) return false;
    if (inHellScene(this)) return false;
    this.player.phase = this.player.phase === PHASE.CYAN ? PHASE.MAGENTA : PHASE.CYAN;
    const color = this.getPalette()[this.player.phase].primary;
    this.player.scaleX = 1.24;
    this.player.scaleY = 1.24;
    this._spawnRing(this.player.x, this.player.y + PHYSICS.orbRadius, 0, color);
    this._spawnBurst(this.player.x, this.player.y + PHYSICS.orbRadius, 0, color, 8, 4.5);
    this._emit('phaseShift', { phase: this.player.phase });
    return true;
  }

  isDucking() {
    return this.player.grounded && (this.player.duckTimer > 0 || this.player.duckHeld);
  }

  getPlayerBounds(out = this._bounds) {
    const p = this.player;
    const height = this.isDucking() ? PHYSICS.duckHeight : PHYSICS.standingHeight;
    const halfWidth = PHYSICS.orbRadius * 0.78;
    out.minX = p.x - halfWidth;
    out.maxX = p.x + halfWidth;
    out.minY = p.y;
    out.maxY = p.y + height;
    out.centerY = p.y + height * 0.5;
    return out;
  }

  consumeEvents() {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  _emit(type, data = {}) {
    this.events.push({ type, ...data });
  }

  _activeOrbColor() {
    if (this.player.hyperSurgeTimer > 0) return '#ffffff';
    if (this.player.ghostTimer > 0) return '#c77dff';
    return this.getPalette()[this.player.phase].primary;
  }

  _scoreMultiplier() {
    const modeSpec = this.getModeSpec();
    const scoreUpgradeMult = 1 + (this.upgrades?.score || 0) * 0.1;
    const hyperMult = this.player.hyperSurgeTimer > 0 ? 2 : 1;
    const doubleMult = this.player.doubleScoreTimer > 0 ? 2 : 1;
    return this.multiplier * modeSpec.scoreMult * scoreUpgradeMult * hyperMult * doubleMult;
  }

  // --- Time stepping ---

  /**
   * Advances the simulation by real frame time using fixed 120 Hz ticks.
   * Returns the number of ticks run. Sets renderAlpha / renderZShift for
   * interpolated rendering.
   */
  advance(frameDt) {
    const FIXED = PHYSICS.fixedDt;
    if (this.debugFreeze || this.state === 'paused') {
      this.accumulator = 0;
      this.renderAlpha = 1;
      this.renderZShift = 0;
      return 0;
    }
    this.accumulator += clamp(frameDt || 0, 0, 0.25);
    let steps = 0;
    while (this.accumulator >= FIXED - 1e-9 && steps < PHYSICS.maxStepsPerFrame) {
      this._tick(FIXED);
      this.accumulator -= FIXED;
      steps++;
    }
    // After a long hitch, drop the backlog instead of fast-forwarding (no spiral of death).
    if (this.accumulator > FIXED) this.accumulator = FIXED * 0.5;
    if (this.accumulator < 0) this.accumulator = 0;
    this.renderAlpha = clamp(this.accumulator / FIXED, 0, 1);
    this.renderZShift = (1 - this.renderAlpha) * this.lastTickDz;
    return steps;
  }

  /** Back-compat alias used by tests and tools. */
  step(dt) {
    return this.advance(dt);
  }

  /** Puts the player at its interpolated position for drawing. Pair with endRenderView(). */
  beginRenderView() {
    const p = this.player;
    const a = this.renderAlpha;
    this._savedX = p.x;
    this._savedY = p.y;
    p.x = p.prevX + (p.x - p.prevX) * a;
    p.y = p.prevY + (p.y - p.prevY) * a;
    return this.renderZShift;
  }

  endRenderView() {
    this.player.x = this._savedX;
    this.player.y = this._savedY;
  }

  _tick(dt) {
    this.time += dt;
    this.tickCount++;
    const p = this.player;
    p.prevX = p.x;
    p.prevY = p.y;
    this.lastTickDz = 0;

    if (this.state === 'title') {
      this._stepTitleDemo(dt);
      return;
    }

    if (this.state === 'gameover') {
      this._stepParticlesAndPopups(dt * 0.65);
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.2);
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.8);
      return;
    }

    if (this.state !== 'playing') return;
    this.runTicks++;
    // ghost samples every 0.1 s: distance (dm), x and y (cm), flags (ducking, phase, board)
    if (this.ghost && this.runTicks % 12 === 0 && this.ghost.d.length < 40000) {
      const p = this.player;
      this.ghost.d.push(Math.round(this.distance * 10));
      this.ghost.x.push(Math.round(p.x * 100));
      this.ghost.y.push(Math.round(p.y * 100));
      this.ghost.f.push((this.isDucking() ? 1 : 0) | (p.phase === PHASE.MAGENTA ? 2 : 0) | (p.boardTimer > 0 ? 4 : 0));
    }

    if (this.resumeCountdown > 0) {
      const prevCeil = Math.ceil(this.resumeCountdown);
      this.resumeCountdown = Math.max(0, this.resumeCountdown - dt);
      const nextCeil = Math.ceil(this.resumeCountdown);
      if (nextCeil !== prevCeil && nextCeil > 0) this._emit('countdownTick', { value: nextCeil });
      return;
    }

    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 3.4);
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.8);
    if (this.sectorBannerTimer > 0) this.sectorBannerTimer = Math.max(0, this.sectorBannerTimer - dt);
    if (this.actBannerTimer > 0) this.actBannerTimer = Math.max(0, this.actBannerTimer - dt);
    if (this.transmissionTimer > 0) {
      this.transmissionTimer = Math.max(0, this.transmissionTimer - dt);
      if (this.transmissionTimer === 0) this.activeTransmission = null;
    }

    // The Underdrift (M9): the fall, the fight and the tunnel run on their own rules.
    if (inHellScene(this)) {
      this.stats.runSeconds += dt;
      tickUnderworld(this, dt);
      this._stepParticlesAndPopups(dt);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this._stepParticlesAndPopups(dt * 0.35);
      return;
    }

    this.stats.runSeconds += dt;
    this.cleanSeconds += dt;
    if (this.cleanSeconds > this.stats.bestCleanSeconds) this.stats.bestCleanSeconds = this.cleanSeconds;
    const modeSpec = this.getModeSpec();
    const craft = this.getCraftSpec();

    // Speed follows the nominal curve (fast to 300 km/h, then a slow climb to 500).
    const targetBaseSpeed = modeSpec.fixedSpeed
      ? PHYSICS.baseSpeed
      : Math.max(PHYSICS.baseSpeed - 6, nominalSpeedAtDistance(this.distance) + modeSpec.startSpeedBonus);
    const surgeBonus = p.hyperSurgeTimer > 0 ? PHYSICS.hyperSurgeSpeedBonus : 0;
    const padBonus = (p.boostTimer > 0 ? PHYSICS.boostPadSpeedBonus : 0) - ((p.brakeTimer || 0) > 0 ? PHYSICS.brakePadSpeedDrop : 0);
    const targetSpeed = targetBaseSpeed + surgeBonus + padBonus;
    this.speed += (targetSpeed - this.speed) * (1 - Math.exp(-4.5 * dt));

    const kmh = this.speed * PHYSICS.speedToKmh;
    // "As speed rises, the action gets faster too": movers scale with speed.
    this.motionScale = clamp(0.9 + ((kmh - 150) / 350) * 0.5, 0.9, 1.4);
    this.viewZ = clamp(this.speed * PHYSICS.lookAheadSeconds, PHYSICS.spawnZ, PHYSICS.maxViewZ);

    // Chrono Slow warps the world to 0.62x while keeping full score gain.
    const timeScale = p.chronoTimer > 0 ? PHYSICS.chronoTimeScale : 1.0;
    const dz = this.speed * timeScale * dt;
    this.lastTickDz = dz;
    const displayKmh = Math.round(kmh);
    if (displayKmh > this.stats.peakSpeedKmh) this.stats.peakSpeedKmh = displayKmh;

    this.distance += dz;
    this.score += dz * SCORING.distancePointsPerMeter * this._scoreMultiplier();

    // Sectors (biomes) and acts.
    const prevBiomeId = this.sector.id;
    getBiomeStateForDistance(this.distance, this._themeFixedIndex(), this.biomeState);
    if (this.sectorOverride) applySectorOverride(this);
    this._updateWorld(modeSpec);
    this.sector = this.world && this.world.blend > 0.5 ? this.world.biome : this.biomeState.current;
    this.sectorIndex = this.biomeState.index;
    if (this.sector.id !== prevBiomeId) {
      this.stats.biomesVisited += 1;
      this.sectorBannerTimer = 2.8;
      this.flashColor = this.sector.railColor;
      this.flashAlpha = 0.22;
      this._emit('sectorChange', { sector: this.sector });
    }
    const act = getActForDistance(this.distance);
    if (act.id !== this.act.id) {
      this.act = act;
      this.actBannerTimer = 3.4;
      this.bannerOverride = null;
      this._emit('actChange', { act });
    }

    if (!modeSpec.noEncounters && !this.hell) this._updateEncounter();
    this._updateGravity(modeSpec);
    if (this.hell) {
      tickEscape(this, dt);
      if (this.state !== 'playing') return;
    }
    if (this.course && !this.courseCleared && this.distance >= this.courseEndAbs) {
      this.courseCleared = true;
      this.state = 'gameover';
      this.flashColor = '#ffd166';
      this.flashAlpha = 0.3;
      this._emit('courseComplete', { id: this.course.id });
      return;
    }

    const nextChapter = modeSpec.noStory || this.hell ? null : getNextTriggeredChapter(this.distance, this.triggeredStoryIds);
    if (nextChapter) {
      this.triggeredStoryIds.add(nextChapter.id);
      this.triggeredStoryList.push(nextChapter.id);
      this.activeTransmission = nextChapter;
      this.transmissionTimer = 6.2;
      this._emit('storyTransmission', { chapter: nextChapter });
    }

    // Timers
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.magnetTimer > 0) p.magnetTimer = Math.max(0, p.magnetTimer - dt);
    if (p.chronoTimer > 0) p.chronoTimer = Math.max(0, p.chronoTimer - dt);
    if (p.doubleScoreTimer > 0) p.doubleScoreTimer = Math.max(0, p.doubleScoreTimer - dt);
    if (p.ghostTimer > 0) p.ghostTimer = Math.max(0, p.ghostTimer - dt);
    if (p.boostTimer > 0) p.boostTimer = Math.max(0, p.boostTimer - dt);
    if (p.brakeTimer > 0) p.brakeTimer = Math.max(0, p.brakeTimer - dt);
    if (p.shield && p.shieldTimer > 0) {
      p.shieldTimer = Math.max(0, p.shieldTimer - dt);
      if (p.shieldTimer <= 0) {
        p.shield = false;
        this._spawnPopup('SHIELD FADED', p.x, p.y + 1.6, '#39ff14');
        this._emit('shieldFade');
      }
    }
    if (this.glitchFx > 0) this.glitchFx = Math.max(0, this.glitchFx - dt * 2.5);
    this._updateHabits(dt);
    if (p.boardTimer > 0) {
      p.boardTimer = Math.max(0, p.boardTimer - dt);
      if (p.boardTimer === 0) this._emit('boardEnd');
    }
    if (p.hyperSurgeTimer > 0) {
      p.hyperSurgeTimer = Math.max(0, p.hyperSurgeTimer - dt);
      if (p.hyperSurgeTimer === 0) {
        p.invulnTimer = Math.max(p.invulnTimer, 0.75);
        this._emit('hyperEnd');
      }
    }
    if (this.repairPityTimer > 0) {
      if (p.health >= p.maxHealth) {
        this.repairPityTimer = -1;
      } else {
        this.repairPityTimer -= dt;
        if (this.repairPityTimer <= 0) {
          this.repairPityTimer = -1;
          this.pendingAssistRepair = true;
        }
      }
    }

    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.multiplier = 1;
      }
    }

    // Lateral spring, a little snappier at high speed.
    const targetX = laneToX(p.lane);
    const prevX = p.x;
    const speedHandlingBoost = 1 + Math.max(0, (this.speed - 40) / 160);
    const laneSpring = PHYSICS.laneSpring * craft.laneSpringMult * speedHandlingBoost;
    p.x += (targetX - p.x) * (1 - Math.exp(-laneSpring * dt));
    p.vx = (p.x - prevX) / dt;

    if (p.jumpBufferTimer > 0) p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    if (p.grounded) {
      p.coyoteTimer = PHYSICS.coyoteTime;
    } else if (p.coyoteTimer > 0) {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    // Ground under the runner: the road, a ramp, or a train roof (the second level).
    let ground = this._groundHeightAt(p.x);
    p.groundY = ground;
    if (p.grounded) {
      if (ground < p.y - 0.02) {
        // ran off the end of a roof or stepped sideways off it: fall
        p.grounded = false;
        p.vy = Math.min(p.vy, 0);
        p.coyoteTimer = PHYSICS.coyoteTime;
      } else if (ground <= p.y + 0.6) {
        p.y = ground; // walking up a ramp, or standing on a roof
      }
      // anything taller than a step is a wall (a train front or side): collision handles it
    }
    if (!p.grounded) {
      const prevVy = p.vy;
      p.vy += PHYSICS.gravity * dt;
      p.y += p.vy * dt;
      // Land on the roof only when coming down onto it from above; otherwise the road.
      const landY = p.prevY >= ground - 0.35 ? ground : 0;
      if (p.y <= landY && p.vy <= 0) {
        p.y = landY;
        ground = landY;
        p.groundY = landY;
        p.vy = 0;
        p.grounded = true;
        const hardSlam = prevVy <= PHYSICS.slamVelocity * 0.75;
        p.slamming = false;
        p.scaleX = hardSlam ? 1.45 : 1.26;
        p.scaleY = hardSlam ? 0.55 : 0.78;
        if (hardSlam) {
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.32);
          this._spawnRing(p.x, ground + 0.08, 0, this._activeOrbColor());
          this._spawnBurst(p.x, ground + 0.15, 0, this._activeOrbColor(), 14, 7.5);
          this._stompShockwave();
          this._emit('slamLand');
        } else {
          this._spawnBurst(p.x, ground + 0.1, 0, this._activeOrbColor(), 5, 3.5);
        }
        this._tryConsumeJump();
      }
    } else {
      this._tryConsumeJump();
    }

    if (p.duckTimer > 0 && !p.duckHeld) p.duckTimer = Math.max(0, p.duckTimer - dt);
    const ducking = this.isDucking();
    const springScale = 1 - Math.exp(-15 * dt);
    p.scaleX += ((ducking ? 1.36 : 1.0) - p.scaleX) * springScale;
    p.scaleY += ((ducking ? 0.44 : 1.0) - p.scaleY) * springScale;
    p.spinAngle += dz * 0.5;

    this._pushTrail(p.x, p.y + (ducking ? PHYSICS.duckHeight * 0.5 : PHYSICS.orbRadius), p.phase, dz);

    this._fillUpcomingWaves();
    this._updateCollectibles(dt, dz);
    this._updateObstacles(dt, dz);
    this._updatePhantomHands(dt, dz);
    this._stepParticlesAndPopups(dt);
    if (modeSpec.id === 'tutorial') this._updateTutorial();
  }

  /** Real worlds (M9, §15.6): blend the palette towards the world, hand out its gear on entry. */
  _updateWorld(modeSpec) {
    const off = this.course || this.hell || modeSpec.id === 'tutorial' || this._themeFixedIndex() !== null;
    const wasInside = Boolean(this._worldInside); // the window object is reused, so keep our own flag
    const w = off ? null : getWorldWindow(this.distance, this.seed, this._ww || (this._ww = {}));
    this.world = w && w.active ? w : null;
    if (this.world) {
      // the natural sector fades into the world (and back out at the end)
      this.biomeState.next = this.world.biome;
      this.biomeState.blend = this.world.blend;
    }
    const inside = Boolean(this.world && this.world.inside);
    this._worldInside = inside;
    if (inside !== wasInside) {
      if (inside) this.stats.worldsVisited = (this.stats.worldsVisited || 0) + 1;
      this._emit(inside ? 'worldEnter' : 'worldExit', { id: w && w.id, gear: w && w.gear });
    }
  }

  /** Gravity chambers (M9, §15.5): announce, flip, restore. Not in tutorials, Memory Runs or the Underdrift. */
  _updateGravity(modeSpec) {
    const w = this.course || this.hell || modeSpec.id === 'tutorial' ? null : getGravityWindow(this.distance, this._gw || (this._gw = {}));
    if (w && w.warn && this.gravityWarnK !== w.k) {
      this.gravityWarnK = w.k;
      this.bannerOverride = { name: 'GRAVITY CHAMBER', subtitle: 'UP IS SLIDE · DOWN IS JUMP' };
      this.actBannerTimer = 2.6;
      this._emit('gravityWarn');
    }
    const on = Boolean(w && w.active);
    if (on === this.gravityFlipped) return;
    this.gravityFlipped = on;
    const p = this.player;
    p.duckHeld = false;
    if (on) this.stats.gravityChambers = (this.stats.gravityChambers || 0) + 1;
    this._spawnPopup(on ? 'GRAVITY FLIPPED' : 'GRAVITY RESTORED', p.x, p.y + 1.9, '#9ff7ff');
    this._emit('gravityFlip', { on });
  }

  /** Shows the prompt for the next scripted wave and ends the tutorial after the last one. */
  _updateTutorial() {
    let nearest = null;
    for (const o of this.obstacles) {
      if (typeof o.tutorialStep !== 'number' || o.z < -1.5 || o.z > 95) continue;
      if (!nearest || o.z < nearest.z) nearest = o;
    }
    if (nearest) {
      if (nearest.tutorialStep !== this.tutorialStepIndex) {
        this.tutorialStepIndex = nearest.tutorialStep;
        this.tutorialPrompt = TUTORIAL_STEPS[nearest.tutorialStep];
        this._emit('tutorialStep', { step: nearest.tutorialStep });
      }
    } else if (this.tutorialScriptDone && !this.tutorialComplete) {
      const anyLeft = this.obstacles.some((o) => typeof o.tutorialStep === 'number');
      if (!anyLeft) {
        this.tutorialComplete = true;
        this.tutorialPrompt = null;
        this._emit('tutorialComplete');
      }
    }
  }

  _pushTrail(x, y, phase, dz) {
    const p = this.player;
    const node = this.trail.length >= TRAIL_LENGTH ? this.trail.pop() : {};
    node.x = x;
    node.y = y;
    node.z = 0;
    node.phase = phase;
    node.hyper = p.hyperSurgeTimer > 0;
    node.ghost = p.ghostTimer > 0;
    node.boost = p.boostTimer > 0;
    this.trail.unshift(node);
    for (let i = 1; i < this.trail.length; i++) this.trail[i].z -= dz;
  }

  _applyDemoBiome() {
    const fixed = this._themeFixedIndex();
    if (fixed !== null) {
      getBiomeStateForDistance(0, fixed, this.biomeState);
    } else {
      // Title screen cycles the calm sectors every few seconds.
      const ids = [0, 1, 2, 3];
      const k = Math.floor(this.time / DEMO_SECTOR_SECONDS);
      const within = this.time - k * DEMO_SECTOR_SECONDS;
      const blendStart = DEMO_SECTOR_SECONDS - DEMO_BLEND_SECONDS;
      this.biomeState.current = BIOMES[ids[k % ids.length]];
      this.biomeState.next = BIOMES[ids[(k + 1) % ids.length]];
      this.biomeState.blend = within > blendStart ? (within - blendStart) / DEMO_BLEND_SECONDS : 0;
      this.biomeState.index = ids[k % ids.length];
    }
    this.sector = this.biomeState.current;
    this.sectorIndex = this.biomeState.index;
  }

  _stepTitleDemo(dt) {
    const dz = PHYSICS.baseSpeed * 0.72 * dt;
    this.demoDistance += dz;
    this.lastTickDz = dz;
    this._applyDemoBiome();

    const p = this.player;
    p.spinAngle += dz * 0.6;
    p.x = Math.sin(this.time * 0.72) * 1.15;
    p.vx = Math.cos(this.time * 0.72) * 1.15 * 0.72;
    p.y = 0.25 + Math.sin(this.time * 2.1) * 0.14;
    p.phase = Math.floor(this.time / 4.2) % 2 === 0 ? PHASE.CYAN : PHASE.MAGENTA;
    this._pushTrail(p.x, p.y + PHYSICS.orbRadius, p.phase, dz);
  }

  _fillUpcomingWaves() {
    const modeSpec = this.getModeSpec();
    while (this.nextWaveAbs - this.distance < this.viewZ) {
      const absZ = this.nextWaveAbs;
      const baseZ = absZ - this.distance;
      const speed = modeSpec.fixedSpeed
        ? PHYSICS.baseSpeed
        : Math.max(PHYSICS.baseSpeed - 6, nominalSpeedAtDistance(absZ) + modeSpec.startSpeedBonus);
      if (modeSpec.id === 'tutorial') {
        const tWave = buildTutorialWave(this.waveIndex, baseZ, speed);
        if (!tWave) {
          this.tutorialScriptDone = true;
          this.nextWaveAbs = Infinity;
          break;
        }
        for (const o of tWave.obstacles) this.obstacles.push(o);
        for (const c of tWave.collectibles) this.collectibles.push(c);
        this.nextWaveAbs += tWave.length;
        this.waveIndex++;
        continue;
      }
      const wave = generateWave({
        rng: this.rng,
        baseZ,
        absZ,
        speed,
        waveIndex: this.waveIndex,
        entryLanes: this.entryLanes,
        prevTail: this.prevTail,
        prevPatternId: this.prevPatternId,
        allowRepair: modeSpec.allowRepair !== false,
        lastTrapAbs: this.lastTrapAbs,
        habits: modeSpec.id === 'daily' || this.course ? null : this.habits,
        forcePattern: this.course ? this.course.patterns[this.coursePatternIdx] : null,
        realm: this.hell ? 'underdrift' : !this.course && modeSpec.id !== 'tutorial' && inRealWorld(absZ, absZ + 160, this.seed) ? 'world' : null,
      });
      if (this.course) {
        (this.coursePatternLog || (this.coursePatternLog = [])).push(wave.patternId);
        this.coursePatternIdx++;
        for (const c of wave.collectibles) if (c.kind === 'shard') this.courseShardsTotal++;
      }
      this.lastTrapAbs = wave.trapAbs;
      if (!this.course && modeSpec.id !== 'tutorial') {
        const base = this.distance;
        wave.obstacles = wave.obstacles.filter((o) => {
          const half = (o.depth || 1) / 2;
          return !gravityCalm(base + o.z - half, base + o.z + half);
        });
        if (wave.phantomHand && gravityCalm(base + wave.phantomHand.z - 4, base + wave.phantomHand.z + 4)) wave.phantomHand = null;
      }
      for (const o of wave.obstacles) this.obstacles.push(o);
      // Weekly event: in the featured sector one shard of each wave becomes a memory chip
      if (this.eventSectorId && getBiomeStateForDistance(absZ, this._themeFixedIndex(), this._evState || (this._evState = {})).current.id === this.eventSectorId) {
        const shards = wave.collectibles.filter((c) => c.kind === 'shard');
        if (shards.length) {
          const pick = shards[Math.floor(absZ * 7.31) % shards.length];
          pick.kind = 'token';
          pick.y = Math.max(pick.y, 1.0);
        }
      }
      if (this.hell && this.hell.phase === 'escape') placeFuelCells(this, wave);
      // Hell power-up crystals (M10): rare red crystals, one Lumen of a wave now and then. Placed
      // from the distance alone (no world RNG), so the track stays the same and replays match.
      if (!this.course && !modeSpec.noCrash && modeSpec.id !== 'tutorial' && !this.hell && absZ > 2000) {
        const roll = (Math.sin(absZ * 12.9898) * 43758.5453) % 1;
        if (Math.abs(roll) < 0.07) {
          const shards = wave.collectibles.filter((c) => c.kind === 'shard');
          if (shards.length) {
            const pick = shards[Math.floor(Math.abs(roll) * 1000) % shards.length];
            pick.kind = 'crystal';
            pick.power = HELL_POWER_IDS[Math.floor(absZ / 7) % HELL_POWER_IDS.length];
            pick.y = Math.max(pick.y, 1.05);
          }
        }
      }
      for (const c of wave.collectibles) this.collectibles.push(c);
      if (wave.phantomHand) this.phantomHands.push(wave.phantomHand);

      // Pity Repair Cell: placed in the open stretch after this wave. It never
      // touches the world RNG, so the track itself stays identical.
      if (this.pendingAssistRepair) {
        this.pendingAssistRepair = false;
        if (this.player.health < this.player.maxHealth) {
          const lane = wave.exitLanes.includes(0) ? 0 : wave.exitLanes[0];
          const z = baseZ + wave.lastRowOffset + (wave.length - wave.lastRowOffset) * 0.5 + 3.5;
          this.collectibles.push({
            id: this._assistId--,
            kind: 'repair',
            lane,
            x: laneToX(lane),
            y: 1.05,
            z,
            collected: false,
            assist: true,
          });
        }
      }

      this.entryLanes = wave.exitLanes;
      this.prevTail = wave.length - wave.lastRowOffset;
      this.prevPatternId = wave.patternId;
      this.nextWaveAbs += wave.length;
      this.waveIndex++;
      if (this.course && this.coursePatternIdx >= this.course.patterns.length) {
        // the course is fully laid out: it ends a little after the last wave
        this.courseEndAbs = this.nextWaveAbs + 25;
        this.nextWaveAbs = Infinity;
        break;
      }
    }
  }

  _updateCollectibles(dt, dz) {
    const p = this.player;
    const craft = this.getCraftSpec();
    const magnetLv = Number(this.upgrades?.magnet || 0);
    const pCenterY = p.y + (this.isDucking() ? PHYSICS.duckHeight * 0.5 : PHYSICS.orbRadius);
    const pullRadius = p.magnetTimer > 0 ? PHYSICS.magnetRadius + magnetLv * 1.5 : craft.passivePullRadius;

    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const item = this.collectibles[i];
      const prevZ = item.z;
      item.z -= dz;
      if (item.flicked) {
        item.x += item.fvx * dt;
        item.y += item.fvy * dt;
        item.fvy -= 22 * dt;
        if (item.y < -2 || Math.abs(item.x) > 14 || item.z < PHYSICS.despawnZ) this.collectibles.splice(i, 1);
        continue;
      }

      if (item.kind === 'shard' && !item.collected && pullRadius > 0) {
        const dx = p.x - item.x;
        const dy = pCenterY - item.y;
        const distZ = item.z;
        if (distZ > -2 && dx * dx + dy * dy + distZ * distZ < pullRadius * pullRadius) {
          const pull = Math.min(1, dt * (p.magnetTimer > 0 ? 15 : 9.5));
          item.x += dx * pull;
          item.y += dy * pull;
          item.z += (0 - item.z) * pull * 0.65;
        }
      }

      // Swept pickup: did the item pass through the player's slab this tick?
      if (!item.collected) {
        const zLo = item.z < prevZ ? item.z : prevZ;
        const zHi = item.z < prevZ ? prevZ : item.z;
        if (zLo < PICKUP_HALF_DEPTH && zHi > -PICKUP_HALF_DEPTH) {
          const dx = Math.abs(item.x - p.x);
          const dy = Math.abs(item.y - pCenterY);
          if (dx < (item.kind === 'shard' ? 1.08 : 1.2) && dy < 1.1) {
            item.collected = true;
            this._collectItem(item);
          }
        }
      }

      if (!item.collected && item.kind === 'shard' && item.z < PHYSICS.despawnZ) this.shardsMissed = this.shardsMissed * 0.98 + 1;
      if (item.collected || item.z < PHYSICS.despawnZ) this.collectibles.splice(i, 1);
    }
  }

  _collectItem(item) {
    const p = this.player;
    if (item.kind === 'fuel') {
      collectFuel(this, item);
      return;
    }
    if (item.kind === 'crystal') {
      const spec = HELL_POWERS[item.power] || HELL_POWERS.medkit;
      const inv = this.hellItems || (this.hellItems = []);
      if (inv.length < HELL_SLOTS) {
        inv.push(spec.id);
        this._spawnPopup(`${spec.name} · FOR THE UNDERDRIFT`, p.x, p.y + 1.9, spec.color);
      } else {
        this.score += Math.round(200 * this._scoreMultiplier());
        this._spawnPopup('HELL SLOTS FULL +200', p.x, p.y + 1.9, '#ff9e00');
      }
      this._spawnBurst(item.x, item.y, 0, '#ff2b4a', 14, 6);
      this._emit('crystal', { power: spec.id });
      return;
    }
    if (item.kind === 'token') {
      this.stats.tokens = (this.stats.tokens || 0) + 1;
      const pts = Math.round(150 * this._scoreMultiplier());
      this.score += pts;
      this._incrementCombo(1);
      this._spawnBurst(item.x, item.y, 0, '#ffd166', 12, 6);
      this._spawnPopup(`MEMORY CHIP +${pts}`, p.x, p.y + 1.8, '#ffd166');
      this._emit('token', { count: this.stats.tokens });
      return;
    }
    const magnetLv = Number(this.upgrades?.magnet || 0);

    if (item.kind === 'shard') {
      this.stats.shards += 1;
      this.shardsTaken = this.shardsTaken * 0.98 + 1;
      this._incrementCombo(1);
      const pts = Math.round(SCORING.shardBasePoints * this._scoreMultiplier());
      this.score += pts;
      this._addFlux(SCORING.fluxPerShard);
      this._spawnBurst(item.x, item.y, 0, this.getPalette().cyan.primary, 6, 4.5);
      this._emit('shard', { combo: this.combo, points: pts });
      return;
    }

    const spec = POWERUP_SPECS[item.kind] || POWERUP_SPECS.shield;
    this.score += Math.round(100 * this._scoreMultiplier());
    this._spawnRing(p.x, p.y + PHYSICS.orbRadius, 0, spec.color);

    switch (item.kind) {
      case 'shield':
        p.shield = true;
        p.shieldMax = PHYSICS.shieldDuration + Number(this.upgrades?.aegis || 0) * 2;
        p.shieldTimer = p.shieldMax;
        this._spawnPopup('AEGIS SHIELD', p.x, p.y + 1.6, spec.color);
        break;
      case 'magnet':
        p.magnetTimer = PHYSICS.magnetDuration + magnetLv * 1.8;
        this._spawnPopup('SHARD MAGNET', p.x, p.y + 1.6, spec.color);
        break;
      case 'chrono':
        p.chronoTimer = PHYSICS.chronoDuration;
        this._spawnPopup('CHRONO SLOW!', p.x, p.y + 1.6, spec.color);
        break;
      case 'multiplier':
        p.doubleScoreTimer = PHYSICS.doubleScoreDuration;
        this._spawnPopup('2X OVERCLOCK!', p.x, p.y + 1.6, spec.color);
        break;
      case 'ghost':
        p.ghostTimer = PHYSICS.ghostDuration;
        this._spawnPopup('SPECTRAL PHASE!', p.x, p.y + 1.6, spec.color);
        break;
      case 'repair':
        this.stats.repairs += 1;
        if (p.health < p.maxHealth) {
          p.health = Math.min(p.maxHealth, p.health + 1);
          this._spawnPopup(`REPAIR CELL +1 (${p.health}/${p.maxHealth})`, p.x, p.y + 1.6, spec.color);
        } else {
          this.score += Math.round(250 * this._scoreMultiplier());
          this._addFlux(20);
          p.invulnTimer = Math.max(p.invulnTimer, PHYSICS.repairOverchargeSeconds);
          this._spawnPopup('OVERCHARGE +250', p.x, p.y + 1.6, spec.color);
        }
        break;
      default:
        break;
    }
    this._emit('powerup', { kind: item.kind });
  }

  _updateObstacles(dt, dz) {
    const bounds = this.getPlayerBounds();
    const motion = this.motionScale;

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      const prevZ = obs.z;
      obs.z -= dz;

      // Movers keep their own phase so speed changes never make them jump.
      if (obs.kind === 'drone' && typeof obs.baseX === 'number') {
        obs.motionPhase += dt * obs.sweepFreq * motion;
        obs.x = obs.baseX + Math.sin(obs.motionPhase + obs.sweepPhase) * obs.sweepAmp;
      }
      if (obs.kind === 'swing') {
        obs.motionPhase += dt * obs.swingFreq * motion;
        obs.x = obs.baseX + Math.sin(obs.motionPhase + obs.swingPhase) * obs.swingAmp;
      }
      if (obs.trap) this._updateTrap(obs);
      if (obs.collapse) {
        // Collapsing road (M9, §15.1): cracks glow ~2.4 s out, the slab falls ~0.8 s out.
        if (!obs.dropped) {
          const tellZ = this.speed * UNDERWORLD.collapseTellSeconds;
          const dropZ = this.speed * UNDERWORLD.collapseDropSeconds;
          obs.crack = clamp((tellZ - obs.z) / Math.max(1, tellZ - dropZ), 0, 1);
          if (!obs.rumbled && obs.crack > 0) {
            obs.rumbled = true;
            this._emit('roadCrack', { lane: obs.lane });
          }
          if (obs.z <= dropZ) {
            obs.dropped = true;
            obs.dropT = 0;
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
            this._emit('slabDrop', { lane: obs.lane });
          }
        } else obs.dropT += dt;
      }
      if (obs.kind === 'popup') {
        // Rises from ~1.0 s out to fully up ~0.6 s out (scaled by speed); a fake-safe-lane
        // pillar waits for its glitch tell (slower the first time you meet it).
        const startZ = this.speed * (obs.trap ? (this._trapKnown(obs) ? 0.95 : 1.25) : 1.0);
        const endZ = this.speed * 0.6;
        const t = clamp((startZ - obs.z) / Math.max(1, startZ - endZ), 0, 1);
        const prevRise = obs.rise || 0;
        obs.rise = t;
        obs.yOffset = -(obs.height + 0.3) * (1 - smoothstep(t));
        if (prevRise === 0 && t > 0) this._emit('popupRise');
      }
      if (obs.kind === 'crater' && !obs.slammed) {
        // the palm's shadow grows from ~1.9 s out; it slams ~0.95 s out, leaving the crater
        // (GAME-DESIGN §5: never later than ~0.8 s before you reach it)
        const trig = this.speed * 1.9;
        const slamZ = this.speed * 0.95;
        obs.slamProgress = clamp((trig - obs.z) / Math.max(1, trig - slamZ), 0, 1);
        if (obs.slamProgress >= 1) {
          obs.slammed = true;
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
          this._spawnBurst(obs.x, 0.3, obs.z, '#c77dff', 16, 9);
          this._emit('handSlam');
        }
      }
      if (obs.kind === 'sweep') obs.sweepT = obs.z / Math.max(1, this.speed * 0.25);
      if (obs.kind === 'flick' && !obs.triggered && obs.z < this.speed * (obs.trap ? 0.45 : 0.9)) {
        obs.triggered = true;
        obs.flickTime = this.time;
        let n = 0;
        for (const item of this.collectibles) {
          if (item.kind !== 'shard' || item.collected || item.lane !== obs.lane) continue;
          if (item.z < obs.z - 10 || item.z > obs.z + 24) continue;
          item.flicked = true;
          item.fvx = (obs.side || 1) * (12 + n * 1.5);
          item.fvy = 7 + n;
          n++;
        }
        this._spawnPopup(obs.trap ? 'GLITCH!' : 'HA!', laneToX(obs.lane), 2.4, obs.trap ? '#39ff14' : '#c77dff');
        this._emit(obs.trap ? 'runawayShards' : 'handFlick');
      }
      if (obs.oncoming && !obs.horn && obs.z < this.viewZ * 0.92) {
        obs.horn = true;
        this._emit('trainHorn');
      }
      if (obs.moveType === 'glide' && typeof obs.baseX === 'number') {
        obs.motionPhase += dt * obs.glideFreq * (obs.beatLocked ? 1 : motion);
        obs.x = obs.baseX + Math.sin(obs.motionPhase + obs.glidePhase) * obs.glideAmp;
      }

      // Rearranging rows (13:00+) and Phantom Hand moves (20:00+).
      if ((obs.moveType === 'rearrange' || obs.moveType === 'hand' || obs.moveType === 'car' || obs.moveType === 'glitchSwap') && typeof obs.targetX === 'number') {
        if (obs.z <= obs.rearrangeTriggerZ) {
          const span = Math.max(1, obs.rearrangeTriggerZ - obs.rearrangeFinishZ);
          const rawT = clamp((obs.rearrangeTriggerZ - obs.z) / span, 0, 1);
          const prevT = obs.rearrangeProgress || 0;
          obs.rearrangeProgress = rawT;
          // A clear telegraph first (cars: indicators blink 3x), then the obstacle slides into place.
          const tell = obs.moveType === 'car' ? 0.4 : obs.moveType === 'glitchSwap' ? 0.55 : 0.24;
          const moveT = rawT <= tell ? 0 : smoothstep((rawT - tell) / (1 - tell));
          if (obs.moveType === 'car' && prevT === 0 && rawT > 0) this._emit('carSignal');
          obs.x = obs.startX + (obs.targetX - obs.startX) * moveT;
          if (obs.moveType === 'hand') obs.yOffset = Math.sin(moveT * Math.PI) * 1.15;
          if (prevT === 0 && rawT > 0 && obs.moveType !== 'car' && obs.moveType !== 'glitchSwap') this._emit('rearrangeTelegraph', { byHand: obs.moveType === 'hand' });
          if (prevT < 1 && rawT >= 1) {
            obs.lane = obs.targetLane;
            obs.yOffset = 0;
            if (obs.moveType !== 'car') this._spawnBurst(obs.x, 0.2, obs.z, obs.moveType === 'hand' ? '#c77dff' : obs.moveType === 'glitchSwap' ? '#39ff14' : '#00f5ff', 7, 5);
          }
        }
      }

      if (!obs.shattered && this.state === 'playing') {
        const halfDepth = obs.depth * 0.5 + 0.42;
        // Swept test: did the obstacle's span cross the player's slab this tick?
        if (obs.z < halfDepth && prevZ > -halfDepth) {
          if (obs.kind === 'ramp') {
            // walkable: handled by the ground height
          } else if (obs.kind === 'boostPad') {
            if (!obs.triggered && bounds.minY < 0.45 && Math.abs(this.player.x - obs.x) < obs.width * 0.52) {
              obs.triggered = true;
              this._triggerBoostPad(obs);
            }
          } else if (obs.kind === 'brakePad') {
            if (!obs.triggered && bounds.minY < 0.45 && Math.abs(this.player.x - obs.x) < obs.width * 0.52) {
              obs.triggered = true;
              this.player.brakeTimer = PHYSICS.brakePadDuration;
              this.flashColor = '#ff2b55';
              this.flashAlpha = 0.14;
              this._spawnPopup('BRAKE!', this.player.x, this.player.y + 1.7, '#ff2b55');
              this._emit('brakePad');
            }
          } else if (this._checkObstacleOverlap(obs, bounds)) {
            this._handleObstacleContact(obs);
          }
        } else if (!obs.passed && obs.z <= -halfDepth) {
          obs.passed = true;
          this._checkNearMiss(obs, bounds);
        }
      }

      if (obs.shattered || obs.z < PHYSICS.despawnZ) this.obstacles.splice(i, 1);
    }
  }

  _updatePhantomHands(dt, dz) {
    for (let i = this.phantomHands.length - 1; i >= 0; i--) {
      const hand = this.phantomHands[i];
      hand.anchorZ -= dz;

      let count = 0;
      let sumX = 0;
      let sumY = 0;
      let maxProg = 0;
      if (!hand.targets) hand.targets = [];
      if (!hand._targetPool) hand._targetPool = [];
      while (hand.targets.length) hand._targetPool.push(hand.targets.pop());
      for (let k = 0; k < this.obstacles.length; k++) {
        const o = this.obstacles[k];
        if (o.shattered || !hand.obstacleIds.includes(o.id)) continue;
        const lift = o.height + (o.yOffset || 0);
        count++;
        sumX += o.x;
        sumY += lift;
        if ((o.rearrangeProgress || 0) > maxProg) maxProg = o.rearrangeProgress || 0;
        const t = hand._targetPool.pop() || {};
        t.x = o.x;
        t.y = lift;
        t.z = o.z;
        hand.targets.push(t);
      }
      if (count === 0 || hand.anchorZ < -4) {
        this.phantomHands.splice(i, 1);
        continue;
      }

      hand.x = sumX / count;
      hand.gripY = sumY / count;
      hand.progress = maxProg;

      if (hand.anchorZ <= hand.triggerZ) {
        if (!hand.seen) {
          hand.seen = true;
          this.stats.handEventsSeen += 1;
          this._emit('phantomHandAppear');
        }
        if (maxProg < 0.96) {
          hand.alpha = Math.min(1, hand.alpha + dt * 3.8 * this.motionScale);
        } else {
          hand.alpha = Math.max(0, hand.alpha - dt * 3.2 * this.motionScale);
          if (hand.alpha <= 0.02) this.phantomHands.splice(i, 1);
        }
      }
    }
  }

  /** Highest walkable surface under x at the runner's position (road = 0). */
  _groundHeightAt(x) {
    let ground = 0;
    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      if (o.shattered || o.oncoming || (o.kind !== 'train' && o.kind !== 'ramp')) continue;
      const half = o.depth * 0.5;
      if (o.z - half > 0 || o.z + half < 0) continue;
      if (Math.abs(x - o.x) > o.width * 0.5) continue;
      if (o.kind === 'train') ground = Math.max(ground, o.height);
      else ground = Math.max(ground, o.height * clamp((half - o.z) / o.depth, 0, 1));
    }
    return ground;
  }

  _trapKnown(obs) {
    return Boolean(this.knownTraps && this.knownTraps.has(obs.trap));
  }

  /**
   * Glitch traps (GAME-DESIGN §8): every one shows a tell (a glitch flicker + a crackle) at
   * least 0.6 s before it fires. The first time you ever meet one it is slower and more
   * obvious, and it is logged as an "Architect trick discovered".
   */
  _updateTrap(obs) {
    const known = this._trapKnown(obs);
    const slow = known ? 1 : 1.35;
    const v = this.speed;
    const TELL = { fakeSafe: 1.15, runaway: 0.9, crumble: 1.25, ceiling: 1.35, laneSwap: 1.8, hologram: 1.7, gateFlip: 1.4, speedTrap: 1.1 };
    const tellZ = v * (TELL[obs.trap] || 1.2) * slow;
    if (!obs.told && obs.z < tellZ) {
      obs.told = true;
      obs.subtle = known; // deeper in, tells get subtler (never gone)
      this.glitchFx = Math.max(this.glitchFx, known ? 0.35 : 0.7);
      this._emit('glitchTell', { trap: obs.trap });
      if (!known && this.mode !== 'tutorial') {
        if (!this.knownTraps) this.knownTraps = new Set();
        this.knownTraps.add(obs.trap);
        this._emit('trapDiscovered', { trap: obs.trap });
      }
    }
    switch (obs.trap) {
      case 'crumble': {
        // cracks from the tell, drops into a pit ~0.75 s out
        const dropZ = v * 0.75;
        obs.crumbleProgress = clamp((tellZ - obs.z) / Math.max(1, tellZ - dropZ), 0, 1);
        if (!obs.slammed && obs.crumbleProgress >= 1) {
          obs.slammed = true;
          this._spawnBurst(obs.x, 0.2, obs.z, '#39ff14', 14, 6);
          this._emit('crumbleDrop');
        }
        break;
      }
      case 'ceiling': {
        // the gantry falls between the tell and ~0.7 s out
        const t = clamp((v * 1.15 * slow - obs.z) / Math.max(1, v * (1.15 * slow - 0.7)), 0, 1);
        obs.yOffset = 5 * (1 - t * t);
        if (t >= 1 && !obs.landed) {
          obs.landed = true;
          if (obs.lane === 0) this._emit('ceilingDrop');
        }
        break;
      }
      case 'laneSwap':
        if (obs.rearrangeTriggerZ === undefined) {
          obs.rearrangeTriggerZ = v * 1.8 * slow;
          obs.rearrangeFinishZ = v * 0.8;
        }
        break;
      case 'gateFlip': {
        const flipZ = v * (known ? 0.75 : 0.95);
        obs.flipTell = obs.z < flipZ + v * 0.55 && obs.z >= flipZ;
        if (!obs.flipped && obs.z < flipZ) {
          obs.flipped = true;
          obs.phase = obs.flipTo;
          if (obs.lane === 0) this._emit('gateFlip');
        }
        break;
      }
      case 'speedTrap':
        if (obs.hidden && obs.z < tellZ) obs.hidden = false;
        break;
      default:
        break;
    }
  }

  /** What the Architect learns about you: your favourite lane, and whether you chase shards. */
  _updateHabits(dt) {
    const decay = Math.exp(-dt / 45);
    const lt = this.laneTime;
    for (let i = 0; i < 3; i++) lt[i] *= decay;
    lt[this.player.lane + 1] += dt;
    let best = 0;
    for (let i = 1; i < 3; i++) if (lt[i] > lt[best]) best = i;
    this.habits.favLane = best - 1;
    const total = this.shardsTaken + this.shardsMissed;
    this.habits.followsShards = total > 8 ? this.shardsTaken / total : 0;
  }

  /** Architect Encounters: 20 s of hands only; survive it for shards and a full hull repair. */
  _updateEncounter() {
    const w = getEncounterWindow(this.distance, this._encWin || (this._encWin = {}));
    if (w.active && (!this.encounter || this.encounter.k !== w.k)) {
      this.encounter = { k: w.k, end: w.end, done: false };
      this.actBannerTimer = 3.4;
      this.bannerOverride = { name: 'ARCHITECT ENCOUNTER', subtitle: 'SURVIVE 20 SECONDS — FULL REPAIR IF YOU DO' };
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.3);
      this._emit('encounterStart', { index: w.k });
    }
    this.encounterActive = Boolean(this.encounter && !this.encounter.done);
    this.encounterProgress = this.encounterActive ? w.progress : 0;
    if (this.encounter && !this.encounter.done && this.distance >= this.encounter.end) {
      this.encounter.done = true;
      this.encounterActive = false;
      const p = this.player;
      const bonus = 25;
      this.stats.shards += bonus;
      this.stats.encountersSurvived = (this.stats.encountersSurvived || 0) + 1;
      this.score += Math.round(2500 * this._scoreMultiplier());
      if (this.getModeSpec().allowRepair !== false) p.health = p.maxHealth;
      this.actBannerTimer = 3.0;
      this.bannerOverride = { name: 'ENCOUNTER SURVIVED', subtitle: `+${bonus} SHARDS · HULL FULLY REPAIRED` };
      this.flashColor = '#c77dff';
      this.flashAlpha = 0.3;
      this._spawnRing(p.x, p.y + 0.8, 0, '#c77dff');
      this._spawnBurst(p.x, p.y + 0.8, 0, '#c77dff', 30, 12);
      this._emit('encounterSurvived', { index: this.encounter.k });
    }
  }

  /** Most things shatter when you hit them; a train survives and you glance off into a free lane. */
  _breakOrGlance(obs) {
    if (obs.kind === 'train' || obs.kind === 'pinch') {
      obs.hitOnce = true;
      this._knockAside(obs);
    } else {
      obs.shattered = true;
    }
  }

  /** After glancing off a train: push the runner one lane away from it, if that lane is open. */
  _knockAside(obs) {
    const p = this.player;
    const dir = p.x >= obs.x ? 1 : -1;
    for (const d of [dir, -dir]) {
      const lane = p.lane + d;
      if (!LANES.includes(lane)) continue;
      const blocked = this.obstacles.some(
        (o) => !o.shattered && o !== obs && o.lane === lane && (o.kind === 'train' || o.kind === 'pillar' || o.kind === 'car' || o.kind === 'finger' || o.kind === 'pinch') && Math.abs(o.z) < o.depth * 0.5 + 2
      );
      if (!blocked) {
        p.lane = lane;
        return;
      }
    }
  }

  /** A hard slam landing pulls in shards around you and super-charges a boost pad underfoot. */
  _stompShockwave() {
    const p = this.player;
    let pulled = 0;
    for (const item of this.collectibles) {
      if (item.kind !== 'shard' || item.collected) continue;
      if (item.z > -2 && item.z < 16 && Math.abs(item.x - p.x) < 3.4) {
        item.collected = true;
        this._collectItem(item);
        pulled++;
      }
    }
    for (const o of this.obstacles) {
      if (o.kind === 'boostPad' && !o.triggered && Math.abs(o.z) < o.depth * 0.5 + 1.5 && Math.abs(o.x - p.x) < o.width * 0.6) {
        o.triggered = true;
        this._triggerBoostPad(o);
        p.boostTimer = PHYSICS.boostPadDuration * 2;
        this._spawnPopup('SUPER BOOST', p.x, p.y + 2.3, '#39ff14');
      }
    }
    if (pulled > 0) this._emit('stompPull', { count: pulled });
  }

  _triggerBoostPad(obs) {
    const p = this.player;
    p.boostTimer = PHYSICS.boostPadDuration;
    this.stats.boostPads += 1;
    this._incrementCombo(1);
    const pts = Math.round(SCORING.boostPadPoints * this._scoreMultiplier());
    this.score += pts;
    this._addFlux(SCORING.fluxPerBoostPad);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.24);
    this.flashColor = '#39ff14';
    this.flashAlpha = 0.16;
    this._spawnRing(obs.x, 0.12, 0, '#39ff14');
    this._spawnBurst(obs.x, 0.3, 0, '#00f5ff', 14, 8);
    this._spawnPopup(`BOOST +${pts}`, p.x, p.y + 1.65, '#39ff14');
    this._emit('boostPad', { points: pts });
  }

  _checkObstacleOverlap(obs, bounds) {
    const halfW = obs.width * 0.44;
    if (!(bounds.maxX > obs.x - halfW && bounds.minX < obs.x + halfW)) return false;

    const lift = obs.yOffset || 0;
    if (obs.kind === 'gap') return (!obs.collapse || obs.dropped) && bounds.minY < 0.28;
    if (obs.kind === 'ramp' || obs.kind === 'flick' || obs.hitOnce || obs.hologram) return false;
    if (obs.kind === 'crater' || obs.kind === 'crumble') return Boolean(obs.slammed) && bounds.minY < 0.28;
    if (obs.kind === 'sweep') {
      if (obs.high) return bounds.maxY > obs.bottomY + 0.08 && bounds.minY < obs.bottomY + obs.height;
      return bounds.minY < obs.height - 0.14;
    }
    if (obs.kind === 'train') {
      // Standing on (or jumping over) the roof is safe; the front and sides are not.
      if (!obs.oncoming && bounds.minY >= obs.height - 0.35) return false;
      return bounds.minY < obs.height - 0.12;
    }
    if (obs.kind === 'swing') {
      if (obs.high) return bounds.maxY > obs.bottomY + 0.08 && bounds.minY < obs.bottomY + obs.height;
      return bounds.minY < obs.height - 0.14;
    }
    if (obs.kind === 'phaseGate') return true;
    if (obs.kind === 'barrier') return bounds.minY < obs.bottomY + lift + obs.height - 0.14;
    if (obs.kind === 'beam') {
      return bounds.maxY > obs.bottomY + lift + 0.08 && bounds.minY < obs.bottomY + lift + obs.height;
    }
    return bounds.minY < obs.bottomY + lift + obs.height - 0.12 && bounds.maxY > obs.bottomY + lift + 0.05;
  }

  _bouncePlayer() {
    const p = this.player;
    p.vy = PHYSICS.jumpVelocity * 0.85;
    p.grounded = false;
    p.coyoteTimer = 0;
  }

  _handleObstacleContact(obs) {
    const p = this.player;
    const palette = this.getPalette();
    const modeSpec = this.getModeSpec();
    const isChasm = obs.kind === 'gap';

    // Stomp (slam from above) breaks drones (GAME-DESIGN §4, Subway Surfers City's stomp).
    if (obs.kind === 'drone' && p.slamming && p.y > obs.bottomY + obs.height * 0.35) {
      obs.shattered = true;
      this.stats.stomps = (this.stats.stomps || 0) + 1;
      const pts = Math.round(200 * this._scoreMultiplier());
      this.score += pts;
      this._incrementCombo(2);
      this._bouncePlayer();
      p.slamming = false;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.4);
      this._spawnBurst(obs.x, obs.bottomY + 0.6, 0, '#ffd166', 20, 10);
      this._spawnRing(obs.x, obs.bottomY + 0.5, 0, '#ffd166');
      this._spawnPopup(`STOMP! +${pts}`, p.x, p.y + 1.8, '#ffd166');
      this._emit('stomp', { points: pts });
      return;
    }

    // 1. Matching phase gate (or Hyper-Surge) -> shatter.
    if (obs.kind === 'phaseGate' && (p.phase === obs.phase || p.hyperSurgeTimer > 0)) {
      obs.shattered = true;
      this.stats.phaseBreaks += 1;
      this._incrementCombo(2);
      const pts = Math.round(SCORING.phaseShatterPoints * this._scoreMultiplier());
      this.score += pts;
      this._addFlux(SCORING.fluxPerShatter);
      const color = palette[obs.phase].primary;
      this.hitstopTimer = 0.028;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.34);
      this.flashColor = color;
      this.flashAlpha = 0.22;
      this._spawnBurst(obs.x, 1.4, 0, color, 22, 10.5);
      this._spawnRing(obs.x, 1.3, 0, color);
      this._spawnPopup(`PHASE BREAK +${pts}`, p.x, p.y + 1.8, color);
      this._emit('phaseShatter', { phase: obs.phase, points: pts, x: obs.x, color });
      return;
    }

    // 2. Hyper-Surge smashes through anything and flies over chasms.
    if (p.hyperSurgeTimer > 0) {
      if (isChasm) return;
      obs.shattered = true;
      this.stats.surgeBlasts += 1;
      const pts = Math.round(120 * this._scoreMultiplier());
      this.score += pts;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.28);
      this._spawnBurst(obs.x, 1.3, 0, '#ffe066', 18, 9.5);
      this._spawnPopup(`SURGE SMASH +${pts}`, p.x, p.y + 1.8, '#ffe066');
      this._emit('surgeBlast', { points: pts });
      return;
    }

    // 3. Spectral Ghost phases harmlessly through hazards.
    if (p.ghostTimer > 0) {
      if (!obs.passed) {
        obs.passed = true;
        this.score += Math.round(50 * this._scoreMultiplier());
        this._spawnBurst(p.x, p.y + 0.7, 0, '#c77dff', 8, 5);
        this._spawnPopup('PHASED!', p.x, p.y + 1.6, '#c77dff');
      }
      return;
    }

    // 4. Grace invulnerability.
    if (p.invulnTimer > 0) return;
    this.cleanSeconds = 0;

    // 5. A Drift Board ride takes the hit instead of you, and ends.
    if (p.boardTimer > 0) {
      p.boardTimer = 0;
      p.invulnTimer = Math.max(p.invulnTimer, 1.2);
      this.cleanSeconds = 0;
      this.shakeIntensity = 0.55;
      this.flashColor = '#9ff7ff';
      this.flashAlpha = 0.35;
      if (isChasm) this._bouncePlayer();
      else this._breakOrGlance(obs);
      this._spawnRing(p.x, p.y + 0.4, 0, '#9ff7ff');
      this._spawnBurst(p.x, p.y + 0.4, 0, '#9ff7ff', 20, 10);
      this._spawnPopup('BOARD SMASHED!', p.x, p.y + 1.8, '#9ff7ff');
      this._emit('boardBreak');
      return;
    }

    // 6. Aegis Shield absorbs the hit (and bounces you out of a chasm).
    if (p.shield) {
      const aegisLv = Number(this.upgrades?.aegis || 0);
      p.shield = false;
      p.invulnTimer = PHYSICS.shieldInvulnDuration + Math.max(0, aegisLv - 1) * 0.5;
      this.hitstopTimer = 0.045;
      this.shakeIntensity = 0.65;
      this.flashColor = '#39ff14';
      this.flashAlpha = 0.42;
      this._spawnRing(p.x, p.y + 0.8, 0, '#39ff14');
      this._spawnBurst(p.x, p.y + 0.8, 0, '#39ff14', 24, 11);
      if (isChasm) {
        this._bouncePlayer();
      } else {
        this._breakOrGlance(obs);
        for (const other of this.obstacles) {
          if (other !== obs && other.kind !== 'gap' && other.kind !== 'boostPad' && other.kind !== 'train' && other.kind !== 'ramp' && other.z > -4 && other.z < 18) {
            other.shattered = true;
          }
        }
      }
      this._spawnPopup('SHIELD SAVED!', p.x, p.y + 1.8, '#39ff14');
      this._emit('shieldBreak');
      return;
    }

    // 6. Zen Drift: no damage, soft rebound.
    if (modeSpec.noCrash) {
      if (isChasm) this._bouncePlayer();
      else this._breakOrGlance(obs);
      this.stats.zenHits += 1;
      this.combo = 0;
      this.multiplier = 1;
      p.invulnTimer = 1.2;
      this.shakeIntensity = 0.35;
      this.flashColor = '#00f5ff';
      this.flashAlpha = 0.25;
      this._spawnRing(p.x, p.y + 0.8, 0, '#00f5ff');
      this._spawnBurst(p.x, p.y + 0.8, 0, '#00f5ff', 14, 7);
      this._spawnPopup('ZEN REBOUND', p.x, p.y + 1.7, '#7cf7ff');
      this._emit('zenBounce');
      return;
    }

    // 7. A fall is a trip to the Underdrift (M9), twice a run; after that it is the end.
    if (isChasm) {
      const outcome = fallOutcome(this);
      if (outcome === 'hell') {
        enterUnderworld(this);
        return;
      }
      if (outcome === 'bounce') {
        this._bouncePlayer();
        p.invulnTimer = Math.max(p.invulnTimer, 0.6);
        this._spawnPopup('SAFE!', p.x, p.y + 1.8, '#9ff7ff');
        return;
      }
    }
    if (isChasm) {
      p.health = 0;
      this._triggerCrash(obs);
      return;
    }

    // 8. Every other hit costs 1 hull cell.
    p.health -= 1;
    this.stats.hullHits += 1;
    if (p.health <= 0) {
      p.health = 0;
      this._triggerCrash(obs);
      return;
    }
    this.combo = 0;
    this.multiplier = 1;
    p.invulnTimer = PHYSICS.damageInvulnDuration;
    this._breakOrGlance(obs);
    this.hitstopTimer = 0.04;
    this.shakeIntensity = 0.62;
    this.flashColor = '#ff8c24';
    this.flashAlpha = 0.42;
    this._spawnRing(p.x, p.y + 0.8, 0, '#ff8c24');
    this._spawnBurst(p.x, p.y + 0.8, 0, '#ff8c24', 22, 10);
    this._spawnPopup(`HULL -1 (${p.health}/${p.maxHealth})`, p.x, p.y + 1.8, '#ff9e00');
    this._emit('hullDamage', { health: p.health, maxHealth: p.maxHealth });

    if (modeSpec.allowRepair !== false && p.health < p.maxHealth) {
      const wait = p.health === 1 ? PHYSICS.repairPityLowSeconds : PHYSICS.repairPitySeconds;
      this.repairPityTimer = this.repairPityTimer > 0 ? Math.min(this.repairPityTimer, wait) : wait;
    }
  }

  _checkNearMiss(obs, bounds) {
    if (obs.nearMissed || obs.kind === 'gap' || obs.kind === 'phaseGate' || obs.kind === 'boostPad') return;
    const p = this.player;
    const halfW = obs.width * 0.5;
    const dx = Math.abs(p.x - obs.x) - halfW;

    let label = null;
    if (obs.kind === 'barrier' && Math.abs(p.x - obs.x) < halfW && bounds.minY >= obs.height - 0.14 && bounds.minY < obs.height + 1.4) {
      label = 'CLEAN LEAP';
    } else if (obs.kind === 'beam' && Math.abs(p.x - obs.x) < halfW && this.isDucking()) {
      label = 'PHASE SLIDE';
    } else if (dx >= 0 && dx < 0.85) {
      label = 'CLOSE CALL';
    }

    if (label) {
      obs.nearMissed = true;
      this.stats.closeCalls += 1;
      this._incrementCombo(1);
      const craftBonus = this.getCraftSpec().closeCallMult;
      const pts = Math.round(SCORING.closeCallPoints * craftBonus * this._scoreMultiplier());
      this.score += pts;
      this._addFlux(SCORING.fluxPerCloseCall);
      this._spawnBurst(p.x, p.y + 0.6, 0, '#ffe066', 6, 4.5);
      this._spawnPopup(`${label} +${pts}`, p.x, p.y + 1.5, '#ffe066');
      this._emit('closeCall', { label, points: pts });
    }
  }

  _triggerCrash(obs) {
    this.state = 'gameover';
    this.lastCrashKind = obs && obs.kind;
    this.hitstopTimer = 0;
    this.shakeIntensity = 1.0;
    this.flashColor = '#ff2b55';
    this.flashAlpha = 0.62;
    const color = this._activeOrbColor();
    this._spawnRing(this.player.x, this.player.y + 0.6, 0, '#ff2b55');
    this._spawnBurst(this.player.x, this.player.y + 0.6, 0, color, 34, 13);
    this._spawnBurst(this.player.x, this.player.y + 0.6, 0, '#ff3864', 22, 11);
    this._emit('crash', {
      obstacleKind: obs.kind,
      lethal: obs.kind === 'gap',
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
    });
  }

  _incrementCombo(amount) {
    this.combo += amount;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.comboTimer = SCORING.comboDecaySeconds;
    let mult = 1;
    for (let i = 0; i < SCORING.comboThresholds.length; i++) {
      if (this.combo >= SCORING.comboThresholds[i]) mult = SCORING.comboMultipliers[i];
    }
    this.multiplier = mult;
  }

  _addFlux(amount) {
    if (this.player.hyperSurgeTimer > 0) return;
    const craftMult = this.getCraftSpec().fluxMult;
    const upgMult = 1 + (this.upgrades?.flux || 0) * 0.12;
    this.flux = clamp(this.flux + amount * craftMult * upgMult, 0, SCORING.fluxMax);
    if (this.flux >= SCORING.fluxMax) {
      this.flux = 0;
      this.stats.hyperTriggers += 1;
      this.player.hyperSurgeTimer = PHYSICS.hyperSurgeDuration;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.5);
      this.flashColor = '#ffffff';
      this.flashAlpha = 0.45;
      const pal = this.getPalette();
      this._spawnRing(this.player.x, this.player.y + 0.8, 0, '#ffffff');
      this._spawnBurst(this.player.x, this.player.y + 0.8, 0, pal.cyan.primary, 22, 11);
      this._spawnBurst(this.player.x, this.player.y + 0.8, 0, pal.magenta.primary, 22, 11);
      this._spawnPopup('HYPER-SURGE x2!', 0, 2.2, '#ffffff');
      this._emit('hyperStart');
    }
  }

  // --- Particles (pooled; cosmetic RNG only) ---

  _takeParticle() {
    if (this.particles.length >= this.maxParticles) {
      const oldest = this.particles.shift();
      if (oldest) this._particlePool.push(oldest);
    }
    const pt = this._particlePool.pop() || {};
    this.particles.push(pt);
    return pt;
  }

  _spawnBurst(x, y, z, color, count, speed) {
    const rng = this.fxRng;
    for (let i = 0; i < count; i++) {
      const pt = this._takeParticle();
      const angle = rng.range(0, Math.PI * 2);
      const lift = rng.range(-0.35, 1.0);
      const mag = rng.range(0.35, 1.0) * speed;
      pt.kind = 'spark';
      pt.x = x;
      pt.y = y;
      pt.z = z;
      pt.vx = Math.cos(angle) * mag;
      pt.vy = lift * mag;
      pt.vz = rng.range(-4, 6);
      pt.life = rng.range(0.32, 0.72);
      pt.maxLife = 0.72;
      pt.size = rng.range(2.2, 5.5);
      pt.color = color;
      pt.radius = 0;
      pt.maxRadius = 0;
    }
  }

  _spawnRing(x, y, z, color) {
    const pt = this._takeParticle();
    pt.kind = 'ring';
    pt.x = x;
    pt.y = y;
    pt.z = z;
    pt.vx = 0;
    pt.vy = 0;
    pt.vz = 0;
    pt.radius = 0.4;
    pt.maxRadius = 4.2;
    pt.life = 0.42;
    pt.maxLife = 0.42;
    pt.size = 0;
    pt.color = color;
  }

  _spawnPopup(text, x, y, color, z = 0) {
    if (this.popups.length >= 8) this.popups.shift();
    this.popups.push({ text, x, y, z, life: 0.95, maxLife: 0.95, color });
  }

  _stepParticlesAndPopups(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        this._particlePool.push(pt);
        continue;
      }
      if (pt.kind === 'spark') {
        pt.x += pt.vx * dt;
        pt.y = Math.max(0.05, pt.y + pt.vy * dt);
        pt.vy -= 14 * dt;
        pt.z += pt.vz * dt;
      } else if (pt.kind === 'ring') {
        pt.radius = 0.4 + (1 - pt.life / pt.maxLife) * pt.maxRadius;
      }
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      pop.y += 1.45 * dt;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }
  }

  /** One reused snapshot object per engine (no per-frame allocation, AUDIT M4). */
  getSnapshot() {
    const p = this.player;
    const s = this._snap;
    const pal = this.getPalette();
    const magMax = PHYSICS.magnetDuration + (this.upgrades?.magnet || 0) * 1.8;

    s.state = this.state;
    s.mode = this.mode;
    s.craftId = this.craftId;
    s.trailId = this.trailId;
    s.paletteId = this.paletteId;
    s.themeId = this.themeId;
    s.resumeCountdown = this.resumeCountdown;
    s.score = Math.floor(this.score);
    s.distance = Math.floor(this.distance);
    s.runDistance = Math.floor(this.distance - (this.startDistance || 0));
    s.courseId = this.course ? this.course.id : null;
    s.courseCleared = Boolean(this.courseCleared);
    s.courseShardsTotal = this.courseShardsTotal || 0;
    s.courseProgress = this.course && Number.isFinite(this.courseEndAbs) ? Math.min(1, (this.distance - this.startDistance) / Math.max(1, this.courseEndAbs - this.startDistance)) : 0;
    s.speedKmh = Math.round(this.speed * PHYSICS.speedToKmh);
    s.sectorId = this.sectorIndex + 1;
    s.biomeId = this.sector.id;
    s.sectorName = this.sector.name;
    s.sectorSubtitle = this.sector.subtitle;
    s.sectorBannerTimer = this.sectorBannerTimer;
    s.actId = this.act.id;
    s.actName = this.actBannerTimer > 0 && this.bannerOverride ? this.bannerOverride.name : this.act.name;
    s.actSubtitle = this.actBannerTimer > 0 && this.bannerOverride ? this.bannerOverride.subtitle : this.act.subtitle;
    s.bannerOverride = this.actBannerTimer > 0 && this.bannerOverride ? this.bannerOverride.name : null;
    s.encounterActive = Boolean(this.encounterActive);
    s.glitchFx = this.glitchFx || 0;
    s.encounterProgress = this.encounterProgress || 0;
    s.actBannerTimer = this.actBannerTimer;
    s.escalationStage = this.act.name;
    s.activeTransmission = this.activeTransmission;
    s.transmissionTimer = this.transmissionTimer;
    s.unlockedStoryIds = this.triggeredStoryList;
    s.health = p.health;
    s.maxHealth = p.maxHealth;
    s.combo = this.combo;
    s.maxCombo = this.maxCombo;
    s.multiplier = this.multiplier;
    s.flux = p.hyperSurgeTimer > 0 ? (p.hyperSurgeTimer / PHYSICS.hyperSurgeDuration) * 100 : this.flux;
    s.hyperActive = p.hyperSurgeTimer > 0;
    s.boostActive = p.boostTimer > 0;
    s.chronoRatio = p.chronoTimer / PHYSICS.chronoDuration;
    s.doubleScoreRatio = p.doubleScoreTimer / PHYSICS.doubleScoreDuration;
    s.ghostRatio = p.ghostTimer / PHYSICS.ghostDuration;
    s.phase = p.phase;
    s.phaseLabel = pal[p.phase].label;
    s.phaseColor = pal[p.phase].primary;
    s.lane = p.lane;
    s.grounded = p.grounded;
    s.ducking = this.isDucking();
    s.shield = p.shield;
    s.magnetRatio = magMax > 0 ? p.magnetTimer / magMax : 0;
    s.shieldRatio = p.shield ? (p.shieldTimer > 0 ? p.shieldTimer / Math.max(1, p.shieldMax) : 1) : 0;
    s.boostRatio = p.boostTimer > 0 ? Math.min(1, p.boostTimer / (PHYSICS.boostPadDuration * 2)) : 0;
    // seconds left on each power-up (the HUD counts them down)
    s.puLeft = { shield: p.shield ? p.shieldTimer : 0, magnet: p.magnetTimer, chrono: p.chronoTimer, mult: p.doubleScoreTimer, ghost: p.ghostTimer, boost: p.boostTimer };
    s.obstacleCount = this.obstacles.length;
    s.phantomHandCount = this.phantomHands.length;
    s.stats = this.stats;
    s.tutorialPrompt = this.tutorialPrompt;
    s.runnerId = this.runnerId;
    s.boardCharges = this.boardCharges;
    s.boardRatio = p.boardTimer / BOARD_RIDE.seconds;
    s.tutorialComplete = this.tutorialComplete;
    const h = this.hell;
    s.hellPhase = h ? h.phase : null;
    const ar = h && h.arena;
    s.hellFuel = h && h.phase === 'escape' ? Math.max(0, 1 - h.t / HELL.escapeSeconds) : 0;
    s.hellLeft = ar ? ar.total - ar.kills : 0;
    s.hellTotal = ar ? ar.total : 0;
    s.hellEmbers = ar ? ar.embers + (h.escapeEmbers || 0) : 0;
    s.hellItems = this.hellItems;
    s.hellPowers = ar ? { freeze: ar.freezeT, rage: ar.rageT, phantom: ar.phantomT } : null;
    s.hellEscapeLeft = h && h.phase === 'escape' ? Math.max(0, HELL.escapeSeconds - h.t) : 0;
    const since = sinceHellExit(this);
    s.fatalFallsLeft = since >= HELL.bounceAfterExit && since < HELL.fatalAfterExit && !h ? HELL.fatalAfterExit - since : 0;
    s.hellTrips = this.hellTrips || 0;
    s.towerFloor = this.tower ? this.tower.floor : 0;
    s.towerCleared = this.tower ? this.tower.cleared : 0;
    s.towerComplete = Boolean(this.towerComplete);
    s.towerArmor = ar ? ar.armor : 0;
    s.towerArmorMax = ar ? ar.armorMax : 0;
    s.towerWave = ar && ar.floor ? `${ar.waveIndex + 1}/${ar.waveIndex + 1 + (ar.waves ? ar.waves.length : 0)}` : '';
    const boss = ar ? ar.enemies.find((en) => en.type.boss && en.state !== 'dead') : null;
    s.hellBoss = boss ? { name: boss.type.name, hp: boss.hp, max: boss.maxHp } : null;
    s.hellT = h ? h.t : 0;
    s.weaponId = this.weapon;
    s.gravityFlipped = this.gravityFlipped;
    s.lastCrashKind = this.lastCrashKind || null;
    s.hellItemsCount = (this.hellItems || []).length;
    s.worldId = this.world && this.world.inside ? this.world.id : null;
    return s;
  }
}

export const REPLAY_ACTIONS = {
  1: (e) => e.moveLane(-1),
  2: (e) => e.moveLane(1),
  3: (e) => e.jump(),
  4: (e) => e.duck(true),
  5: (e) => e.duck(false),
  6: (e) => e.releaseDuck(),
  7: (e) => e.togglePhase(),
  8: (e) => e.useBoard(),
  99: (e) => e.fightStick(-1),
};
// Hell 2.0 fight inputs: the stick as 16 directions x 2 strengths (100..131), then the buttons.
const FIGHT_CODES = { attackDown: 140, attackUp: 141, jump: 142, slide: 143, power: 144, cycle: 145 };
for (let d = 0; d < 16; d++) for (let m = 1; m <= 2; m++) REPLAY_ACTIONS[100 + d * 2 + (m - 1)] = (e) => e.fightStick(d, m);
REPLAY_ACTIONS[140] = (e) => e.fightButton('attack', true);
REPLAY_ACTIONS[141] = (e) => e.fightButton('attack', false);
REPLAY_ACTIONS[142] = (e) => e.fightButton('jump');
REPLAY_ACTIONS[143] = (e) => e.fightButton('slide');
REPLAY_ACTIONS[144] = (e) => e.fightButton('power');
REPLAY_ACTIONS[145] = (e) => e.fightButton('cycle');
for (let d = 0; d < 32; d++) REPLAY_ACTIONS[150 + d] = (e) => e.fightAim(d);
REPLAY_ACTIONS[182] = (e) => e.fightAim(-1);

/**
 * Re-runs a recorded run from its replay and returns what it scored. Used for the leaderboard
 * check (a submitted score must match its replay) and to verify downloaded ghosts.
 * endTick: the tick the run ended on (game over or quit); maxTicks guards against abuse.
 */
export function simulateReplay(replay, { endTick = Infinity, maxTicks = 120 * 60 * 90 } = {}) {
  const e = new GameEngine(replay.seed);
  e.startRun({
    seed: replay.seed,
    mode: replay.mode,
    craft: replay.craft,
    runner: replay.runner,
    boardCharges: replay.boardCharges,
    theme: replay.theme,
    upgrades: replay.upgrades,
    knownTraps: replay.knownTraps,
    eventWeek: replay.eventWeek || undefined,
    course: replay.course || undefined,
    weapon: replay.weapon || undefined,
    weaponUps: replay.weaponUps || undefined,
  });
  e.ghost = null;
  const a = replay.actions || [];
  let i = 0;
  const limit = Math.min(endTick, maxTicks);
  while (e.state === 'playing' && e.runTicks < limit) {
    while (i < a.length && a[i] <= e.runTicks) {
      const fn = REPLAY_ACTIONS[a[i + 1]];
      if (fn) fn(e);
      i += 2;
    }
    e._tick(PHYSICS.fixedDt);
  }
  return { distance: e.distance, score: Math.round(e.score), ticks: e.runTicks, state: e.state, shards: e.stats.shards };
}

/**
 * Plays a recorded run back in real time (M8 run clips): seek() fast-forwards without drawing,
 * advance(dt) steps like the live game, applying each recorded input on its tick.
 */
export function createReplayPlayer(replay) {
  const e = new GameEngine(replay.seed);
  e.startRun({
    seed: replay.seed,
    mode: replay.mode,
    craft: replay.craft,
    runner: replay.runner,
    boardCharges: replay.boardCharges,
    theme: replay.theme,
    upgrades: replay.upgrades,
    knownTraps: replay.knownTraps,
    eventWeek: replay.eventWeek || undefined,
    course: replay.course || undefined,
    weapon: replay.weapon || undefined,
    weaponUps: replay.weaponUps || undefined,
  });
  e.ghost = null;
  e.replay = null;
  const a = replay.actions || [];
  let i = 0;
  let acc = 0;
  const FIXED = PHYSICS.fixedDt;
  const due = () => {
    while (i < a.length && a[i] <= e.runTicks) {
      const fn = REPLAY_ACTIONS[a[i + 1]];
      if (fn) fn(e);
      i += 2;
    }
  };
  return {
    engine: e,
    seek(tick) {
      while (e.state === 'playing' && e.runTicks < tick) {
        due();
        e._tick(FIXED);
      }
      e.events.length = 0;
    },
    advance(dt) {
      acc += Math.min(0.1, Math.max(0, dt));
      let steps = 0;
      while (acc >= FIXED - 1e-9 && steps < PHYSICS.maxStepsPerFrame) {
        if (e.state === 'playing') due();
        e._tick(FIXED);
        acc -= FIXED;
        steps++;
      }
      e.renderAlpha = Math.min(1, acc / FIXED);
      e.renderZShift = (1 - e.renderAlpha) * e.lastTickDz;
      e.events.length = 0;
      return steps;
    },
  };
}
