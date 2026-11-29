// The Underdrift (M9, GAME-DESIGN §15.2): a fall becomes a second chance.
// fall → intro → fight → won → cut (escape tunnel) → escape (a burning run with a light meter)
// → back to the Drift in a random sector. Two trips per run; the third fall ends it.
// Deterministic like the rest of the engine: its own RNG stream, fixed-step timers, no wall
// clock, and every input arrives through the normal engine actions (so replays and the
// leaderboard re-simulation cover it): tap = attack, swipe up = heavy attack, swipe left/right
// = sidestep, hold down = block (a quick swipe down blocks for a moment).
import {
  BIOMES,
  DEMON_TYPES,
  LANES,
  UNDERDRIFT_BIOME,
  UNDERWORLD,
  WEAPON_BY_ID,
  getBiomeStateForDistance,
  laneToX,
  nominalSpeedAtDistance,
  underworldRoster,
} from './config.js';
import { createRng } from './rng.js';

const HELL_SALT = 0x48454c4c;
export const STRIKE_Z = 2.0; // demons stop here to strike
const MAX_ACTIVE = 2;
const FIGHT_PHASES = new Set(['intro', 'fight']);

export function canEnterUnderworld(e) {
  const m = e.getModeSpec();
  return !e.hell && !e.course && m.id !== 'tutorial' && !m.noCrash && (e.hellTrips || 0) < UNDERWORLD.tripsPerRun;
}

/** In the fall, the fight or the tunnel: the Drift's own rules (speed, waves, hits) are off. */
export function inHellScene(e) {
  return Boolean(e.hell) && e.hell.phase !== 'escape';
}

