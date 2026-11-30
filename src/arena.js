// The Underdrift arena fight (Hell 2.0, M10, GAME-DESIGN §16). A small fighting game:
// an open arena, free movement (stick), light combos / heavy / jump slam / slide + slide kick,
// headshots, enemies that rise scattered around the arena and hunt you when you come close,
// attack tokens (only a few strike at once, every strike telegraphed), drops, hell power-ups.
// Deterministic: its own RNG stream, fixed-step timers, inputs recorded per tick.
//
// Arena space: centre (0, 0), x right, z forward (away from the camera), y up. The camera
// never turns (it looks along +z), so the stick is screen-relative and replays stay exact.
import { ENEMY_TYPES, HELL, HELL_POWERS, HELL_SLOTS, TOWER, WEAPONS, WEAPON_CAPS, hellEnemyCount, minutesToMeters, towerStrength, upgradedWeapon } from './config.js';
import { createRng } from './rng.js';

const P = HELL.player;
const TAU = Math.PI * 2;
const PILLAR_SETS = [
  [],
  [[-9, 4, 1.4], [9, 4, 1.4], [0, 12, 1.8]],
  [[-12, -2, 1.6], [12, -2, 1.6], [-6, 10, 1.3], [6, 10, 1.3]],
  [[0, 2, 2.4], [-14, 8, 1.5], [14, 8, 1.5], [-8, -8, 1.2], [8, -8, 1.2]],
];

const angleOf = (x, z) => Math.atan2(x, z); // 0 = +z, clockwise to +x
function angDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

/** The fight for a fall at this distance: who comes, where you stand, which arena. */
export function createArena(e, trip, spec = null) {
  const rng = createRng((e.seed ^ (spec ? 0x544f5752 : 0x41524e41) ^ Math.imul(trip, 0x85ebca6b)) >>> 0);
  let queue = [];
  const waves = [];
  let layout;
  if (spec) {
    // a Hell Ground floor: waves of what lives at this height, a boss every 10 floors
    const pool = Object.values(ENEMY_TYPES).filter((t) => !t.boss && spec.floor >= t.fromMin);
    for (let w = 0; w < spec.waves; w++) {
      const wave = [];
      const n = spec.boss ? Math.ceil(spec.perWave / 2) : spec.perWave;
      for (let i = 0; i < n; i++) wave.push({ type: rng.pick(pool).id, elite: rng.chance(spec.eliteShare) });
      if (w === 0 && spec.boss) wave.unshift({ type: spec.boss, elite: false });
      waves.push(wave);
    }
    queue = waves.shift();
    layout = PILLAR_SETS[Math.min(PILLAR_SETS.length - 1, 1 + Math.floor(spec.floor / 34))];
  } else {
    const d = e.distance;
    const { count, eliteShare } = hellEnemyCount(d);
    const minutes = d / Math.max(1, minutesToMeters(1));
    const pool = Object.values(ENEMY_TYPES).filter((t) => !t.boss && minutes >= t.fromMin);
    for (let i = 0; i < count; i++) {
      // the first two are always the basics, so a short fall is a gentle introduction
      const type = i < 2 ? (i === 0 ? 'imp' : 'skeleton') : rng.pick(pool).id;
      queue.push({ type, elite: i >= 2 && rng.chance(eliteShare) });
    }
    layout = PILLAR_SETS[Math.min(PILLAR_SETS.length - 1, Math.floor(minutes / 6))];
  }
  const total = queue.length + waves.reduce((s, w) => s + w.length, 0);
  return {
    rng,
    t: 0,
    radius: HELL.arenaRadius,
    pillars: layout.map(([x, z, r]) => ({ x, z, r })),
    layoutIndex: PILLAR_SETS.indexOf(layout),
    p: {
      x: 0, z: -15, y: 0, vx: 0, vz: 0, vy: 0, face: 0, aim: null,
      sx: 0, sz: 0, mag: 0, // stick
      state: 'free', st: 0, sdx: 0, sdz: 1,
      iframe: 0, hurt: 0,
      combo: 0, comboT: 0, cd: 0, held: false, holdT: 0, airAttack: false,
      swing: null, swingSeq: 0, target: 0,
    },
    weapon: e.tower && e.tower.weapon ? upgradedWeapon(e.tower.weapon, WEAPON_CAPS[e.tower.weapon]) : upgradedWeapon(e.weapon, e.weaponUps),
    enemies: [],
    queue,
    waves, // more waves after this one (Hell Ground)
    waveIndex: 0,
    waveBreak: 0,
    hpMult: spec ? spec.hpMult : 1,
    speedMult: spec ? spec.speedMult : 1,
    armor: spec ? spec.armor : 0,
    armorMax: spec ? spec.armor : 0,
    floor: spec ? spec.floor : 0,
    total,
    kills: 0,
    headshots: 0,
    embers: 0,
    nextId: 1,
    projectiles: [],
    drops: [],
    freezeT: 0,
    rageT: 0,
    phantomT: 0,
    emberMult: 1,
    exitOpen: false,
    exit: { x: 0, z: 20 },
    events: 0,
  };
}

