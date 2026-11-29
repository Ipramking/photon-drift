import {
  LANES,
  OBSTACLE_SPECS,
  PHASE,
  TIMELINE_METERS,
  beatSecondsAtDistance,
  laneToX,
  minutesToMeters,
  RUN_TIMELINE,
  TRAP_SPACING_SECONDS,
  TRAP_TYPES,
  getEncounterWindow,
} from './config.js';

let nextEntityId = 1;

export function resetPatternIds() {
  nextEntityId = 1;
}

// Path guarantee (GAME-DESIGN §3, AUDIT B11): time a player needs to react and
// to cross one lane. Gaps are measured as if the player were 15% faster than the
// nominal speed (boost pads), so a guarantee still holds while boosting.
export const REACTION_SECONDS = 0.35;
export const LANE_CHANGE_SECONDS = 0.18;
const SPEED_MARGIN = 1.15;

function makeObstacle(kind, lane, z, extra = {}) {
  const spec = OBSTACLE_SPECS[kind];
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
    // Every hit costs 1 hull cell; only chasms end the run outright (GAME-DESIGN §1).
    lethal: kind === 'gap',
    passed: false,
    nearMissed: false,
    shattered: false,
    triggered: false,
    moveType: 'static', // 'static' | 'glide' | 'rearrange' | 'hand'
    motionPhase: 0,
    ...extra,
  };
}

function makeTrain(lane, nearZ, length, extra = {}) {
  return makeObstacle('train', lane, nearZ + length / 2, { depth: length, ...extra });
}

/**
 * Rows for long obstacles: one row at every start and end, each listing the lanes that are
 * really blocked there (a short train ending early frees its lane for the next wave).
 */
function spanRows(spans) {
  const edges = [...new Set(spans.flatMap((sp) => [sp.from, sp.to]))].sort((a, b) => a - b);
  return edges.map((offset) => ({
    offset,
    solid: [...new Set(spans.filter((sp) => sp.from <= offset + 0.01 && sp.to >= offset - 0.01).map((sp) => sp.lane))],
  }));
}

function makeShard(lane, z, y = 0.72) {
  return { id: nextEntityId++, kind: 'shard', lane, x: laneToX(lane), y, z, collected: false };
}

function makePowerup(kind, lane, z) {
  // kind: 'shield' | 'magnet' | 'chrono' | 'multiplier' | 'ghost' | 'repair'
  return { id: nextEntityId++, kind, lane, x: laneToX(lane), y: 1.05, z, collected: false };
}

function addShardLine(collectibles, lane, startZ, count, spacing = 3.2, y = 0.72) {
  for (let i = 0; i < count; i++) collectibles.push(makeShard(lane, startZ + i * spacing, y));
}

function addShardJumpArc(collectibles, lane, centerZ, count = 5, span = 10, peakY = 2.45) {
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const arc = 4 * t * (1 - t);
    collectibles.push(makeShard(lane, centerZ + (t - 0.5) * span, 0.75 + arc * (peakY - 0.75)));
  }
}

function randomPhase(rng) {
  return rng.chance(0.5) ? PHASE.CYAN : PHASE.MAGENTA;
}

function otherPhase(phase) {
  return phase === PHASE.CYAN ? PHASE.MAGENTA : PHASE.CYAN;
}

const without = (lanes, ...drop) => lanes.filter((l) => !drop.includes(l));
const sideLanes = (lanes) => lanes.filter((l) => l !== 0);

/**
 * Pattern builders. Each receives ctx = { rng, baseZ, beat, allowed } where
 * `allowed` lists lanes the player can certainly reach for the first row, and
 * returns null when the pattern can't be made fair from here.
 * Rows record which lanes are SOLID (dodge-only); everything else is passable
 * by jumping, sliding, phasing or simply being free.
 */
