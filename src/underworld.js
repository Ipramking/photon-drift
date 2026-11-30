// The Underdrift (Hell 2.0, M10, GAME-DESIGN §16): a fall never costs health. You drop into an
// open arena and fight (src/arena.js) until every demon is dead, walk into the exit portal, run
// the tunnel, sprint 12 s on the burning track (light cells pay Embers), and come out in a random
// sector. Repeat falls (owner rule): a few seconds after you come out a fall just bounces you,
// then for 3 minutes a fall is fatal, after that falls send you down again (no limit).
// Deterministic like the rest of the engine: its own RNG streams, fixed-step timers, and every
// fight input recorded per tick (stick + buttons), so replays and the leaderboard stay exact.
import { BIOMES, ENEMY_TYPES, HELL, TOWER, UNDERDRIFT_BIOME, UNDERWORLD, getBiomeStateForDistance, laneToX, nominalSpeedAtDistance, towerFloorSpec } from './config.js';
import { arenaButton, arenaDone, arenaAim, arenaStick, arenaTick, createArena, spawnFromQueue } from './arena.js';
import { createRng } from './rng.js';

const HELL_SALT = 0x48454c4c;
const FIGHT_PHASES = new Set(['intro', 'fight', 'won']); // 'lift' (Hell Ground) is a ride, not a fight

export function canEnterUnderworld(e) {
  const m = e.getModeSpec();
  return !e.hell && !e.course && m.id !== 'tutorial' && !m.noCrash;
}

/** Seconds since you last came out of the Underdrift (Infinity if never). */
export function sinceHellExit(e) {
  return e.lastHellExitAt === null || e.lastHellExitAt === undefined ? Infinity : e.stats.runSeconds - e.lastHellExitAt;
}

/** What a fall does right now: 'hell' | 'bounce' | 'fatal'. */
export function fallOutcome(e) {
  const since = sinceHellExit(e);
  if (since < HELL.bounceAfterExit) return 'bounce';
  if (since < HELL.fatalAfterExit) return 'fatal';
  return canEnterUnderworld(e) ? 'hell' : 'fatal';
}

/** In the fall, the fight or the tunnel: the Drift's own rules (speed, waves, hits) are off. */
export function inHellScene(e) {
  return Boolean(e.hell) && e.hell.phase !== 'escape';
}

export function inFight(e) {
  return Boolean(e.hell) && FIGHT_PHASES.has(e.hell.phase);
}

export function enterUnderworld(e) {
  const p = e.player;
  e.hellTrips = (e.hellTrips || 0) + 1;
  e._lastStickKey = undefined; // the fight's stick starts fresh (recorded the same way in replays)
  e._lastAimKey = undefined;
  e.stats.underworldTrips = (e.stats.underworldTrips || 0) + 1;
  const arena = createArena(e, e.hellTrips);
  e.hell = {
    phase: 'fall',
    t: 0,
    trip: e.hellTrips,
    rng: createRng((e.seed ^ HELL_SALT ^ Math.imul(e.hellTrips, 0x9e3779b1)) >>> 0),
    arena,
    weapon: arena.weapon,
    total: arena.total,
    fallDistance: e.distance,
    savedSpeed: e.speed,
    escapeEmbers: 0,
    nextFuelAbs: 0,
  };
  p.grounded = false;
  p.vy = Math.min(p.vy, -1.5);
  p.duckHeld = false;
  p.duckTimer = 0;
  p.boardTimer = 0;
  p.hyperSurgeTimer = 0;
  p.invulnTimer = 0;
  e.combo = 0;
  e.multiplier = 1;
  e.encounterActive = false;
  e.activeTransmission = null;
  e.transmissionTimer = 0;
  e.gravityFlipped = false;
  e.flashColor = '#ff2b00';
  e.flashAlpha = 0.35;
  e.shakeIntensity = 0.6;
  e._emit('underworldFall', { trip: e.hellTrips, enemies: arena.total });
}

function setPhase(h, phase) {
  h.phase = phase;
  h.t = 0;
}

/** Hell Ground (M12): a climb starts on floor 1, straight into the arena. */
export function startTower(e) {
  const p = e.player;
  e.tower = { floor: 1, cleared: 0, kills: 0, weapon: null };
  p.maxHealth = 3; // owner rule: only 3 cells, refilled every floor
  p.health = 3;
  e.nextWaveAbs = Infinity;
  e.obstacles.length = 0;
  e.collectibles.length = 0;
  e.hellTrips = 1;
  const arena = createArena(e, 1, towerFloorSpec(1));
  e.hell = { phase: 'fall', t: 0, trip: 1, tower: true, rng: createRng((e.seed ^ HELL_SALT) >>> 0), arena, weapon: arena.weapon, total: arena.total, fallDistance: 0, savedSpeed: 0, escapeEmbers: 0, nextFuelAbs: 0 };
  e._emit('underworldFall', { trip: 1, tower: true });
}