// ---------------------------------------------------------------- inputs (recorded by the engine)
/** dir: 0..15 clockwise from up (-1 = let go); mag: 1 walk, 2 run. */
/** First-person aim: dir 0..31 (clockwise from forward), -1 = off. While set, you face where you look. */
export function arenaAim(a, dir) {
  a.p.aim = dir < 0 ? null : (dir * Math.PI) / 16;
}

export function arenaStick(a, dir, mag) {
  if (dir < 0) {
    a.p.sx = 0;
    a.p.sz = 0;
    a.p.mag = 0;
    return;
  }
  const ang = (dir * Math.PI) / 8;
  a.p.sx = Math.sin(ang);
  a.p.sz = Math.cos(ang);
  a.p.mag = mag >= 2 ? 1 : 0.55;
}

export function arenaButton(e, a, button, down) {
  const p = a.p;
  if (p.hurt > 0) return;
  if (button === 'attack') {
    if (down) {
      if (p.y > 0.25 && !p.airAttack) {
        p.airAttack = true; // slam when you land
        startSwing(a, 'slam');
        return;
      }
      if (p.state === 'slide') {
        slideKick(e, a);
        return;
      }
      p.held = true;
      p.holdT = 0;
    } else if (p.held) {
      p.held = false;
      if (p.holdT >= HELL.heavyHold) attack(e, a, true);
      else attack(e, a, false);
    }
  } else if (button === 'jump' && down) {
    if (p.y <= 0.001 && p.state !== 'slide') {
      p.vy = P.jumpV;
      e._emit('arenaJump');
    }
  } else if (button === 'slide' && down) {
    if (p.state !== 'slide' && p.y <= 0.05) {
      const has = p.sx !== 0 || p.sz !== 0;
      p.sdx = has ? p.sx : Math.sin(p.face);
      p.sdz = has ? p.sz : Math.cos(p.face);
      p.state = 'slide';
      p.st = P.slideTime;
      p.iframe = Math.max(p.iframe, P.slideIframes);
      p.face = angleOf(p.sdx, p.sdz);
      e._emit('arenaSlide');
    }
  } else if (button === 'power' && down) {
    usePower(e, a);
  } else if (button === 'cycle' && down) {
    const inv = e.hellItems || [];
    if (inv.length > 1) inv.push(inv.shift());
  }
}

// ---------------------------------------------------------------- the player's attacks
function startSwing(a, kind) {
  const p = a.p;
  p.swing = { kind, t: 0, seq: ++p.swingSeq, step: p.combo, target: p.target };
}

function softLock(a, range, cone) {
  const p = a.p;
  const aimAng = p.aim !== null && p.aim !== undefined ? p.aim : p.mag > 0 ? angleOf(p.sx, p.sz) : p.face;
  let best = null;
  let bestD = Infinity;
  for (const en of a.enemies) {
    if (!alive(en)) continue;
    const dx = en.x - p.x;
    const dz = en.z - p.z;
    const dist = Math.hypot(dx, dz) - en.radius;
    if (dist > range) continue;
    const off = Math.abs(angDiff(angleOf(dx, dz), aimAng));
    if (off > cone) continue;
    const score = dist + off * 2.5;
    if (score < bestD) {
      bestD = score;
      best = en;
    }
  }
  return best;
}

const alive = (en) => en.state !== 'dead' && en.state !== 'rise';