const PATTERNS = {
  singlePillarLine(ctx) {
    const safe = ctx.rng.pick(ctx.allowed);
    const blocked = ctx.rng.pick(without(LANES, safe));
    return {
      obstacles: [makeObstacle('pillar', blocked, ctx.baseZ)],
      shards: (c) => addShardLine(c, safe, ctx.baseZ - 4, 4, 3.0),
      rows: [{ offset: 0, solid: [blocked] }],
      length: ctx.beat * 1.15,
      safe,
    };
  },

  twinPillarsGap(ctx) {
    const safe = ctx.rng.pick(ctx.allowed);
    const solid = without(LANES, safe);
    return {
      obstacles: solid.map((l) => makeObstacle('pillar', l, ctx.baseZ)),
      shards: (c) => addShardLine(c, safe, ctx.baseZ - 3, 4, 2.8),
      rows: [{ offset: 0, solid }],
      length: ctx.beat * 1.25,
      safe,
    };
  },

  boostCorridor(ctx) {
    const safe = ctx.rng.pick(ctx.allowed);
    const blocked = ctx.rng.pick(without(LANES, safe));
    return {
      obstacles: [makeObstacle('pillar', blocked, ctx.baseZ), makeObstacle('boostPad', safe, ctx.baseZ)],
      shards: (c) => addShardLine(c, safe, ctx.baseZ + 4, 5, 2.8),
      rows: [{ offset: 0, solid: [blocked] }],
      length: ctx.beat * 1.35,
      safe,
    };
  },

  lowBarrierJump(ctx) {
    const safe = ctx.rng.pick(ctx.allowed);
    return {
      obstacles: LANES.map((l) => makeObstacle('barrier', l, ctx.baseZ)),
      shards: (c) => addShardJumpArc(c, safe, ctx.baseZ, 5, 11, 2.4),
      rows: [{ offset: 0, solid: [] }],
      length: ctx.beat * 1.35,
      safe,
    };
  },

  overheadBeamDuck(ctx) {
    const safe = ctx.rng.pick(ctx.allowed);
    return {
      obstacles: LANES.map((l) => makeObstacle('beam', l, ctx.baseZ)),
      shards: (c) => addShardLine(c, safe, ctx.baseZ - 4, 4, 2.8, 0.45),
      rows: [{ offset: 0, solid: [] }],
      length: ctx.beat * 1.35,
      safe,
    };
  },

  barrierAndPillar(ctx) {
    const barrierLane = ctx.rng.pick(ctx.allowed);
    const pillarLane = ctx.rng.pick(without(LANES, barrierLane));
    const openLane = without(LANES, barrierLane, pillarLane)[0];
    return {
      obstacles: [makeObstacle('pillar', pillarLane, ctx.baseZ), makeObstacle('barrier', barrierLane, ctx.baseZ)],
      shards: (c) => {
        addShardJumpArc(c, barrierLane, ctx.baseZ, 3, 7, 2.3);
        addShardLine(c, openLane, ctx.baseZ - 2, 2, 3.0);
      },
      rows: [{ offset: 0, solid: [pillarLane] }],
      length: ctx.beat * 1.3,
      safe: barrierLane,
    };
  },

  slalomPillars(ctx) {
    const starts = sideLanes(ctx.allowed);
    if (starts.length === 0) return null;
    const startSide = ctx.rng.pick(starts);
    const endSide = -startSide;
    const z2 = ctx.baseZ + ctx.beat * 1.15;
    const z3 = ctx.baseZ + ctx.beat * 2.3;
    return {
      obstacles: [
        ...without(LANES, startSide).map((l) => makeObstacle('pillar', l, ctx.baseZ)),
        makeObstacle('pillar', -1, z2),
        makeObstacle('pillar', 1, z2),
        ...without(LANES, endSide).map((l) => makeObstacle('pillar', l, z3)),
      ],
      shards: (c) => {
        addShardLine(c, startSide, ctx.baseZ - 2, 2, 3.0);
        addShardLine(c, 0, z2 - 2, 2, 3.0);
        addShardLine(c, endSide, z3 - 2, 2, 3.0);
      },
      rows: [
        { offset: 0, solid: without(LANES, startSide) },
        { offset: ctx.beat * 1.15, solid: [-1, 1] },
        { offset: ctx.beat * 2.3, solid: without(LANES, endSide) },
      ],
      length: ctx.beat * 3.45,
      safe: startSide,
    };
  },

  jumpThenDuck(ctx) {
    const safe = ctx.rng.pick(ctx.allowed);
    const z2 = ctx.baseZ + ctx.beat * 1.18;
    return {
      obstacles: [...LANES.map((l) => makeObstacle('barrier', l, ctx.baseZ)), ...LANES.map((l) => makeObstacle('beam', l, z2))],
      shards: (c) => {
        addShardJumpArc(c, safe, ctx.baseZ, 3, 8, 2.35);
        addShardLine(c, safe, z2 - 2, 3, 2.6, 0.45);
      },
      rows: [
        { offset: 0, solid: [] },
        { offset: ctx.beat * 1.18, solid: [] },
      ],
      length: ctx.beat * 2.4,
      safe,
    };
  },

  chasmBridge(ctx) {
    const safe = ctx.rng.pick(ctx.allowed);
    return {
      obstacles: without(LANES, safe).map((l) => makeObstacle('gap', l, ctx.baseZ)),
      shards: (c) => addShardLine(c, safe, ctx.baseZ - 3, 4, 2.8),
      // Chasms are fatal, so for fairness the bridge lane must be reachable and
      // the chasm lanes count as solid.
      rows: [{ offset: 0, solid: without(LANES, safe) }],
      length: ctx.beat * 1.5,
      safe,
    };
  },

  roadCollapse(ctx) {
    // M9 (§15.1): the neon road breaks into slabs. In each row one or two lanes crack, glow
    // and fall away ~0.8 s before you reach them; jump the hole or move to a slab that holds.
    // Fair from ANY slab you could be on: every free slab of a row has a free slab within one
    // lane in the next row (rows are >= 0.54 s apart, enough for one lane change).
    const count = ctx.rng.int(3, 4);
    const spacing = Math.max(ctx.beat * 0.9, ctx.speed * 0.62);
    const obstacles = [];
    const rows = [];
    const path = [];
    let prevFree = null;
    for (let r = 0; r < count; r++) {
      const options = [...LANES.map((l) => [l]), ...LANES.map((keep) => without(LANES, keep))];
      const valid = options.filter((drop) => {
        const free = without(LANES, ...drop);
        if (r === 0) return drop.length === 1 ? free.some((l) => ctx.allowed.includes(l)) : ctx.allowed.includes(free[0]);
        return prevFree.every((f) => free.some((l) => Math.abs(l - f) <= 1));
      });
      const doubles = valid.filter((d) => d.length === 2);
      const singles = valid.filter((d) => d.length === 1);
      const drop = doubles.length && ctx.rng.chance(0.45) ? ctx.rng.pick(doubles) : ctx.rng.pick(singles);
      const free = without(LANES, ...drop);
      const from = r === 0 ? null : path[r - 1];
      const lane = r === 0 ? ctx.rng.pick(free.filter((l) => ctx.allowed.includes(l))) : free.reduce((best, l) => (Math.abs(l - from) < Math.abs(best - from) ? l : best), free[0]);
      path.push(lane);
      for (const l of drop) obstacles.push(makeObstacle('gap', l, ctx.baseZ + r * spacing, { collapse: true, dropped: false, crack: 0, dropT: 0, depth: 6 }));
      rows.push({ offset: r * spacing, solid: drop });
      prevFree = free;
    }
    return {
      obstacles,
      shards: (c) => path.forEach((l, r) => addShardLine(c, l, ctx.baseZ + r * spacing - 3, 2, 2.6)),
      rows,
      length: (count - 1) * spacing + ctx.beat * 1.6,
      safe: path[path.length - 1],
    };
  },

  chasmJumpArc(ctx) {
    // The chasm sits in a lane you can reach; jump it, or take the free third lane.
    const gapLane = ctx.rng.pick(ctx.allowed);
    const pillarLane = ctx.rng.pick(without(LANES, gapLane));
    const freeLane = without(LANES, gapLane, pillarLane)[0];
    if (!ctx.allowed.includes(freeLane)) return null;
    return {
      obstacles: [makeObstacle('gap', gapLane, ctx.baseZ), makeObstacle('pillar', pillarLane, ctx.baseZ)],
      shards: (c) => addShardJumpArc(c, gapLane, ctx.baseZ, 5, 11, 2.5),
      rows: [{ offset: 0, solid: [pillarLane, gapLane] }],
      length: ctx.beat * 1.5,
      safe: freeLane,
    };
  },

  phaseAndPillar(ctx) {
    const gateLane = ctx.rng.pick(ctx.allowed);
    const pillarLane = ctx.rng.pick(without(LANES, gateLane));
    return {
      obstacles: [
        makeObstacle('pillar', pillarLane, ctx.baseZ),
        makeObstacle('phaseGate', gateLane, ctx.baseZ, { phase: randomPhase(ctx.rng) }),
      ],
      shards: (c) => addShardLine(c, gateLane, ctx.baseZ + 2, 3, 3.0),
      rows: [{ offset: 0, solid: [pillarLane] }],
      length: ctx.beat * 1.35,
      safe: gateLane,
    };
  },

  phaseSplitChoice(ctx) {
    const sides = sideLanes(ctx.allowed);
    if (sides.length === 0) return null;
    const phaseA = randomPhase(ctx.rng);
    const chosen = ctx.rng.pick(sides);
    return {
      obstacles: [
        makeObstacle('phaseGate', -1, ctx.baseZ, { phase: phaseA }),
        makeObstacle('pillar', 0, ctx.baseZ),
        makeObstacle('phaseGate', 1, ctx.baseZ, { phase: otherPhase(phaseA) }),
      ],
      shards: (c) => addShardLine(c, chosen, ctx.baseZ + 3, 3, 2.8),
      rows: [{ offset: 0, solid: [0] }],
      length: ctx.beat * 1.45,
      safe: chosen,
    };
  },

  phaseWallFull(ctx) {
    const phase = randomPhase(ctx.rng);
    const safe = ctx.rng.pick(ctx.allowed);
    return {
      obstacles: LANES.map((l) => makeObstacle('phaseGate', l, ctx.baseZ, { phase })),
      shards: (c) => addShardLine(c, safe, ctx.baseZ + 3, 3, 3.0),
      rows: [{ offset: 0, solid: [] }],
      length: ctx.beat * 1.45,
      safe,
    };
  },

  doublePhaseSequence(ctx) {
    const p1 = randomPhase(ctx.rng);
    const safe = ctx.rng.pick(ctx.allowed);
    const z2 = ctx.baseZ + ctx.beat * 1.28;
    return {
      obstacles: [
        ...LANES.map((l) => makeObstacle('phaseGate', l, ctx.baseZ, { phase: p1 })),
        ...LANES.map((l) => makeObstacle('phaseGate', l, z2, { phase: otherPhase(p1) })),
      ],
      shards: (c) => addShardLine(c, safe, ctx.baseZ + 3, 3, 3.0),
      rows: [
        { offset: 0, solid: [] },
        { offset: ctx.beat * 1.28, solid: [] },
      ],
      length: ctx.beat * 2.6,
      safe,
    };
  },

  droneSweep(ctx) {
    // The drone sweeps the centre and one side; the clear side must be reachable
    // (the old version flipped a coin here, AUDIT B11).
    const clears = sideLanes(ctx.allowed);
    if (clears.length === 0) return null;
    const clearLane = ctx.rng.pick(clears);
    const droneCenter = -clearLane * 0.5;
    return {
      obstacles: [
        makeObstacle('drone', droneCenter, ctx.baseZ, {
          baseX: droneCenter * 2.45,
          sweepAmp: 1.22,
          sweepFreq: 2.3 + ctx.rng.range(0, 0.8),
          sweepPhase: ctx.rng.range(0, Math.PI * 2),
        }),
      ],
      shards: (c) => addShardLine(c, clearLane, ctx.baseZ - 3, 4, 2.8),
      rows: [{ offset: 0, solid: [0, -clearLane] }],
      length: ctx.beat * 1.45,
      safe: clearLane,
    };
  },

  // ---------------------------------------------------------------- Living Drift (M5)

  trainYard(ctx) {
    // Parked light-trains fill one or two lanes (same front, different lengths); the free
    // lane carries the shards.
    const safe = ctx.rng.pick(ctx.allowed);
    const others = without(LANES, safe);
    const lanes = ctx.rng.chance(0.55) ? others : [ctx.rng.pick(others)];
    let far = 0;
    const spans = [];
    const obstacles = lanes.map((lane) => {
      const len = Math.round(ctx.rng.range(18, 32));
      far = Math.max(far, len);
      spans.push({ from: 0, to: len, lane });
      return makeTrain(lane, ctx.baseZ, len);
    });
    return {
      obstacles,
      shards: (c) => addShardLine(c, safe, ctx.baseZ - 2, Math.min(8, Math.round(far / 4) + 1), 4),
      rows: spanRows(spans),
      length: far + ctx.beat * 1.2,
      safe,
    };
  },

  rooftopRun(ctx) {
    // A ramp leads up onto a train roof (the second level, with its own shards); a short
    // gap means a roof-to-roof jump. The ground lane stays free for anyone who skips it.
    const safe = ctx.rng.pick(ctx.allowed);
    const others = without(LANES, safe);
    const roofLane = ctx.rng.pick(others);
    const otherLane = others.find((l) => l !== roofLane);
    const rampLen = OBSTACLE_SPECS.ramp.depth;
    const roofY = OBSTACLE_SPECS.train.height + 0.72;
    const t1Near = ctx.baseZ + rampLen;
    const len1 = Math.round(ctx.rng.range(22, 30));
    const obstacles = [makeObstacle('ramp', roofLane, ctx.baseZ + rampLen / 2), makeTrain(roofLane, t1Near, len1)];
    let roofEnd = rampLen + len1;
    let gapAt = null;
    if (ctx.rng.chance(0.6)) {
      const gap = Math.round(ctx.rng.range(8, 13));
      const len2 = Math.round(ctx.rng.range(20, 28));
      gapAt = { z: t1Near + len1, gap };
      obstacles.push(makeTrain(roofLane, t1Near + len1 + gap, len2));
      roofEnd += gap + len2;
    }
    // The roof route (ramp, trains and the gap between them) counts as one solid block for
    // the path solver: the guaranteed route is always on the ground.
    for (const o of obstacles) o.span = [ctx.baseZ, ctx.baseZ + roofEnd];
    const spans = [{ from: 0, to: roofEnd, lane: roofLane }];
    let far = roofEnd;
    if (ctx.rng.chance(0.5)) {
      // parked next to the ramp, starting level with it
      const lenOther = Math.round(ctx.rng.range(24, 34));
      obstacles.push(makeTrain(otherLane, ctx.baseZ, lenOther));
      spans.push({ from: 0, to: lenOther, lane: otherLane });
      far = Math.max(far, lenOther);
    }
    return {
      obstacles,
      shards: (c) => {
        addShardLine(c, roofLane, t1Near + 2, Math.max(3, Math.round(len1 / 4) - 1), 4, roofY);
        if (gapAt) addShardJumpArc(c, roofLane, gapAt.z + gapAt.gap / 2, 3, gapAt.gap + 6, roofY + 1.6);
        addShardLine(c, safe, ctx.baseZ, 3, 4);
      },
      rows: spanRows(spans),
      length: far + ctx.beat * 1.2,
      safe,
    };
  },

  oncomingTrain(ctx) {
    // A light-train drives at you: it is drawn further away and closes faster, but it
    // reaches you exactly when a parked one at its logical distance would (fairness).
    const safe = ctx.rng.pick(ctx.allowed);
    const others = without(LANES, safe);
    const lane = ctx.rng.pick(others);
    const otherLane = others.find((l) => l !== lane);
    const len = Math.round(ctx.rng.range(20, 30));
    const obstacles = [makeTrain(lane, ctx.baseZ, len, { oncoming: true, approach: 0.5 })];
    if (ctx.rng.chance(0.5)) obstacles.push(makeObstacle('barrier', otherLane, ctx.baseZ + 4));
    return {
      obstacles,
      shards: (c) => addShardLine(c, safe, ctx.baseZ - 2, 5, 4),
      rows: [
        { offset: 0, solid: [lane] },
        { offset: len, solid: [lane] },
      ],
      length: len + ctx.beat * 1.2,
      safe,
    };
  },

  trafficWeave(ctx) {
    // Hover-cars change lanes; their indicators blink three times first (GAME-DESIGN §4).
    const safe = ctx.rng.pick(ctx.allowed);
    const blocked = without(LANES, safe);
    const triggerZ = Math.min(225, Math.max(90, ctx.speed * 2.0));
    const finishZ = Math.max(36, ctx.speed * 0.75);
    const car = (start, target) =>
      makeObstacle('car', start, ctx.baseZ, {
        moveType: 'car',
        startX: laneToX(start),
        targetLane: target,
        targetX: laneToX(target),
        rearrangeTriggerZ: triggerZ,
        rearrangeFinishZ: finishZ,
        rearrangeProgress: 0,
        signal: Math.sign(target - start),
      });
    const obstacles = [];
    if (ctx.rng.chance(0.5)) {
      // two cars, shifted the same way so they never cross
      const shifts = [-1, 1].filter((d) => blocked.every((t) => LANES.includes(t - d)));
      if (shifts.length) {
        const d = ctx.rng.pick(shifts);
        for (const t of blocked) obstacles.push(car(t - d, t));
      } else {
        // targets are the two outer lanes: one car moves out of the middle, one is parked
        const mover = ctx.rng.pick(blocked);
        obstacles.push(car(0, mover));
        const parked = blocked.find((t) => t !== mover);
        obstacles.push(makeObstacle('car', parked, ctx.baseZ));
      }
    } else {
      const target = ctx.rng.pick(blocked);
      const starts = LANES.filter((l) => Math.abs(l - target) === 1);
      obstacles.push(car(ctx.rng.pick(starts), target));
    }
    return {
      obstacles,
      shards: (c) => addShardLine(c, safe, ctx.baseZ - 3, 4, 3),
      rows: [{ offset: 0, solid: blocked.filter((t) => obstacles.some((o) => (o.targetLane ?? o.lane) === t)) }],
      length: ctx.beat * 1.4,
      safe,
    };
  },

  swingArm(ctx) {
    // A neon pendulum sweeps across every lane: jump the low ones, slide under the high ones.
    const high = ctx.rng.chance(0.4);
    const safe = ctx.rng.pick(ctx.allowed);
    return {
      obstacles: [
        makeObstacle('swing', 0, ctx.baseZ, {
          high,
          bottomY: high ? 0.95 : 0,
          height: high ? 1.6 : 1.05,
          baseX: 0,
          swingAmp: 3.5,
          swingFreq: 1.9 + ctx.rng.range(0, 0.6),
          swingPhase: ctx.rng.range(0, Math.PI * 2),
        }),
      ],
      shards: (c) => (high ? addShardLine(c, safe, ctx.baseZ - 4, 3, 3, 0.5) : addShardJumpArc(c, safe, ctx.baseZ, 5, 11)),
      rows: [{ offset: 0, solid: [] }],
      length: ctx.beat * 1.3,
      safe,
    };
  },

  popupPillars(ctx) {
    // Pillars rise out of the floor as you approach; the floor glows from far away.
    const safe = ctx.rng.pick(ctx.allowed);
    const rest = without(LANES, safe);
    const lanes = ctx.rng.chance(0.5) ? rest : [ctx.rng.pick(rest)];
    return {
      obstacles: lanes.map((l) => makeObstacle('popup', l, ctx.baseZ, { yOffset: -(OBSTACLE_SPECS.popup.height + 0.3) })),
      shards: (c) => addShardLine(c, safe, ctx.baseZ - 4, 4, 3),
      rows: [{ offset: 0, solid: lanes }],
      length: ctx.beat * 1.25,
      safe,
    };
  },

  // ---------------------------------------------------------------- the Architect's Hands (M5)

  handSlam(ctx) {
    // The palm slams one lane after its shadow grows (well over 1 s of warning) and leaves a
    // crater you jump. A crater costs a cell if you run into it, never the run.
    const lane = ctx.rng.pick(LANES);
    return {
      obstacles: [makeObstacle('crater', lane, ctx.baseZ, { side: ctx.rng.chance(0.5) ? 1 : -1 })],
      shards: (c) => addShardJumpArc(c, lane, ctx.baseZ, 5, 12),
      rows: [{ offset: 0, solid: [] }],
      length: ctx.beat * 1.3,
      safe: ctx.rng.pick(ctx.allowed),
    };
  },

  handSweep(ctx) {
    // A hand swipes across every lane right as it reaches you: jump a low one, slide a high one.
    const high = ctx.rng.chance(0.45);
    const safe = ctx.rng.pick(ctx.allowed);
    return {
      obstacles: [
        makeObstacle('sweep', 0, ctx.baseZ, {
          high,
          side: ctx.rng.chance(0.5) ? 1 : -1,
          bottomY: high ? 0.95 : 0,
          height: high ? 1.7 : 1.0,
        }),
      ],
      shards: (c) => (high ? addShardLine(c, safe, ctx.baseZ - 4, 3, 3, 0.5) : addShardJumpArc(c, safe, ctx.baseZ, 5, 11)),
      rows: [{ offset: 0, solid: [] }],
      length: ctx.beat * 1.35,
      safe,
    };
  },

  fingerWall(ctx) {
    // Both hands rise as a wall; the gap between them is the way through.
    const safe = ctx.rng.pick(ctx.allowed);
    const solid = without(LANES, safe);
    return {
      obstacles: solid.map((l) => makeObstacle('finger', l, ctx.baseZ, { gapLane: safe })),
      shards: (c) => addShardLine(c, safe, ctx.baseZ - 6, 5, 3),
      rows: [{ offset: 0, solid }],
      length: ctx.beat * 1.3,
      safe,
    };
  },

  handPinch(ctx) {
    // A hand presses an outer lane shut for a while: the road is two lanes wide.
    const options = sideLanes(LANES).filter((l) => ctx.allowed.some((a) => a !== l));
    if (!options.length) return null;
    const lane = ctx.rng.pick(options);
    const len = Math.round(Math.min(220, Math.max(110, ctx.speed * 1.3)));
    const rest = without(LANES, lane);
    const safe = ctx.rng.pick(rest.filter((l) => ctx.allowed.includes(l)));
    const obstacles = [makeObstacle('pinch', lane, ctx.baseZ + len / 2, { depth: len })];
    if (rest.includes(0)) obstacles.push(makeObstacle('barrier', 0, ctx.baseZ + len * 0.5));
    return {
      obstacles,
      shards: (c) => addShardLine(c, safe, ctx.baseZ, 6, 5),
      rows: spanRows([{ from: 0, to: len, lane }]),
      length: len + ctx.beat * 1.25,
      safe,
    };
  },

  handFlick(ctx) {
    // Troll move: a juicy shard line... and a finger flicks it off the road. Never hurts.
    const lane = ctx.rng.pick(LANES);
    return {
      obstacles: [makeObstacle('flick', lane, ctx.baseZ, { side: lane === 0 ? (ctx.rng.chance(0.5) ? 1 : -1) : lane })],
      shards: (c) => addShardLine(c, lane, ctx.baseZ - 6, 6, 3),
      rows: [{ offset: 0, solid: [] }],
      length: ctx.beat * 1.3,
      safe: ctx.rng.pick(ctx.allowed),
    };
  },

  gauntletMix(ctx) {
    const safe = ctx.rng.pick(ctx.allowed);
    const pillarLane = ctx.rng.pick(without(LANES, safe));
    const z2 = ctx.baseZ + ctx.beat * 1.18;
    const phase = randomPhase(ctx.rng);
    return {
      obstacles: [
        ...LANES.map((l) => makeObstacle(l === pillarLane ? 'pillar' : 'beam', l, ctx.baseZ)),
        ...LANES.map((l) => makeObstacle('phaseGate', l, z2, { phase })),
      ],
      shards: (c) => addShardLine(c, safe, ctx.baseZ - 2, 3, 2.8, 0.45),
      rows: [
        { offset: 0, solid: [pillarLane] },
        { offset: ctx.beat * 1.18, solid: [] },
      ],
      length: ctx.beat * 2.45,
      safe,
    };
  },
};

