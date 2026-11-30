// Photon Drift leaderboard + cloud save (GAME-DESIGN §12, README Lane I).
// Platform-free: the Worker (worker.js) passes in a D1 store; tests pass a memory store.
import { getDailySeed } from '../../../src/config.js';
import { simulateReplay } from '../../../src/engine.js';

export const RANKED_MODES = ['daily', 'endless', 'hardcore', 'turbo'];
const MAX_BODY = 600 * 1024;
const MAX_SUBMITS_PER_HOUR = 40;
const TICK_HZ = 120;
// Loose physical bounds: top speed 500 km/h plus boost/surge bonuses, well under 170 m/s.
const MAX_MPS = 170;
const MIN_MPS = 12;

const BAD_WORDS = ['fuck', 'shit', 'bitch', 'cunt', 'nigg', 'fag', 'rape', 'whore', 'slut', 'dick', 'pussy', 'porn', 'nazi'];

export function cleanName(raw) {
  const name = String(raw || '')
    .replace(/[^A-Za-z0-9 _.\-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
  if (name.length < 3) return null;
  const lower = name.toLowerCase();
  const flat = lower.replace(/[^a-z]/g, '');
  // look-alike digits count as letters (sh1t, 5hit, b1tch)
  const leet = lower.replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't').replace(/[^a-z]/g, '');
  if (BAD_WORDS.some((w) => flat.includes(w) || leet.includes(w))) return null;
  return name.toUpperCase();
}

export function utcDay(ms = Date.now()) {
  return new Date(ms).toISOString().slice(0, 10);
}

function boardKey(mode, day) {
  return mode === 'daily' ? `daily:${day}` : `all:${mode}`;
}

async function sha256(text) {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function randomHex(bytes) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function recoveryCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  const s = [...a].map((b) => alphabet[b % alphabet.length]).join('');
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}

/**
 * Checks a submission against its replay header and loose physics. Returns an error string,
 * or null when the run is plausible. Full re-simulation happens separately.
 */
export function plausibility(body, nowMs = Date.now()) {
  const { mode, day, distance, score, ticks, replay, ghost } = body || {};
  if (!RANKED_MODES.includes(mode)) return 'mode';
  if (!Number.isFinite(distance) || !Number.isFinite(score) || !Number.isInteger(ticks)) return 'numbers';
  if (ticks <= 0 || ticks > TICK_HZ * 60 * 120) return 'length';
  const seconds = ticks / TICK_HZ;
  if (distance > seconds * MAX_MPS + 50) return 'too far for the time';
  // Hell 2.0 fights stop the distance while the clock runs, so runs with fight inputs skip this check
  // (the exact re-simulation below still decides).
  const fought = replay && Array.isArray(replay.actions) && replay.actions.some((v, i) => i % 2 === 1 && v >= 99);
  if (!fought && seconds > 20 && distance < seconds * MIN_MPS) return 'too slow';
  if (score < distance * 0.5 || score > distance * 80 + 200000) return 'score out of range';
  if (!replay || replay.v !== 1 || replay.mode !== mode || !Array.isArray(replay.actions)) return 'replay';
  const a = replay.actions;
  if (a.length % 2 !== 0 || a.length / 2 > seconds * 30 + 20) return 'inputs';
  for (let i = 0; i < a.length; i += 2) {
    if (!Number.isInteger(a[i]) || a[i] < 0 || a[i] > ticks || (i > 0 && a[i] < a[i - 2])) return 'input order';
    const c = a[i + 1];
    // 1-8 runner gestures, 99-131 the fight stick, 140-145 the fight buttons (Hell 2.0), 150-182 first-person aim
    if (!Number.isInteger(c) || !((c >= 1 && c <= 8) || (c >= 99 && c <= 131) || (c >= 140 && c <= 145) || (c >= 150 && c <= 182))) return 'input code';
  }
  if (mode === 'daily') {
    const today = utcDay(nowMs);
    const yesterday = utcDay(nowMs - 86400000);
    if (day !== today && day !== yesterday) return 'daily day';
    if (replay.seed !== getDailySeed(day)) return 'daily seed';
  }
  if (ghost) {
    const n = ghost.d && ghost.d.length;
    if (!Number.isInteger(n) || Math.abs(n - Math.floor(ticks / 12)) > 3) return 'ghost length';
  }
  return null;
}

/** Re-simulates the replay and compares (exact, the engine is deterministic). */
export function verifyByReplay(body) {
  const sim = simulateReplay(body.replay, { endTick: body.ticks });
  return sim.ticks === body.ticks && Math.abs(sim.distance - body.distance) < 1e-6 && sim.score === Math.round(body.score);
}

function json(data, status = 200) {
  return { status, body: data };
}

export function createApi(store, opts = {}) {
  const now = opts.now || (() => Date.now());
  const verifyMaxTicks = opts.verifyMaxTicks ?? TICK_HZ * 45;

  async function auth(headers) {
    const h = headers.authorization || headers.Authorization || '';
    const m = /^Bearer ([0-9a-f-]{8,64})\.([0-9a-f]{64})$/.exec(h);
    if (!m) return null;
    const player = await store.getPlayer(m[1]);
    if (!player || player.tokenHash !== (await sha256(m[2]))) return null;
    return player;
  }

  async function issueToken(playerId) {
    const token = randomHex(32);
    await store.setTokenHash(playerId, await sha256(token));
    return token;
  }

  const routes = {
    async 'POST /v1/register'(req) {
      const name = cleanName(req.body && req.body.name) || `DRIFTER-${randomHex(2).toUpperCase()}`;
      const id = crypto.randomUUID();
      const recovery = recoveryCode();
      await store.createPlayer({ id, name, created: now(), recoveryHash: await sha256(recovery.replace(/-/g, '')) });
      const token = await issueToken(id);
      return json({ id, token, recovery, name });
    },

    async 'POST /v1/name'(req) {
      const player = await auth(req.headers);
      if (!player) return json({ error: 'auth' }, 401);
      const name = cleanName(req.body && req.body.name);
      if (!name) return json({ error: 'name' }, 400);
      await store.updateName(player.id, name);
      return json({ name });
    },

    async 'POST /v1/score'(req) {
      const player = await auth(req.headers);
      if (!player) return json({ error: 'auth' }, 401);
      const body = req.body || {};
      if ((await store.countSubmits(player.id, now() - 3600000)) >= MAX_SUBMITS_PER_HOUR) return json({ error: 'slow down' }, 429);
      await store.logSubmit(player.id, now());
      const why = plausibility(body, now());
      if (why) return json({ error: 'rejected', why }, 422);
      let verified = 0;
      if (body.ticks <= verifyMaxTicks) {
        if (!verifyByReplay(body)) return json({ error: 'rejected', why: 'replay does not match' }, 422);
        verified = 1;
      }
      const board = boardKey(body.mode, body.day);
      const prev = await store.getBest(board, player.id);
      if (!prev || body.score > prev.score) {
        await store.putBest({
          board,
          playerId: player.id,
          name: player.name,
          mode: body.mode,
          score: Math.round(body.score),
          distance: Math.round(body.distance),
          ticks: body.ticks,
          replay: JSON.stringify(body.replay),
          ghost: body.ghost ? JSON.stringify(body.ghost) : null,
          verified,
          flags: 0,
          created: now(),
        });
      }
      const best = await store.getBest(board, player.id);
      const rank = await store.rankOf(board, best.score);
      return json({ board, rank, best: best.score, improved: !prev || body.score > prev.score });
    },

    async 'GET /v1/board'(req) {
      const mode = req.query.mode;
      if (!RANKED_MODES.includes(mode)) return json({ error: 'mode' }, 400);
      const board = boardKey(mode, req.query.day || utcDay(now()));
      const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 50));
      const rows = await store.top(board, limit);
      const out = { board, top: rows.map((r, i) => ({ rank: i + 1, name: r.name, score: r.score, distance: r.distance, verified: r.verified })) };
      if (req.query.player) {
        const me = await store.getBest(board, req.query.player);
        if (me) {
          const rank = await store.rankOf(board, me.score);
          const around = await store.around(board, me.score, 4);
          out.me = { rank, score: me.score, distance: me.distance };
          out.around = around.map((r) => ({ rank: r.rank, name: r.name, score: r.score, distance: r.distance, me: r.playerId === me.playerId }));
        }
      }
      return json(out);
    },

    async 'GET /v1/ghost'(req) {
      const mode = req.query.mode;
      if (!RANKED_MODES.includes(mode)) return json({ error: 'mode' }, 400);
      const board = boardKey(mode, req.query.day || utcDay(now()));
      const rank = Math.max(1, Math.min(100, Number(req.query.rank) || 1));
      const row = await store.entryAt(board, rank);
      if (!row || !row.ghost) return json({ error: 'none' }, 404);
      return json({ id: row.id, name: row.name, score: row.score, distance: row.distance, ticks: row.ticks, replay: JSON.parse(row.replay), ghost: JSON.parse(row.ghost) });
    },

    // Players verify the ghosts they download by re-simulating them; a mismatch is reported.
    async 'POST /v1/report'(req) {
      const player = await auth(req.headers);
      if (!player) return json({ error: 'auth' }, 401);
      const id = Number(req.body && req.body.id);
      if (!Number.isInteger(id)) return json({ error: 'id' }, 400);
      await store.flag(id, player.id);
      return json({ ok: true });
    },

    async 'PUT /v1/save'(req) {
      const player = await auth(req.headers);
      if (!player) return json({ error: 'auth' }, 401);
      const data = req.body && req.body.data;
      if (typeof data !== 'string' || data.length > 256 * 1024) return json({ error: 'save' }, 400);
      await store.putSave(player.id, data, now());
      return json({ ok: true, updated: now() });
    },

    async 'GET /v1/save'(req) {
      const player = await auth(req.headers);
      if (!player) return json({ error: 'auth' }, 401);
      const save = await store.getSave(player.id);
      return json(save ? { data: save.data, updated: save.updated } : { data: null });
    },

    async 'POST /v1/recover'(req) {
      const code = String((req.body && req.body.code) || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (code.length !== 12) return json({ error: 'code' }, 400);
      const player = await store.findByRecovery(await sha256(code));
      if (!player) return json({ error: 'unknown code' }, 404);
      const token = await issueToken(player.id);
      return json({ id: player.id, token, name: player.name });
    },
  };

  return async function handle(req) {
    if (req.bodyLength > MAX_BODY) return json({ error: 'too big' }, 413);
    const fn = routes[`${req.method} ${req.path}`];
    if (!fn) return json({ error: 'not found' }, 404);
    try {
      return await fn(req);
    } catch (err) {
      return json({ error: 'server', detail: String(err && err.message ? err.message : err) }, 500);
    }
  };
}

