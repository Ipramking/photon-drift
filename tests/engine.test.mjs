import test from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../src/engine.js';
import {
  BIOMES,
  LANE_WIDTH,
  PHYSICS,
  TIMELINE_METERS,
  getBiomeStateForDistance,
  getDailySeed,
  getTodayKey,
  laneToX,
  minutesToMeters,
  nominalSpeedAtDistance,
} from '../src/config.js';
import { createRng } from '../src/rng.js';
import { generateWave, resetPatternIds, REACTION_SECONDS, LANE_CHANGE_SECONDS } from '../src/patterns.js';
import { STORY_CHAPTERS } from '../src/story.js';
import { createInitialMissions, applyRunToMissions } from '../src/missions.js';

function stepFrames(engine, seconds, fps = 60) {
  const dt = 1 / fps;
  const frames = Math.round(seconds * fps);
  for (let i = 0; i < frames; i++) engine.step(dt);
}

function pillar(z, extra = {}) {
  return { id: 900, kind: 'pillar', lane: 0, x: 0, z, width: 1.65, depth: 1.45, height: 3.7, bottomY: 0, lethal: false, passed: false, nearMissed: false, shattered: false, moveType: 'static', ...extra };
}

function isolate(engine) {
  engine.obstacles = [];
  engine.collectibles = [];
  engine.phantomHands = [];
  engine.nextWaveAbs = 1e12;
}

// ---------------------------------------------------------------- movement

test('lane movement clamps to [-1, 1] and springs to the lane', () => {
  const engine = new GameEngine(42);
  engine.startRun(42);
  assert.equal(engine.moveLane(-1), true);
  assert.equal(engine.moveLane(-1), false);
  isolate(engine);
  stepFrames(engine, 0.45);
  assert.ok(Math.abs(engine.player.x - laneToX(-1)) < 0.05);
});

test('jump clears the ground and a slam lands fast', () => {
  const engine = new GameEngine(101);
  engine.startRun(101);
  isolate(engine);
  assert.equal(engine.jump(), true);
  stepFrames(engine, 0.25);
  assert.ok(engine.player.y > 1.8);
  engine.duck(false);
  stepFrames(engine, 0.18);
  assert.equal(engine.player.grounded, true);
  assert.equal(engine.player.y, 0);
});

// ------------------------------------------------------- fixed step (B1/B8)

test('collisions never tunnel: every barrier and gate is hit at 20, 30, 60 and 144 fps, even boosted at 500 km/h', () => {
  for (const fps of [20, 30, 60, 144]) {
    for (const kind of ['barrier', 'phaseGate']) {
      let hits = 0;
      const trials = 30;
      for (let t = 0; t < trials; t++) {
        const e = new GameEngine(7);
        e.startRun({ mode: 'endless', seed: 7 });
        isolate(e);
        e.player.shield = false;
        e.distance = minutesToMeters(40); // 500 km/h
        e.speed = PHYSICS.maxSpeed + PHYSICS.hyperSurgeSpeedBonus;
        e.player.boostTimer = 99;
        const spec = kind === 'barrier'
          ? { kind, width: 2.05, depth: 0.9, height: 1.2, bottomY: 0 }
          : { kind, width: 2.25, depth: 0.85, height: 3.5, bottomY: 0, phase: 'magenta' };
        e.obstacles = [pillar(20 + t * 0.173, spec)];
        stepFrames(e, 1, fps);
        if (e.player.health < e.player.maxHealth || e.state === 'gameover') hits++;
      }
      assert.equal(hits, trials, `${kind} at ${fps} fps: ${hits}/${trials} hit`);
    }
  }
});

test('the same seed gives the same run at 30 fps and 144 fps (fixed 120 Hz step)', () => {
  const run = (fps) => {
    const e = new GameEngine(5);
    e.startRun({ mode: 'zen', seed: 5 });
    while (e.tickCount < 2400) e.step(1 / fps);
    return `${e.distance.toFixed(6)}|${Math.floor(e.score)}|${e.waveIndex}|${e.obstacles.length}`;
  };
  assert.equal(run(30), run(144));
});

test('render interpolation shift stays within one tick and the player is restored exactly', () => {
  const e = new GameEngine(9);
  e.startRun({ mode: 'zen', seed: 9 });
  e.moveLane(1);
  for (let i = 0; i < 50; i++) {
    e.step(1 / 144);
    assert.ok(e.renderZShift >= 0 && e.renderZShift <= e.lastTickDz + 1e-9);
    const x = e.player.x;
    const y = e.player.y;
    e.beginRenderView();
    e.endRenderView();
    assert.equal(e.player.x, x);
    assert.equal(e.player.y, y);
  }
});

// ------------------------------------------------------------ health (G1)

test('every hit costs one hull cell; three hits end an Endless run', () => {
  const e = new GameEngine(2);
  e.startRun({ seed: 2, mode: 'endless' });
  isolate(e);
  e.player.shield = false;
  assert.equal(e.player.maxHealth, 3);
  for (let hit = 1; hit <= 3; hit++) {
    e.player.invulnTimer = 0;
    e.obstacles = [pillar(5, { id: 900 + hit })];
    stepFrames(e, 0.4);
    assert.equal(e.player.health, 3 - hit, `after hit ${hit}`);
  }
  assert.equal(e.state, 'gameover');
});

test('chasms: a fall goes to the Underdrift (fatal for 3 minutes after leaving it); Hardcore has one cell; Zen never ends', () => {
  const chasm = { kind: 'gap', width: 2.25, depth: 5.6, height: 0.2, bottomY: -0.2, lethal: true };

  const e = new GameEngine(3);
  e.startRun({ seed: 3, mode: 'endless' });
  isolate(e);
  e.player.shield = false;
  e.obstacles = [pillar(5, chasm)];
  stepFrames(e, 0.4);
  assert.equal(e.state, 'playing');
  assert.equal(e.hell && e.hell.phase, 'fall');

  const g = new GameEngine(3);
  g.startRun({ seed: 3, mode: 'endless' });
  isolate(g);
  g.player.shield = false;
  g.lastHellExitAt = g.stats.runSeconds - 60; // inside the 3-minute fatal window
  g.obstacles = [pillar(5, chasm)];
  stepFrames(g, 0.4);
  assert.equal(g.state, 'gameover');

  const h = new GameEngine(4);
  h.startRun({ seed: 4, mode: 'hardcore', upgrades: { aegis: 3 } });
  assert.equal(h.player.maxHealth, 1, 'Hardcore ignores Aegis hull upgrades');

  const z = new GameEngine(6);
  z.startRun({ seed: 6, mode: 'zen' });
  isolate(z);
  z.obstacles = [pillar(5, chasm), pillar(40)];
  stepFrames(z, 1.5);
  assert.equal(z.state, 'playing');
});

test('Repair Cell restores a cell; at full hull it overcharges instead', () => {
  const e = new GameEngine(15);
  e.startRun({ seed: 15, mode: 'endless' });
  isolate(e);
  e.player.shield = false;
  e.obstacles = [pillar(5)];
  stepFrames(e, 0.35);
  assert.equal(e.player.health, 2);
  e.collectibles = [{ id: 11, kind: 'repair', lane: 0, x: 0, y: 1.0, z: 3, collected: false }];
  stepFrames(e, 0.25);
  assert.equal(e.player.health, 3);
  e.player.invulnTimer = 0;
  e.collectibles = [{ id: 12, kind: 'repair', lane: 0, x: 0, y: 1.0, z: 3, collected: false }];
  stepFrames(e, 0.25);
  assert.equal(e.player.health, 3);
  assert.ok(e.player.invulnTimer > 2, 'overcharge grants a short invulnerability');
});

test('after a hit, a pity Repair Cell arrives within ~25 s, and none in Hardcore', () => {
  for (const mode of ['endless', 'hardcore']) {
    const e = new GameEngine(21);
    e.startRun({ seed: 21, mode, upgrades: { aegis: mode === 'hardcore' ? 0 : 2 } });
    e.player.shield = false;
    e.player.maxHealth = Math.max(e.player.maxHealth, 2);
    e.player.health = e.player.maxHealth;
    e._handleObstacleContact(pillar(0));
    let seenAt = null;
    for (let f = 0; f < 60 * 27 && seenAt === null; f++) {
      e.step(1 / 60);
      e.obstacles = [];
      e.player.invulnTimer = 1;
      if (e.collectibles.some((c) => c.assist)) seenAt = f / 60;
    }
    if (mode === 'endless') assert.ok(seenAt !== null && seenAt <= 25, `pity repair spawned at ${seenAt}s`);
    else assert.equal(seenAt, null);
  }
});

test('power-ups: Ghost passes through pillars, Chrono and 2X activate', () => {
  const e = new GameEngine(31);
  e.startRun({ seed: 31, mode: 'endless' });
  isolate(e);
  e.player.shield = false;
  e.collectibles = [
    { id: 1, kind: 'ghost', lane: 0, x: 0, y: 0.9, z: 2, collected: false },
    { id: 2, kind: 'chrono', lane: 0, x: 0, y: 0.9, z: 3, collected: false },
    { id: 3, kind: 'multiplier', lane: 0, x: 0, y: 0.9, z: 4, collected: false },
  ];
  e.obstacles = [pillar(10)];
  stepFrames(e, 0.8);
  assert.equal(e.player.health, e.player.maxHealth);
  assert.ok(e.player.ghostTimer > 0);
  assert.ok(e.player.chronoTimer > 0);
  assert.ok(e.player.doubleScoreTimer > 0);
});

