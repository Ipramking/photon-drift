import test from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../src/engine.js';
import {
  BIOMES,
  ESCALATION,
  PHASE,
  PHYSICS,
  getBiomeStateForDistance,
  getDailySeed,
  laneToX,
} from '../src/config.js';
import { createRng } from '../src/rng.js';
import { generateWave, resetPatternIds } from '../src/patterns.js';
import { createInitialMissions, applyRunToMissions } from '../src/missions.js';

function stepFrames(engine, seconds, fps = 60) {
  const dt = 1 / fps;
  const steps = Math.round(seconds * fps);
  for (let i = 0; i < steps; i++) {
    engine.step(dt);
  }
}

test('lane movement clamps to [-1, 1] and springs smoothly to lane X', () => {
  const engine = new GameEngine(42);
  engine.startRun(42);
  assert.equal(engine.player.lane, 0);
  assert.equal(engine.moveLane(-1), true);
  assert.equal(engine.moveLane(-1), false);
  engine.obstacles = [];
  stepFrames(engine, 0.45);
  assert.ok(Math.abs(engine.player.x - laneToX(-1)) < 0.05);
});

test('jump clears low barrier and fast slam returns rapidly to ground', () => {
  const engine = new GameEngine(101);
  engine.startRun(101);
  engine.obstacles = [];
  assert.equal(engine.jump(), true);
  stepFrames(engine, 0.25);
  assert.ok(engine.player.y > 1.8);
  engine.duck(false);
  stepFrames(engine, 0.18);
  assert.equal(engine.player.grounded, true);
  assert.equal(engine.player.y, 0);
});

test('8 out of 10 hazard obstacles are lethal instant-kill and 2 out of 10 deal Hull damage', () => {
  resetPatternIds();
  const rng = createRng(2026);
  const hazards = [];
  for (let i = 0; i < 60 && hazards.length < 100; i++) {
    const wave = generateWave({ rng, baseZ: 100, speed: 40, sectorId: 2, waveIndex: i });
    for (const o of wave.obstacles) {
      if (o.kind !== 'boostPad') hazards.push(o);
    }
  }
  const sample = hazards.slice(0, 100);
  const lethalCount = sample.filter((o) => o.lethal === true).length;
  const nonLethalCount = sample.filter((o) => o.lethal === false).length;
  assert.equal(lethalCount, 80, `expected exact 80/100 lethal, got ${lethalCount}`);
  assert.equal(nonLethalCount, 20, `expected exact 20/100 non-lethal, got ${nonLethalCount}`);

  // In Endless mode: lethal=true kills instantly; lethal=false deals -1 HP
  const eLethal = new GameEngine(1);
  eLethal.startRun({ seed: 1, mode: 'endless' });
  eLethal.nextWaveZ = 9999;
  eLethal.obstacles = [
    { id: 1, kind: 'pillar', lane: 0, x: 0, z: 5, width: 1.65, depth: 1.45, height: 3.7, bottomY: 0, lethal: true, passed: false, nearMissed: false, shattered: false },
  ];
  stepFrames(eLethal, 0.35);
  assert.equal(eLethal.state, 'gameover');

  const eFractured = new GameEngine(2);
  eFractured.startRun({ seed: 2, mode: 'endless' });
  eFractured.nextWaveZ = 9999;
  const startHp = eFractured.player.health;
  eFractured.obstacles = [
    { id: 2, kind: 'pillar', lane: 0, x: 0, z: 5, width: 1.65, depth: 1.45, height: 3.7, bottomY: 0, lethal: false, passed: false, nearMissed: false, shattered: false },
  ];
  stepFrames(eFractured, 0.35);
  assert.equal(eFractured.state, 'playing');
  assert.equal(eFractured.player.health, startHp - 1);
});

