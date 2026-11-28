import test from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../src/engine.js';
import { getTodayKey, getDailySeed } from '../src/config.js';
import { createApi, createMemoryStore, cleanName, plausibility, utcDay } from '../server/leaderboard/src/api.js';

const call = (api, method, path, { body, query = {}, token } = {}) =>
  api({ method, path, query, headers: token ? { authorization: `Bearer ${token}` } : {}, body, bodyLength: body ? JSON.stringify(body).length : 0 });

/** A real Daily run (seconds long) with its replay and ghost, as the client would submit it. */
function playDaily(seconds, inputs = true) {
  const e = new GameEngine(1);
  e.startRun({ mode: 'daily' });
  let f = 0;
  while (e.state === 'playing' && f < seconds * 60) {
    if (inputs && f % 37 === 0) e.moveLane(f % 74 === 0 ? -1 : 1);
    if (inputs && f % 53 === 0) e.jump();
    e.advance(1 / 60);
    f++;
  }
  return { mode: 'daily', day: getTodayKey(), distance: e.distance, score: e.score, ticks: e.runTicks, replay: JSON.parse(JSON.stringify(e.replay)), ghost: e.ghost };
}

async function newPlayer(api, name = 'kai fan') {
  const r = await call(api, 'POST', '/v1/register', { body: { name } });
  assert.equal(r.status, 200);
  return { ...r.body, auth: `${r.body.id}.${r.body.token}` };
}

test('leaderboard: register, submit a real run (re-simulated and verified), rank, board and ghost', async () => {
  const api = createApi(createMemoryStore());
  const p = await newPlayer(api);
  assert.equal(p.name, 'KAI FAN');
  const run = playDaily(20);
  const r = await call(api, 'POST', '/v1/score', { body: run, token: p.auth });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.rank, 1);
  const board = await call(api, 'GET', '/v1/board', { query: { mode: 'daily', player: p.id } });
  assert.equal(board.body.top[0].name, 'KAI FAN');
  assert.equal(board.body.top[0].verified, 1);
  assert.equal(board.body.me.rank, 1);
  const ghost = await call(api, 'GET', '/v1/ghost', { query: { mode: 'daily', rank: 1 } });
  assert.equal(ghost.status, 200);
  assert.ok(ghost.body.ghost.d.length > 50);
});

test('leaderboard: a tampered score is rejected (its replay does not match)', async () => {
  const api = createApi(createMemoryStore());
  const p = await newPlayer(api);
  const run = playDaily(15);
  const r = await call(api, 'POST', '/v1/score', { body: { ...run, score: run.score + 5000 }, token: p.auth });
  assert.equal(r.status, 422);
  assert.equal(r.body.why, 'replay does not match');
  const r2 = await call(api, 'POST', '/v1/score', { body: { ...run, distance: run.ticks * 10 }, token: p.auth });
  assert.equal(r2.status, 422);
});

test('leaderboard: plausibility catches impossible runs, wrong Daily seeds and bad inputs', () => {
  const run = playDaily(10);
  assert.equal(plausibility(run), null);
  assert.equal(plausibility({ ...run, mode: 'zen' }), 'mode');
  assert.equal(plausibility({ ...run, day: '2001-01-01' }), 'daily day');
  assert.equal(plausibility({ ...run, replay: { ...run.replay, seed: 42 } }), 'daily seed');
  assert.equal(plausibility({ ...run, replay: { ...run.replay, actions: [5, 9] } }), 'input code');
  assert.equal(plausibility({ ...run, ticks: 1200, distance: 9000 }), 'too far for the time');
  assert.equal(run.replay.seed, getDailySeed(utcDay()));
});

test('leaderboard: only your best counts, others rank around you, auth is required', async () => {
  const api = createApi(createMemoryStore(), { verifyMaxTicks: 0 });
  const a = await newPlayer(api, 'alpha');
  const b = await newPlayer(api, 'bravo');
  const short = playDaily(8);
  const long = playDaily(16);
  assert.equal((await call(api, 'POST', '/v1/score', { body: short })).status, 401);
  await call(api, 'POST', '/v1/score', { body: long, token: a.auth });
  await call(api, 'POST', '/v1/score', { body: short, token: a.auth });
  await call(api, 'POST', '/v1/score', { body: { ...short, score: short.score - 5 }, token: b.auth });
  const board = await call(api, 'GET', '/v1/board', { query: { mode: 'daily', player: b.id } });
  assert.deepEqual(board.body.top.map((r) => r.name), ['ALPHA', 'BRAVO']);
  assert.equal(board.body.me.rank, 2);
  assert.ok(board.body.around.some((r) => r.me));
});

test('leaderboard: names are filtered; cloud save and the recovery code restore an account', async () => {
  assert.equal(cleanName('ab'), null);
  assert.equal(cleanName('sh1t head'), null);
  assert.equal(cleanName('  neon   kid!! '), 'NEON KID');
  const api = createApi(createMemoryStore());
  const p = await newPlayer(api);
  assert.equal((await call(api, 'POST', '/v1/name', { body: { name: 'f u c k' }, token: p.auth })).status, 400, 'spaced-out swears are caught');
  assert.equal((await call(api, 'POST', '/v1/name', { body: { name: 'neon kid' }, token: p.auth })).status, 200);
  assert.equal((await call(api, 'POST', '/v1/name', { body: { name: 'fuck' }, token: p.auth })).status, 400);
  const data = JSON.stringify({ shards: 1234, unlockedRunners: ['kai', 'dez'] });
  assert.equal((await call(api, 'PUT', '/v1/save', { body: { data }, token: p.auth })).status, 200);
  const rec = await call(api, 'POST', '/v1/recover', { body: { code: p.recovery.toLowerCase() } });
  assert.equal(rec.status, 200);
  assert.equal(rec.body.id, p.id);
  const restored = await call(api, 'GET', '/v1/save', { token: `${rec.body.id}.${rec.body.token}` });
  assert.equal(restored.body.data, data);
  assert.equal((await call(api, 'GET', '/v1/save', { token: p.auth })).status, 401, 'the old token is replaced');
});