function nextFloor(e) {
  const h = e.hell;
  const t = e.tower;
  t.floor += 1;
  const spec = towerFloorSpec(t.floor);
  h.trip = t.floor;
  h.arena = createArena(e, t.floor, spec);
  h.weapon = h.arena.weapon;
  h.total = h.arena.total;
  e._lastStickKey = undefined;
  e._lastAimKey = undefined;
  e.player.health = e.player.maxHealth; // a fresh floor, a full hull
  startArena(e);
  const bossName = spec.boss ? ENEMY_TYPES[spec.boss].name : null;
  e.bannerOverride = { name: `FLOOR ${t.floor}`, subtitle: bossName ? `BOSS · ${bossName}` : spec.floor > 50 ? 'THE AIR BURNS HOTTER UP HERE' : `${h.arena.total} DEMONS · ${spec.waves} WAVE${spec.waves > 1 ? 'S' : ''}` };
  e.actBannerTimer = 2.6;
  e._emit('towerFloor', { floor: t.floor, boss: spec.boss });
}

function startArena(e) {
  const h = e.hell;
  const a = h.arena;
  const p = e.player;
  e.obstacles.length = 0;
  e.collectibles.length = 0;
  e.phantomHands.length = 0;
  e.speed = 0;
  e.lastTickDz = 0;
  p.y = 0;
  p.vy = 0;
  p.grounded = true;
  p.groundY = 0;
  p.scaleX = 1;
  p.scaleY = 1;
  // the first wave rises around the arena while you land
  const first = Math.min(HELL.onField, a.queue.length);
  for (let i = 0; i < first; i++) spawnFromQueue(e, a, 9);
  e.bannerOverride = h.tower ? { name: `HELL GROUND · FLOOR ${e.tower.floor}`, subtitle: 'CLEAR THE FLOOR TO CLIMB' } : { name: 'THE UNDERDRIFT', subtitle: `DEFEAT ALL ${a.total} TO LEAVE` };
  e.actBannerTimer = 2.6;
  e.shakeIntensity = 0.7;
  e.flashColor = '#ff3a00';
  e.flashAlpha = 0.5;
  setPhase(h, 'intro');
  e._emit('underworldArena', { total: a.total, weapon: a.weapon.id });
}

// ---------------------------------------------------------------- fight inputs (from the engine)
export function hellStick(e, dir, mag) {
  if (inFight(e)) arenaStick(e.hell.arena, dir, mag);
}

export function hellAim(e, dir) {
  if (inFight(e)) arenaAim(e.hell.arena, dir);
}

export function hellButton(e, button, down) {
  if (inFight(e) && e.hell.phase !== 'intro') arenaButton(e, e.hell.arena, button, down);
}

/** Ticks the fall, the fight and the tunnel (the escape run uses the normal Drift tick). */
export function tickUnderworld(e, dt) {
  const h = e.hell;
  const p = e.player;
  h.t += dt;
  e.lastTickDz = 0;
  switch (h.phase) {
    case 'fall':
      p.vy -= 24 * dt;
      p.y += p.vy * dt;
      if (h.t >= UNDERWORLD.fallSeconds) startArena(e);
      break;
    case 'intro':
      arenaTick(e, h.arena, dt, 'intro');
      if (h.t >= UNDERWORLD.introSeconds) setPhase(h, 'fight');
      break;
    case 'fight':
      arenaTick(e, h.arena, dt, 'fight');
      if (e.state !== 'playing') return;
      if (h.arena.exitOpen) {
        setPhase(h, 'won');
        e._spawnPopup('THE WAY OUT IS OPEN', h.arena.p.x, 2.8, '#ffd166', h.arena.p.z);
      }
      break;
    case 'won':
      arenaTick(e, h.arena, dt, 'won');
      {
        // the open portal draws you in once you are close
        const a = h.arena;
        const dx = a.exit.x - a.p.x;
        const dz = a.exit.z - a.p.z;
        const d = Math.hypot(dx, dz);
        if (d < 6 && d > 0.05) {
          const pull = (1 - d / 6) * 4.5 * dt;
          a.p.x += (dx / d) * pull;
          a.p.z += (dz / d) * pull;
        }
      }
      if (h.tower) {
        // the lift up opens: walk into it (or it takes you after a moment)
        if (arenaDone(h.arena) || h.t > 6) {
          e.tower.cleared = e.tower.floor;
          e.stats.towerCleared = e.tower.cleared;
          e.stats.hellWins = (e.stats.hellWins || 0) + 1;
          setPhase(h, 'lift');
          e._emit('towerLift', { cleared: e.tower.cleared });
          if (e.tower.cleared === 50 || e.tower.cleared === 100) {
            e._spawnPopup(e.tower.cleared === 100 ? 'THE TOP OF THE TOWER' : 'HALFWAY TO THE LIGHT · REWARDS WAITING', h.arena.p.x, 3, '#ffd166', h.arena.p.z);
          }
        }
        break;
      }
      // walk into the portal (or it pulls you in after a while)
      if (arenaDone(h.arena) || h.t > 14) {
        setPhase(h, 'cut');
        e.stats.hellEmbersEarned = (e.stats.hellEmbersEarned || 0) + h.arena.embers;
        e.stats.hellWins = (e.stats.hellWins || 0) + 1;
        e._emit('underworldTunnel');
      }
      break;
    case 'cut':
      if (h.t >= UNDERWORLD.cutSeconds) startEscape(e);
      break;
    case 'lift':
      if (h.t >= TOWER.liftSeconds) {
        if (e.tower.floor >= TOWER.floors) {
          // the summit: the climb is complete
          e.towerComplete = true;
          e.state = 'gameover';
          e.lastCrashKind = 'summit';
          e.flashColor = '#fff2c4';
          e.flashAlpha = 0.8;
          e._emit('towerComplete');
        } else nextFloor(e);
      }
      break;
    default:
      break;
  }
}