test('survival mode uses 4 Hull HP where lethal obstacles deal 1 HP and Repair restores HP', () => {
  const engine = new GameEngine(15);
  engine.startRun({ seed: 15, mode: 'survival' });
  assert.equal(engine.player.maxHealth, 4);
  engine.nextWaveZ = 9999;
  engine.obstacles = [
    { id: 10, kind: 'pillar', lane: 0, x: 0, z: 5, width: 1.65, depth: 1.45, height: 3.7, bottomY: 0, lethal: true, passed: false, nearMissed: false, shattered: false },
  ];
  stepFrames(engine, 0.35);
  assert.equal(engine.state, 'playing');
  assert.equal(engine.player.health, 3);

  engine.collectibles = [
    { id: 11, kind: 'repair', lane: 0, x: 0, y: 1.0, z: 3, collected: false },
  ];
  stepFrames(engine, 0.25);
  assert.equal(engine.player.health, 4);
});

test('new power-ups work: Ghost phases through pillars, Chrono slows approach, 2X Overclock activates', () => {
  const engine = new GameEngine(31);
  engine.startRun({ seed: 31, mode: 'endless' });
  engine.nextWaveZ = 9999;
  engine.collectibles = [
    { id: 1, kind: 'ghost', lane: 0, x: 0, y: 0.9, z: 2, collected: false },
    { id: 2, kind: 'chrono', lane: 0, x: 0, y: 0.9, z: 3, collected: false },
    { id: 3, kind: 'multiplier', lane: 0, x: 0, y: 0.9, z: 4, collected: false },
  ];
  engine.obstacles = [
    { id: 4, kind: 'pillar', lane: 0, x: 0, z: 10, width: 1.65, depth: 1.45, height: 3.7, bottomY: 0, lethal: true, passed: false, nearMissed: false, shattered: false },
  ];
  stepFrames(engine, 0.8);
  assert.equal(engine.state, 'playing', 'Ghost should phase safely through lethal pillar');
  assert.ok(engine.player.ghostTimer > 0);
  assert.ok(engine.player.chronoTimer > 0);
  assert.ok(engine.player.doubleScoreTimer > 0);
});

test('base speed scales all the way up to 350 km/h at deep distance', () => {
  const engine = new GameEngine(77);
  engine.startRun({ seed: 77, mode: 'zen' });
  engine.obstacles = [];
  engine.nextWaveZ = 99999;
  engine.distance = 2400;
  stepFrames(engine, 2.5);
  const snap = engine.getSnapshot();
  assert.equal(snap.speedKmh, 350, `expected base speed to reach 350 km/h, got ${snap.speedKmh}`);
});

test('living-world escalation spawns moving (350m+), rearranging (750m+), and Phantom Hand (1200m+)', () => {
  resetPatternIds();
  const rng = createRng(888);

  let foundGlide = false;
  for (let i = 0; i < 40; i++) {
    const w = generateWave({ rng, baseZ: 100, speed: 45, sectorId: 2, waveIndex: i + 5, distanceMeters: 420 });
    if (w.obstacles.some((o) => o.moveType === 'glide')) foundGlide = true;
  }
  assert.equal(foundGlide, true, 'expected gliding moving obstacles after 350m');

  let foundRearrange = false;
  for (let i = 0; i < 40; i++) {
    const w = generateWave({ rng, baseZ: 100, speed: 55, sectorId: 3, waveIndex: i + 5, distanceMeters: 860 });
    if (w.obstacles.some((o) => o.moveType === 'rearrange')) foundRearrange = true;
  }
  assert.equal(foundRearrange, true, 'expected self-rearranging obstacles after 750m');

  let foundHandWave = null;
  for (let i = 0; i < 40; i++) {
    const w = generateWave({ rng, baseZ: 100, speed: 65, sectorId: 4, waveIndex: i + 5, distanceMeters: 1350 });
    if (w.phantomHand) {
      foundHandWave = w;
      break;
    }
  }
  assert.ok(foundHandWave, 'expected Phantom Hand assisted rearrangement wave after 1200m');

  // Step the Phantom Hand wave inside GameEngine and verify the hand lifts & moves obstacles!
  const engine = new GameEngine(99);
  engine.startRun({ seed: 99, mode: 'zen' });
  engine.distance = 1350;
  engine.nextWaveZ = 99999;
  engine.obstacles = foundHandWave.obstacles;
  engine.phantomHands = [foundHandWave.phantomHand];
  let lifted = false;
  let handVisible = false;
  for (let i = 0; i < 160; i++) {
    engine.step(1 / 60);
    if (engine.obstacles.some((o) => (o.yOffset || 0) > 0.2)) lifted = true;
    if (engine.phantomHands.some((h) => h.alpha > 0.3)) handVisible = true;
  }
  assert.equal(handVisible, true, 'Phantom Hand should fade in visibly as it approaches');
  assert.equal(lifted, true, 'Phantom Hand should lift obstacles while sliding them across lanes');
});