function attack(e, a, heavy) {
  const p = a.p;
  const w = a.weapon;
  if (p.cd > 0.06 || p.state === 'slide') return;
  if (!heavy) {
    p.combo = p.comboT > 0 ? (p.combo + 1) % 3 : 0;
    p.comboT = HELL.comboWindow;
  } else p.combo = 0;
  p.cd = w.cooldown * (heavy ? 1.6 : 1);
  const ranged = w.kind === 'ranged';
  const lockRange = ranged ? w.range : w.range + 1.8;
  const target = softLock(a, lockRange, ranged ? Math.PI / 2 : (75 * Math.PI) / 180);
  if (target) p.face = angleOf(target.x - p.x, target.z - p.z);
  p.target = target ? target.id : 0;
  startSwing(a, heavy ? 'heavy' : 'light');
  const rage = (a.rageT > 0 ? 2 : 1) * (e.tower ? towerStrength(e.tower.kills) : 1);
  let dmg = (heavy ? w.heavyDamage : w.damage) * rage;
  const finisher = !heavy && p.combo === 2;
  if (finisher) dmg *= w.special && w.id === 'katana' ? 2 : 1.5; // the combo finisher (MOONCUT doubles it)
  // specials that knock down: IRON KNUCKLES (fists finisher), HOME RUN (bat heavies)
  const knock = w.special && ((w.id === 'fists' && finisher) || (w.id === 'bat' && heavy));
  let hits = 0;
  if (ranged) {
    if (target && !blocked(a, p.x, p.z, target.x, target.z)) {
      const sure = target.state === 'stagger' || target.state === 'knock';
      hitEnemy(e, a, target, dmg, { heavy, headshot: sure || a.rng.chance(w.precision), fromX: p.x, fromZ: p.z });
      hits++;
      if (w.special && w.id === 'pistol') {
        // OVERCHARGE: the shot carries on into the next demon behind
        const behind = a.enemies.filter((en) => en !== target && alive(en) && Math.abs(angDiff(angleOf(en.x - p.x, en.z - p.z), p.face)) < 0.25).sort((u, v) => Math.hypot(u.x - p.x, u.z - p.z) - Math.hypot(v.x - p.x, v.z - p.z))[0];
        if (behind) {
          hitEnemy(e, a, behind, dmg, { heavy, headshot: false, fromX: p.x, fromZ: p.z });
          hits++;
        }
      }
      if (w.splash) {
        const splashR = w.special ? 3.6 : 2.4; // SUPERNOVA
        for (const en of a.enemies) {
          if (en === target || !alive(en)) continue;
          if (Math.hypot(en.x - target.x, en.z - target.z) < splashR) {
            hitEnemy(e, a, en, Math.max(1, Math.round(dmg / 2)), { heavy, headshot: false, fromX: target.x, fromZ: target.z });
            hits++;
          }
        }
      }
    }
  } else {
    const reach = w.range * (heavy ? 1.25 : 1);
    const arc = ((w.arc * (heavy ? 1.5 : 1)) / 2) * (Math.PI / 180);
    const inArc = [];
    for (const en of a.enemies) {
      if (!alive(en)) continue;
      const dx = en.x - p.x;
      const dz = en.z - p.z;
      const dist = Math.hypot(dx, dz) - en.radius;
      if (dist > reach) continue;
      if (Math.abs(angDiff(angleOf(dx, dz), p.face)) > arc + 0.15) continue;
      inArc.push({ en, dist });
    }
    inArc.sort((x, y) => x.dist - y.dist);
    const n = heavy && !(w.pierce && !w.special) ? (w.pierce ? 3 : inArc.length) : w.wide ? inArc.length : w.pierce ? 2 : 1;
    for (const { en } of inArc.slice(0, n)) {
      hitEnemy(e, a, en, dmg, { heavy, headshot: a.rng.chance(w.precision), fromX: p.x, fromZ: p.z, knock });
      hits++;
    }
  }
  e._emit('arenaAttack', { weapon: w.id, kind: w.kind, heavy, hits, step: p.combo });
}

function slam(e, a) {
  // landing from a jump attack: hits all around you, and the target you came down on in the head
  const p = a.p;
  const w = a.weapon;
  const rage = (a.rageT > 0 ? 2 : 1) * (e.tower ? towerStrength(e.tower.kills) : 1);
  let hits = 0;
  for (const en of a.enemies) {
    if (!alive(en)) continue;
    const dist = Math.hypot(en.x - p.x, en.z - p.z) - en.radius;
    if (dist > 2.4) continue;
    hitEnemy(e, a, en, w.heavyDamage * rage, { heavy: true, headshot: dist < 1.2, fromX: p.x, fromZ: p.z, knock: true });
    hits++;
  }
  e.shakeIntensity = Math.max(e.shakeIntensity, 0.45);
  e._spawnRing(p.x, 0.1, p.z, '#ffb35a');
  e._emit('arenaSlam', { hits });
}

function slideKick(e, a) {
  const p = a.p;
  startSwing(a, 'kick');
  let hits = 0;
  for (const en of a.enemies) {
    if (!alive(en) || en.type.heavy) continue;
    const dx = en.x - p.x;
    const dz = en.z - p.z;
    if (Math.hypot(dx, dz) - en.radius > 2.2) continue;
    if (Math.abs(angDiff(angleOf(dx, dz), p.face)) > 0.9) continue;
    hitEnemy(e, a, en, 1, { heavy: false, headshot: false, fromX: p.x, fromZ: p.z, knock: true });
    hits++;
  }
  e._emit('arenaAttack', { weapon: 'kick', kind: 'melee', heavy: false, hits, step: 0 });
}

/** Line of sight for shots: pillars block. */
function blocked(a, x0, z0, x1, z1) {
  for (const pl of a.pillars) {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((pl.x - x0) * dx + (pl.z - z0) * dz) / len2));
    if (Math.hypot(x0 + dx * t - pl.x, z0 + dz * t - pl.z) < pl.r * 0.9) return true;
  }
  return false;
}

