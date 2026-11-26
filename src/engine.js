import {
  BIOMES,
  CRAFTS,
  ESCALATION,
  GAME_MODES,
  LANES,
  PHASE,
  PHYSICS,
  POWERUP_SPECS,
  SCORING,
  WORLD_THEMES,
  getBiomeStateForDistance,
  getDailySeed,
  getPhasePalette,
  laneToX,
} from './config.js';
import { createRng } from './rng.js';
import { generateWave, resetPatternIds } from './patterns.js';
import { getNextTriggeredChapter } from './story.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(t) {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

export class GameEngine {
  constructor(seed = Date.now()) {
    this.seed = seed;
    this.rng = createRng(seed);
    this.state = 'title';
    this.events = [];
    this.particles = [];
    this.popups = [];
    this.trail = [];
    this.phantomHands = [];
    this.time = 0;
    this.demoDistance = 0;

    this.mode = 'endless';
    this.craftId = 'core';
    this.trailId = 'ribbon';
    this.paletteId = 'cyber';
    this.themeId = 'auto';
    this.upgrades = { flux: 0, magnet: 0, aegis: 0, score: 0 };
    this.resumeCountdown = 0;
    this.maxParticles = 220;

    this._initRunState();
  }

  setPreviewLoadout({ craft, trail, palette, theme, mode, upgrades } = {}) {
    if (craft && CRAFTS[craft]) this.craftId = craft;
    if (trail) this.trailId = trail;
    if (palette) this.paletteId = palette;
    if (theme && WORLD_THEMES[theme]) {
      this.themeId = theme;
      const fixedIdx = WORLD_THEMES[theme].fixedBiomeIndex;
      if (this.state === 'title') {
        this.biomeState = getBiomeStateForDistance(0, fixedIdx);
        this.sector = this.biomeState.current;
        this.sectorIndex = this.biomeState.index;
      }
    }
    if (mode && GAME_MODES[mode]) this.mode = mode;
    if (upgrades) this.upgrades = { ...this.upgrades, ...upgrades };
  }

  setMaxParticles(limit) {
    this.maxParticles = Math.max(40, limit || 220);
  }

  getCraftSpec() {
    return CRAFTS[this.craftId] || CRAFTS.core;
  }

  getModeSpec() {
    return GAME_MODES[this.mode] || GAME_MODES.endless;
  }

  getPalette() {
    return getPhasePalette(this.paletteId);
  }

  _initRunState() {
    const modeSpec = this.getModeSpec();
    const themeSpec = WORLD_THEMES[this.themeId] || WORLD_THEMES.auto;

    this.distance = 0;
    this.score = 0;
    this.speed = PHYSICS.baseSpeed + modeSpec.startSpeedBonus;

    this.biomeState = getBiomeStateForDistance(0, themeSpec.fixedBiomeIndex);
    this.sector = this.biomeState.current;
    this.sectorIndex = this.biomeState.index;
    this.difficultySectorId = modeSpec.startDifficulty || 1;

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

    // Story narrative state
    this.triggeredStoryIds = new Set();
    this.activeTransmission = null;
    this.transmissionTimer = 0;

    const aegisLv = Number(this.upgrades?.aegis || 0);
    const maxHealth = modeSpec.maxHealth + (aegisLv >= 2 ? 1 : 0);

    this.player = {
      lane: 0,
      x: 0,
      vx: 0,
      y: 0,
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
      invulnTimer: 0,
      magnetTimer: 0,
      chronoTimer: 0,
      doubleScoreTimer: 0,
      ghostTimer: 0,
      boostTimer: 0,
      hyperSurgeTimer: 0,
      spinAngle: 0,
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
      handEventsSeen: 0,
      biomesVisited: 1,
      peakSpeedKmh: Math.round(this.speed * PHYSICS.speedToKmh),
      runSeconds: 0,
    };

    this.obstacles = [];
    this.collectibles = [];
    this.phantomHands = [];
    this.particles = [];
    this.popups = [];
    this.trail = [];
    this.nextWaveZ = 70;
    this.waveIndex = 0;
    this.prevSafeLane = 0;
  }