// ---------------------------------------------------------------------------
// Glitch traps (GAME-DESIGN §8). Standalone waves, so a trap never shares a row with a newly
// introduced hazard. ctx.habits (endless runs only, never Daily) lets the Architect aim at
// the lane you favour and at shard-chasers.
// ---------------------------------------------------------------------------
const habitLane = (ctx) => (ctx.habits && LANES.includes(ctx.habits.favLane) ? ctx.habits.favLane : ctx.rng.pick(LANES));

const TRAP_BUILDERS = {
  fakeSafe(ctx) {
    // The shard trail leads into a lane... that sprouts a pillar.
    let bait = habitLane(ctx);
    let frees = ctx.allowed.filter((l) => l !== bait);
    if (!frees.length) {
      bait = LANES.find((l) => l !== ctx.allowed[0]);
      frees = ctx.allowed.filter((l) => l !== bait);
    }
    const free = ctx.rng.pick(frees);
    const third = LANES.find((l) => l !== bait && l !== free);
    const obstacles = [makeObstacle('popup', bait, ctx.baseZ, { trap: 'fakeSafe', yOffset: -(OBSTACLE_SPECS.popup.height + 0.3) })];
    const solid = [bait];
    if (ctx.rng.chance(0.5)) {
      obstacles.push(makeObstacle('pillar', third, ctx.baseZ));
      solid.push(third);
    }
    return {
      obstacles,
      shards: (c) => addShardLine(c, bait, ctx.baseZ - 19, 6, 3),
      rows: [{ offset: 0, solid }],
      length: ctx.beat * 1.3,
      safe: free,
    };
  },

  runaway(ctx) {
    // A shard line scatters as you reach it. Pure troll.
    const lane = ctx.habits && ctx.habits.followsShards > 0.5 ? habitLane(ctx) : ctx.rng.pick(LANES);
    return {
      obstacles: [makeObstacle('flick', lane, ctx.baseZ, { trap: 'runaway', side: lane === 0 ? (ctx.rng.chance(0.5) ? 1 : -1) : lane })],
      shards: (c) => addShardLine(c, lane, ctx.baseZ - 4, 7, 3),
      rows: [{ offset: 0, solid: [] }],
      length: ctx.beat * 1.3,
      safe: ctx.rng.pick(ctx.allowed),
    };
  },

  crumble(ctx) {
    // Tiles ahead crack, then drop into a shallow pit: jump.
    const lane = habitLane(ctx);
    return {
      obstacles: [makeObstacle('crumble', lane, ctx.baseZ, { trap: 'crumble' })],
      shards: (c) => addShardJumpArc(c, lane, ctx.baseZ, 5, 12),
      rows: [{ offset: 0, solid: [] }],
      length: ctx.beat * 1.3,
      safe: ctx.rng.pick(ctx.allowed),
    };
  },

  ceiling(ctx) {
    // A gantry falls across every lane: slide.
    const safe = ctx.rng.pick(ctx.allowed);
    return {
      obstacles: LANES.map((l) => makeObstacle('beam', l, ctx.baseZ, { trap: 'ceiling', yOffset: 5 })),
      shards: (c) => addShardLine(c, safe, ctx.baseZ - 4, 3, 3, 0.5),
      rows: [{ offset: 0, solid: [] }],
      length: ctx.beat * 1.3,
      safe,
    };
  },

  laneSwap(ctx) {
    // Glitch: the lane you were heading for and a blocked one swap contents.
    const free = ctx.rng.pick(ctx.allowed);
    const others = without(LANES, free);
    let bait = ctx.habits && others.includes(ctx.habits.favLane) ? ctx.habits.favLane : ctx.rng.pick(others);
    const third = others.find((l) => l !== bait);
    // the pillar that starts in the final free lane glitches across into the bait lane
    return {
      obstacles: [
        makeObstacle('pillar', free, ctx.baseZ, { trap: 'laneSwap', moveType: 'glitchSwap', startX: laneToX(free), targetLane: bait, targetX: laneToX(bait), rearrangeProgress: 0 }),
        makeObstacle('pillar', third, ctx.baseZ),
      ],
      shards: (c) => addShardLine(c, free, ctx.baseZ - 4, 4, 3),
      rows: [{ offset: 0, solid: [bait, third] }],
      length: ctx.beat * 1.35,
      safe: free,
    };
  },

  hologram(ctx) {
    // Three pillars: the flickering ones are holograms you can run through.
    const realOptions = LANES.filter((l) => ctx.allowed.some((a) => a !== l));
    const real = ctx.rng.pick(realOptions);
    return {
      obstacles: LANES.map((l) => makeObstacle('pillar', l, ctx.baseZ, { trap: 'hologram', hologram: l !== real })),
      shards: (c) => addShardLine(c, ctx.rng.pick(ctx.allowed.filter((l) => l !== real)), ctx.baseZ - 4, 4, 3),
      rows: [{ offset: 0, solid: [real] }],
      length: ctx.beat * 1.25,
      safe: ctx.allowed.find((l) => l !== real),
    };
  },

  gateFlip(ctx) {
    // A full phase wall changes colour at the last moment: phase again.
    const phase = randomPhase(ctx.rng);
    return {
      obstacles: LANES.map((l) => makeObstacle('phaseGate', l, ctx.baseZ, { phase, trap: 'gateFlip', flipTo: otherPhase(phase) })),
      shards: () => {},
      rows: [{ offset: 0, solid: [] }],
      length: ctx.beat * 1.4,
      safe: ctx.rng.pick(ctx.allowed),
    };
  },

  speedTrap(ctx) {
    // A hidden brake pad in your lane, then a barrier to time: adapt.
    const lane = habitLane(ctx);
    const bz = ctx.beat * 0.95;
    return {
      obstacles: [
        makeObstacle('brakePad', lane, ctx.baseZ, { trap: 'speedTrap', hidden: true }),
        ...LANES.map((l) => makeObstacle('barrier', l, ctx.baseZ + bz)),
      ],
      shards: () => {},
      rows: [
        { offset: 0, solid: [] },
        { offset: bz, solid: [] },
      ],
      length: ctx.beat * 2.25,
      safe: ctx.rng.pick(ctx.allowed),
    };
  },
};
const TRAP_METERS = TRAP_TYPES.map((t) => ({ id: t.id, from: minutesToMeters(t.minute) }));