function hitEnemy(e, a, en, dmg, { heavy, headshot, fromX, fromZ, knock = false }) {
  const t = en.type;
  // a bone guard blocks anything from the front except a heavy (which breaks the guard)
  if (t.shield && !heavy && !knock) {
    const off = Math.abs(angDiff(angleOf(fromX - en.x, fromZ - en.z), en.face));
    if (off < 1.05) {
      en.flash = 0.1;
      e._spawnPopup('BLOCKED', en.x, 2.2, '#9ff7ff', en.z);
      e._emit('arenaBlocked');
      return;
    }
  }
  if (headshot) dmg *= 2;
  if (en.state === 'knock') dmg *= 1.5;
  en.hp -= dmg;
  en.flash = 0.16;
  const color = headshot ? '#ffd166' : '#ffffff';
  const shown = Math.round(dmg * 10) / 10;
  e._spawnPopup(headshot ? `HEADSHOT ${shown}` : String(shown), en.x, (t.flying ? 2.6 : 2.0) * t.scale, color, en.z);
  e._spawnBurst(en.x, 1.1 * t.scale, en.z, headshot ? '#ffd166' : '#ff5a1f', headshot ? 14 : 8, 6);
  if (headshot) {
    a.headshots++;
    e.stats.headshots = (e.stats.headshots || 0) + 1;
  }
  // knock back away from the hit
  const ang = angleOf(en.x - fromX, en.z - fromZ);
  const push = t.heavy ? (heavy ? 0.6 : 0.15) : heavy || knock ? 1.4 : 0.55;
  en.x += Math.sin(ang) * push;
  en.z += Math.cos(ang) * push;
  if (en.hp <= 0) {
    killEnemy(e, a, en, headshot);
    return;
  }
  if (knock && !t.heavy && !t.boss) setState(en, 'knock', 1.2);
  else if (t.boss) {
    if (heavy && en.state !== 'windup') setState(en, 'stagger', 0.35);
  } else if (!t.heavy || heavy) setState(en, 'stagger', heavy ? 0.6 : 0.38);
  en.aggro = true;
  e._emit('arenaHit', { type: t.id, headshot, heavy });
}

function killEnemy(e, a, en, headshot) {
  const t = en.type;
  setState(en, 'dead', 1.3);
  en.hp = 0;
  a.kills++;
  if (e.tower) e.tower.kills++;
  e.stats.demonsDefeated = (e.stats.demonsDefeated || 0) + 1;
  e.stats.bestFightKills = Math.max(e.stats.bestFightKills || 0, a.kills);
  const embers = Math.round((t.embers * (en.elite ? 2 : 1) + (headshot ? 1 : 0)) * a.emberMult);
  a.embers += embers;
  e.stats.embers = (e.stats.embers || 0) + embers;
  const pts = Math.round(t.points * (en.elite ? 2 : 1) * e._scoreMultiplier());
  e.score += pts;
  e._incrementCombo(1);
  e._spawnBurst(en.x, 1.0, en.z, en.elite ? '#ffd166' : '#ff3b1f', 26, 9);
  e._spawnPopup(`+${embers} EMBERS`, en.x, 2.8, '#ff9e00', en.z);
  // drops: a hell power-up now and then, a hull cell when you are hurt
  if (t.boss && e.tower) {
    const options = WEAPONS.filter((w) => w.price && w.id !== 'fists');
    a.drops.push({ id: a.nextId++, kind: 'weapon', weapon: a.rng.pick(options).id, x: en.x, z: en.z, t: 0 });
    e._emit('bossDown', { type: t.id });
  }
  const r = a.rng.next();
  if (r < (en.elite ? 0.25 : 0.09)) a.drops.push({ id: a.nextId++, kind: 'power', power: a.rng.pick(Object.keys(HELL_POWERS)), x: en.x, z: en.z, t: 0 });
  else if (r > 0.95 && e.player.health < e.player.maxHealth) a.drops.push({ id: a.nextId++, kind: 'cell', x: en.x, z: en.z, t: 0 });
  e._emit('arenaKill', { type: t.id, left: a.total - a.kills, embers });
}

// ---------------------------------------------------------------- hell power-ups
function usePower(e, a) {
  const inv = e.hellItems || [];
  if (!inv.length) return;
  const id = inv.shift();
  const spec = HELL_POWERS[id];
  const p = a.p;
  if (id === 'freeze') a.freezeT = spec.seconds;
  else if (id === 'rage') a.rageT = spec.seconds;
  else if (id === 'phantom') {
    a.phantomT = spec.seconds;
    for (const en of a.enemies) if (alive(en) && en.state !== 'dead') en.aggro = false;
  } else if (id === 'nova') {
    for (const en of a.enemies) {
      if (!alive(en)) continue;
      if (Math.hypot(en.x - p.x, en.z - p.z) < 7) hitEnemy(e, a, en, 4, { heavy: true, headshot: false, fromX: p.x, fromZ: p.z, knock: true });
    }
    e._spawnRing(p.x, 0.5, p.z, spec.color);
    e.shakeIntensity = Math.max(e.shakeIntensity, 0.6);
  } else if (id === 'medkit') e.player.health = Math.min(e.player.maxHealth, e.player.health + 1);
  else if (id === 'magnet') a.emberMult = 2;
  e._spawnPopup(spec.name, p.x, 2.6, spec.color, p.z);
  e._emit('arenaPower', { id });
}

