import { ESCALATION, LANES, OBSTACLE_SPECS, PHASE, laneToX } from './config.js';

let nextEntityId = 1;
let lethalBag = [];

export function resetPatternIds() {
  nextEntityId = 1;
  lethalBag = [];
}

/**
 * Guarantees an exact 8-out-of-10 lethal distribution (8 instant-kill, 2 hull-damage)
 * across every 10 solid hazards without long random streaks.
 */
function nextLethalFlag(rng) {
  if (lethalBag.length === 0) {
    lethalBag = [true, true, true, true, true, true, true, true, false, false];
    for (let i = lethalBag.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      const tmp = lethalBag[i];
      lethalBag[i] = lethalBag[j];
      lethalBag[j] = tmp;
    }
  }
  return lethalBag.pop();
}

function makeObstacle(kind, lane, z, rng, extra = {}) {
  const spec = OBSTACLE_SPECS[kind];
  const isHazard = kind !== 'boostPad';
  return {
    id: nextEntityId++,
    kind,
    lane,
    x: laneToX(lane),
    yOffset: 0,
    z,
    width: spec.width,
    depth: spec.depth,
    height: spec.height,
    bottomY: spec.bottomY,
    lethal: isHazard ? nextLethalFlag(rng) : false,
    passed: false,
    nearMissed: false,
    shattered: false,
    triggered: false,
    // Escalation motion metadata
    moveType: 'static', // 'static' | 'glide' | 'rearrange' | 'hand'
    ...extra,
  };
}

function makeShard(lane, z, y = 0.72) {
  return {
    id: nextEntityId++,
    kind: 'shard',
    lane,
    x: laneToX(lane),
    y,
    z,
    collected: false,
  };
}

function makePowerup(kind, lane, z) {
  return {
    id: nextEntityId++,
    kind, // 'shield' | 'magnet' | 'chrono' | 'multiplier' | 'ghost' | 'repair'
    lane,
    x: laneToX(lane),
    y: 1.05,
    z,
    collected: false,
  };
}

function addShardLine(collectibles, lane, startZ, count, spacing = 3.2, y = 0.72) {
  for (let i = 0; i < count; i++) {
    collectibles.push(makeShard(lane, startZ + i * spacing, y));
  }
}

function addShardJumpArc(collectibles, lane, centerZ, count = 5, span = 10, peakY = 2.45) {
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const offset = (t - 0.5) * span;
    const arc = 4 * t * (1 - t);
    const y = 0.75 + arc * (peakY - 0.75);
    collectibles.push(makeShard(lane, centerZ + offset, y));
  }
}

function randomPhase(rng) {
  return rng.chance(0.5) ? PHASE.CYAN : PHASE.MAGENTA;
}

function otherPhase(phase) {
  return phase === PHASE.CYAN ? PHASE.MAGENTA : PHASE.CYAN;
}

function pickPowerupKind(rng, needsHealth) {
  if (needsHealth && rng.chance(0.32)) return 'repair';
  return rng.pick(['shield', 'magnet', 'chrono', 'multiplier', 'ghost', 'repair']);
}

/**
 * Generates a guaranteed-solvable wave with escalating world behaviors:
 *  - < 350m: static
 *  - 350m+: moving/gliding obstacles
 *  - 750m+: self-rearranging waves (telegraphed lane swap)
 *  - 1200m+: Phantom Hand physically grabbing & rearranging obstacles in 3D!
 */