// Which patterns are available, and from when (metres along the run).
const POOL = [
  { id: 'singlePillarLine', from: 0 },
  { id: 'twinPillarsGap', from: 0 },
  { id: 'lowBarrierJump', from: 0 },
  { id: 'overheadBeamDuck', from: 0 },
  { id: 'barrierAndPillar', from: 0 },
  { id: 'boostCorridor', from: 0 },
  { id: 'slalomPillars', from: TIMELINE_METERS.slalom, key: 'slalom' },
  { id: 'jumpThenDuck', from: TIMELINE_METERS.jumpThenDuck, key: 'jumpThenDuck' },
  { id: 'chasmBridge', from: TIMELINE_METERS.pits, key: 'pits' },
  { id: 'chasmJumpArc', from: TIMELINE_METERS.pits, key: 'pits' },
  { id: 'phaseAndPillar', from: TIMELINE_METERS.phase, key: 'phase' },
  { id: 'phaseSplitChoice', from: TIMELINE_METERS.phaseSplit, key: 'phaseSplit' },
  { id: 'phaseWallFull', from: TIMELINE_METERS.phaseWall, key: 'phaseWall' },
  { id: 'doublePhaseSequence', from: TIMELINE_METERS.phaseDouble, key: 'phaseDouble' },
  { id: 'droneSweep', from: TIMELINE_METERS.drones, key: 'drones' },
  { id: 'gauntletMix', from: TIMELINE_METERS.gauntlet, key: 'gauntlet' },
  { id: 'trainYard', from: TIMELINE_METERS.trains, key: 'trains', weight: 1.4 },
  { id: 'rooftopRun', from: TIMELINE_METERS.rooftops, key: 'rooftops', weight: 1.3 },
  { id: 'oncomingTrain', from: TIMELINE_METERS.oncoming, key: 'oncoming' },
  { id: 'trafficWeave', from: TIMELINE_METERS.traffic, key: 'traffic', weight: 1.2 },
  { id: 'swingArm', from: TIMELINE_METERS.swing, key: 'swing' },
  { id: 'popupPillars', from: TIMELINE_METERS.popups, key: 'popups' },
  { id: 'handSlam', from: TIMELINE_METERS.hands, key: 'hands', weight: 1.2 },
  { id: 'handFlick', from: TIMELINE_METERS.handFlick, weight: 0.5 },
  { id: 'handSweep', from: TIMELINE_METERS.handSweep, key: 'handSweep' },
  { id: 'fingerWall', from: TIMELINE_METERS.fingerWall, key: 'fingerWall' },
  { id: 'handPinch', from: TIMELINE_METERS.handPinch, key: 'handPinch' },
  { id: 'roadCollapse', from: TIMELINE_METERS.collapse, key: 'collapse', weight: 1.1, neonOnly: true },
].map((entry) => ({
  ...entry,
  // A freshly unlocked pattern shows up more often for about one minute.
  featuredUntil: entry.key ? minutesToMeters(RUN_TIMELINE[entry.key] + 1) : 0,
}));