// ---------------------------------------------------------------- enemies
function setState(en, s, dur = 0) {
  en.state = s;
  en.t = 0;
  en.dur = dur;
}

function spawnPoint(a, minFromPlayer) {
  const p = a.p;
  for (let k = 0; k < 24; k++) {
    const ang = a.rng.next() * TAU;
    const r = 5 + a.rng.next() * (a.radius - 7);
    const x = Math.sin(ang) * r;
    const z = Math.cos(ang) * r;
    if (Math.hypot(x - p.x, z - p.z) < minFromPlayer) continue;
    if (a.pillars.some((pl) => Math.hypot(x - pl.x, z - pl.z) < pl.r + 1.2)) continue;
    return { x, z };
  }
  return { x: -p.x * 0.8, z: -p.z * 0.8 };
}

export function spawnFromQueue(e, a, minFromPlayer = 10) {
  const next = a.queue.shift();
  if (!next) return null;
  const type = ENEMY_TYPES[next.type];
  const { x, z } = type.boss ? { x: a.exit.x, z: a.exit.z - 4 } : spawnPoint(a, minFromPlayer);
  const hp = Math.round(type.hp * (next.elite ? 1.8 : 1) * (a.hpMult || 1));
  const en = {
    id: a.nextId++,
    type,
    elite: next.elite,
    x, z, y: type.flying ? (type.boss ? 1.4 : 1.7) : 0,
    spd: a.speedMult || 1,
    homeX: x, homeZ: z,
    face: angleOf(a.p.x - x, a.p.z - z),
    hp, maxHp: hp,
    radius: type.radius,
    state: 'rise', t: 0, dur: type.rise ? 1.2 : 0.7,
    flash: 0, struck: 0, aggro: false, wander: a.rng.next() * TAU, cd: 0.5 + a.rng.next(),
    patience: 7 + a.rng.next() * 7, // idle this long and they come looking for you anyway
    cx: 0, cz: 0, // a charge's direction
  };
  a.enemies.push(en);
  e._emit('arenaSpawn', { type: type.id, elite: en.elite });
  return en;
}

function tokensInUse(a) {
  let n = 0;
  for (const en of a.enemies) if (en.state === 'windup' || en.state === 'charge') n++;
  return n;
}

function hurtPlayer(e, a, fromX, fromZ, what) {
  const p = a.p;
  if (p.iframe > 0) return false;
  if (a.armor > 0) {
    a.armor--;
    p.iframe = P.hurtIframes * 0.7;
    e.shakeIntensity = 0.3;
    e._spawnRing(p.x, 1.0, p.z, '#9ff7ff');
    e._spawnPopup(`ARMOUR SOAKED IT (${a.armor} LEFT)`, p.x, 2.4, '#9ff7ff', p.z);
    e._emit('hellBlock', { by: what });
    return true;
  }
  e.player.health -= 1;
  e.stats.hullHits += 1;
  p.iframe = P.hurtIframes;
  p.hurt = 0.25;
  p.held = false;
  const ang = angleOf(p.x - fromX, p.z - fromZ);
  p.vx = Math.sin(ang) * 7;
  p.vz = Math.cos(ang) * 7;
  e.shakeIntensity = 0.6;
  e.flashColor = '#ff2b00';
  e.flashAlpha = 0.4;
  e._spawnBurst(p.x, 1.1, p.z, '#ff3a00', 16, 7);
  if (e.player.health <= 0) {
    e.player.health = 0;
    e._triggerCrash({ kind: 'demon' });
    return true;
  }
  e._spawnPopup(`HULL -1 (${e.player.health}/${e.player.maxHealth})`, p.x, 2.4, '#ff9e00', p.z);
  e._emit('hellHurt', { health: e.player.health, maxHealth: e.player.maxHealth, by: what });
  return true;
}

