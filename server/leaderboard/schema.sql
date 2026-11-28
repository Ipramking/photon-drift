-- Photon Drift leaderboard + cloud save (Cloudflare D1). Apply with:
--   npx wrangler d1 execute photon-drift --file=schema.sql --remote   (after the owner's OK)
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created INTEGER NOT NULL,
  token_hash TEXT,
  recovery_hash TEXT
);
CREATE INDEX IF NOT EXISTS players_recovery ON players (recovery_hash);

CREATE TABLE IF NOT EXISTS bests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  board TEXT NOT NULL,          -- daily:YYYY-MM-DD or all:<mode>
  player_id TEXT NOT NULL,
  name TEXT NOT NULL,
  mode TEXT NOT NULL,
  score INTEGER NOT NULL,
  distance INTEGER NOT NULL,
  ticks INTEGER NOT NULL,
  replay TEXT NOT NULL,         -- inputs + run header (deterministic re-simulation)
  ghost TEXT,                   -- 10 Hz position samples for ghost racing
  verified INTEGER NOT NULL DEFAULT 0,
  flags INTEGER NOT NULL DEFAULT 0, -- reports from players whose re-simulation disagreed
  created INTEGER NOT NULL,
  UNIQUE (board, player_id)
);
CREATE INDEX IF NOT EXISTS bests_board_score ON bests (board, score DESC);

CREATE TABLE IF NOT EXISTS reports (
  best_id INTEGER NOT NULL,
  player_id TEXT NOT NULL,
  PRIMARY KEY (best_id, player_id)
);

CREATE TABLE IF NOT EXISTS submits (
  player_id TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS submits_player_at ON submits (player_id, at);

CREATE TABLE IF NOT EXISTS saves (
  player_id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated INTEGER NOT NULL
);