  startRun(seedOrOpts = Date.now()) {
    let seed = Date.now();
    if (typeof seedOrOpts === 'number') {
      seed = seedOrOpts;
    } else if (seedOrOpts && typeof seedOrOpts === 'object') {
      if (seedOrOpts.mode && GAME_MODES[seedOrOpts.mode]) this.mode = seedOrOpts.mode;
      if (seedOrOpts.craft && CRAFTS[seedOrOpts.craft]) this.craftId = seedOrOpts.craft;
      if (seedOrOpts.trail) this.trailId = seedOrOpts.trail;
      if (seedOrOpts.palette) this.paletteId = seedOrOpts.palette;
      if (seedOrOpts.theme && WORLD_THEMES[seedOrOpts.theme]) this.themeId = seedOrOpts.theme;
      if (seedOrOpts.upgrades) this.upgrades = { ...this.upgrades, ...seedOrOpts.upgrades };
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
    resetPatternIds();
    this._initRunState();
    this.state = 'playing';
    this.sectorBannerTimer = 2.4;
    this._fillUpcomingWaves();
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
      this._emit('runFinish', {
        score: Math.floor(this.score),
        distance: Math.floor(this.distance),
      });
    }
  }

  returnToTitle() {
    this._initRunState();
    this.state = 'title';
  }

  // --- Player Controls ---

  moveLane(delta) {
    if (this.state !== 'playing' || this.resumeCountdown > 0) return false;
    const nextLane = clamp(this.player.lane + delta, LANES[0], LANES[LANES.length - 1]);
    if (nextLane === this.player.lane) return false;
    this.player.lane = nextLane;
    this._emit('laneShift', { lane: nextLane, delta });
    return true;
  }