function stepEnemy(e, a, en, dt) {
  const t = en.type;
  const p = a.p;
  en.t += dt;
  if (en.flash > 0) en.flash = Math.max(0, en.flash - dt);
  if (en.struck > 0) en.struck = Math.max(0, en.struck - dt);
  if (en.cd > 0) en.cd -= dt;
  const dx = p.x - en.x;
  const dz = p.z - en.z;
  const dist = Math.hypot(dx, dz);
  const toP = angleOf(dx, dz);
  const turn = (target, rate) => {
    en.face += angDiff(target, en.face) * Math.min(1, dt * rate);
  };
  const spd = en.spd || 1;
  const move = (ax, az, speed) => {
    const l = Math.hypot(ax, az) || 1;
    en.x += (ax / l) * speed * spd * dt;
    en.z += (az / l) * speed * spd * dt;
  };
  if (t.boss && stepBoss(e, a, en, dt, dx, dz, dist, toP, turn, move)) return;
  switch (en.state) {
    case 'rise':
      if (en.t >= en.dur) setState(en, 'idle');
      break;
    case 'idle': {
      // wander near home until you come into range (or a neighbour spots you)
      en.wander += dt * 0.6;
      const hx = en.homeX + Math.sin(en.wander) * 2 - en.x;
      const hz = en.homeZ + Math.cos(en.wander * 0.8) * 2 - en.z;
      if (Math.hypot(hx, hz) > 0.3) {
        move(hx, hz, t.speed * 0.25);
        turn(angleOf(hx, hz), 3);
      }
      if (a.phantomT <= 0 && (dist < t.aggro || en.aggro || en.t > en.patience)) {
        en.aggro = true;
        setState(en, 'chase');
        e._emit('arenaAggro', { type: t.id });
        for (const o of a.enemies) if (o !== en && o.state === 'idle' && Math.hypot(o.x - en.x, o.z - en.z) < 7) o.aggro = true;
      }
      break;
    }
    case 'chase': {
      if (a.phantomT > 0) {
        setState(en, 'idle');
        break;
      }
      turn(toP, 6);
      const tokens = tokensInUse(a) < HELL.attackTokens;
      if (t.ranged) {
        if (dist < t.ranged.keep - 1.5) move(-dx, -dz, t.speed * 0.8);
        else if (dist > t.reach * 0.85) move(dx, dz, t.speed);
        if (dist <= t.reach && tokens && en.cd <= 0 && !blocked(a, en.x, en.z, p.x, p.z)) setState(en, 'windup', t.windup);
      } else if (t.charge && dist > 4 && dist < t.charge.range && tokens && en.cd <= 0) {
        setState(en, 'windup', t.windup);
      } else if (t.blink && dist > 7 && en.cd <= 0) {
        setState(en, 'blink', 0.45);
      } else if (dist > t.reach + 0.4) {
        // close in, sliding round other demons
        let ax = dx;
        let az = dz;
        for (const o of a.enemies) {
          if (o === en || o.state === 'dead') continue;
          const ox = en.x - o.x;
          const oz = en.z - o.z;
          const od = Math.hypot(ox, oz);
          if (od < 1.6 && od > 0.001) {
            ax += (ox / od) * 2.2;
            az += (oz / od) * 2.2;
          }
        }
        move(ax, az, t.speed * (en.elite ? 1.1 : 1));
      } else if (tokens && en.cd <= 0) {
        setState(en, 'windup', t.windup * (en.elite ? 0.85 : 1));
        e._emit('demonWindup', { type: t.id });
      } else {
        // no free token: circle you at a respectful distance
        const side = en.id % 2 ? 1 : -1;
        move(dz * side - dx * 0.4, -dx * side - dz * 0.4, t.speed * 0.5);
      }
      break;
    }
    case 'blink':
      if (en.t >= en.dur) {
        // reappear behind you
        en.x = p.x - Math.sin(p.face) * 2.4;
        en.z = p.z - Math.cos(p.face) * 2.4;
        en.cd = 3;
        setState(en, 'windup', t.windup);
      }
      break;
    case 'windup':
      turn(toP, t.charge ? 8 : 4);
      if (en.t >= en.dur) {
        en.cd = 0.8 + a.rng.next() * 0.8;
        if (t.ranged) {
          const ang = angleOf(dx, dz);
          a.projectiles.push({ x: en.x + Math.sin(ang) * 0.6, z: en.z + Math.cos(ang) * 0.6, y: 1.2, vx: Math.sin(ang) * t.ranged.speed, vz: Math.cos(ang) * t.ranged.speed, ttl: 2.2, from: en.id });
          e._emit('arenaCast');
          setState(en, 'recover', t.recover);
        } else if (t.charge) {
          en.cx = Math.sin(en.face);
          en.cz = Math.cos(en.face);
          setState(en, 'charge', t.charge.range / t.charge.speed);
          e._emit('arenaCharge');
        } else {
          en.struck = 0.3;
          const off = Math.abs(angDiff(toP, en.face));
          if (dist <= t.reach + P.radius + 0.3 && off < 1.2 && !(t.small && p.y > 0.6)) hurtPlayer(e, a, en.x, en.z, t.id);
          else e._emit('demonWhiff', { type: t.id });
          setState(en, 'recover', t.recover);
        }
      }
      break;
    case 'charge':
      en.x += en.cx * t.charge.speed * dt;
      en.z += en.cz * t.charge.speed * dt;
      if (dist < t.reach + P.radius && en.t > 0.05) {
        if (hurtPlayer(e, a, en.x, en.z, t.id)) {
          setState(en, 'recover', t.recover);
          break;
        }
      }
      if (en.t >= en.dur) setState(en, 'recover', t.recover);
      break;
    case 'recover':
      if (en.t >= en.dur) setState(en, 'chase');
      break;
    case 'stagger':
    case 'knock':
      if (en.t >= en.dur) setState(en, 'chase');
      break;
    default:
      break;
  }
  // stay in the arena and out of the pillars
  const r = Math.hypot(en.x, en.z);
  if (r > a.radius - 1) {
    en.x *= (a.radius - 1) / r;
    en.z *= (a.radius - 1) / r;
  }
  for (const pl of a.pillars) {
    const ox = en.x - pl.x;
    const oz = en.z - pl.z;
    const od = Math.hypot(ox, oz);
    if (od < pl.r + en.radius && od > 0.001) {
      en.x = pl.x + (ox / od) * (pl.r + en.radius);
      en.z = pl.z + (oz / od) * (pl.r + en.radius);
    }
  }
}