function startEscape(e) {
  const h = e.hell;
  const p = e.player;
  setPhase(h, 'escape');
  e.sectorOverride = { biome: UNDERDRIFT_BIOME, naturalId: null };
  e.speed = h.savedSpeed * 0.6;
  e.obstacles.length = 0;
  e.collectibles.length = 0;
  e.phantomHands.length = 0;
  e.nextWaveAbs = e.distance + 55;
  p.lane = 0;
  p.x = laneToX(0);
  e.entryLanes = [0];
  e.prevTail = Infinity;
  e.prevPatternId = null;
  h.nextFuelAbs = e.distance + 45;
  p.y = 0;
  p.vy = 0;
  p.grounded = true;
  p.invulnTimer = 1.2;
  e.bannerOverride = { name: 'BACK TO THE DRIFT', subtitle: 'LIGHT CELLS PAY EMBERS' };
  e.actBannerTimer = 2.4;
  e.sectorBannerTimer = 0;
  e._emit('underworldRun');
}

/** The burning sprint back (12 s). No fuel death any more: the Underdrift is the only place a fall can kill. */
export function tickEscape(e, dt) {
  const h = e.hell;
  h.t += dt;
  if (h.t >= HELL.escapeSeconds) exitUnderworld(e);
}

/** Turns one Lumen of the wave into a light cell about every few seconds (escape only). */
export function placeFuelCells(e, wave) {
  const h = e.hell;
  for (const c of wave.collectibles) {
    if (c.kind !== 'shard') continue;
    const abs = e.distance + c.z;
    if (abs < h.nextFuelAbs) continue;
    c.kind = 'fuel';
    c.y = Math.max(c.y, 0.95);
    h.nextFuelAbs = abs + nominalSpeedAtDistance(abs) * UNDERWORLD.fuelEverySeconds;
  }
}

export function collectFuel(e, item) {
  const p = e.player;
  e.stats.embers = (e.stats.embers || 0) + 2;
  if (e.hell) e.hell.escapeEmbers += 2;
  e._spawnBurst(item.x, item.y, 0, '#fff2c4', 12, 6);
  e._spawnPopup('+2 EMBERS', p.x, p.y + 1.8, '#ff9e00');
  e._emit('fuelCell');
}

function exitUnderworld(e) {
  const h = e.hell;
  for (const c of e.collectibles) if (c.kind === 'fuel') c.kind = 'shard';
  e.hell = null;
  e.lastHellExitAt = e.stats.runSeconds;
  const fixed = e._themeFixedIndex();
  const natural = getBiomeStateForDistance(e.distance, fixed, {}).current;
  if (fixed !== null) e.sectorOverride = null;
  else {
    const options = BIOMES.filter((b) => b.id !== natural.id && b.id !== 'lava');
    e.sectorOverride = { biome: h.rng.pick(options), naturalId: natural.id };
  }
  e.player.invulnTimer = Math.max(e.player.invulnTimer, 1.4);
  e.flashColor = '#ffffff';
  e.flashAlpha = 0.7;
  e.shakeIntensity = 0.4;
  e.sectorBannerTimer = 2.8;
  e.bannerOverride = { name: 'FALLS ARE FATAL', subtitle: 'FOR THE NEXT 3 MINUTES' };
  e.actBannerTimer = 2.8;
  e._emit('underworldExit', { sector: e.sectorOverride ? e.sectorOverride.biome : natural });
}

/** Applied right after the natural sector is worked out each tick. */
export function applySectorOverride(e) {
  const o = e.sectorOverride;
  if (o.naturalId && e.biomeState.current.id !== o.naturalId) {
    e.sectorOverride = null;
    return;
  }
  e.biomeState.current = o.biome;
  e.biomeState.next = o.biome;
  e.biomeState.blend = 0;
  e.biomeState.index = o.biome.index;
}