const OPENERS = ['singlePillarLine', 'lowBarrierJump', 'boostCorridor', 'overheadBeamDuck'];
const UNDERDRIFT_SKIP = new Set(['handSlam', 'handFlick', 'handSweep', 'fingerWall', 'handPinch', 'roadCollapse']);
// During an Architect Encounter only the hands play (plus grab-and-place on pillar rows).
const ENCOUNTER_IDS = new Set(['handSlam', 'handSweep', 'fingerWall', 'handPinch', 'singlePillarLine', 'twinPillarsGap']);
const POWERUP_KINDS = ['shield', 'magnet', 'chrono', 'multiplier', 'ghost', 'repair'];

function weightedPick(rng, entries) {
  let total = 0;
  for (const e of entries) total += e.weight;
  let roll = rng.next() * total;
  for (const e of entries) {
    roll -= e.weight;
    if (roll < 0) return e.id;
  }
  return entries[entries.length - 1].id;
}

/** Lanes a player can surely reach for the next row, given where they might be. */
export function reachableLanes(entryLanes, gapSeconds) {
  const maxShift = Math.max(
    1,
    Math.min(2, Math.floor((gapSeconds - REACTION_SECONDS) / LANE_CHANGE_SECONDS + 1e-9))
  );
  return LANES.filter((lane) => entryLanes.every((e) => Math.abs(lane - e) <= maxShift));
}