// ---------------------------------------------------------------- the tick
export function arenaTick(e, a, dt, phase) {
  const p = a.p;
  a.t += dt;
  for (const k of ['freezeT', 'rageT', 'phantomT']) if (a[k] > 0) a[k] = Math.max(0, a[k] - dt);
  if (p.iframe > 0) p.iframe = Math.max(0, p.iframe - dt);
  if (p.hurt > 0) p.hurt = Math.max(0, p.hurt - dt);
  if (p.cd > 0) p.cd = Math.max(0, p.cd - dt);
  if (p.comboT > 0) p.comboT = Math.max(0, p.comboT - dt);
  if (p.swing) {
    p.swing.t += dt;
    if (p.swing.t > 0.55) p.swing = null;
  }
  if (p.held) {
    p.holdT += dt;
    if (p.holdT > 1.1) {
      p.held = false;
      attack(e, a, true);
    }
  }

  // movement
  if (p.state === 'slide') {
    p.st -= dt;
    p.x += p.sdx * P.slideSpeed * dt;
    p.z += p.sdz * P.slideSpeed * dt;
    p.vx = p.sdx * P.slideSpeed * 0.4;
    p.vz = p.sdz * P.slideSpeed * 0.4;
    if (p.st <= 0) p.state = 'free';
  } else {
    const swingSlow = p.swing && p.swing.t < 0.22 ? 0.35 : 1;
    const hurtSlow = p.hurt > 0 ? 0 : 1;
    const tx = p.sx * P.speed * p.mag * swingSlow * hurtSlow;
    const tz = p.sz * P.speed * p.mag * swingSlow * hurtSlow;
    const k = 1 - Math.exp(-(p.hurt > 0 ? 3 : 14) * dt);
    p.vx += (tx - p.vx) * k;
    p.vz += (tz - p.vz) * k;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    if (p.aim !== null && p.aim !== undefined) p.face += angDiff(p.aim, p.face) * Math.min(1, dt * 18);
    else if (p.mag > 0 && !(p.swing && p.swing.t < 0.3)) p.face += angDiff(angleOf(p.sx, p.sz), p.face) * Math.min(1, dt * 14);
  }
  if (p.y > 0 || p.vy > 0) {
    p.vy -= P.gravity * dt;
    p.y += p.vy * dt;
    if (p.y <= 0) {
      p.y = 0;
      p.vy = 0;
      if (p.airAttack) {
        p.airAttack = false;
        slam(e, a);
      }
      e._emit('arenaLand');
    }
  }
  const pr = Math.hypot(p.x, p.z);
  if (pr > a.radius - 0.6) {
    p.x *= (a.radius - 0.6) / pr;
    p.z *= (a.radius - 0.6) / pr;
  }
  for (const pl of a.pillars) {
    const ox = p.x - pl.x;
    const oz = p.z - pl.z;
    const od = Math.hypot(ox, oz);
    if (od < pl.r + P.radius && od > 0.001) {
      p.x = pl.x + (ox / od) * (pl.r + P.radius);
      p.z = pl.z + (oz / od) * (pl.r + P.radius);
    }
  }

  // enemies (frozen in place by FREEZE TIME)
  if (phase === 'fight' || phase === 'intro') {
    const fieldCount = a.enemies.filter((en) => en.state !== 'dead').length;
    if (a.queue.length && fieldCount < HELL.onField && phase === 'fight') spawnFromQueue(e, a);
  }
  if (a.freezeT <= 0) {
    for (const en of a.enemies) {
      if (en.state === 'dead') {
        en.t += dt;
        continue;
      }
      stepEnemy(e, a, en, dt);
      if (e.state !== 'playing') return;
    }
    // enemy fire bolts
    for (let i = a.projectiles.length - 1; i >= 0; i--) {
      const b = a.projectiles[i];
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.ttl -= dt;
      let gone = b.ttl <= 0 || a.pillars.some((pl) => Math.hypot(b.x - pl.x, b.z - pl.z) < pl.r);
      if (!gone && Math.hypot(b.x - p.x, b.z - p.z) < 0.7 && p.y < 0.9) {
        gone = hurtPlayer(e, a, b.x - b.vx, b.z - b.vz, 'bolt') || p.iframe > 0;
        if (e.state !== 'playing') return;
      }
      if (gone) a.projectiles.splice(i, 1);
    }
  } else {
    for (const en of a.enemies) if (en.flash > 0) en.flash = Math.max(0, en.flash - dt);
  }
  // clear out the fallen
  for (let i = a.enemies.length - 1; i >= 0; i--) if (a.enemies[i].state === 'dead' && a.enemies[i].t > 1.4) a.enemies.splice(i, 1);

  // pick-ups
  for (let i = a.drops.length - 1; i >= 0; i--) {
    const d = a.drops[i];
    d.t += dt;
    if (Math.hypot(d.x - p.x, d.z - p.z) > 1.3) continue;
    if (d.kind === 'weapon') {
      // a boss's weapon, fully upgraded, yours until the end of this climb
      if (e.tower) e.tower.weapon = d.weapon;
      a.weapon = upgradedWeapon(d.weapon, WEAPON_CAPS[d.weapon]);
      e._spawnPopup(`${a.weapon.name} (MAXED) FOR THIS CLIMB`, p.x, 2.4, a.weapon.color, p.z);
    } else if (d.kind === 'cell') {
      e.player.health = Math.min(e.player.maxHealth, e.player.health + 1);
      e._spawnPopup('+1 HULL', p.x, 2.4, '#39ff14', p.z);
    } else {
      const inv = e.hellItems || (e.hellItems = []);
      if (inv.length >= HELL_SLOTS) continue; // full: leave it for later
      inv.push(d.power);
      e._spawnPopup(HELL_POWERS[d.power].name, p.x, 2.4, HELL_POWERS[d.power].color, p.z);
    }
    e._emit('arenaPickup', { kind: d.kind });
    a.drops.splice(i, 1);
  }

  if (a.waves && a.waves.length && !a.queue.length && !a.enemies.some((en) => en.state !== 'dead')) {
    a.waveBreak += dt;
    if (a.waveBreak >= TOWER.breatherSeconds) {
      a.waveBreak = 0;
      a.queue = a.waves.shift();
      a.waveIndex++;
      e._emit('towerWave', { wave: a.waveIndex + 1 });
    }
  }
  if (!a.exitOpen && a.kills >= a.total && !a.queue.length && !(a.waves && a.waves.length)) {
    a.exitOpen = true;
    e._emit('underworldWin', { kills: a.kills });
  }
}