test('8 biomes intertwine seamlessly and story transmissions unlock across distance', () => {
  const seenBiomes = new Set();
  let sawBlend = false;
  for (let m = 0; m <= ESCALATION.biomeCycleMeters * BIOMES.length; m += 20) {
    const st = getBiomeStateForDistance(m, null);
    seenBiomes.add(st.current.id);
    if (st.blend > 0 && st.blend < 1) sawBlend = true;
  }
  assert.equal(seenBiomes.size, 8, 'all 8 biomes (neon, snow, desert, ocean, lava, jungle, prism, void) should appear');
  assert.equal(sawBlend, true, 'biomes should smoothly blend/intertwine across boundaries');

  const engine = new GameEngine(55);
  engine.startRun({ seed: 55, mode: 'zen' });
  engine.obstacles = [];
  engine.nextWaveZ = 99999;
  engine.distance = 150;
  engine.step(1 / 60);
  assert.ok(engine.activeTransmission, 'Story transmission should trigger past 140m');
  assert.equal(engine.activeTransmission.id, 'ch1_awakening');
});

test('daily mode determinism & missions payout/rotation', () => {
  const seed = getDailySeed('2026-11-21');
  const e1 = new GameEngine();
  e1.startRun({ seed, mode: 'daily' });
  const e2 = new GameEngine();
  e2.startRun({ seed, mode: 'daily' });
  assert.equal(e1.obstacles[0].kind, e2.obstacles[0].kind);
  assert.equal(e1.obstacles[0].lane, e2.obstacles[0].lane);

  const initial = createInitialMissions();
  const res = applyRunToMissions(initial, { shards: 30, distance: 400, closeCalls: 2 }, []);
  assert.ok(res.completedNow.length >= 2);
  assert.ok(res.bonusShards >= 115);
});

test('pattern generator never spawns 3 unavoidable solid pillars or 3 full-width gaps across 500 waves', () => {
  resetPatternIds();
  const rng = createRng(98765);
  let prevSafe = 0;

  for (let i = 0; i < 500; i++) {
    const dist = i * 5;
    const speed = Math.min(PHYSICS.maxSpeed, PHYSICS.baseSpeed + dist * 0.024);
    const wave = generateWave({
      rng,
      baseZ: 140,
      speed,
      sectorId: 1 + (i % 4),
      waveIndex: i,
      prevSafeLane: prevSafe,
      distanceMeters: dist,
    });

    const slices = new Map();
    for (const obs of wave.obstacles) {
      const bucket = Math.round(obs.z);
      if (!slices.has(bucket)) slices.set(bucket, []);
      slices.get(bucket).push(obs);
    }

    for (const [, group] of slices) {
      assert.ok(group.filter((o) => o.kind === 'pillar').length < 3);
      assert.ok(group.filter((o) => o.kind === 'gap').length < 3);
    }
    prevSafe = wave.exitLane;
  }
});