function passableLanes(row) {
  return LANES.filter((l) => !row.solid.includes(l));
}

/**
 * Applies a living-world modifier to the first row: a gliding pillar (10:00+),
 * a self-rearranging row (13:00+), or a Phantom-Hand move (20:00+). Returns the
 * phantom hand (if any). Modifiers that would break the path guarantee are skipped.
 */
function applyModifier(rng, built, ctx, absZ, speed, chaos) {
  const front = built.obstacles.filter((o) => o.kind === 'pillar' && Math.abs(o.z - ctx.baseZ) < 1.5);
  if (front.length === 0 || front.length > 2) return null;
  const row0 = built.rows[0];

  const handChance = chaos ? 0.6 : 0.5;
  const rearrangeChance = chaos ? 0.55 : 0.4;
  const glideChance = chaos ? 0.6 : 0.45;

  const tryRearrange = (byHand) => {
    // Lanes blocked by things that don't move (chasms, other pillars) stay blocked.
    const fixedSolid = row0.solid.filter((l) => !front.some((o) => o.lane === l));
    const candidates = ctx.allowed.filter((l) => l !== built.safe && !fixedSolid.includes(l));
    if (candidates.length === 0) return null;
    const newSafe = rng.pick(candidates);
    const targets = without(LANES, newSafe).slice(0, front.length);
    const triggerZ = byHand ? Math.min(150, Math.max(80, speed * 1.6)) : Math.min(130, Math.max(62, speed * 1.45));
    const finishZ = byHand ? Math.min(80, Math.max(34, speed * 0.78)) : Math.min(70, Math.max(30, speed * 0.72));
    front.forEach((obs, i) => {
      obs.moveType = byHand ? 'hand' : 'rearrange';
      obs.startX = obs.x;
      obs.targetLane = targets[i];
      obs.targetX = laneToX(targets[i]);
      obs.rearrangeTriggerZ = triggerZ;
      obs.rearrangeFinishZ = finishZ;
      obs.rearrangeProgress = 0;
    });
    // The final layout is what matters: the old lanes of moved pillars open up,
    // the target lanes close.
    row0.solid = Array.from(new Set([...fixedSolid, ...targets]));
    built.safe = newSafe;
    built.movedRow = true;
    if (!byHand) return null;
    return {
      id: nextEntityId++,
      obstacleIds: front.map((o) => o.id),
      anchorZ: ctx.baseZ,
      triggerZ: triggerZ + 12,
      finishZ,
      side: rng.chance(0.5) ? 1 : -1,
      alpha: 0,
      progress: 0,
      x: 0,
      gripY: 0,
      seen: false,
      targets: [],
      done: false,
    };
  };

  if (absZ >= TIMELINE_METERS.hands && rng.chance(handChance)) {
    return tryRearrange(true) || null;
  }
  if (absZ >= TIMELINE_METERS.rearrange && rng.chance(rearrangeChance)) {
    tryRearrange(false);
    return null;
  }
  if (absZ >= TIMELINE_METERS.motion && front.length === 1 && rng.chance(glideChance)) {
    const obs = front[0];
    const partnerLane = obs.lane === 0 ? (rng.chance(0.5) ? -1 : 1) : 0;
    const solidAfter = Array.from(new Set([...row0.solid, partnerLane]));
    const stillPassable = LANES.filter((l) => !solidAfter.includes(l) && ctx.allowed.includes(l));
    if (stillPassable.length === 0) return null; // would close the only reachable lane
    const midX = (laneToX(obs.lane) + laneToX(partnerLane)) * 0.5;
    obs.moveType = 'glide';
    obs.baseX = midX;
    obs.glideAmp = Math.abs(laneToX(obs.lane) - laneToX(partnerLane)) * 0.5;
    // beat-locked (M6): one full swing every two bars of the music at this depth
    rng.range(0, 0.75); // keeps the world RNG sequence
    obs.glideFreq = (Math.PI * 0.375) / beatSecondsAtDistance(absZ);
    obs.beatLocked = true;
    obs.glidePhase = rng.range(0, Math.PI * 2);
    row0.solid = solidAfter;
    if (row0.solid.includes(built.safe)) built.safe = stillPassable[0];
    built.movedRow = true;
  }
  return null;
}

