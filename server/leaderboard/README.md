# Photon Drift leaderboard and cloud save (Cloudflare Worker + D1)

**Status: built and tested locally (`npm test`), NOT deployed.** Deploying needs the owner's explicit OK.

## What it does
- Anonymous accounts: a random id plus a token (stored hashed) and a recovery code for moving to a new phone.
- Daily boards (`daily:YYYY-MM-DD`, UTC) and all-time boards for Endless, Hardcore and Turbo; around-you ranks.
- Anti-cheat: every run carries its replay (seed, loadout and inputs with their ticks). The engine is deterministic, so:
  - plausibility checks run on every submit (physics bounds, the Daily seed and day, input codes and order, ghost length);
  - runs up to 45 s are re-simulated on submit and must match exactly;
  - longer runs are re-simulated by players who download them as ghosts, and a mismatch is reported (3 reports hide a run).
- Ghost racing: the top runs carry 10 Hz position samples.
- Cloud save: back up the save; restore it anywhere with the recovery code.

## Deploy (only after the owner's OK)
1. `npx wrangler login`
2. `npx wrangler d1 create photon-drift`, then put the printed `database_id` into `wrangler.toml`.
3. `npx wrangler d1 execute photon-drift --remote --file=schema.sql`
4. `npx wrangler deploy` (from this folder). Note the Worker URL.
5. Build the game with the URL: `VITE_LEADERBOARD_URL=https://<worker-url> npm run apk`.

On the free plan each request gets 10 ms of CPU. Re-simulating a 45 s run fits; if it doesn't, set `VERIFY_MAX_TICKS = "0"` in `wrangler.toml` and verification falls back to plausibility checks plus player re-simulation.