export function enterUnderworld(e) {
  const p = e.player;
  e.hellTrips = (e.hellTrips || 0) + 1;
  e.stats.underworldTrips = (e.stats.underworldTrips || 0) + 1;
  const rng = createRng((e.seed ^ HELL_SALT ^ Math.imul(e.hellTrips, 0x9e3779b1)) >>> 0);
  const queue = underworldRoster(e.distance, e.hellTrips);
  e.hell = {
    phase: 'fall',
    t: 0,
    trip: e.hellTrips,
    rng,
    weapon: WEAPON_BY_ID[e.weapon] || WEAPON_BY_ID.fists,
    demons: [],
    queue,
    total: queue.length,
    kills: 0,
    nextId: 1,
    spawnT: 0,
    attackCd: 0,
    swing: null,
    swingSeq: 0,
    combo: 0,
    block: false,
    blockT: 0,
    hurtT: 0,
    fuel: UNDERWORLD.fuelMax,
    nextFuelAbs: 0,
    savedSpeed: e.speed,
    fallX: p.x,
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
  e.flashColor = '#ff2b00';
  e.flashAlpha = 0.35;
  e.shakeIntensity = 0.6;
  e._emit('underworldFall', { trip: e.hellTrips, left: UNDERWORLD.tripsPerRun - e.hellTrips });
}

function setPhase(h, phase) {
  h.phase = phase;
  h.t = 0;
}

function go(d, state, dur = 0) {
  d.state = state;
  d.t = 0;
  d.dur = dur;
}

function liveDemons(h) {
  return h.demons.filter((d) => d.state !== 'dead');
}

function startArena(e) {
  const h = e.hell;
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
  p.x = laneToX(p.lane);
  p.prevX = p.x;
  p.prevY = 0;
  p.scaleX = 1;
  p.scaleY = 1;
  h.spawnT = 0;
  e.bannerOverride = { name: 'THE UNDERDRIFT', subtitle: 'FIGHT YOUR WAY OUT' };
  e.actBannerTimer = 2.6;
  e.shakeIntensity = 0.7;
  e.flashColor = '#ff3a00';
  e.flashAlpha = 0.5;
  setPhase(h, 'intro');
  spawnDemon(e);
  e._emit('underworldArena', { total: h.total, weapon: h.weapon.id });
}

function spawnDemon(e) {
  const h = e.hell;
  const type = h.queue.shift();
  if (!type) return;
  const used = new Set(liveDemons(h).map((d) => d.lane));
  const free = LANES.filter((l) => !used.has(l));
  if (!free.length) {
    h.queue.unshift(type);
    return;
  }
  const lane = free.includes(e.player.lane) && h.rng.chance(0.5) ? e.player.lane : h.rng.pick(free);
  const spec = DEMON_TYPES[type];
  const hp = spec.hp + (h.trip > 1 ? 1 : 0);
  h.demons.push({ id: h.nextId++, type, lane, x: laneToX(lane), z: 9 + h.rng.range(0, 3), hp, maxHp: hp, state: 'emerge', t: 0, dur: 0.9, flash: 0, struck: 0 });
  e._emit('demonSpawn', { type });
}

function stepDemons(e, dt) {
  const h = e.hell;
  const alive = liveDemons(h);
  if (h.queue.length && alive.length < MAX_ACTIVE) {
    h.spawnT -= dt;
    if (h.spawnT <= 0) {
      spawnDemon(e);
      h.spawnT = 0.9;
    }
  }
  for (const d of h.demons) {
    const spec = DEMON_TYPES[d.type];
    d.t += dt;
    if (d.flash > 0) d.flash = Math.max(0, d.flash - dt);
    if (d.struck > 0) d.struck = Math.max(0, d.struck - dt);
    if (d.state !== 'shift' || !spec.blink) d.x += (laneToX(d.lane) - d.x) * (1 - Math.exp(-11 * dt));
    switch (d.state) {
      case 'emerge':
        if (d.t >= d.dur) go(d, 'approach');
        break;
      case 'approach':
        d.z = Math.max(STRIKE_Z, d.z - spec.speed * dt);
        if (d.z <= STRIKE_Z + 1e-6) go(d, 'ready', h.rng.range(0.2, 0.6));
        break;
      case 'ready':
        if (d.t >= d.dur) decide(e, d);
        break;
      case 'shift':
        if (d.t >= d.dur) {
          if (spec.blink) {
            d.lane = d.toLane;
            d.x = laneToX(d.lane);
          }
          go(d, 'ready', h.rng.range(0.15, 0.4));
        }
        break;
      case 'windup':
        if (d.t >= d.dur) strike(e, d);
        break;
      case 'recover':
        if (d.t >= d.dur) go(d, 'ready', h.rng.range(0.2, 0.5));
        break;
      case 'stagger':
        if (d.t >= d.dur) go(d, d.z > STRIKE_Z + 0.05 ? 'approach' : 'ready', 0.2);
        break;
      default:
        break;
    }
  }
}

function decide(e, d) {
  const h = e.hell;
  const p = e.player;
  const spec = DEMON_TYPES[d.type];
  if (d.lane === p.lane) {
    go(d, 'windup', spec.windup * (h.trip > 1 ? 0.92 : 1));
    e._emit('demonWindup', { id: d.id, type: d.type });
    return;
  }
  const target = spec.blink ? p.lane : d.lane + (d.lane < p.lane ? 1 : -1);
  const taken = h.demons.some((o) => o !== d && o.state !== 'dead' && (o.lane === target || (o.state === 'shift' && o.toLane === target)));
  if (taken) {
    go(d, 'ready', 0.35);
    return;
  }
  d.toLane = target;
  if (!spec.blink) d.lane = target; // walks across (x springs over)
  go(d, 'shift', spec.blink ? 0.42 : 0.38);
}

function strike(e, d) {
  const h = e.hell;
  const p = e.player;
  const spec = DEMON_TYPES[d.type];
  go(d, 'recover', spec.recover);
  d.struck = 0.3;
  if (d.lane !== p.lane || h.hurtT > 0) {
    e._emit('demonWhiff', { type: d.type });
    return;
  }
  const blocking = h.block || h.blockT > 0;
  if (blocking && !spec.heavy) {
    go(d, 'stagger', 0.55);
    d.z = Math.min(5, d.z + 0.8);
    e.stats.blocks = (e.stats.blocks || 0) + 1;
    e._spawnRing(p.x, 1.1, 0.6, '#9ff7ff');
    e._spawnPopup('BLOCKED!', p.x, 2.2, '#9ff7ff');
    e._emit('hellBlock', { type: d.type });
    return;
  }
  if (blocking) e._spawnPopup('GUARD BROKEN!', p.x, 2.4, '#ff9e00');
  p.health -= 1;
  e.stats.hullHits += 1;
  h.hurtT = 0.8;
  e.shakeIntensity = 0.62;
  e.flashColor = '#ff2b00';
  e.flashAlpha = 0.42;
  e._spawnBurst(p.x, 1.1, 0.3, '#ff3a00', 18, 8);
  if (p.health <= 0) {
    p.health = 0;
    e._triggerCrash({ kind: 'demon' });
    return;
  }
  e._spawnPopup(`HULL -1 (${p.health}/${p.maxHealth})`, p.x, 2.2, '#ff9e00');
  e._emit('hellHurt', { health: p.health, maxHealth: p.maxHealth });
}

function hitDemon(e, d, dmg, heavy) {
  const h = e.hell;
  const spec = DEMON_TYPES[d.type];
  d.hp -= dmg;
  d.flash = 0.18;
  e._spawnBurst(d.x, 1.3, d.z, heavy ? '#ffe066' : spec.color, heavy ? 16 : 9, heavy ? 8 : 5.5);
  if (d.hp <= 0) {
    d.hp = 0;
    go(d, 'dead');
    h.kills += 1;
    e.stats.demonsDefeated = (e.stats.demonsDefeated || 0) + 1;
    e.stats.shards += spec.lumens;
    const pts = Math.round(spec.points * e._scoreMultiplier());
    e.score += pts;
    e._incrementCombo(1);
    e._spawnBurst(d.x, 1.2, d.z, spec.color, 30, 11);
    e._spawnPopup(`${spec.name} DOWN +${pts}`, d.x, 2.6, '#ffd166');
    e._emit('demonDown', { type: d.type, left: h.total - h.kills });
    return;
  }
  if (!spec.heavy || heavy) {
    go(d, 'stagger', heavy ? 0.6 : 0.4);
    d.z = Math.min(5.5, d.z + (heavy ? 1.3 : 0.55));
  }
  e._emit('demonHit', { type: d.type, heavy });
}

/** Tap (the phase action) = attack; swipe up = heavy attack. */
export function hellAttack(e, heavy) {
  const h = e.hell;
  if (!h || !FIGHT_PHASES.has(h.phase)) return;
  if (h.attackCd > 0.08) return;
  const p = e.player;
  const w = h.weapon;
  h.attackCd = Math.max(0, h.attackCd) + w.cooldown * (heavy ? 1.7 : 1);
  h.combo = heavy ? 0 : (h.combo + 1) % 3;
  h.swing = { t: 0, heavy, step: h.combo, seq: ++h.swingSeq };
  const dmg = heavy ? w.heavyDamage : w.damage;
  const range = w.range + (heavy ? 0.4 : 0);
  const live = h.demons.filter((d) => d.state !== 'dead' && d.state !== 'emerge');
  const lanes = w.wide ? [p.lane - 1, p.lane, p.lane + 1] : [p.lane];
  const targets = [];
  for (const lane of lanes) {
    const inLane = live.filter((d) => d.lane === lane && d.z <= range).sort((a, b) => a.z - b.z);
    targets.push(...inLane.slice(0, w.pierce ? 2 : 1));
  }
  if (w.splash && targets.length) {
    const t0 = targets[0];
    for (const d of live) if (!targets.includes(d) && Math.abs(d.lane - t0.lane) === 1 && Math.abs(d.z - t0.z) < 2.5) targets.push(d);
  }
  for (const d of targets) hitDemon(e, d, dmg, heavy);
  e._emit('hellAttack', { weapon: w.id, kind: w.kind, heavy, hits: targets.length, step: h.combo });
}

export function hellMove(e, delta) {
  const h = e.hell;
  if (!h || !FIGHT_PHASES.has(h.phase)) return false;
  const p = e.player;
  const next = Math.max(LANES[0], Math.min(LANES[LANES.length - 1], p.lane + delta));
  if (next === p.lane) return false;
  p.lane = next;
  e._emit('laneShift', { lane: next, delta });
  return true;
}

export function hellBlock(e, held) {
  const h = e.hell;
  if (!h || !FIGHT_PHASES.has(h.phase)) return;
  if (held) h.block = true;
  else h.blockT = 0.45;
  e._emit('hellGuard');
}

export function hellRelease(e) {
  if (e.hell) e.hell.block = false;
}

/** Ticks the fall, the fight and the tunnel (the escape run uses the normal Drift tick). */
export function tickUnderworld(e, dt) {
  const h = e.hell;
  const p = e.player;
  h.t += dt;
  e.lastTickDz = 0;
  p.x += (laneToX(p.lane) - p.x) * (1 - Math.exp(-16 * dt));
  if (h.hurtT > 0) h.hurtT = Math.max(0, h.hurtT - dt);
  if (h.attackCd > 0) h.attackCd = Math.max(0, h.attackCd - dt);
  if (h.blockT > 0) h.blockT = Math.max(0, h.blockT - dt);
  if (h.swing) {
    h.swing.t += dt;
    if (h.swing.t > 0.5) h.swing = null;
  }
  switch (h.phase) {
    case 'fall':
      p.vy -= 24 * dt;
      p.y += p.vy * dt;
      if (h.t >= UNDERWORLD.fallSeconds) startArena(e);
      break;
    case 'intro':
      stepDemons(e, dt);
      if (h.t >= UNDERWORLD.introSeconds) setPhase(h, 'fight');
      break;
    case 'fight':
      stepDemons(e, dt);
      if (e.state !== 'playing') return;
      if (h.kills >= h.total && !h.queue.length) {
        setPhase(h, 'won');
        e._spawnPopup('THE WAY OUT OPENS', p.x, 2.8, '#ffd166');
        e._emit('underworldWin', { kills: h.kills });
      }
      break;
    case 'won':
      stepDemons(e, dt);
      if (h.t >= 1.1) {
        setPhase(h, 'cut');
        e._emit('underworldTunnel');
      }
      break;
    case 'cut':
      if (h.t >= UNDERWORLD.cutSeconds) startEscape(e);
      break;
    default:
      break;
  }
}

function startEscape(e) {
  const h = e.hell;
  const p = e.player;
  setPhase(h, 'escape');
  h.fuel = UNDERWORLD.fuelMax;
  h.demons.length = 0;
  e.sectorOverride = { biome: UNDERDRIFT_BIOME, naturalId: null };
  e.speed = h.savedSpeed * 0.6;
  e.obstacles.length = 0;
  e.collectibles.length = 0;
  e.phantomHands.length = 0;
  e.nextWaveAbs = e.distance + 55;
  e.entryLanes = [p.lane];
  e.prevTail = Infinity;
  e.prevPatternId = null;
  h.nextFuelAbs = e.distance + 45;
  p.y = 0;
  p.vy = 0;
  p.grounded = true;
  p.invulnTimer = 1.2;
  e.bannerOverride = { name: 'ESCAPE THE UNDERDRIFT', subtitle: "GRAB LIGHT CELLS · DON'T RUN DRY" };
  e.actBannerTimer = 2.8;
  e.sectorBannerTimer = 0;
  e._emit('underworldRun');
}

/** Runs inside the normal tick while escaping: the light meter drains; at the end, out you go. */
export function tickEscape(e, dt) {
  const h = e.hell;
  h.t += dt;
  h.fuel -= UNDERWORLD.fuelDrainPerSecond * dt;
  if (h.fuel <= 0) {
    h.fuel = 0;
    e.player.health = 0;
    e._triggerCrash({ kind: 'fuel' });
    return;
  }
  if (h.t >= UNDERWORLD.escapeSeconds) exitUnderworld(e);
}

/** Turns one Lumen of the wave into a light cell about every fuelEverySeconds (escape only). */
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
  if (e.hell) e.hell.fuel = Math.min(UNDERWORLD.fuelMax, e.hell.fuel + UNDERWORLD.fuelCell);
  e._spawnBurst(item.x, item.y, 0, '#fff2c4', 12, 6);
  e._spawnPopup('LIGHT +', p.x, p.y + 1.8, '#fff2c4');
  e._emit('fuelCell', { fuel: e.hell ? e.hell.fuel : 0 });
}

function exitUnderworld(e) {
  const h = e.hell;
  for (const c of e.collectibles) if (c.kind === 'fuel') c.kind = 'shard';
  e.hell = null;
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
  e.bannerOverride = null;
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