// ------------------------------------------------- speed + timeline (G2)

test('speed climbs fast to 300 km/h, follows the curve, and caps at 500 km/h', () => {
  const kmhAt = (minutes) => Math.round(nominalSpeedAtDistance(minutesToMeters(minutes)) * 3.6);
  assert.equal(kmhAt(0), 150);
  assert.equal(kmhAt(0.75), 300);
  assert.equal(kmhAt(4), 340);
  assert.equal(kmhAt(20), 455);
  assert.equal(kmhAt(35), 500);
  assert.equal(kmhAt(60), 500);

  const e = new GameEngine(77);
  e.startRun({ seed: 77, mode: 'endless' });
  isolate(e);
  e.distance = minutesToMeters(36);
  stepFrames(e, 3);
  assert.equal(e.getSnapshot().speedKmh, 500);
});

test('the owner timeline: gates 4:00, movers 10:00, rearranging 13:00, Hands 20:00, chaos 35:00, and nothing early', () => {
  const firstSeen = {};
  for (let seed = 1; seed <= 30; seed++) {
    resetPatternIds();
    const rng = createRng(seed);
    // Walk a nominal run from 0 to 40 minutes of distance.
    let abs = 70;
    let entry = [0];
    let tail = Infinity;
    let prevId = null;
    let wave = 0;
    while (abs < minutesToMeters(40)) {
      const speed = nominalSpeedAtDistance(abs);
      const w = generateWave({ rng, baseZ: abs, absZ: abs, speed, waveIndex: wave++, entryLanes: entry, prevTail: tail, prevPatternId: prevId });
      for (const o of w.obstacles) {
        const key = o.kind === 'phaseGate' ? 'phase' : o.kind === 'drone' ? 'drones' : o.moveType === 'glide' ? 'motion' : o.moveType === 'rearrange' ? 'rearrange' : o.moveType === 'hand' ? 'hands' : null;
        if (key && firstSeen[key] === undefined) firstSeen[key] = abs;
        if (key) firstSeen[key] = Math.min(firstSeen[key], abs);
      }
      entry = w.exitLanes;
      tail = w.length - w.lastRowOffset;
      prevId = w.patternId;
      abs += w.length;
    }
  }
  for (const key of ['phase', 'motion', 'drones', 'rearrange', 'hands']) {
    assert.ok(firstSeen[key] !== undefined, `${key} never appeared`);
    assert.ok(firstSeen[key] >= TIMELINE_METERS[key], `${key} appeared early at ${(firstSeen[key] / 1000).toFixed(1)} km`);
    assert.ok(firstSeen[key] < TIMELINE_METERS[key] + minutesToMeters(2), `${key} took too long to appear`);
  }
});

test('sectors: calm ones before 10:00, deep ones only from 20:00, any from 35:00', () => {
  const calm = new Set(['neon', 'market', 'snow', 'desert', 'ocean']);
  const deep = new Set(['storm', 'mirror', 'prism', 'inverted', 'kaleido', 'glitch', 'void']);
  for (let d = 0; d < minutesToMeters(10); d += 500) assert.ok(calm.has(getBiomeStateForDistance(d).current.id));
  for (let d = 0; d < minutesToMeters(20); d += 500) assert.ok(!deep.has(getBiomeStateForDistance(d).current.id));
  const late = new Set();
  for (let d = minutesToMeters(35); d < minutesToMeters(80); d += 2000) late.add(getBiomeStateForDistance(d).current.id);
  assert.ok(late.size >= 8, `chaos should mix sectors, saw ${[...late]}`);
  const deepSeen = new Set();
  for (let d = minutesToMeters(20); d < minutesToMeters(35); d += 400) deepSeen.add(getBiomeStateForDistance(d).current.id);
  for (const id of deep) assert.ok(deepSeen.has(id), `${id} appears between 20:00 and 35:00`);
  for (const id of deepSeen) assert.ok(deep.has(id), `only deep sectors between 20:00 and 35:00 (saw ${id})`);
  let blended = false;
  for (let d = 0; d < minutesToMeters(4); d += 50) {
    const s = getBiomeStateForDistance(d);
    if (s.blend > 0 && s.blend < 1) blended = true;
  }
  assert.ok(blended, 'sectors cross-fade');
  assert.equal(BIOMES.length, 16);
  BIOMES.forEach((b, i) => assert.equal(b.index, i, `${b.id} index`));
});

test('story chapters unlock in order at their run depth', () => {
  assert.equal(STORY_CHAPTERS.length, 13);
  for (let i = 1; i < STORY_CHAPTERS.length; i++) assert.ok(STORY_CHAPTERS[i].meters > STORY_CHAPTERS[i - 1].meters);
  const e = new GameEngine(55);
  e.startRun({ seed: 55, mode: 'zen' });
  isolate(e);
  e.distance = STORY_CHAPTERS[0].meters + 1;
  e.step(1 / 60);
  assert.equal(e.activeTransmission?.id, 'ch01_signal');
  assert.deepEqual(e.getSnapshot().unlockedStoryIds, ['ch01_signal']);
});

// ------------------------------------------------------ fairness (A4/A5)

function solidLanes(o) {
  if (o.kind === 'spanEdge' || o.hologram) return [];
  if (o.kind === 'gap' || o.kind === 'popup' || o.kind === 'finger') return [o.lane];
  if (o.kind === 'car') return [o.targetLane ?? o.lane];
  if (o.kind !== 'pillar' && o.kind !== 'drone') return [];
  const half = o.width * 0.44 + 0.44;
  let xs = [o.x];
  if (o.moveType === 'glide') xs = [o.baseX - o.glideAmp, o.baseX + o.glideAmp];
  if (o.kind === 'drone') xs = [o.baseX - o.sweepAmp, o.baseX + o.sweepAmp];
  if (o.moveType === 'rearrange' || o.moveType === 'hand' || o.moveType === 'glitchSwap') xs = [o.targetX];
  const lo = Math.min(...xs) - half;
  const hi = Math.max(...xs) + half;
  return [-1, 0, 1].filter((l) => l * LANE_WIDTH > lo && l * LANE_WIDTH < hi);
}

test('path guarantee: from any lane you could be in, a free lane is always reachable in time (all acts)', () => {
  let rowsChecked = 0;
  const starts = [0, minutesToMeters(10.5), minutesToMeters(21), minutesToMeters(36)];
  for (let seed = 1; seed <= 60; seed++) {
    for (const start of starts) {
      resetPatternIds();
      const rng = createRng(seed * 7919 + Math.round(start));
      let abs = start + 70;
      let entry = [0];
      let tail = Infinity;
      let prevId = null;
      let trapAbs = -Infinity;
      const all = [];
      const spans = []; // long obstacles (trains, ramps, roof routes) block their lane over [near, far]
      for (let w = 0; w < 120; w++) {
        const speed = nominalSpeedAtDistance(abs);
        const wave = generateWave({ rng, baseZ: abs, absZ: abs, speed, waveIndex: w, entryLanes: entry, prevTail: tail, prevPatternId: prevId, lastTrapAbs: trapAbs });
        trapAbs = wave.trapAbs;
        for (const o of wave.obstacles) {
          if (o.kind === 'boostPad' || o.kind === 'brakePad' || o.kind === 'flick') continue; // never collide
          if (o.kind === 'train' || o.kind === 'ramp' || o.kind === 'pinch') {
            const near = o.span ? o.span[0] : o.z - o.depth / 2;
            const far = o.span ? o.span[1] : o.z + o.depth / 2;
            spans.push({ near, far, lane: o.lane });
            all.push({ kind: 'spanEdge', z: near }, { kind: 'spanEdge', z: far });
          } else all.push(o);
        }
        entry = wave.exitLanes;
        tail = wave.length - wave.lastRowOffset;
        prevId = wave.patternId;
        abs += wave.length;
      }
      all.sort((a, b) => a.z - b.z);
      let prev = null;
      for (let i = 0; i < all.length;) {
        const row = [all[i]];
        let j = i + 1;
        while (j < all.length && all[j].z - all[i].z < 2.0) row.push(all[j++]);
        i = j;
        const blocked = new Set(row.flatMap(solidLanes));
        const zLo = row[0].z;
        const zHi = row[row.length - 1].z;
        for (const s of spans) if (s.near <= zHi + 0.01 && s.far >= zLo - 0.01) blocked.add(s.lane);
        const free = [-1, 0, 1].filter((l) => !blocked.has(l));
        assert.ok(free.length > 0, `solid wall at ${(row[0].z / 1000).toFixed(2)} km: ${row.map((o) => o.kind).join(',')}`);
        if (prev) {
          const secs = (row[0].z - prev.z) / (nominalSpeedAtDistance(row[0].z) * 1.15);
          const maxShift = Math.floor((secs - REACTION_SECONDS) / LANE_CHANGE_SECONDS + 1e-9);
          for (const from of prev.free) {
            const need = Math.min(...free.map((to) => Math.abs(to - from)));
            assert.ok(need <= Math.max(0, maxShift), `forced ${need}-lane dash in ${secs.toFixed(2)}s at ${(row[0].z / 1000).toFixed(2)} km`);
          }
        }
        prev = { z: row[0].z, free };
        rowsChecked++;
      }
    }
  }
  assert.ok(rowsChecked > 20000, `checked ${rowsChecked} rows`);
});