// ---------------------------------------------------------------------------
// First-launch tutorial (GAME-DESIGN §11): seven scripted waves, each teaching one move.
// ---------------------------------------------------------------------------
export const TUTORIAL_STEPS = [
  { touch: 'SWIPE LEFT OR RIGHT TO DODGE', buttons: 'TAP ← OR → TO DODGE', keys: 'PRESS ← OR → TO DODGE' },
  { touch: 'DODGE AGAIN — FIND THE GAP', buttons: 'DODGE AGAIN — FIND THE GAP', keys: 'DODGE AGAIN — FIND THE GAP' },
  { touch: 'YELLOW ▲ MEANS JUMP — SWIPE UP', buttons: 'YELLOW ▲ MEANS JUMP — TAP ↑', keys: 'YELLOW ▲ MEANS JUMP — PRESS ↑ OR SPACE' },
  { touch: 'BLUE ▼ MEANS SLIDE — SWIPE DOWN', buttons: 'BLUE ▼ MEANS SLIDE — TAP ↓', keys: 'BLUE ▼ MEANS SLIDE — PRESS ↓' },
  { touch: 'GRAB SHARDS ◆ AND HIT GREEN BOOST PADS', buttons: 'GRAB SHARDS ◆ AND HIT GREEN BOOST PADS', keys: 'GRAB SHARDS ◆ AND HIT GREEN BOOST PADS' },
  { touch: 'TAP ANYWHERE TO SWITCH COLOUR — MATCH THE GATE', buttons: 'TAP PHASE TO SWITCH COLOUR — MATCH THE GATE', keys: 'PRESS SHIFT TO SWITCH COLOUR — MATCH THE GATE' },
  { touch: 'NEVER FALL INTO A CHASM — TAKE THE BRIDGE', buttons: 'NEVER FALL INTO A CHASM — TAKE THE BRIDGE', keys: 'NEVER FALL INTO A CHASM — TAKE THE BRIDGE' },
];

/** Scripted tutorial wave number index, or null when the script is over. */
export function buildTutorialWave(index, baseZ, speed) {
  if (index >= TUTORIAL_STEPS.length) return null;
  const obstacles = [];
  const collectibles = [];
  const tag = (o) => {
    o.tutorialStep = index;
    return o;
  };
  switch (index) {
    case 0:
      obstacles.push(tag(makeObstacle('pillar', 0, baseZ)));
      addShardLine(collectibles, -1, baseZ - 6, 4, 3.0);
      break;
    case 1:
      obstacles.push(tag(makeObstacle('pillar', -1, baseZ)), tag(makeObstacle('pillar', 0, baseZ)));
      addShardLine(collectibles, 1, baseZ - 6, 4, 3.0);
      break;
    case 2:
      for (const l of LANES) obstacles.push(tag(makeObstacle('barrier', l, baseZ)));
      break;
    case 3:
      for (const l of LANES) obstacles.push(tag(makeObstacle('beam', l, baseZ)));
      break;
    case 4:
      obstacles.push(tag(makeObstacle('boostPad', 0, baseZ)));
      addShardLine(collectibles, 0, baseZ - 14, 6, 2.6);
      break;
    case 5:
      for (const l of LANES) obstacles.push(tag(makeObstacle('phaseGate', l, baseZ, { phase: PHASE.MAGENTA })));
      break;
    case 6:
      obstacles.push(tag(makeObstacle('gap', -1, baseZ)), tag(makeObstacle('gap', 1, baseZ)));
      addShardLine(collectibles, 0, baseZ - 6, 4, 3.0);
      break;
    default:
      break;
  }
  return {
    patternId: `tutorial${index}`,
    obstacles,
    collectibles,
    phantomHand: null,
    length: speed * 2.4,
    exitLanes: [...LANES],
    lastRowOffset: 0,
    rows: [{ offset: 0, solid: [] }],
  };
}