/** Bosses: a ground slam (jump it), a fire volley, and the Maw calls imps up. Returns true when it handled the tick. */
function stepBoss(e, a, en, dt, dx, dz, dist, toP, turn, move) {
  const t = en.type;
  const p = a.p;
  if (en.state === 'chase') {
    turn(toP, 3);
    if (dist > 4.5) move(dx, dz, t.speed);
    else if (dist < 2.6) move(-dx, -dz, t.speed * 0.5);
    if (en.cd <= 0) {
      en.pattern = dist < 5.5 ? 'slam' : a.rng.chance(0.65) ? 'volley' : 'slam';
      en.attacks = (en.attacks || 0) + 1;
      setState(en, 'windup', t.windup / Math.sqrt(en.spd || 1));
      e._emit('bossWindup', { type: t.id, pattern: en.pattern });
    }
    return true;
  }
  if (en.state === 'windup') {
    turn(toP, 4);
    if (en.t >= en.dur) {
      en.cd = 1.2 + a.rng.next() * 0.8;
      en.struck = 0.4;
      if (en.pattern === 'slam') {
        e._spawnRing(en.x, 0.2, en.z, '#ff3a00');
        e.shakeIntensity = Math.max(e.shakeIntensity, 0.6);
        if (dist < 4.4 + P.radius && p.y < 0.6) hurtPlayer(e, a, en.x, en.z, t.id);
        e._emit('arenaSlam', { boss: true });
      } else {
        const n = t.id === 'maw' ? 7 : 5;
        for (let i = 0; i < n; i++) {
          const ang = toP + (i - (n - 1) / 2) * 0.18;
          a.projectiles.push({ x: en.x + Math.sin(ang), z: en.z + Math.cos(ang), y: 1.2, vx: Math.sin(ang) * 11, vz: Math.cos(ang) * 11, ttl: 2.6, from: en.id });
        }
        e._emit('arenaCast');
      }
      if (t.id === 'maw' && en.attacks % 3 === 0) {
        // the Maw calls two imps up from the floor
        for (let i = 0; i < 2; i++) {
          a.queue.push({ type: 'imp', elite: true });
          a.total++;
        }
      }
      setState(en, 'recover', t.recover);
    }
    return true;
  }
  return false;
}

export function arenaDone(a) {
  return a.exitOpen && Math.hypot(a.p.x - a.exit.x, a.p.z - a.exit.z) < 2.4;
}