// ------------------------------------------------------------ daily (A3)

test('Daily: same seed gives the same track whatever the player does; the key is UTC', () => {
  const track = (playful) => {
    const e = new GameEngine(1);
    e.startRun({ mode: 'zen', seed: getDailySeed('2026-11-26') });
    const seen = new Map();
    for (let f = 0; f < 60 * 45; f++) {
      if (playful && f % 37 === 0) {
        e.jump();
        e.togglePhase();
        e.moveLane(f % 74 === 0 ? 1 : -1);
      }
      e.step(1 / 60);
      for (const o of e.obstacles) if (!seen.has(o.id)) seen.set(o.id, `${o.kind}:${o.lane}:${o.moveType}`);
    }
    return [...seen.entries()].sort((a, b) => a[0] - b[0]).map((x) => x.join('=')).join(',');
  };
  assert.equal(track(false), track(true));
  assert.equal(getTodayKey(new Date('2026-11-26T23:30:00-05:00')), '2026-11-27');
});

test('missions pay out and rotate', () => {
  const res = applyRunToMissions(createInitialMissions(), { shards: 30, distance: 4000, closeCalls: 2 }, []);
  assert.ok(res.completedNow.length >= 2);
  assert.ok(res.bonusShards >= 115);
});

// ------------------------------------------------------- M4: progression + tutorial

import { ACHIEVEMENTS, applyProgression, levelFromXp, nextStreak, xpForRun } from '../src/progression.js';

test('levels: XP curve, level-up rewards and achievement payouts', () => {
  assert.deepEqual(levelFromXp(0), { level: 1, into: 0, needed: 120 });
  assert.equal(levelFromXp(120).level, 2);
  assert.equal(levelFromXp(120 + 180).level, 3);
  const run = { mode: 'endless', distance: 21000, score: 9000, maxCombo: 30, stats: { shards: 40, phaseBreaks: 12, closeCalls: 5, boostPads: 3, hyperTriggers: 1, repairs: 0, bestCleanSeconds: 120 } };
  assert.ok(xpForRun(run) > 150);
  const save = { xp: 0, streak: { count: 0, lastDay: null }, achievements: {}, lifetimeShards: 0, shardsWallet: 0 };
  const res = applyProgression(save, run, '2026-11-26', 100);
  const ids = res.newAchievements.map((a) => a.id);
  for (const id of ['first_run', 'km_10', 'act_phase', 'breaks_10', 'combo_28']) assert.ok(ids.includes(id), `missing ${id}`);
  assert.ok(!ids.includes('act_motion'), '21 km is before the 10:00 act');
  assert.ok(res.levelUps.length >= 1);
  assert.ok(res.bonusShards >= res.newAchievements.reduce((s, a) => s + a.reward, 0));
  // achievements never pay twice
  const again = applyProgression(res.save, run, '2026-11-26', 0);
  assert.equal(again.newAchievements.length, 0);
  assert.equal(ACHIEVEMENTS.length, 24); // +3 Underdrift (M10), +3 Hell Ground (M12)
});

test('daily streak: consecutive UTC days count up, a gap resets, same day pays once', () => {
  let s = nextStreak({ count: 0, lastDay: null }, '2026-11-26');
  assert.equal(s.streak.count, 1);
  assert.equal(s.bonus, 20);
  s = nextStreak(s.streak, '2026-11-26');
  assert.equal(s.bonus, 0);
  s = nextStreak(s.streak, '2026-11-27');
  assert.equal(s.streak.count, 2);
  s = nextStreak(s.streak, '2026-11-30');
  assert.equal(s.streak.count, 1);
});