/**
 * Generates one wave. Everything it decides depends only on the wave's absolute
 * distance and the world RNG, never on the player's state, so Daily tracks are
 * identical for everyone (AUDIT B2).
 *
 * @param {object} p
 * @param {object} p.rng          world RNG
 * @param {number} p.baseZ        z of the first row, relative to the player
 * @param {number} [p.absZ]       absolute distance of the first row (m)
 * @param {number} p.speed        nominal speed for this wave (units/s)
 * @param {number} [p.waveIndex]
 * @param {number[]} [p.entryLanes] lanes the player might be in when this wave starts
 * @param {number} [p.prevTail]   distance from the previous wave's last row to this wave
 * @param {string} [p.prevPatternId]
 * @param {boolean} [p.allowRepair] false in Hardcore
 */
export function generateWave({
  rng,
  baseZ,
  absZ = baseZ,
  speed,
  waveIndex = 0,
  entryLanes = [0],
  prevTail = Infinity,
  prevPatternId = null,
  allowRepair = true,
  lastTrapAbs = -Infinity,
  habits = null,
  forcePattern = null,
  realm = null,
}) {
  const beatSec = beatSecondsAtDistance(absZ);
  const beat = speed * beatSec;
  const gapSec = prevTail / (speed * SPEED_MARGIN);
  const allowed = reachableLanes(entryLanes, gapSec);
  const chaos = absZ >= TIMELINE_METERS.chaos;
  const ctx = { rng, baseZ, beat, speed, habits, allowed: allowed.length ? allowed : [0] };

  // Pick a pattern: scripted openers, then a weighted pool (no back-to-back repeats).
  const encounter = getEncounterWindow(absZ).active;
  // The Underdrift escape (M9): no Architect hands, no collapsing road, no traps.
  const underdrift = realm === 'underdrift';
  const available = POOL.filter(
    (p) => absZ >= p.from && p.id !== prevPatternId && (!encounter || ENCOUNTER_IDS.has(p.id)) && (!underdrift || !UNDERDRIFT_SKIP.has(p.id)) && (!realm || !p.neonOnly),
  ).map((p) => ({
    id: p.id,
    weight: (p.weight || 1) * (!chaos && p.featuredUntil && absZ < p.featuredUntil ? 3 : 1),
  }));

  // Glitch traps from 16:00: at most one every 3 s, never inside an Architect Encounter.
  let trapId = null;
  if (forcePattern && forcePattern.startsWith('trap:')) trapId = forcePattern.slice(5);
  else if (!forcePattern && !encounter && !underdrift && waveIndex >= OPENERS.length && absZ >= TIMELINE_METERS.glitch && absZ - lastTrapAbs > speed * TRAP_SPACING_SECONDS) {
    const unlocked = TRAP_METERS.filter((t) => absZ >= t.from);
    if (unlocked.length && rng.chance(chaos ? 0.3 : 0.2)) trapId = rng.pick(unlocked).id;
  }
  let patternId = trapId ? `trap:${trapId}` : forcePattern && PATTERNS[forcePattern] ? forcePattern : waveIndex < OPENERS.length ? OPENERS[waveIndex] : weightedPick(rng, available);
  let built = trapId ? TRAP_BUILDERS[trapId](ctx) : PATTERNS[patternId](ctx);
  if (trapId && built) built.trap = trapId;
  if (trapId && !built) {
    trapId = null;
    patternId = weightedPick(rng, available);
    built = PATTERNS[patternId](ctx);
  }
  for (let attempt = 0; !built && attempt < 6; attempt++) {
    patternId = weightedPick(rng, available);
    built = PATTERNS[patternId](ctx);
  }
  if (!built) {
    patternId = 'singlePillarLine';
    built = PATTERNS.singlePillarLine(ctx);
  }

  const phantomHand = built.trap || underdrift ? null : applyModifier(rng, built, ctx, absZ, speed, chaos || encounter);

  // Shards are laid after modifiers, on the final safe lane (AUDIT B3).
  const collectibles = [];
  built.shards(collectibles);
  if (built.movedRow) {
    const row0Solid = built.rows[0].solid;
    for (const item of collectibles) {
      if (Math.abs(item.z - baseZ) < 7 && row0Solid.includes(item.lane)) {
        item.lane = built.safe;
        item.x = laneToX(built.safe);
      }
    }
  }

  const lastRow = built.rows[built.rows.length - 1];
  const exitLanes = passableLanes(lastRow);
  const lastRowOffset = lastRow.offset;

  // Power-up every 5th wave, in the open stretch after the last row.
  if (waveIndex > 1 && waveIndex % 5 === 0) {
    const kinds = allowRepair ? POWERUP_KINDS : POWERUP_KINDS.filter((k) => k !== 'repair');
    const kind = rng.pick(kinds);
    const lane = rng.pick(exitLanes);
    const z = baseZ + lastRowOffset + (built.length - lastRowOffset) * 0.5;
    collectibles.push(makePowerup(kind, lane, z));
  }

  return {
    patternId,
    obstacles: built.obstacles,
    collectibles,
    phantomHand,
    length: built.length,
    exitLanes,
    lastRowOffset,
    rows: built.rows,
    allowedFirst: ctx.allowed,
    beatSeconds: beatSec,
    trap: trapId,
    trapAbs: trapId ? absZ : lastTrapAbs,
  };
}

/** Debug only (?debug=1): build one named pattern at baseZ, ignoring the timeline. */
export function debugBuildPattern(id, { rng, baseZ, speed }) {
  const builder = id.startsWith('trap:') ? TRAP_BUILDERS[id.slice(5)] : PATTERNS[id];
  if (!builder) return null;
  const beat = speed * beatSecondsAtDistance(0);
  const built = builder({ rng, baseZ, beat, speed, allowed: [...LANES], habits: null });
  if (!built) return null;
  const collectibles = [];
  built.shards(collectibles);
  return { obstacles: built.obstacles, collectibles, rows: built.rows };
}