  jump() {
    if (this.state !== 'playing' || this.resumeCountdown > 0) return false;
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
      this._spawnBurst(p.x, 0.25, 0, this._activeOrbColor(), 10, 5.5);
      this._emit('jump');
      return true;
    }
    return false;
  }

  duck(held = false) {
    if (this.state !== 'playing' || this.resumeCountdown > 0) return false;
    const p = this.player;
    p.duckHeld = held;
    if (!p.grounded && p.y > 0.15) {
      p.vy = Math.min(p.vy, PHYSICS.slamVelocity);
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
    this.player.duckHeld = false;
  }

  togglePhase() {
    if (this.state !== 'playing' || this.resumeCountdown > 0) return false;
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

  getPlayerBounds() {
    const p = this.player;
    const height = this.isDucking() ? PHYSICS.duckHeight : PHYSICS.standingHeight;
    const halfWidth = PHYSICS.orbRadius * 0.78;
    return {
      minX: p.x - halfWidth,
      maxX: p.x + halfWidth,
      minY: p.y,
      maxY: p.y + height,
      centerY: p.y + height * 0.5,
    };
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

  // --- Simulation Step ---

  step(rawDt) {
    const dt = clamp(rawDt, 0, 0.05);
    this.time += dt;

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

    if (this.state !== 'playing') {
      return;
    }

    if (this.resumeCountdown > 0) {
      const prevCeil = Math.ceil(this.resumeCountdown);
      this.resumeCountdown = Math.max(0, this.resumeCountdown - dt);
      const nextCeil = Math.ceil(this.resumeCountdown);
      if (nextCeil !== prevCeil && nextCeil > 0) {
        this._emit('countdownTick', { value: nextCeil });
      }
      return;
    }

    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 3.4);
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.8);
    if (this.sectorBannerTimer > 0) {
      this.sectorBannerTimer = Math.max(0, this.sectorBannerTimer - dt);
    }
    if (this.transmissionTimer > 0) {
      this.transmissionTimer = Math.max(0, this.transmissionTimer - dt);
      if (this.transmissionTimer === 0) this.activeTransmission = null;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this._stepParticlesAndPopups(dt * 0.35);
      return;
    }

    this.stats.runSeconds += dt;
    const p = this.player;
    const modeSpec = this.getModeSpec();
    const craft = this.getCraftSpec();
    const themeSpec = WORLD_THEMES[this.themeId] || WORLD_THEMES.auto;

    // Velocity progression smoothly climbs up to 350 km/h base speed!
    const targetBaseSpeed = clamp(
      PHYSICS.baseSpeed + modeSpec.startSpeedBonus + this.distance * PHYSICS.speedAccelPerMeter,
      PHYSICS.baseSpeed - 4,
      PHYSICS.maxSpeed
    );
    const surgeBonus = p.hyperSurgeTimer > 0 ? PHYSICS.hyperSurgeSpeedBonus : 0;
    const padBonus = p.boostTimer > 0 ? PHYSICS.boostPadSpeedBonus : 0;
    const targetSpeed = targetBaseSpeed + surgeBonus + padBonus;
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 4.5);

    // Chrono Slow warps world obstacle speed to 0.62x while preserving full score gain!
    const timeScale = p.chronoTimer > 0 ? PHYSICS.chronoTimeScale : 1.0;
    const effectiveSpeed = this.speed * timeScale;
    const dz = effectiveSpeed * dt;
    const displayKmh = Math.round(this.speed * PHYSICS.speedToKmh);
    if (displayKmh > this.stats.peakSpeedKmh) this.stats.peakSpeedKmh = displayKmh;

    this.distance += dz * 0.55;
    this.score += this.speed * dt * 0.55 * SCORING.distancePointsPerMeter * this._scoreMultiplier();

    // Intertwining 8 Biomes transition!
    const prevBiomeId = this.sector.id;
    this.biomeState = getBiomeStateForDistance(this.distance, themeSpec.fixedBiomeIndex);
    this.sector = this.biomeState.current;
    this.sectorIndex = this.biomeState.index;
    this.difficultySectorId = Math.max(
      modeSpec.startDifficulty || 1,
      1 + Math.floor(this.distance / 320)
    );

    if (this.sector.id !== prevBiomeId) {
      this.stats.biomesVisited += 1;
      this.sectorBannerTimer = 2.8;
      this.flashColor = this.sector.railColor;
      this.flashAlpha = 0.22;
      this._emit('sectorChange', { sector: this.sector });
    }

    // Story narrative transmission check
    const nextChapter = getNextTriggeredChapter(this.distance, this.triggeredStoryIds);
    if (nextChapter) {
      this.triggeredStoryIds.add(nextChapter.id);
      this.activeTransmission = nextChapter;
      this.transmissionTimer = 5.6;
      this._emit('storyTransmission', { chapter: nextChapter });
    }

    // Timers
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.magnetTimer > 0) p.magnetTimer = Math.max(0, p.magnetTimer - dt);
    if (p.chronoTimer > 0) p.chronoTimer = Math.max(0, p.chronoTimer - dt);
    if (p.doubleScoreTimer > 0) p.doubleScoreTimer = Math.max(0, p.doubleScoreTimer - dt);
    if (p.ghostTimer > 0) p.ghostTimer = Math.max(0, p.ghostTimer - dt);
    if (p.boostTimer > 0) p.boostTimer = Math.max(0, p.boostTimer - dt);
    if (p.hyperSurgeTimer > 0) {
      p.hyperSurgeTimer = Math.max(0, p.hyperSurgeTimer - dt);
      if (p.hyperSurgeTimer === 0) {
        p.invulnTimer = Math.max(p.invulnTimer, 0.75);
        this._emit('hyperEnd');
      }
    }

    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.multiplier = 1;
      }
    }

    // Horizontal spring scales slightly faster at 250-350 km/h for razor-sharp dodges!
    const targetX = laneToX(p.lane);
    const prevX = p.x;
    const speedHandlingBoost = 1 + Math.max(0, (this.speed - 35) / 140);
    const laneSpring = PHYSICS.laneSpring * craft.laneSpringMult * speedHandlingBoost;
    const lerpFactor = 1 - Math.exp(-laneSpring * dt);
    p.x += (targetX - p.x) * lerpFactor;
    p.vx = dt > 0 ? (p.x - prevX) / dt : 0;

    if (p.jumpBufferTimer > 0) p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    if (p.grounded) {
      p.coyoteTimer = PHYSICS.coyoteTime;
    } else if (p.coyoteTimer > 0) {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (!p.grounded) {
      const prevVy = p.vy;
      p.vy += PHYSICS.gravity * dt;
      p.y += p.vy * dt;
      if (p.y <= 0) {
        p.y = 0;
        p.vy = 0;
        p.grounded = true;
        const hardSlam = prevVy <= PHYSICS.slamVelocity * 0.75;
        p.scaleX = hardSlam ? 1.45 : 1.26;
        p.scaleY = hardSlam ? 0.55 : 0.78;
        if (hardSlam) {
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.32);
          this._spawnRing(p.x, 0.08, 0, this._activeOrbColor());
          this._spawnBurst(p.x, 0.15, 0, this._activeOrbColor(), 14, 7.5);
          this._emit('slamLand');
        } else {
          this._spawnBurst(p.x, 0.1, 0, this._activeOrbColor(), 5, 3.5);
        }
        this._tryConsumeJump();
      }
    } else {
      this._tryConsumeJump();
    }

    if (p.duckTimer > 0 && !p.duckHeld) {
      p.duckTimer = Math.max(0, p.duckTimer - dt);
    }
    const desiredScaleX = this.isDucking() ? 1.36 : 1.0;
    const desiredScaleY = this.isDucking() ? 0.44 : 1.0;
    const springScale = 1 - Math.exp(-15 * dt);
    p.scaleX += (desiredScaleX - p.scaleX) * springScale;
    p.scaleY += (desiredScaleY - p.scaleY) * springScale;
    p.spinAngle += dz * 0.55;

    this.trail.unshift({
      x: p.x,
      y: p.y + (this.isDucking() ? PHYSICS.duckHeight * 0.5 : PHYSICS.orbRadius),
      z: 0,
      phase: p.phase,
      hyper: p.hyperSurgeTimer > 0,
      ghost: p.ghostTimer > 0,
      boost: p.boostTimer > 0,
    });
    for (let i = 1; i < this.trail.length; i++) {
      this.trail[i].z -= dz;
    }
    while (this.trail.length > 28) {
      this.trail.pop();
    }

    this.nextWaveZ -= dz;
    this._fillUpcomingWaves();
    this._updateCollectibles(dt, dz);
    this._updateObstacles(dt, dz);
    this._updatePhantomHands(dt, dz);
    this._stepParticlesAndPopups(dt);
  }

  _stepTitleDemo(dt) {
    this.demoDistance += PHYSICS.baseSpeed * 0.72 * dt;
    const themeSpec = WORLD_THEMES[this.themeId] || WORLD_THEMES.auto;
    this.biomeState = getBiomeStateForDistance(
      themeSpec.fixedBiomeIndex === null ? this.demoDistance * 0.35 : 0,
      themeSpec.fixedBiomeIndex
    );
    this.sector = this.biomeState.current;
    this.sectorIndex = this.biomeState.index;

    this.player.spinAngle += PHYSICS.baseSpeed * 0.45 * dt;
    this.player.x = Math.sin(this.time * 0.72) * 1.15;
    this.player.vx = Math.cos(this.time * 0.72) * 1.15 * 0.72;
    this.player.y = 0.25 + Math.sin(this.time * 2.1) * 0.14;
    const demoPhase = Math.floor(this.time / 4.2) % 2 === 0 ? PHASE.CYAN : PHASE.MAGENTA;
    this.player.phase = demoPhase;

    const dz = PHYSICS.baseSpeed * 0.72 * dt;
    this.trail.unshift({
      x: this.player.x,
      y: this.player.y + PHYSICS.orbRadius,
      z: 0,
      phase: demoPhase,
      hyper: false,
      ghost: false,
      boost: false,
    });
    for (let i = 1; i < this.trail.length; i++) {
      this.trail[i].z -= dz;
    }
    while (this.trail.length > 26) this.trail.pop();
  }

  _fillUpcomingWaves() {
    while (this.nextWaveZ < PHYSICS.spawnZ) {
      const wave = generateWave({
        rng: this.rng,
        baseZ: this.nextWaveZ,
        speed: this.speed,
        sectorId: this.difficultySectorId,
        waveIndex: this.waveIndex,
        prevSafeLane: this.prevSafeLane,
        distanceMeters: this.distance,
        needsHealth: this.player.health < this.player.maxHealth,
      });
      this.obstacles.push(...wave.obstacles);
      this.collectibles.push(...wave.collectibles);
      if (wave.phantomHand) {
        this.phantomHands.push(wave.phantomHand);
      }
      this.prevSafeLane = wave.exitLane;
      this.nextWaveZ += wave.length;
      this.waveIndex++;
    }
  }

  _updateCollectibles(dt, dz) {
    const p = this.player;
    const craft = this.getCraftSpec();
    const magnetLv = Number(this.upgrades?.magnet || 0);
    const pCenterY = p.y + (this.isDucking() ? PHYSICS.duckHeight * 0.5 : PHYSICS.orbRadius);
    const pullRadius =
      p.magnetTimer > 0
        ? PHYSICS.magnetRadius + magnetLv * 1.5
        : craft.passivePullRadius;

    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const item = this.collectibles[i];
      item.z -= dz;

      if (item.kind === 'shard' && !item.collected && pullRadius > 0) {
        const dx = p.x - item.x;
        const dy = pCenterY - item.y;
        const distZ = item.z;
        const distSq = dx * dx + dy * dy + distZ * distZ;
        if (distZ > -2 && distSq < pullRadius * pullRadius) {
          const pull = Math.min(1, dt * (p.magnetTimer > 0 ? 15 : 9.5));
          item.x += dx * pull;
          item.y += dy * pull;
          item.z += (0 - item.z) * pull * 0.65;
        }
      }

      if (!item.collected && Math.abs(item.z) < 1.45) {
        const dx = Math.abs(item.x - p.x);
        const dy = Math.abs(item.y - pCenterY);
        const pickupRadiusX = item.kind === 'shard' ? 1.08 : 1.2;
        const pickupRadiusY = 1.1;
        if (dx < pickupRadiusX && dy < pickupRadiusY) {
          item.collected = true;
          this._collectItem(item);
        }
      }

      if (item.collected || item.z < PHYSICS.despawnZ) {
        this.collectibles.splice(i, 1);
      }
    }
  }

  _collectItem(item) {
    const p = this.player;
    const magnetLv = Number(this.upgrades?.magnet || 0);

    if (item.kind === 'shard') {
      this.stats.shards += 1;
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
        if (p.health < p.maxHealth) {
          p.health = Math.min(p.maxHealth, p.health + 1);
          this._spawnPopup('HULL +1 REPAIRED', p.x, p.y + 1.6, spec.color);
        } else {
          this.score += Math.round(250 * this._scoreMultiplier());
          this._addFlux(20);
          this._spawnPopup('MAX HULL +250!', p.x, p.y + 1.6, spec.color);
        }
        break;
      default:
        break;
    }
    this._emit('powerup', { kind: item.kind });
  }

  _updateObstacles(dt, dz) {
    const p = this.player;
    const bounds = this.getPlayerBounds();

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      obs.z -= dz;

      // Sweeping hunter drone
      if (obs.kind === 'drone' && typeof obs.baseX === 'number') {
        obs.x = obs.baseX + Math.sin(this.time * obs.sweepFreq + obs.sweepPhase) * obs.sweepAmp;
      }

      // Stage 2 (350m+): Gliding moving obstacles
      if (obs.moveType === 'glide' && typeof obs.baseX === 'number') {
        obs.x = obs.baseX + Math.sin(this.time * obs.glideFreq + obs.glidePhase) * obs.glideAmp;
      }

      // Stage 3 (750m+) & Stage 4 (1200m+ Phantom Hand): Rearranging obstacles!
      if ((obs.moveType === 'rearrange' || obs.moveType === 'hand') && typeof obs.targetX === 'number') {
        if (obs.z <= obs.rearrangeTriggerZ) {
          const span = Math.max(1, obs.rearrangeTriggerZ - obs.rearrangeFinishZ);
          const rawT = clamp((obs.rearrangeTriggerZ - obs.z) / span, 0, 1);
          const prevT = obs.rearrangeProgress || 0;
          obs.rearrangeProgress = rawT;

          // First 24% is crisp visual telegraph; remaining 76% smoothly moves obstacle into target lane!
          const moveT = rawT <= 0.24 ? 0 : smoothstep((rawT - 0.24) / 0.76);
          obs.x = obs.startX + (obs.targetX - obs.startX) * moveT;

          // Phantom Hand physically lifts the obstacle off the deck while sliding it!
          if (obs.moveType === 'hand') {
            obs.yOffset = Math.sin(moveT * Math.PI) * 1.15;
          }

          if (prevT === 0 && rawT > 0) {
            this._emit('rearrangeTelegraph', { byHand: obs.moveType === 'hand' });
          }
          if (prevT < 1 && rawT >= 1) {
            obs.lane = obs.targetLane;
            obs.yOffset = 0;
            this._spawnBurst(obs.x, 0.2, obs.z, obs.moveType === 'hand' ? '#c77dff' : '#00f5ff', 7, 5);
          }
        }
      }

      if (!obs.shattered && this.state === 'playing') {
        const halfDepth = obs.depth * 0.5 + 0.42;
        if (obs.z > -halfDepth && obs.z < halfDepth) {
          if (obs.kind === 'boostPad') {
            if (!obs.triggered && bounds.minY < 0.45 && Math.abs(p.x - obs.x) < obs.width * 0.52) {
              obs.triggered = true;
              this._triggerBoostPad(obs);
            }
          } else if (this._checkObstacleOverlap(obs, bounds)) {
            this._handleObstacleContact(obs);
          }
        } else if (!obs.passed && obs.z <= -halfDepth) {
          obs.passed = true;
          this._checkNearMiss(obs, bounds);
        }
      }

      if (obs.shattered || obs.z < PHYSICS.despawnZ) {
        this.obstacles.splice(i, 1);
      }
    }
  }

  _updatePhantomHands(dt, dz) {
    for (let i = this.phantomHands.length - 1; i >= 0; i--) {
      const hand = this.phantomHands[i];
      hand.anchorZ -= dz;

      // Locate live obstacles currently gripped by this Phantom Hand
      const gripped = this.obstacles.filter((o) => hand.obstacleIds.includes(o.id) && !o.shattered);
      if (gripped.length === 0 || hand.anchorZ < -4) {
        this.phantomHands.splice(i, 1);
        continue;
      }

      const avgX = gripped.reduce((s, o) => s + o.x, 0) / gripped.length;
      const avgY = gripped.reduce((s, o) => s + o.height + (o.yOffset || 0), 0) / gripped.length;
      const maxProg = Math.max(...gripped.map((o) => o.rearrangeProgress || 0));

      hand.x = avgX;
      hand.gripY = avgY;
      hand.progress = maxProg;
      hand.targets = gripped.map((o) => ({ x: o.x, y: o.height + (o.yOffset || 0), z: o.z }));

      if (hand.anchorZ <= hand.triggerZ) {
        if (!hand.seen) {
          hand.seen = true;
          this.stats.handEventsSeen += 1;
          this._emit('phantomHandAppear');
        }
        // Fade in as it descends, hold brightly while moving obstacles, dissolve cleanly once placed!
        if (maxProg < 0.96) {
          hand.alpha = Math.min(1, hand.alpha + dt * 3.8);
        } else {
          hand.alpha = Math.max(0, hand.alpha - dt * 3.2);
          if (hand.alpha <= 0.02) {
            this.phantomHands.splice(i, 1);
          }
        }
      }
    }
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
    const overlapX = bounds.maxX > obs.x - halfW && bounds.minX < obs.x + halfW;
    if (!overlapX) return false;

    const lift = obs.yOffset || 0;
    if (obs.kind === 'gap') {
      return bounds.minY < 0.28;
    }
    if (obs.kind === 'phaseGate') {
      return true;
    }
    if (obs.kind === 'barrier') {
      return bounds.minY < obs.bottomY + lift + obs.height - 0.14;
    }
    if (obs.kind === 'beam') {
      return bounds.maxY > obs.bottomY + lift + 0.08 && bounds.minY < obs.bottomY + lift + obs.height;
    }
    return bounds.minY < obs.bottomY + lift + obs.height - 0.12 && bounds.maxY > obs.bottomY + lift + 0.05;
  }

  _handleObstacleContact(obs) {
    const p = this.player;
    const palette = this.getPalette();
    const modeSpec = this.getModeSpec();

    // 1. Matching Phase Gate -> Shatter!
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
      this._emit('phaseShatter', { phase: obs.phase, points: pts });
      return;
    }

    // 2. Hyper-Surge smashes through anything!
    if (p.hyperSurgeTimer > 0) {
      if (obs.kind === 'gap') return;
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

    // 3. Spectral Ghost phases harmlessly right through hazards!
    if (p.ghostTimer > 0) {
      if (!obs.passed) {
        obs.passed = true;
        this.score += Math.round(50 * this._scoreMultiplier());
        this._spawnBurst(p.x, p.y + 0.7, 0, '#c77dff', 8, 5);
        this._spawnPopup('PHASED!', p.x, p.y + 1.6, '#c77dff');
      }
      return;
    }

    // 4. Grace invulnerability
    if (p.invulnTimer > 0) {
      return;
    }

    // 5. Aegis Shield absorbs hit
    if (p.shield) {
      const aegisLv = Number(this.upgrades?.aegis || 0);
      p.shield = false;
      p.invulnTimer = PHYSICS.shieldInvulnDuration + Math.max(0, aegisLv - 1) * 0.5;
      obs.shattered = true;
      this.hitstopTimer = 0.045;
      this.shakeIntensity = 0.65;
      this.flashColor = '#39ff14';
      this.flashAlpha = 0.42;
      this._spawnRing(p.x, p.y + 0.8, 0, '#39ff14');
      this._spawnBurst(p.x, p.y + 0.8, 0, '#39ff14', 24, 11);
      for (const other of this.obstacles) {
        if (other !== obs && other.kind !== 'gap' && other.kind !== 'boostPad' && other.z > -4 && other.z < 18) {
          other.shattered = true;
        }
      }
      this._spawnPopup('SHIELD SAVED!', p.x, p.y + 1.8, '#39ff14');
      this._emit('shieldBreak');
      return;
    }

    // 6. Zen Drift mode: never dies, soft rebound
    if (modeSpec.noCrash) {
      obs.shattered = true;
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

    // 7. Health-Damage Path: Survival Mode (all hits -1 HP) OR 2/10 Fractured Obstacles!
    const isNonLethalHit = modeSpec.allDamageOnly || obs.lethal === false;
    if (isNonLethalHit && p.health > 1) {
      p.health -= 1;
      this.stats.hullHits += 1;
      this.combo = 0;
      this.multiplier = 1;
      p.invulnTimer = PHYSICS.damageInvulnDuration;
      obs.shattered = true;
      this.hitstopTimer = 0.04;
      this.shakeIntensity = 0.62;
      this.flashColor = '#ff8c24';
      this.flashAlpha = 0.42;
      this._spawnRing(p.x, p.y + 0.8, 0, '#ff8c24');
      this._spawnBurst(p.x, p.y + 0.8, 0, '#ff8c24', 22, 10);
      this._spawnPopup(`HULL -1 (${p.health}/${p.maxHealth})`, p.x, p.y + 1.8, '#ff9e00');
      this._emit('hullDamage', { health: p.health, maxHealth: p.maxHealth });
      return;
    }

    // 8. Fatal 8/10 Lethal Impact (or 0 HP remaining) -> Instant Death!
    p.health = 0;
    this._triggerCrash(obs);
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
      lethal: obs.lethal !== false,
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
      if (this.combo >= SCORING.comboThresholds[i]) {
        mult = SCORING.comboMultipliers[i];
      }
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

  _spawnBurst(x, y, z, color, count, speed) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) this.particles.shift();
      const angle = this.rng.range(0, Math.PI * 2);
      const lift = this.rng.range(-0.35, 1.0);
      const mag = this.rng.range(0.35, 1.0) * speed;
      this.particles.push({
        kind: 'spark',
        x,
        y,
        z,
        vx: Math.cos(angle) * mag,
        vy: lift * mag,
        vz: this.rng.range(-4, 6),
        life: this.rng.range(0.32, 0.72),
        maxLife: 0.72,
        size: this.rng.range(2.2, 5.5),
        color,
      });
    }
  }

  _spawnRing(x, y, z, color) {
    if (this.particles.length >= this.maxParticles) this.particles.shift();
    this.particles.push({
      kind: 'ring',
      x,
      y,
      z,
      radius: 0.4,
      maxRadius: 4.2,
      life: 0.42,
      maxLife: 0.42,
      color,
    });
  }

  _spawnPopup(text, x, y, color) {
    if (this.popups.length >= 8) this.popups.shift();
    this.popups.push({
      text,
      x,
      y,
      life: 0.95,
      maxLife: 0.95,
      color,
    });
  }

  _stepParticlesAndPopups(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (pt.kind === 'spark') {
        pt.x += pt.vx * dt;
        pt.y = Math.max(0.05, pt.y + pt.vy * dt);
        pt.vy -= 14 * dt;
        pt.z += pt.vz * dt;
      } else if (pt.kind === 'ring') {
        const progress = 1 - pt.life / pt.maxLife;
        pt.radius = 0.4 + progress * pt.maxRadius;
      }
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      pop.y += 1.45 * dt;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }
  }

  getSnapshot() {
    const p = this.player;
    const magMax = PHYSICS.magnetDuration + (this.upgrades?.magnet || 0) * 1.8;
    const stageName =
      this.distance >= ESCALATION.phantomHandStartMeters
        ? 'PHANTOM HAND'
        : this.distance >= ESCALATION.rearrangeStartMeters
        ? 'REARRANGING'
        : this.distance >= ESCALATION.movingStartMeters
        ? 'SHIFTING'
        : 'STANDARD';

    return {
      state: this.state,
      mode: this.mode,
      craftId: this.craftId,
      trailId: this.trailId,
      paletteId: this.paletteId,
      themeId: this.themeId,
      resumeCountdown: this.resumeCountdown,
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      speedKmh: Math.round(this.speed * PHYSICS.speedToKmh),
      sectorId: this.sectorIndex + 1,
      biomeId: this.sector.id,
      sectorName: this.sector.name,
      sectorSubtitle: this.sector.subtitle,
      sectorBannerTimer: this.sectorBannerTimer,
      escalationStage: stageName,
      activeTransmission: this.activeTransmission,
      transmissionTimer: this.transmissionTimer,
      unlockedStoryIds: Array.from(this.triggeredStoryIds),
      health: p.health,
      maxHealth: p.maxHealth,
      combo: this.combo,
      maxCombo: this.maxCombo,
      multiplier: this.multiplier,
      flux: p.hyperSurgeTimer > 0
        ? (p.hyperSurgeTimer / PHYSICS.hyperSurgeDuration) * 100
        : this.flux,
      hyperActive: p.hyperSurgeTimer > 0,
      boostActive: p.boostTimer > 0,
      chronoRatio: p.chronoTimer / PHYSICS.chronoDuration,
      doubleScoreRatio: p.doubleScoreTimer / PHYSICS.doubleScoreDuration,
      ghostRatio: p.ghostTimer / PHYSICS.ghostDuration,
      phase: p.phase,
      phaseLabel: this.getPalette()[p.phase].label,
      phaseColor: this.getPalette()[p.phase].primary,
      lane: p.lane,
      grounded: p.grounded,
      ducking: this.isDucking(),
      shield: p.shield,
      magnetRatio: magMax > 0 ? p.magnetTimer / magMax : 0,
      obstacleCount: this.obstacles.length,
      phantomHandCount: this.phantomHands.length,
      stats: { ...this.stats },
    };
  }
}
