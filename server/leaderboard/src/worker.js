// Cloudflare Worker entry: HTTP + CORS around api.js, with a D1-backed store.
// NOT DEPLOYED. Deploy only after the owner's explicit OK (README "Commits stay local").
import { createApi } from './api.js';

function d1Store(db) {
  const one = (sql, ...args) => db.prepare(sql).bind(...args).first();
  const all = async (sql, ...args) => (await db.prepare(sql).bind(...args).all()).results || [];
  const run = (sql, ...args) => db.prepare(sql).bind(...args).run();
  const best = (r) =>
    r && {
      id: r.id,
      board: r.board,
      playerId: r.player_id,
      name: r.name,
      mode: r.mode,
      score: r.score,
      distance: r.distance,
      ticks: r.ticks,
      replay: r.replay,
      ghost: r.ghost,
      verified: r.verified,
      flags: r.flags,
      created: r.created,
    };
  return {
    async getPlayer(id) {
      const r = await one('SELECT id, name, token_hash, recovery_hash FROM players WHERE id = ?', id);
      return r && { id: r.id, name: r.name, tokenHash: r.token_hash, recoveryHash: r.recovery_hash };
    },
    async createPlayer(p) {
      await run('INSERT INTO players (id, name, created, recovery_hash) VALUES (?, ?, ?, ?)', p.id, p.name, p.created, p.recoveryHash);
    },
    async setTokenHash(id, hash) {
      await run('UPDATE players SET token_hash = ? WHERE id = ?', hash, id);
    },
    async updateName(id, name) {
      await run('UPDATE players SET name = ? WHERE id = ?', name, id);
      await run('UPDATE bests SET name = ? WHERE player_id = ?', name, id);
    },
    async findByRecovery(hash) {
      const r = await one('SELECT id, name FROM players WHERE recovery_hash = ?', hash);
      return r && { id: r.id, name: r.name };
    },
    async countSubmits(id, since) {
      const r = await one('SELECT COUNT(*) AS n FROM submits WHERE player_id = ? AND at >= ?', id, since);
      return r ? r.n : 0;
    },
    async logSubmit(id, at) {
      await run('INSERT INTO submits (player_id, at) VALUES (?, ?)', id, at);
    },
    async getBest(board, playerId) {
      return best(await one('SELECT * FROM bests WHERE board = ? AND player_id = ?', board, playerId));
    },
    async putBest(r) {
      await run(
        `INSERT INTO bests (board, player_id, name, mode, score, distance, ticks, replay, ghost, verified, flags, created)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
         ON CONFLICT(board, player_id) DO UPDATE SET name = excluded.name, score = excluded.score, distance = excluded.distance,
           ticks = excluded.ticks, replay = excluded.replay, ghost = excluded.ghost, verified = excluded.verified, flags = 0, created = excluded.created`,
        r.board, r.playerId, r.name, r.mode, r.score, r.distance, r.ticks, r.replay, r.ghost, r.verified, r.created
      );
    },
    async rankOf(board, score) {
      const r = await one('SELECT COUNT(*) AS n FROM bests WHERE board = ? AND flags < 3 AND score > ?', board, score);
      return (r ? r.n : 0) + 1;
    },
    async top(board, limit) {
      return (await all('SELECT id, player_id, name, score, distance, verified FROM bests WHERE board = ? AND flags < 3 ORDER BY score DESC, created ASC LIMIT ?', board, limit)).map(best);
    },
    async around(board, score, n) {
      const above = await all('SELECT player_id, name, score, distance FROM bests WHERE board = ? AND flags < 3 AND score > ? ORDER BY score ASC LIMIT ?', board, score, n);
      const below = await all('SELECT player_id, name, score, distance FROM bests WHERE board = ? AND flags < 3 AND score <= ? ORDER BY score DESC, created ASC LIMIT ?', board, score, n + 1);
      const rankTop = (await this.rankOf(board, score)) - above.length;
      return [...above.reverse(), ...below].map((r, i) => ({ ...best(r), rank: rankTop + i }));
    },
    async entryAt(board, rank) {
      return best(await one('SELECT * FROM bests WHERE board = ? AND flags < 3 ORDER BY score DESC, created ASC LIMIT 1 OFFSET ?', board, rank - 1));
    },
    async flag(id, playerId) {
      const res = await run('INSERT OR IGNORE INTO reports (best_id, player_id) VALUES (?, ?)', id, playerId);
      if (res.meta && res.meta.changes) await run('UPDATE bests SET flags = flags + 1 WHERE id = ?', id);
    },
    async putSave(id, data, updated) {
      await run('INSERT INTO saves (player_id, data, updated) VALUES (?, ?, ?) ON CONFLICT(player_id) DO UPDATE SET data = excluded.data, updated = excluded.updated', id, data, updated);
    },
    async getSave(id) {
      return one('SELECT data, updated FROM saves WHERE player_id = ?', id);
    },
  };
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '86400',
};

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url);
    const text = request.method === 'GET' ? '' : await request.text();
    let body = null;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        return new Response(JSON.stringify({ error: 'json' }), { status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } });
      }
    }
    const api = createApi(d1Store(env.DB), { verifyMaxTicks: Number(env.VERIFY_MAX_TICKS || 5400) });
    const res = await api({
      method: request.method,
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      headers: Object.fromEntries(request.headers),
      body,
      bodyLength: text.length,
    });
    return new Response(JSON.stringify(res.body), { status: res.status, headers: { ...CORS, 'Content-Type': 'application/json' } });
  },
};
