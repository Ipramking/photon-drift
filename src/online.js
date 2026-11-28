// Online ranks, ghosts and cloud save (M6). Talks to server/leaderboard (Cloudflare Worker).
// The URL comes from VITE_LEADERBOARD_URL at build time; until the owner OKs the deploy it is
// empty and everything here stays offline: scores wait in a small local queue.
import { RANKED_MODES_CLIENT } from './config.js';

const BASE = (import.meta.env && import.meta.env.VITE_LEADERBOARD_URL) || '';
const QUEUE_KEY = 'photon_drift_score_queue_v1';
const GHOST_KEY = (mode) => `photon_drift_ghost_${mode}_v1`;
const MAX_QUEUE = 12;

export const onlineEnabled = Boolean(BASE);

function readJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

async function request(method, path, { body, account, query } = {}) {
  const url = new URL(path, BASE);
  if (query) for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null) url.searchParams.set(k, v);
  const headers = { 'Content-Type': 'application/json' };
  if (account) headers.Authorization = `Bearer ${account.id}.${account.token}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: ctrl.signal });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

/** Packs a finished run for the leaderboard (replay + ghost); null if it can't be ranked. */
export function packRun(engine, dayKey) {
  if (!engine.replay || engine.debugRun || !RANKED_MODES_CLIENT.includes(engine.mode) || engine.runTicks < 120) return null;
  return {
    mode: engine.mode,
    day: engine.replay.day || dayKey,
    distance: engine.distance,
    score: engine.score,
    ticks: engine.runTicks,
    replay: engine.replay,
    ghost: engine.ghost,
  };
}

/** Offline-first: every ranked run is queued, then sent whenever we can (Lane I3). */
export function queueRun(entry) {
  if (!entry) return;
  const q = readJson(QUEUE_KEY, []);
  q.push(entry);
  // keep the best few per board; Daily scores older than yesterday can't be ranked anyway
  q.sort((a, b) => b.score - a.score);
  writeJson(QUEUE_KEY, q.slice(0, MAX_QUEUE));
}

export function queuedCount() {
  return readJson(QUEUE_KEY, []).length;
}

/** Makes sure we have an anonymous account; returns it (or null when offline). */
export async function ensureAccount(save, name) {
  if (!onlineEnabled) return null;
  if (save.online && save.online.id && save.online.token) return save.online;
  const res = await request('POST', '/v1/register', { body: { name } });
  if (res.status !== 200) return null;
  return { id: res.data.id, token: res.data.token, recovery: res.data.recovery, name: res.data.name };
}

/** Sends queued runs. Rejected or expired runs are dropped; network errors keep them queued. */
export async function flushQueue(account) {
  if (!onlineEnabled || !account) return [];
  const q = readJson(QUEUE_KEY, []);
  const keep = [];
  const results = [];
  for (const entry of q) {
    try {
      const res = await request('POST', '/v1/score', { body: entry, account });
      if (res.status === 200) results.push({ entry, ...res.data });
      else if (res.status >= 500 || res.status === 429) keep.push(entry);
    } catch {
      keep.push(entry);
    }
  }
  writeJson(QUEUE_KEY, keep);
  return results;
}

export async function fetchBoard(mode, account) {
  if (!onlineEnabled) return null;
  const res = await request('GET', '/v1/board', { query: { mode, limit: 20, player: account ? account.id : undefined } });
  return res.status === 200 ? res.data : null;
}

export async function renameOnline(account, name) {
  if (!onlineEnabled || !account) return null;
  const res = await request('POST', '/v1/name', { body: { name }, account });
  return res.status === 200 ? res.data.name : null;
}

/** Downloads a ranked ghost and re-simulates it in a worker; a mismatch is reported. */
export async function fetchVerifiedGhost(mode, rank, account) {
  if (!onlineEnabled) return null;
  const res = await request('GET', '/v1/ghost', { query: { mode, rank } });
  if (res.status !== 200) return null;
  const g = res.data;
  const ok = await verifyInWorker(g.replay, g.ticks, g.distance, g.score);
  if (!ok) {
    if (account) request('POST', '/v1/report', { body: { id: g.id }, account }).catch(() => {});
    return null;
  }
  return { name: g.name, distance: g.distance, ghost: g.ghost };
}

function verifyInWorker(replay, ticks, distance, score) {
  return new Promise((resolve) => {
    let worker;
    try {
      worker = new Worker(new URL('./verify-worker.js', import.meta.url), { type: 'module' });
    } catch {
      resolve(true); // no workers: trust the server's checks
      return;
    }
    const done = (v) => {
      worker.terminate();
      resolve(v);
    };
    const timer = setTimeout(() => done(true), 20000);
    worker.onmessage = (e) => {
      clearTimeout(timer);
      const sim = e.data || {};
      done(sim.ticks === ticks && Math.abs(Math.round(sim.distance) - distance) <= 1 && sim.score === score);
    };
    worker.onerror = () => {
      clearTimeout(timer);
      done(true);
    };
    worker.postMessage({ replay, ticks });
  });
}

export async function backupSave(account, data) {
  if (!onlineEnabled || !account) return false;
  const res = await request('PUT', '/v1/save', { body: { data }, account });
  return res.status === 200;
}

export async function restoreWithCode(code) {
  if (!onlineEnabled) return null;
  const rec = await request('POST', '/v1/recover', { body: { code } });
  if (rec.status !== 200) return null;
  const account = { id: rec.data.id, token: rec.data.token, name: rec.data.name };
  const save = await request('GET', '/v1/save', { account });
  return { account, data: save.status === 200 ? save.data.data : null };
}

// ---------------------------------------------------------------- local ghosts

/** Keeps the ghost of your best run per mode on this device. */
export function storeLocalGhost(mode, engine, name) {
  if (!engine.ghost || engine.ghost.d.length < 20) return;
  const prev = readJson(GHOST_KEY(mode), null);
  if (prev && prev.distance >= engine.distance) return;
  writeJson(GHOST_KEY(mode), { name, distance: Math.round(engine.distance), ghost: engine.ghost });
}

export function loadLocalGhost(mode) {
  return readJson(GHOST_KEY(mode), null);
}

/** Where the ghost is right now (same run time), for the HUD gap and the renderer. */
export function raceGhostState(e) {
  const g = e.raceGhost;
  if (!g || !g.d || !g.d.length) return null;
  const t = e.runTicks / 12;
  const i = Math.min(g.d.length - 1, Math.floor(t));
  const j = Math.min(g.d.length - 1, i + 1);
  const f = Math.min(1, t - i);
  return {
    name: g.name,
    distance: (g.d[i] + (g.d[j] - g.d[i]) * f) / 10,
    x: (g.x[i] + (g.x[j] - g.x[i]) * f) / 100,
    y: (g.y[i] + (g.y[j] - g.y[i]) * f) / 100,
    flags: g.f[i] || 0,
    finished: i >= g.d.length - 1,
  };
}