/** In-memory store (tests, local dev). Same interface as the D1 store. */
export function createMemoryStore() {
  const players = new Map();
  const bests = [];
  const saves = new Map();
  const submits = [];
  let nextId = 1;
  const sorted = (board) => bests.filter((b) => b.board === board && b.flags < 3).sort((a, b) => b.score - a.score || a.created - b.created);
  return {
    async getPlayer(id) {
      return players.get(id) || null;
    },
    async createPlayer(p) {
      players.set(p.id, { ...p, tokenHash: null });
    },
    async setTokenHash(id, hash) {
      players.get(id).tokenHash = hash;
    },
    async updateName(id, name) {
      players.get(id).name = name;
      for (const b of bests) if (b.playerId === id) b.name = name;
    },
    async findByRecovery(hash) {
      return [...players.values()].find((p) => p.recoveryHash === hash) || null;
    },
    async countSubmits(id, since) {
      return submits.filter((s) => s.id === id && s.at >= since).length;
    },
    async logSubmit(id, at) {
      submits.push({ id, at });
    },
    async getBest(board, playerId) {
      return bests.find((b) => b.board === board && b.playerId === playerId) || null;
    },
    async putBest(row) {
      const i = bests.findIndex((b) => b.board === row.board && b.playerId === row.playerId);
      const withId = { ...row, id: i >= 0 ? bests[i].id : nextId++ };
      if (i >= 0) bests[i] = withId;
      else bests.push(withId);
    },
    async rankOf(board, score) {
      return sorted(board).filter((b) => b.score > score).length + 1;
    },
    async top(board, limit) {
      return sorted(board).slice(0, limit);
    },
    async around(board, score, n) {
      const list = sorted(board).map((b, i) => ({ ...b, rank: i + 1 }));
      const at = list.findIndex((b) => b.score <= score);
      const i = at < 0 ? list.length - 1 : at;
      return list.slice(Math.max(0, i - n), i + n + 1);
    },
    async entryAt(board, rank) {
      return sorted(board)[rank - 1] || null;
    },
    async flag(id) {
      const b = bests.find((x) => x.id === id);
      if (b) b.flags += 1;
    },
    async putSave(id, data, updated) {
      saves.set(id, { data, updated });
    },
    async getSave(id) {
      return saves.get(id) || null;
    },
  };
}