export function generateWave({
  rng,
  baseZ,
  speed,
  sectorId,
  waveIndex,
  prevSafeLane = 0,
  distanceMeters = 0,
  needsHealth = false,
}) {
  const obstacles = [];
  const collectibles = [];
  let phantomHand = null;

  // Scale beat distance smoothly with velocity all the way up to 350 km/h!
  const beat = Math.max(15.5, speed * 0.54);

  const pool = [
    'singlePillarLine',
    'twinPillarsGap',
    'lowBarrierJump',
    'slalomPillars',
    'overheadBeamDuck',
    'barrierAndPillar',
    'boostCorridor',
  ];

  if (sectorId >= 2 || distanceMeters >= 240) {
    pool.push('phaseWallFull', 'phaseSplitChoice', 'phaseAndPillar', 'jumpThenDuck');
  }
  if (sectorId >= 3 || distanceMeters >= 520) {
    pool.push('droneSweep', 'chasmBridge', 'doublePhaseSequence', 'chasmJumpArc');
  }
  if (sectorId >= 4 || distanceMeters >= 900) {
    pool.push('gauntletMix', 'phaseWallFull', 'droneSweep', 'boostCorridor');
  }

  let patternId;
  if (waveIndex === 0) {
    patternId = 'singlePillarLine';
  } else if (waveIndex === 1) {
    patternId = 'lowBarrierJump';
  } else if (waveIndex === 2) {
    patternId = 'boostCorridor';
  } else if (waveIndex === 3) {
    patternId = 'overheadBeamDuck';
  } else {
    patternId = rng.pick(pool);
  }

  const reachableLanes = LANES.filter((l) => Math.abs(l - prevSafeLane) <= 1);
  const safeLane = rng.pick(reachableLanes);
  let exitLane = safeLane;
  let length = beat * 1.35;

  switch (patternId) {
    case 'singlePillarLine': {
      const blocked = rng.pick(LANES.filter((l) => l !== safeLane));
      obstacles.push(makeObstacle('pillar', blocked, baseZ, rng));
      addShardLine(collectibles, safeLane, baseZ - 4, 4, 3.0);
      length = beat * 1.15;
      break;
    }

    case 'twinPillarsGap': {
      for (const lane of LANES) {
        if (lane !== safeLane) {
          obstacles.push(makeObstacle('pillar', lane, baseZ, rng));
        }
      }
      addShardLine(collectibles, safeLane, baseZ - 3, 4, 2.8);
      length = beat * 1.25;
      break;
    }

    case 'boostCorridor': {
      const blocked = rng.pick(LANES.filter((l) => l !== safeLane));
      obstacles.push(makeObstacle('pillar', blocked, baseZ, rng));
      obstacles.push(makeObstacle('boostPad', safeLane, baseZ, rng));
      addShardLine(collectibles, safeLane, baseZ + 4, 5, 2.8);
      length = beat * 1.35;
      break;
    }

    case 'lowBarrierJump': {
      for (const lane of LANES) {
        obstacles.push(makeObstacle('barrier', lane, baseZ, rng));
      }
      addShardJumpArc(collectibles, safeLane, baseZ, 5, 11, 2.4);
      length = beat * 1.35;
      break;
    }

    case 'overheadBeamDuck': {
      for (const lane of LANES) {
        obstacles.push(makeObstacle('beam', lane, baseZ, rng));
      }
      addShardLine(collectibles, safeLane, baseZ - 4, 4, 2.8, 0.45);
      length = beat * 1.35;
      break;
    }

    case 'barrierAndPillar': {
      const pillarLane = rng.pick(LANES.filter((l) => l !== safeLane));
      const barrierLane = safeLane;
      const openLane = LANES.find((l) => l !== pillarLane && l !== barrierLane);
      obstacles.push(makeObstacle('pillar', pillarLane, baseZ, rng));
      obstacles.push(makeObstacle('barrier', barrierLane, baseZ, rng));
      addShardJumpArc(collectibles, barrierLane, baseZ, 3, 7, 2.3);
      addShardLine(collectibles, openLane, baseZ - 2, 2, 3.0);
      exitLane = openLane;
      length = beat * 1.3;
      break;
    }

    case 'slalomPillars': {
      const startSide = safeLane === 1 ? 1 : -1;
      const midLane = 0;
      const endSide = -startSide;
      for (const l of LANES) {
        if (l !== startSide) obstacles.push(makeObstacle('pillar', l, baseZ, rng));
      }
      const z2 = baseZ + beat * 0.98;
      obstacles.push(makeObstacle('pillar', -1, z2, rng));
      obstacles.push(makeObstacle('pillar', 1, z2, rng));
      const z3 = baseZ + beat * 1.96;
      for (const l of LANES) {
        if (l !== endSide) obstacles.push(makeObstacle('pillar', l, z3, rng));
      }
      addShardLine(collectibles, startSide, baseZ - 2, 2, 3.0);
      addShardLine(collectibles, midLane, z2 - 2, 2, 3.0);
      addShardLine(collectibles, endSide, z3 - 2, 2, 3.0);
      exitLane = endSide;
      length = beat * 3.0;
      break;
    }

    case 'phaseWallFull': {
      const phase = randomPhase(rng);
      for (const lane of LANES) {
        obstacles.push(makeObstacle('phaseGate', lane, baseZ, rng, { phase }));
      }
      addShardLine(collectibles, safeLane, baseZ + 3, 3, 3.0);
      length = beat * 1.45;
      break;
    }

    case 'phaseSplitChoice': {
      const phaseA = randomPhase(rng);
      const phaseB = otherPhase(phaseA);
      obstacles.push(makeObstacle('phaseGate', -1, baseZ, rng, { phase: phaseA }));
      obstacles.push(makeObstacle('pillar', 0, baseZ, rng));
      obstacles.push(makeObstacle('phaseGate', 1, baseZ, rng, { phase: phaseB }));
      const chosen = safeLane === 1 ? 1 : -1;
      addShardLine(collectibles, chosen, baseZ + 3, 3, 2.8);
      exitLane = chosen;
      length = beat * 1.45;
      break;
    }

    case 'phaseAndPillar': {
      const phase = randomPhase(rng);
      const pillarLane = rng.pick(LANES.filter((l) => l !== safeLane));
      const gateLane = safeLane;
      obstacles.push(makeObstacle('pillar', pillarLane, baseZ, rng));
      obstacles.push(makeObstacle('phaseGate', gateLane, baseZ, rng, { phase }));
      addShardLine(collectibles, gateLane, baseZ + 2, 3, 3.0);
      length = beat * 1.35;
      break;
    }

    case 'jumpThenDuck': {
      for (const lane of LANES) {
        obstacles.push(makeObstacle('barrier', lane, baseZ, rng));
      }
      const z2 = baseZ + beat * 1.18;
      for (const lane of LANES) {
        obstacles.push(makeObstacle('beam', lane, z2, rng));
      }
      addShardJumpArc(collectibles, safeLane, baseZ, 3, 8, 2.35);
      addShardLine(collectibles, safeLane, z2 - 2, 3, 2.6, 0.45);
      length = beat * 2.4;
      break;
    }

    case 'droneSweep': {
      const sweepDir = rng.chance(0.5) ? 1 : -1;
      const droneCenter = sweepDir * 0.5;
      const clearLane = -sweepDir;
      obstacles.push(
        makeObstacle('drone', droneCenter, baseZ, rng, {
          baseX: droneCenter * 2.45,
          sweepAmp: 1.22,
          sweepFreq: 2.3 + rng.range(0, 0.8),
          sweepPhase: rng.range(0, Math.PI * 2),
        })
      );
      addShardLine(collectibles, clearLane, baseZ - 3, 4, 2.8);
      exitLane = clearLane;
      length = beat * 1.45;
      break;
    }

    case 'chasmBridge': {
      for (const lane of LANES) {
        if (lane !== safeLane) {
          obstacles.push(makeObstacle('gap', lane, baseZ, rng));
        }
      }
      addShardLine(collectibles, safeLane, baseZ - 3, 4, 2.8);
      length = beat * 1.5;
      break;
    }

    case 'chasmJumpArc': {
      obstacles.push(makeObstacle('gap', safeLane, baseZ, rng));
      const altPillar = rng.pick(LANES.filter((l) => l !== safeLane));
      obstacles.push(makeObstacle('pillar', altPillar, baseZ, rng));
      addShardJumpArc(collectibles, safeLane, baseZ, 5, 11, 2.5);
      length = beat * 1.5;
      break;
    }

    case 'doublePhaseSequence': {
      const p1 = randomPhase(rng);
      const p2 = otherPhase(p1);
      for (const lane of LANES) {
        obstacles.push(makeObstacle('phaseGate', lane, baseZ, rng, { phase: p1 }));
      }
      const z2 = baseZ + beat * 1.28;
      for (const lane of LANES) {
        obstacles.push(makeObstacle('phaseGate', lane, z2, rng, { phase: p2 }));
      }
      addShardLine(collectibles, safeLane, baseZ + 3, 3, 3.0);
      length = beat * 2.6;
      break;
    }

    case 'gauntletMix':
    default: {
      const pillarLane = rng.pick(LANES.filter((l) => l !== safeLane));
      for (const lane of LANES) {
        if (lane === pillarLane) {
          obstacles.push(makeObstacle('pillar', lane, baseZ, rng));
        } else {
          obstacles.push(makeObstacle('beam', lane, baseZ, rng));
        }
      }
      const z2 = baseZ + beat * 1.18;
      const phase = randomPhase(rng);
      for (const lane of LANES) {
        obstacles.push(makeObstacle('phaseGate', lane, z2, rng, { phase }));
      }
      addShardLine(collectibles, safeLane, baseZ - 2, 3, 2.8, 0.45);
      length = beat * 2.45;
      break;
    }
  }

  // --- Apply Living-World Escalation Stages (350m Moving -> 750m Rearranging -> 1200m Phantom Hand!) ---
  const frontSlicePillars = obstacles.filter(
    (o) => o.kind === 'pillar' && Math.abs(o.z - baseZ) < 1.5
  );

  // Stage 4 (1200m+): Phantom Hand descends and physically rearranges the front slice!
  if (
    distanceMeters >= ESCALATION.phantomHandStartMeters &&
    frontSlicePillars.length >= 1 &&
    frontSlicePillars.length <= 2 &&
    rng.chance(0.55)
  ) {
    const newSafe = rng.pick(LANES.filter((l) => l !== safeLane));
    const targetLanes = LANES.filter((l) => l !== newSafe).slice(0, frontSlicePillars.length);
    const triggerZ = Math.min(110, Math.max(70, speed * 1.45));
    const finishZ = Math.min(54, Math.max(34, speed * 0.72));

    frontSlicePillars.forEach((obs, i) => {
      obs.moveType = 'hand';
      obs.startX = obs.x;
      obs.targetLane = targetLanes[i];
      obs.targetX = laneToX(targetLanes[i]);
      obs.rearrangeTriggerZ = triggerZ;
      obs.rearrangeFinishZ = finishZ;
      obs.rearrangeProgress = 0;
    });
    exitLane = newSafe;
    phantomHand = {
      id: nextEntityId++,
      obstacleIds: frontSlicePillars.map((o) => o.id),
      anchorZ: baseZ,
      triggerZ: triggerZ + 12,
      finishZ,
      side: rng.chance(0.5) ? 1 : -1,
      alpha: 0,
      progress: 0,
      done: false,
    };
  }
  // Stage 3 (750m+): Self-rearranging obstacles telegraph & snap to new lanes!
  else if (
    distanceMeters >= ESCALATION.rearrangeStartMeters &&
    frontSlicePillars.length >= 1 &&
    frontSlicePillars.length <= 2 &&
    rng.chance(0.48)
  ) {
    const newSafe = rng.pick(LANES.filter((l) => l !== safeLane));
    const targetLanes = LANES.filter((l) => l !== newSafe).slice(0, frontSlicePillars.length);
    const triggerZ = Math.min(98, Math.max(62, speed * 1.28));
    const finishZ = Math.min(48, Math.max(30, speed * 0.64));

    frontSlicePillars.forEach((obs, i) => {
      obs.moveType = 'rearrange';
      obs.startX = obs.x;
      obs.targetLane = targetLanes[i];
      obs.targetX = laneToX(targetLanes[i]);
      obs.rearrangeTriggerZ = triggerZ;
      obs.rearrangeFinishZ = finishZ;
      obs.rearrangeProgress = 0;
    });
    exitLane = newSafe;
  }
  // Stage 2 (350m+): Individual pillars begin gliding smoothly between two lanes!
  else if (
    distanceMeters >= ESCALATION.movingStartMeters &&
    frontSlicePillars.length === 1 &&
    rng.chance(0.55)
  ) {
    const obs = frontSlicePillars[0];
    const partnerLane = obs.lane === 0 ? (rng.chance(0.5) ? -1 : 1) : 0;
    const midX = (laneToX(obs.lane) + laneToX(partnerLane)) * 0.5;
    obs.moveType = 'glide';
    obs.baseX = midX;
    obs.glideAmp = Math.abs(laneToX(obs.lane) - laneToX(partnerLane)) * 0.5;
    obs.glideFreq = 1.65 + rng.range(0, 0.75);
    obs.glidePhase = rng.range(0, Math.PI * 2);
  }

  // Spawn 1 of 6 Power-Ups periodically
  if (waveIndex > 1 && waveIndex % 5 === 0) {
    const pKind = pickPowerupKind(rng, needsHealth);
    const pLane = rng.pick(LANES);
    collectibles.push(makePowerup(pKind, pLane, baseZ + length * 0.48));
  }

  return {
    patternId,
    obstacles,
    collectibles,
    phantomHand,
    length,
    exitLane,
  };
}