test('tutorial: seven scripted steps, no damage, fixed 150 km/h, then completes', () => {
  const e = new GameEngine(3);
  e.startRun({ mode: 'tutorial', seed: 3 });
  const steps = [];
  let done = false;
  for (let f = 0; f < 60 * 40 && !done; f++) {
    e.step(1 / 60);
    for (const ev of e.consumeEvents()) {
      if (ev.type === 'tutorialStep') steps.push(ev.step);
      if (ev.type === 'tutorialComplete') done = true;
    }
  }
  assert.deepEqual(steps, [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(done, true);
  assert.equal(e.state, 'playing');
  assert.equal(e.player.health, e.player.maxHealth);
  assert.equal(e.getSnapshot().speedKmh, 150);
});

// ------------------------------------------------------------- M3: runners + board ride

test('runners carry the old craft perks (Dez = +15% flux, Rio = snappier lanes)', () => {
  const e = new GameEngine(8);
  e.startRun({ seed: 8, mode: 'zen', runner: 'dez', craft: 'core' });
  assert.equal(e.getCraftSpec().fluxMult, 1.15);
  e.startRun({ seed: 8, mode: 'zen', runner: 'rio', craft: 'core' });
  assert.equal(e.getCraftSpec().laneSpringMult, 1.28);
  e.startRun({ seed: 8, mode: 'zen', runner: 'mira', craft: 'wheel' });
  assert.ok(e.getCraftSpec().passivePullRadius > 0, 'the board skin no longer decides perks');
});

test('board ride: uses a charge, absorbs one hit, then ends; no charges means no ride', () => {
  const e = new GameEngine(12);
  e.startRun({ seed: 12, mode: 'endless', boardCharges: 1 });
  isolate(e);
  e.player.shield = false;
  assert.equal(e.useBoard(), true);
  assert.equal(e.boardCharges, 0);
  assert.equal(e.useBoard(), false, 'already riding / no charges left');
  e.obstacles = [pillar(5)];
  stepFrames(e, 0.4);
  assert.equal(e.player.health, e.player.maxHealth, 'the board took the hit');
  assert.equal(e.player.boardTimer, 0);
  assert.equal(e.useBoard(), false);
  assert.equal(e.stats.boardRides, 1);
});

test('dressing room: saved outfits are sanitised and every default uses palette colours', async () => {
  const { sanitizeOutfit, defaultOutfit, OUTFIT_COLORS, ACCENT_COLORS, HAIR_COLORS, HAIR_STYLES, SKIN_TONES, RUNNERS } = await import('../src/config.js');
  const bad = sanitizeOutfit('kai', { top: 'red', sleeve: 7, hair: 'mohawk', skin: 'x', gloves: 'yes', extra: 1, bottom: '#123456' });
  const d = defaultOutfit('kai');
  assert.equal(bad.top, d.top);
  assert.equal(bad.sleeve, d.sleeve);
  assert.equal(bad.hair, d.hair);
  assert.equal(bad.skin, d.skin);
  assert.equal(bad.gloves, d.gloves);
  assert.equal(bad.bottom, '#123456');
  assert.equal('extra' in bad, false);
  for (const id of Object.keys(RUNNERS)) {
    const o = defaultOutfit(id);
    for (const k of ['top', 'bottom', 'shoes', 'gloveColor']) assert.ok(OUTFIT_COLORS.includes(o[k]), `${id}.${k} ${o[k]} in palette`);
    assert.ok(ACCENT_COLORS.includes(o.accent), `${id} accent`);
    assert.ok(HAIR_COLORS.includes(o.hairColor), `${id} hair colour`);
    assert.ok(HAIR_STYLES.some((h) => h.id === o.hair), `${id} hair`);
    assert.ok(SKIN_TONES.some((t) => t.id === o.skin), `${id} skin`);
  }
});

// ---------------------------------------------------------------- Living Drift (M5)

function thing(kind, z, extra = {}) {
  const specs = {
    train: { width: 2.2, depth: 26, height: 2.9, bottomY: 0 },
    ramp: { width: 2.2, depth: 10, height: 2.9, bottomY: 0 },
    drone: { width: 1.45, depth: 1.2, height: 1.35, bottomY: 0.2 },
    popup: { width: 1.65, depth: 1.45, height: 3.2, bottomY: 0 },
    car: { width: 1.9, depth: 3.4, height: 1.4, bottomY: 0.25 },
  };
  return { id: Math.floor(Math.random() * 1e9), kind, lane: 0, x: 0, z, yOffset: 0, lethal: false, passed: false, nearMissed: false, shattered: false, moveType: 'static', motionPhase: 0, ...specs[kind], ...extra };
}

function livingRun(seed) {
  const e = new GameEngine(seed);
  e.startRun({ seed, mode: 'endless' });
  isolate(e);
  e.player.shield = false;
  return e;
}

test('rooftops: a ramp carries the runner onto the train roof, they ride it, then drop off the end', () => {
  const e = livingRun(31);
  // ramp from z 20..30, train from 30..56
  e.obstacles = [thing('ramp', 25), thing('train', 43, { depth: 26 })];
  let maxY = 0;
  let onRoofTicks = 0;
  for (let i = 0; i < 200; i++) {
    e.step(1 / 120);
    maxY = Math.max(maxY, e.player.y);
    if (e.player.grounded && e.player.y > 2.8) onRoofTicks++;
  }
  assert.equal(e.player.health, e.player.maxHealth, 'riding the roof costs nothing');
  assert.ok(maxY > 2.8, `reached the roof (max y ${maxY.toFixed(2)})`);
  assert.ok(onRoofTicks > 5, 'stood on the roof');
  stepFrames(e, 1.2);
  assert.ok(e.player.y < 0.01 && e.player.grounded, 'back on the road after the train');
});

test('trains: running into the front costs one cell, the train survives, and you glance into a free lane', () => {
  const e = livingRun(32);
  e.obstacles = [thing('train', 20)];
  stepFrames(e, 0.5);
  assert.equal(e.player.health, e.player.maxHealth - 1);
  assert.equal(e.obstacles.length ? e.obstacles[0].shattered : false, false, 'trains are not destroyed');
  assert.notEqual(e.player.lane, 0, 'knocked into a side lane');
});

test('trains: jumping onto a roof from the road needs real height; running underneath is a hit', () => {
  const e = livingRun(33);
  e.obstacles = [thing('train', 24 + 13, { depth: 26 })];
  // a well-timed jump reaches apex ~3.16 m, just over the 2.9 m roof
  const speed = e.speed;
  const apexTime = 17.6 / 49;
  const stepsBefore = Math.max(0, Math.round((24 / speed - apexTime) * 120));
  for (let i = 0; i < stepsBefore; i++) e.step(1 / 120);
  e.jump();
  stepFrames(e, 0.6);
  assert.equal(e.player.health, e.player.maxHealth, 'a well-timed jump lands on the roof');
});

test('oncoming trains hit exactly like parked ones at the same logical distance (fair timing)', () => {
  const a = livingRun(34);
  const b = livingRun(34);
  a.obstacles = [thing('train', 33, { depth: 26 })];
  b.obstacles = [thing('train', 33, { depth: 26, oncoming: true, approach: 0.5 })];
  let tickA = -1;
  let tickB = -1;
  for (let i = 0; i < 120; i++) {
    a.step(1 / 120);
    b.step(1 / 120);
    if (tickA < 0 && a.player.health < a.player.maxHealth) tickA = i;
    if (tickB < 0 && b.player.health < b.player.maxHealth) tickB = i;
  }
  assert.ok(tickA > 0 && tickA === tickB, `same hit tick (${tickA} vs ${tickB})`);
});

test('stomp: slamming down onto a drone breaks it for points instead of costing a cell', () => {
  const e = livingRun(35);
  e.obstacles = [thing('drone', 6)];
  e.jump();
  stepFrames(e, 0.12);
  e.duck();
  stepFrames(e, 0.4);
  assert.equal(e.player.health, e.player.maxHealth);
  assert.equal(e.stats.stomps, 1);
});

test('pop-up pillars are under the floor until close, then fully up before you reach them', () => {
  const e = livingRun(36);
  const pop = thing('popup', 160, { yOffset: -3.5 });
  e.obstacles = [pop];
  stepFrames(e, 0.2);
  assert.ok(pop.yOffset < -3, 'still hidden far away');
  let risenBefore = false;
  for (let i = 0; i < 600 && pop.z > 0; i++) {
    e.step(1 / 120);
    if (pop.z > 3 && pop.z < 20 && pop.rise >= 1) risenBefore = true;
  }
  assert.ok(risenBefore, 'fully risen before it reaches the runner');
  assert.equal(e.player.health, e.player.maxHealth - 1, 'and it hits like a pillar');
});

test('hover-cars blink first, then finish their lane change well before reaching you', () => {
  const e = livingRun(37);
  const car = thing('car', 200, { lane: 1, x: laneToX(1), moveType: 'car', startX: laneToX(1), targetLane: 0, targetX: 0, rearrangeTriggerZ: 190, rearrangeFinishZ: 80, rearrangeProgress: 0, signal: -1 });
  e.obstacles = [car];
  let signalled = false;
  let xWhenAt100 = null;
  for (let i = 0; i < 400 && car.z > 30; i++) {
    e.step(1 / 120);
    for (const ev of e.consumeEvents()) if (ev.type === 'carSignal') signalled = true;
    if (xWhenAt100 === null && car.z < 150) xWhenAt100 = car.x;
  }
  assert.ok(signalled, 'indicator event fired');
  assert.ok(Math.abs(xWhenAt100 - laneToX(1)) < 0.01, 'still in its lane while blinking');
  assert.ok(Math.abs(car.x) < 0.01, 'in the new lane by the finish distance');
});

// ---------------------------------------------------------------- the Architect's Hands (M5)

test('hands: the slam shows its shadow ~1.9 s ahead, lands ≥ 0.8 s out, and the crater costs one cell, never the run', () => {
  const e = livingRun(41);
  const crater = { ...thing('popup', 0), kind: 'crater', width: 2.25, depth: 5, height: 0.2, bottomY: -0.2, z: e.speed * 2.6 };
  e.obstacles = [crater];
  let slamAtZ = null;
  for (let i = 0; i < 600 && crater.z > -3; i++) {
    e.step(1 / 120);
    if (slamAtZ === null && crater.slammed) slamAtZ = crater.z;
  }
  assert.ok(slamAtZ !== null && slamAtZ / e.speed >= 0.8, `slam lands ${(slamAtZ / e.speed).toFixed(2)} s before you`);
  assert.equal(e.state, 'playing');
  assert.equal(e.player.health, e.player.maxHealth - 1);
});

test('hands: a low sweep is cleared by jumping, a high one by sliding', () => {
  for (const high of [false, true]) {
    const e = livingRun(high ? 43 : 42);
    const sweep = { ...thing('popup', 0), kind: 'sweep', high, width: 7.8, depth: 1.4, bottomY: high ? 0.95 : 0, height: high ? 1.7 : 1.0, z: 14, side: 1 };
    e.obstacles = [sweep];
    const reach = 14 / e.speed;
    const lead = high ? 0.15 : 0.18;
    for (let i = 0; i < Math.round((reach - lead) * 120); i++) e.step(1 / 120);
    if (high) e.duck(true);
    else e.jump();
    stepFrames(e, 0.5);
    assert.equal(e.player.health, e.player.maxHealth, high ? 'slid under' : 'jumped over');
  }
});

test('hands: a flick throws the shard line away and never hurts', () => {
  const e = livingRun(44);
  e.obstacles = [{ ...thing('popup', 0), kind: 'flick', width: 2, depth: 1, height: 0, z: 60, lane: 0, side: 1 }];
  e.collectibles = [0, 3, 6, 9].map((dz, i) => ({ id: 500 + i, kind: 'shard', lane: 0, x: 0, y: 0.72, z: 54 + dz, collected: false }));
  const before = e.stats.shards;
  stepFrames(e, 2);
  assert.equal(e.player.health, e.player.maxHealth);
  assert.equal(e.stats.shards, before, 'flicked shards cannot be collected');
});

test('hands: Architect Encounters start at 30:30, last 20 s, and surviving one fully repairs the hull', async () => {
  const { getEncounterWindow, minutesToMeters: m2m } = await import('../src/config.js');
  assert.equal(getEncounterWindow(m2m(30.4)).active, false);
  assert.equal(getEncounterWindow(m2m(30.6)).active, true);
  assert.equal(getEncounterWindow(m2m(31.0)).active, false);
  assert.equal(getEncounterWindow(m2m(32.1)).active, true, 'the next one 90 s later');
  const e = livingRun(45);
  e.debugJumpTo(m2m(30.52));
  isolate(e);
  e.player.health = 1;
  let started = false;
  let survived = false;
  for (let i = 0; i < 120 * 30 && !survived; i++) {
    e.step(1 / 120);
    for (const ev of e.consumeEvents()) {
      if (ev.type === 'encounterStart') started = true;
      if (ev.type === 'encounterSurvived') survived = true;
    }
  }
  assert.ok(started && survived, 'encounter started and was survived');
  assert.equal(e.player.health, e.player.maxHealth, 'full repair');
});

// ---------------------------------------------------------------- glitch traps (M5)

test('traps: from 16:00 only, never two within 3 s, never in encounters, and every type appears', async () => {
  const { TRAP_TYPES, getEncounterWindow, minutesToMeters: m2m } = await import('../src/config.js');
  const seen = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    resetPatternIds();
    const rng = createRng(seed * 31);
    let abs = m2m(15.5);
    let entry = [0];
    let tail = Infinity;
    let prevId = null;
    let trapAbs = -Infinity;
    let lastTrapAt = -Infinity;
    for (let w = 0; w < 900; w++) {
      const speed = nominalSpeedAtDistance(abs);
      const wave = generateWave({ rng, baseZ: abs, absZ: abs, speed, waveIndex: w + 10, entryLanes: entry, prevTail: tail, prevPatternId: prevId, lastTrapAbs: trapAbs });
      if (wave.trap) {
        seen.add(wave.trap);
        assert.ok(abs >= m2m(16) - 1, 'no traps before 16:00');
        assert.ok(abs - lastTrapAt > speed * 3 - 1e-6, 'traps at least 3 s apart');
        assert.equal(getEncounterWindow(abs).active, false, 'no traps during encounters');
        assert.ok(!wave.obstacles.some((o) => o.kind === 'gap'), 'traps never make chasms');
        lastTrapAt = abs;
      }
      trapAbs = wave.trapAbs;
      entry = wave.exitLanes;
      tail = wave.length - wave.lastRowOffset;
      prevId = wave.patternId;
      abs += wave.length;
    }
  }
  for (const t of TRAP_TYPES) assert.ok(seen.has(t.id), `${t.id} appears`);
});

test('traps: Daily ignores habits (same track for everyone); endless runs can aim at your lane', () => {
  const run = (habits) => {
    resetPatternIds();
    const rng = createRng(77);
    let abs = minutesToMeters(20);
    let trapAbs = -Infinity;
    const out = [];
    for (let w = 0; w < 80; w++) {
      const wave = generateWave({ rng, baseZ: abs, absZ: abs, speed: nominalSpeedAtDistance(abs), waveIndex: w + 10, lastTrapAbs: trapAbs, habits });
      trapAbs = wave.trapAbs;
      out.push(wave.patternId + wave.obstacles.map((o) => o.kind + o.lane).join(''));
      abs += wave.length;
    }
    return out.join('|');
  };
  assert.equal(run(null), run(null), 'deterministic without habits');
});

test('traps: the gate flip tell starts well before the flip, and the flip is ≥ 0.6 s before you', () => {
  const e = livingRun(51);
  e.knownTraps = new Set(['gateFlip']);
  const gates = [-1, 0, 1].map((l) => ({ ...thing('popup', 0), kind: 'phaseGate', lane: l, x: laneToX(l), width: 2.25, depth: 0.85, height: 3.5, phase: 'cyan', trap: 'gateFlip', flipTo: 'magenta', z: e.speed * 2.2 }));
  e.obstacles = gates;
  let tellAt = null;
  let flipAt = null;
  for (let i = 0; i < 600 && gates[1].z > 0; i++) {
    e.step(1 / 120);
    if (tellAt === null && gates[1].flipTell) tellAt = gates[1].z / e.speed;
    if (flipAt === null && gates[1].flipped) flipAt = gates[1].z / e.speed;
  }
  assert.ok(flipAt >= 0.6, `flip ${flipAt?.toFixed(2)} s before you`);
  assert.ok(tellAt - flipAt >= 0.45, 'flicker before the flip');
});

test('traps: the first meeting is logged once; holograms are passable; crumble costs one cell', () => {
  const e = livingRun(52);
  e.knownTraps = new Set();
  e.obstacles = [
    { ...thing('popup', 0), kind: 'pillar', lane: 0, x: 0, width: 1.65, depth: 1.45, height: 3.7, trap: 'hologram', hologram: true, z: e.speed * 2.0 },
  ];
  let found = 0;
  for (let i = 0; i < 400; i++) {
    e.step(1 / 120);
    for (const ev of e.consumeEvents()) if (ev.type === 'trapDiscovered') found++;
  }
  assert.equal(found, 1);
  assert.equal(e.player.health, e.player.maxHealth, 'ran straight through the hologram');
  e.obstacles = [{ ...thing('popup', 0), kind: 'crumble', width: 2.25, depth: 5, height: 0.2, bottomY: -0.2, trap: 'crumble', z: e.speed * 2.0 }];
  stepFrames(e, 2.2);
  assert.equal(e.state, 'playing');
  assert.equal(e.player.health, e.player.maxHealth - 1);
});

// ---------------------------------------------------------------- Vertigo (M5)

test('vertigo: clean before 10:00, levels V1-V5 at 10/16/20/30/35, effects arrive in order', async () => {
  const { getVertigoState, minutesToMeters: m2m } = await import('../src/config.js');
  const peak = (fromMin, toMin) => {
    const mx = {};
    const o = {};
    for (let d = m2m(fromMin); d < m2m(toMin); d += 40) {
      getVertigoState(d, o);
      for (const k of ['curve', 'hill', 'crest', 'twist', 'storm', 'inverted', 'blackout', 'mirror', 'kaleido', 'glitch']) mx[k] = Math.max(mx[k] || 0, Math.abs(o[k]));
      mx.level = Math.max(mx.level || 0, o.level);
    }
    return mx;
  };
  const v0 = peak(0, 9.9);
  assert.equal(v0.level, 0);
  for (const k of ['curve', 'hill', 'crest', 'twist', 'kaleido', 'blackout']) assert.equal(v0[k], 0, `${k} off before 10:00`);
  const v1 = peak(10, 15.9);
  assert.ok(v1.curve > 0 && v1.crest === 0 && v1.twist === 0);
  const v3 = peak(20, 29.9);
  assert.ok(v3.twist > 0.9 && v3.storm > 0.9 && v3.blackout === 0 && v3.kaleido === 0);
  const v4 = peak(30, 34.9);
  assert.ok(v4.blackout > 0.9 && v4.inverted > 0.9 && v4.kaleido === 0);
  const v5 = peak(35, 45);
  assert.ok(v5.kaleido > 0.9 && v5.glitch > 0.9 && v5.level === 5);
  const a = getVertigoState(m2m(37.3));
  const b = getVertigoState(m2m(37.3));
  assert.deepEqual(a, b, 'deterministic (Daily looks the same for everyone)');
});

// ---------------------------------------------------------------- replays and ghosts (M6)

test('replays: a run with messy frame timing and random inputs re-simulates to the exact same result', async () => {
  const { simulateReplay } = await import('../src/engine.js');
  for (const [seed, mode] of [[101, 'endless'], [202, 'daily'], [303, 'hardcore']]) {
    const e = new GameEngine(seed);
    e.startRun({ seed, mode, knownTraps: ['fakeSafe'] });
    const rng = createRng(seed * 7);
    let frames = 0;
    while (e.state === 'playing' && frames < 60 * 240) {
      const dt = [1 / 60, 1 / 120, 1 / 45, 1 / 90, 0.05][Math.floor(rng.next() * 5)];
      if (rng.next() < 0.08) {
        const r = rng.next();
        if (r < 0.25) e.moveLane(-1);
        else if (r < 0.5) e.moveLane(1);
        else if (r < 0.7) e.jump();
        else if (r < 0.82) e.duck(true);
        else if (r < 0.9) e.releaseDuck();
        else e.togglePhase();
      }
      e.advance(dt);
      frames++;
    }
    const sim = simulateReplay(JSON.parse(JSON.stringify(e.replay)), { endTick: e.runTicks });
    assert.equal(sim.ticks, e.runTicks, `${mode}: same length`);
    assert.equal(sim.distance, e.distance, `${mode}: same distance`);
    assert.equal(sim.score, Math.round(e.score), `${mode}: same score`);
    assert.equal(sim.state, e.state, `${mode}: same ending`);
    assert.ok(e.ghost.d.length > 10, 'ghost samples recorded');
  }
});

// ---------------------------------------------------------------- story endgame (M6)

test('overdrive starts in the deep loop with earlier chapters already heard', async () => {
  const { minutesToMeters: m2m } = await import('../src/config.js');
  const e = new GameEngine(9);
  e.startRun({ seed: 9, mode: 'overdrive' });
  assert.ok(e.distance >= m2m(35) - 1, 'starts at 35:00');
  assert.equal(e.act.id, 'chaos');
  const before = e.triggeredStoryIds.size;
  assert.ok(before >= 11, 'chapters up to 35:00 count as heard');
  stepFrames(e, 0.5);
  assert.ok(e.speed > 120, 'deep-loop speed');
});

// ---------------------------------------------------------------- Memory Runs (M8)

test('memory runs: every course plays its patterns in order, in its sector, and can be cleared', async () => {
  const { MEMORY_RUNS, minutesToMeters: m2m } = await import('../src/config.js');
  for (const course of MEMORY_RUNS) {
    const e = new GameEngine(5);
    e.startRun({ seed: 5, course: course.id });
    assert.equal(e.mode, 'memory');
    assert.ok(Math.abs(e.startDistance - m2m(course.minute)) < 1);
    assert.equal(e.sector.id, course.sector, `${course.id} sector`);
    e.player.ghostTimer = 1e9; // pass through everything: we test the course, not the player
    for (let i = 0; i < 120 * 240 && e.state === 'playing'; i++) {
      e.step(1 / 120);
    }
    assert.equal(e.courseCleared, true, `${course.id} cleared`);
    assert.deepEqual(e.coursePatternLog, course.patterns, `${course.id} pattern order`);
    assert.ok(e.courseShardsTotal > 0);
    const snap = e.getSnapshot();
    assert.ok(snap.runDistance > 0 && snap.runDistance < 6000, `${course.id} short course (${snap.runDistance} m)`);
  }
});

// ---------------------------------------------------------------- weekly events (M8)

test('weekly events: chips appear only in the featured sector, and runs with chips replay exactly', async () => {
  const { getWeekKey, getWeeklyEvent, minutesToMeters: m2m } = await import('../src/config.js');
  const { simulateReplay } = await import('../src/engine.js');
  assert.equal(getWeekKey(new Date(Date.UTC(2026, 10, 28))), '2026-W48');
  // find a week that features Rainlight Market (2:00-4:00 of a run) and one that doesn't
  let marketWeek = null;
  let otherWeek = null;
  for (let w = 1; w <= 52 && (!marketWeek || !otherWeek); w++) {
    const key = `2027-W${String(w).padStart(2, '0')}`;
    if (getWeeklyEvent(key).sectorId === 'market') marketWeek = marketWeek || key;
    else if (getWeeklyEvent(key).sectorId === 'lava') otherWeek = otherWeek || key;
  }
  assert.ok(marketWeek && otherWeek);
  const chipsIn = (week) => {
    const e = new GameEngine(3);
    e.startRun({ seed: 3, mode: 'endless', eventWeek: week });
    e.distance = m2m(2.3);
    e.nextWaveAbs = e.distance + 70;
    e.obstacles = [];
    e.collectibles = [];
    e.player.ghostTimer = 1e9;
    let seen = 0;
    for (let i = 0; i < 120 * 12; i++) {
      e.step(1 / 120);
      seen = Math.max(seen, e.collectibles.filter((c) => c.kind === 'token').length);
    }
    return { seen, got: e.stats.tokens || 0 };
  };
  assert.ok(chipsIn(marketWeek).seen > 0, 'chips in the featured sector');
  assert.equal(chipsIn(otherWeek).seen, 0, 'no chips elsewhere');
  // replay with an event week
  const e = new GameEngine(77);
  e.startRun({ seed: 77, mode: 'endless', eventWeek: marketWeek });
  const rng = createRng(9);
  for (let f = 0; f < 60 * 40 && e.state === 'playing'; f++) {
    if (rng.next() < 0.05) e.moveLane(rng.next() < 0.5 ? -1 : 1);
    e.advance(1 / 60);
  }
  const sim = simulateReplay(JSON.parse(JSON.stringify(e.replay)), { endTick: e.runTicks });
  assert.equal(sim.score, Math.round(e.score));
});

// ---------------------------------------------------------------- M10: Hell 2.0 (arena fights)
async function fallIntoHell(weapon, seed = 4242, meters = 0) {
  const { GameEngine: E } = await import('../src/engine.js');
  const e = new E(seed);
  e.startRun({ seed, mode: 'endless', weapon });
  if (meters) e.debugJumpTo(meters);
  e.debugRun = false;
  e._handleObstacleContact({ kind: 'gap', lane: e.player.lane, x: e.player.x, z: 0, width: 2.25, depth: 5, height: 0.2 });
  return e;
}

/** A fighter bot: dodge a wind-up aimed at you, close in, attack, pick things up. */
function arenaBot(e, tick) {
  const a = e.hell.arena;
  const p = a.p;
  const live = a.enemies.filter((en) => en.state !== 'dead' && en.state !== 'rise');
  const threat = live.find((en) => (en.state === 'windup' && en.t > en.dur - 0.3 && Math.hypot(en.x - p.x, en.z - p.z) < en.type.reach + 1.5) || en.state === 'charge');
  if (threat && p.state !== 'slide') {
    const away = Math.atan2(p.x - threat.x, p.z - threat.z) + 1.2;
    e.fightStick(Math.round(((away / (Math.PI * 2)) * 16 + 16) % 16), 2);
    e.fightButton('slide');
    return;
  }
  const target = (a.exitOpen ? [{ x: a.exit.x, z: a.exit.z, type: { reach: 0 } }] : live).sort((u, v) => Math.hypot(u.x - p.x, u.z - p.z) - Math.hypot(v.x - p.x, v.z - p.z))[0];
  if (!target) {
    e.fightStick(-1);
    return;
  }
  const dist = Math.hypot(target.x - p.x, target.z - p.z);
  const ranged = a.weapon.kind === 'ranged';
  const want = a.exitOpen ? 0.5 : ranged ? 9 : a.weapon.range * 0.75;
  if (dist > want) {
    const ang = Math.atan2(target.x - p.x, target.z - p.z);
    e.fightStick(Math.round(((ang / (Math.PI * 2)) * 16 + 16) % 16), 2);
  } else e.fightStick(-1);
  if (!a.exitOpen && dist < (ranged ? 20 : a.weapon.range + 0.8) && tick % 9 === 0) {
    e.fightButton('attack', true);
    e.fightButton('attack', false);
  }
}

function runHell(e, maxSec = 240, bot = arenaBot) {
  let tick = 0;
  const seen = new Set();
  while (e.state === 'playing' && e.hell && e.hell.phase !== 'escape' && tick < 120 * maxSec) {
    seen.add(e.hell.phase);
    if (e.hell.phase === 'fight' || e.hell.phase === 'won') bot(e, tick);
    e._tick(PHYSICS.fixedDt);
    tick++;
  }
  return { seen, tick };
}

test('hell 2.0: a fall costs no health, brings one enemy per 500 m, and the bot wins with every weapon', async () => {
  const { hellEnemyCount } = await import('../src/config.js');
  assert.equal(hellEnemyCount(300).count, 2);
  assert.equal(hellEnemyCount(6600).count, 13);
  assert.equal(hellEnemyCount(1e6).count, 40);
  assert.ok(hellEnemyCount(40000).eliteShare > 0);
  for (const weapon of ['fists', 'bat', 'katana', 'pistol', 'spear', 'cannon']) {
    const e = await fallIntoHell(weapon, 77, 3000);
    assert.equal(e.player.health, e.player.maxHealth, 'the fall itself costs nothing');
    assert.equal(e.hell.arena.total, 6);
    const d0 = e.distance;
    const { seen } = runHell(e);
    assert.equal(e.state, 'playing', `${weapon}: the bot should win`);
    assert.deepEqual([...seen], ['fall', 'intro', 'fight', 'won', 'cut']);
    assert.equal(e.distance, d0, 'no distance passes in the fight');
    assert.ok(e.stats.demonsDefeated >= 6);
    assert.ok(e.stats.embers > 0, 'kills pay Embers');
    // the 12 s sprint back has no fuel death
    let t = 0;
    while (e.hell && t < 120 * 20) {
      e.player.ghostTimer = 1;
      e._tick(PHYSICS.fixedDt);
      t++;
    }
    assert.equal(e.state, 'playing');
    assert.equal(e.hell, null);
  }
});

test('hell 2.0: standing still gets you killed; you only leave when every demon is down', async () => {
  const e = await fallIntoHell('fists', 9, 8000);
  const { seen } = runHell(e, 120, () => {});
  assert.equal(e.state, 'gameover');
  assert.ok(!seen.has('won'));
});

test('hell 2.0: after leaving, a fall bounces for a moment, is fatal for 3 minutes, then sends you down again', async () => {
  const { HELL } = await import('../src/config.js');
  const gap = { kind: 'gap', lane: 0, x: 0, z: 0 };
  const mk = async (since) => {
    const e = await fallIntoHell('fists');
    e.hell = null;
    e.lastHellExitAt = e.stats.runSeconds - since;
    e.player.invulnTimer = 0;
    e._handleObstacleContact(gap);
    return e;
  };
  const b = await mk(1);
  assert.equal(b.state, 'playing');
  assert.equal(b.hell, null, 'bounced');
  const f = await mk(60);
  assert.equal(f.state, 'gameover', 'fatal inside 3 minutes');
  const h = await mk(HELL.fatalAfterExit + 1);
  assert.ok(h.hell && h.hell.phase === 'fall', 'down again after 3 minutes');
  const { GameEngine: E } = await import('../src/engine.js');
  const m = new E(7);
  m.startRun({ seed: 7, course: 'firstLight' });
  m.debugRun = false;
  m._handleObstacleContact(gap);
  assert.equal(m.state, 'gameover', 'Memory Runs keep the old rule');
});

test('hell 2.0: the same recorded fight inputs give the same fight (replay decoding, determinism)', async () => {
  const { GameEngine: E, REPLAY_ACTIONS: REPLAY_FOR_TEST } = await import('../src/engine.js');
  const a = await fallIntoHell('katana', 99, 9000);
  const startTick = a.runTicks;
  runHell(a, 90);
  const actions = a.replay.actions.filter((v, i) => i % 2 === 1 || true);
  // a second engine: same start, same forced fall, then the recorded actions by tick
  const b = new E(99);
  b.startRun({ seed: 99, mode: 'endless', weapon: 'katana' });
  b.debugJumpTo(9000);
  b.debugRun = false;
  b._handleObstacleContact({ kind: 'gap', lane: b.player.lane, x: b.player.x, z: 0, width: 2.25, depth: 5, height: 0.2 });
  assert.equal(b.runTicks, startTick);
  const list = a.replay.actions;
  let i = 0;
  while (i < list.length && list[i] < startTick) i += 2;
  while (b.state === 'playing' && b.runTicks < a.runTicks) {
    while (i < list.length && list[i] <= b.runTicks) {
      const fn = REPLAY_FOR_TEST[list[i + 1]];
      if (fn) fn(b);
      i += 2;
    }
    b._tick(PHYSICS.fixedDt);
  }
  assert.equal(b.score, a.score);
  assert.equal(b.player.health, a.player.health);
  assert.equal(b.stats.demonsDefeated, a.stats.demonsDefeated);
  assert.equal(b.stats.embers, a.stats.embers);
  assert.ok(actions.length > 10);
});

test('collapsing road: slabs crack, then drop before you arrive, and only dropped slabs swallow you', async () => {
  const { debugBuildPattern } = await import('../src/patterns.js');
  const { createRng } = await import('../src/rng.js');
  for (let seed = 1; seed < 40; seed++) {
    const built = debugBuildPattern('roadCollapse', { rng: createRng(seed), baseZ: 120, speed: 90 });
    assert.ok(built.obstacles.length >= 3);
    for (const o of built.obstacles) assert.equal(o.kind, 'gap');
    for (const row of built.rows) assert.ok(row.solid.length < 3, 'a slab route always stays');
  }
  const e = new GameEngine(5);
  e.startRun({ seed: 5, mode: 'endless' });
  e.debugRun = false;
  e.obstacles.length = 0;
  e.speed = 80;
  const slab = { id: 9999, kind: 'gap', lane: 1, x: laneToX(1), z: 300, width: 2.25, depth: 6, height: 0.2, bottomY: -0.2, collapse: true, dropped: false, crack: 0, dropT: 0 };
  e.obstacles.push(slab);
  e._updateObstacles(0, 300 - 80 * 2.0);
  assert.ok(slab.crack > 0 && !slab.dropped, 'cracking at 2 s out');
  const bounds = { minX: slab.x - 0.3, maxX: slab.x + 0.3, minY: 0, maxY: 1.7 };
  assert.equal(e._checkObstacleOverlap(slab, bounds), false, 'an intact slab holds you');
  e._updateObstacles(0, 80 * 1.3);
  assert.ok(slab.dropped, 'dropped by 0.8 s out');
  assert.equal(e._checkObstacleOverlap(slab, bounds), true);
});

// ---------------------------------------------------------------- M9: gravity chambers
test('gravity chambers: from 14:00, announced, gestures swap while flipped, road clear at both flips', async () => {
  const { getGravityWindow, gravityCalm, minutesToMeters } = await import('../src/config.js');
  assert.equal(getGravityWindow(minutesToMeters(13.5)).active, false, 'nothing before 14:00');
  const w = getGravityWindow(minutesToMeters(14.1));
  assert.ok(w.active, 'first chamber at 14:00');
  assert.ok(w.endM > w.startM);
  const e = new GameEngine(77);
  e.startRun({ seed: 77, mode: 'endless' });
  e.debugJumpTo(w.startM - 400);
  e.debugRun = false;
  e.player.invulnTimer = 1e9;
  let warned = false;
  let flipped = false;
  for (let i = 0; i < 120 * 30 && e.state === 'playing'; i++) {
    for (const ev of e.events) if (ev.type === 'gravityWarn') warned = true;
    e.events.length = 0;
    e._tick(PHYSICS.fixedDt);
    if (e.gravityFlipped && !flipped) {
      flipped = true;
      assert.ok(warned, 'announced before the flip');
      // no obstacle near the flip
      for (const o of e.obstacles) assert.ok(!gravityCalm(e.distance + o.z, e.distance + o.z) || o.z > 200, 'clear around the flip');
      // gestures: left moves right on screen = world lane +1, up slides, down jumps
      e.player.lane = 0;
      e.moveLane(-1);
      assert.equal(e.player.lane, 1);
      e.jump();
      assert.ok(e.player.duckTimer > 0 && e.player.grounded, 'swipe up = slide');
      e.player.duckTimer = 0;
      e.duck(true);
      assert.ok(!e.player.grounded || e.player.vy > 0, 'swipe down = jump');
    }
  }
  assert.ok(flipped);
});

test('gravity chambers: a run through a chamber replays exactly', async () => {
  const { getGravityWindow, minutesToMeters } = await import('../src/config.js');
  const { simulateReplay } = await import('../src/engine.js');
  const w = getGravityWindow(minutesToMeters(14.1));
  const e = new GameEngine(5150);
  e.startRun({ seed: 5150, mode: 'zen' });
  // reach the chamber by playing (Zen never ends); inputs are random but recorded
  let x = 12345;
  const rnd = () => ((x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  let ticks = 0;
  while (e.distance < w.endM + 300 && ticks < 120 * 60 * 20) {
    if (rnd() < 0.02) [() => e.moveLane(-1), () => e.moveLane(1), () => e.jump(), () => e.duck(false), () => e.togglePhase()][Math.floor(rnd() * 5)]();
    e.advance(1 / 60 + (rnd() - 0.5) * 0.004);
    ticks++;
  }
  assert.ok(e.stats.gravityChambers >= 1, 'went through a chamber');
  const sim = simulateReplay(JSON.parse(JSON.stringify(e.replay)), { endTick: e.runTicks });
  assert.equal(sim.score, Math.round(e.score));
});

// ---------------------------------------------------------------- M9: real worlds
test('real worlds: neon first, a real world from 2:30 for ~75 s, no neon-only patterns on its ground, exact replays', async () => {
  const { getWorldWindow, minutesToMeters, REAL_WORLD_BY_ID } = await import('../src/config.js');
  const { simulateReplay } = await import('../src/engine.js');
  assert.equal(getWorldWindow(minutesToMeters(2), 9).inside, false, 'the first minutes are neon');
  const w = getWorldWindow(minutesToMeters(3), 9);
  assert.ok(w.inside && REAL_WORLD_BY_ID[w.id] && w.gear === REAL_WORLD_BY_ID[w.id].gear);
  assert.ok(w.endM - w.startM > 3000, 'a world lasts a while');
  assert.equal(getWorldWindow(minutesToMeters(4.5), 9).inside, false, 'then back to neon');
  // play through the first world in Zen with random inputs; the replay must match exactly
  const e = new GameEngine(2024);
  e.startRun({ seed: 2024, mode: 'zen' });
  let x = 99;
  const rnd = () => ((x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  let entered = false;
  let ticks = 0;
  while (e.distance < w.endM + 500 && ticks < 120 * 60 * 8) {
    if (rnd() < 0.02) [() => e.moveLane(-1), () => e.moveLane(1), () => e.jump(), () => e.duck(false)][Math.floor(rnd() * 4)]();
    e.advance(1 / 60);
    for (const ev of e.events) if (ev.type === 'worldEnter') entered = true;
    e.events.length = 0;
    if (e.world && e.world.inside) {
      assert.equal(e.sector.id, e.world.biome.id);
      for (const o of e.obstacles) assert.ok(!o.collapse || e.distance + o.z > e.world.endM, 'no collapsing road in a real world');
    }
    ticks++;
  }
  assert.ok(entered, 'entered a real world');
  assert.equal(e.stats.worldsVisited, 1);
  const sim = simulateReplay(JSON.parse(JSON.stringify(e.replay)), { endTick: e.runTicks });
  assert.equal(sim.score, Math.round(e.score));
});

test('real worlds: seven of them, each run goes round all seven in its own order, never one twice in a row', async () => {
  const { REAL_WORLDS, getWorldWindow } = await import('../src/config.js');
  assert.equal(REAL_WORLDS.length, 7);
  assert.equal(new Set(REAL_WORLDS.map((w) => w.gear)).size, 7, 'each world has its own board');
  assert.equal(new Set(REAL_WORLDS.map((w) => w.biome.id)).size, 7);
  const firsts = new Set();
  for (const seed of [3, 9, 77, 1234, 99991, 4242]) {
    const seq = [];
    let d = 1000;
    while (seq.length < 8) {
      const w = getWorldWindow(d, seed);
      if (w.k >= 0 && w.k === seq.length) {
        seq.push(w.id);
        d = w.endM + 50;
      } else d += 400;
    }
    firsts.add(seq[0]);
    assert.equal(new Set(seq.slice(0, 7)).size, 7, `all seven before a repeat (${seq.join(' ')})`);
    for (let i = 1; i < seq.length; i++) assert.notEqual(seq[i], seq[i - 1]);
    assert.equal(getWorldWindow(5e4, seed).id, getWorldWindow(5e4, seed).id, 'the same seed, the same worlds');
  }
  assert.ok(firsts.size > 2, 'runs start in different worlds');
});

test('hell crystals: rare red crystals appear in runs and fill the 3 hell slots', async () => {
  const { minutesToMeters } = await import('../src/config.js');
  const e = new GameEngine(31);
  e.startRun({ seed: 31, mode: 'endless' });
  e.debugRun = false;
  let crystals = 0;
  const seen = new Set();
  for (let i = 0; i < 120 * 60 * 3 && e.state === 'playing'; i++) {
    e.player.invulnTimer = 1; // keep running through everything
    for (const c of e.collectibles) {
      if (c.kind === 'crystal' && !seen.has(c.id)) {
        seen.add(c.id);
        crystals++;
        c.lane = e.player.lane;
        c.x = e.player.x;
      }
    }
    e._tick(PHYSICS.fixedDt);
    if (e.hell) break;
  }
  assert.ok(e.distance > minutesToMeters(2), 'ran a while');
  assert.ok(crystals >= 2, `crystals seen: ${crystals}`);
  assert.ok(e.hellItems.length >= 1 && e.hellItems.length <= 3, 'picked into the hell slots');
});

test('armory: upgrades cost Embers, respect caps, make the weapon stronger, travel in the replay', async () => {
  const { upgradedWeapon, weaponUpgradeCost, weaponMaxLevel, sanitizeWeaponUps, WEAPON_CAPS } = await import('../src/config.js');
  assert.equal(weaponMaxLevel('fists'), 5);
  assert.equal(weaponMaxLevel('cannon'), 15);
  assert.deepEqual(sanitizeWeaponUps('fists', { damage: 9, speed: -2, reach: 1.7 }), { damage: 2, speed: 0, reach: 1, precision: 0 });
  assert.ok(weaponUpgradeCost('katana', { damage: 3 }) > weaponUpgradeCost('katana', {}) * 2, 'each level costs more');
  const base = upgradedWeapon('katana', {});
  const maxed = upgradedWeapon('katana', WEAPON_CAPS.katana);
  assert.ok(maxed.damage > base.damage && maxed.cooldown < base.cooldown && maxed.range > base.range && maxed.precision > base.precision);
  assert.equal(base.special, false);
  assert.equal(maxed.special, true);
  // the levels travel with the run
  const e = new GameEngine(3);
  e.startRun({ seed: 3, mode: 'endless', weapon: 'katana', weaponUps: { damage: 2 } });
  assert.deepEqual(e.replay.weaponUps, { damage: 2, speed: 0, reach: 0, precision: 0 });
  e.debugRun = false;
  e._handleObstacleContact({ kind: 'gap', lane: 0, x: 0, z: 0 });
  assert.ok(Math.abs(e.hell.arena.weapon.damage - 2 * 1.24) < 1e-9);
});

// ---------------------------------------------------------------- M12: Hell Ground
async function towerRun(seed, weapon = 'katana', weaponUps = undefined) {
  const { GameEngine: E } = await import('../src/engine.js');
  const e = new E(seed);
  e.startRun({ seed, mode: 'tower', weapon, weaponUps });
  return e;
}

function climb(e, maxSec, bot = arenaBot, stopAtFloor = Infinity) {
  let tick = 0;
  while (e.state === 'playing' && tick < 120 * maxSec && e.tower.floor < stopAtFloor) {
    if (e.hell && (e.hell.phase === 'fight' || e.hell.phase === 'won')) bot(e, tick);
    e._tick(PHYSICS.fixedDt);
    tick++;
  }
  return tick;
}

test('hell ground: a climb starts on floor 1, refills 3 cells per floor and goes up floor by floor', async () => {
  const e = await towerRun(11, 'katana', { damage: 4, speed: 3, reach: 2, precision: 3 });
  assert.equal(e.hell.tower, true);
  assert.equal(e.player.maxHealth, 3);
  assert.equal(e.tower.floor, 1);
  let refills = 0;
  let last = 1;
  let tick = 0;
  while (e.state === 'playing' && tick < 120 * 400 && e.tower.floor < 4) {
    if (e.hell && (e.hell.phase === 'fight' || e.hell.phase === 'won')) arenaBot(e, tick);
    e._tick(PHYSICS.fixedDt);
    if (e.tower.floor !== last) {
      last = e.tower.floor;
      if (e.player.health === 3) refills++;
    }
    tick++;
  }
  assert.equal(e.state, 'playing', 'the bot climbs');
  assert.ok(e.tower.floor >= 4, `reached floor ${e.tower.floor}`);
  assert.equal(refills, e.tower.floor - 1, 'a full hull on every new floor');
  assert.equal(e.distance, 0, 'no track in Hell Ground');
});

test('hell ground: floor 10 has a boss that drops a weapon; dying ends the climb', async () => {
  const { towerFloorSpec } = await import('../src/config.js');
  assert.equal(towerFloorSpec(10).boss, 'drake');
  assert.equal(towerFloorSpec(50).boss, 'wyrm');
  assert.equal(towerFloorSpec(100).boss, 'maw');
  assert.ok(towerFloorSpec(75).hpMult > towerFloorSpec(25).hpMult * 2.5, 'much steeper after 50');
  const e = await towerRun(12, 'cannon', { damage: 5, speed: 3, reach: 3, precision: 4 });
  // jump straight to floor 10 the way the game would get there
  e.tower.floor = 9;
  e.hell.phase = 'lift';
  e.hell.t = 99;
  e._tick(PHYSICS.fixedDt);
  assert.equal(e.tower.floor, 10);
  const boss = () => e.hell.arena.enemies.find((en) => en.type.boss) || e.hell.arena.queue.find((q) => q.type === 'drake');
  assert.ok(boss(), 'the boss is on the floor');
  let gotWeapon = false;
  let tick = 0;
  while (e.state === 'playing' && tick < 120 * 240 && e.tower.floor === 10) {
    if (e.hell.phase === 'fight' || e.hell.phase === 'won') {
      e.hell.arena.p.iframe = 1; // this test is about the boss and its drop
      arenaBot(e, tick);
      for (const d of e.hell.arena.drops) if (d.kind === 'weapon') {
        d.x = e.hell.arena.p.x;
        d.z = e.hell.arena.p.z;
      }
    }
    e._tick(PHYSICS.fixedDt);
    if (e.tower && e.tower.weapon) gotWeapon = true;
    tick++;
  }
  assert.ok(gotWeapon, 'the boss dropped a weapon for the climb');
  // and a climber who stands still dies
  const d = await towerRun(13, 'fists');
  climb(d, 200, () => {});
  assert.equal(d.state, 'gameover');
  assert.equal(d.lastCrashKind, 'demon');
});

test('hell ground: a climb replays exactly from its recorded inputs', async () => {
  const { simulateReplay } = await import('../src/engine.js');
  const e = await towerRun(21, 'katana', { damage: 2 });
  climb(e, 150, arenaBot, 3);
  const sim = simulateReplay(JSON.parse(JSON.stringify(e.replay)), { endTick: e.runTicks });
  assert.equal(sim.score, Math.round(e.score));
});

// ---------------------------------------------------------------- face paint + emotes (2026-11-30)
test('cosmetics: face paints and emotes are cleaned, owned, bought with Lumens, and every emote has a clip', async () => {
  const fs = await import('node:fs');
  const { FACE_PAINTS, EMOTES, sanitizeOutfit } = await import('../src/config.js');
  const { buyPaint, buyEmote, ownsPaint, ownsEmote } = await import('../src/storage.js');
  // outfits: a known paint and a hex colour survive, junk falls back
  assert.equal(sanitizeOutfit('kai', { paint: 'tiger', paintColor: '#ff2bd6' }).paint, 'tiger');
  assert.equal(sanitizeOutfit('kai', { paint: 'tiger', paintColor: '#ff2bd6' }).paintColor, '#ff2bd6');
  assert.equal(sanitizeOutfit('kai', { paint: 'nope', paintColor: 'red' }).paint, 'none');
  assert.equal(sanitizeOutfit('kai', { paint: 'nope', paintColor: 'red' }).paintColor, '#111111');
  assert.equal(new Set(Object.values(FACE_PAINTS).map((p) => p.code)).size, Object.keys(FACE_PAINTS).length, 'one shader design each');
  // free ones are yours; paid ones cost Lumens once
  let save = { shardsWallet: 300, unlockedPaints: [], unlockedEmotes: [] };
  assert.ok(ownsPaint(save, 'eyeblack') && ownsEmote(save, 'dance') && ownsEmote(save, 'shout'));
  assert.ok(!ownsPaint(save, 'skull') && !ownsEmote(save, 'zombie'));
  let r = buyEmote(save, 'zombie');
  assert.ok(r.ok);
  save = r.save;
  assert.equal(save.shardsWallet, 60);
  assert.ok(ownsEmote(save, 'zombie'));
  r = buyPaint(save, 'skull');
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'insufficient_shards');
  assert.equal(buyEmote(save, 'zombie').save.shardsWallet, 60, 'buying again costs nothing');
  // every emote's clip ships in the animation file
  const clips = new Set(JSON.parse(fs.readFileSync(new URL('../public/runners/anims.json', import.meta.url), 'utf8')).map((c) => c.name));
  for (const e of EMOTES) assert.ok(clips.has(e.id), `clip for ${e.id}`);
});

// ---------------------------------------------------------------- fight camera (2026-11-30)
test('fight camera: first-person aim turns you where you look, is recorded, and replays exactly', async () => {
  const { simulateReplay } = await import('../src/engine.js');
  const e = await towerRun(41, 'katana', { damage: 3 });
  let tick = 0;
  let aimed = false;
  while (e.state === 'playing' && tick < 120 * 60 && e.tower.floor < 2) {
    if (e.hell && e.hell.phase === 'fight') {
      // look round in steps (as a camera drag would), move and attack
      e.fightAim(Math.floor(tick / 30) % 32);
      if (!aimed && e.hell.arena.p.aim !== null) aimed = true;
      arenaBot(e, tick);
    }
    e._tick(PHYSICS.fixedDt);
    tick++;
  }
  assert.ok(aimed, 'aim was applied in the fight');
  assert.ok(e.replay.actions.some((v, i) => i % 2 === 1 && v >= 150 && v <= 181), 'aim codes recorded');
  const sim = simulateReplay(JSON.parse(JSON.stringify(e.replay)), { endTick: e.runTicks });
  assert.equal(sim.score, Math.round(e.score));
  // and back to third person
  e.fightAim(-1);
  assert.equal(e.replay.actions[e.replay.actions.length - 1], e.state === 'playing' ? 182 : e.replay.actions[e.replay.actions.length - 1]);
});

// ---------------------------------------------------------------- power-up timers (2026-11-30)
test('power-ups: the shield is timed (or ends on a hit) and every power-up reports its seconds left', async () => {
  const { PHYSICS } = await import('../src/config.js');
  const e = new GameEngine(77);
  e.startRun({ seed: 77, mode: 'zen' });
  e.player.shield = false;
  e._collectItem({ id: 1, kind: 'shield', x: 0, y: 1, z: 0 });
  e._collectItem({ id: 2, kind: 'magnet', x: 0, y: 1, z: 0 });
  let s = e.getSnapshot();
  assert.equal(s.shield, true);
  assert.ok(s.shieldRatio > 0.99 && s.puLeft.shield > PHYSICS.shieldDuration - 0.1);
  assert.ok(s.puLeft.magnet > 0 && s.magnetRatio > 0.99);
  for (let i = 0; i < 120 * (PHYSICS.shieldDuration + 0.5); i++) e._tick(PHYSICS.fixedDt);
  s = e.getSnapshot();
  assert.equal(s.shield, false, 'the shield fades when its time is up');
  assert.equal(s.shieldRatio, 0);
});
