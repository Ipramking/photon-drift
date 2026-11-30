# Photon Drift: Max-Quality Upgrade Plan

Status: **M1–M8 and M10–M12 done; M9 mostly done, all seven real worlds in, face paint + emotes, simpler lobby, portal 2.0 + fight camera, power-ups, smooth falls, PC keys (APK v2.0.0-m12g, 2026-11-30).** The online leaderboard is built but waits for the owner's OK to deploy (server/leaderboard/README.md). M9 "Underworld & Realms" is planned. Next: M9 "Underworld & Realms" once the owner answers GAME-DESIGN §15.7. Commits stay local; nothing is pushed.

Owner decisions:
- WebGL **yes** · HP design **delegated** (GAME-DESIGN §1) · models **built in code**, except humans: **Mixamo** · Play Store **not yet** · Daily leaderboard **yes, on Cloudflare** · story and names **approved**.
- **Act timeline set by the owner:** gates 4:00 · moving obstacles 10:00 · traps 16:00 · Hands 20:00 · deepest effects 30:00 · everything mixed at random from 35:00.
- **All extra ideas are in scope** (GAME-DESIGN §13).

Docs:
- [GAME-DESIGN.md](GAME-DESIGN.md): *what* we're building (health, pacing, obstacles, hands, vertigo, traps, story, sectors, lobby/HUD, leaderboard)
- [AUDIT.md](AUDIT.md): bugs with proof
- [CHECKLIST.md](CHECKLIST.md): tick-boxes
- [BRIEF.md](BRIEF.md): the owner's words, verbatim

## Goal

Turn Photon Drift from a "fake 3D Canvas" runner into a real-3D, bloom-lit runner with human characters, a story and a world that gets faster, stranger and less trustworthy the deeper you go. It should hold 60 fps on mid-range Android phones and work fully offline.

## Targets (how we know we're done)

| Metric | Today | Target |
|---|---|---|
| Mid-range Android (2021+) | unmeasured | **60 fps**, p95 frame < 20 ms |
| Low-end Android (2019, 3 GB RAM) | unmeasured | steady 30+ fps on AUTO quality, no hitch > 50 ms |
| Obstacles skipped (tunnelling) | ~50% at 30 fps | **0 at any fps** (20–144) |
| Forced two-lane dash under 0.75 s | ~2 per run | **0** (solver-proven) |
| First gate / moving obstacle / trap / Hand / chaos | 13 s / 17 s / none / 49 s / none | 4:00 / 10:00 / 16:00 / 20:00 / 35:00 |
| Render resolution on a 3× phone | ~42% native | 75–100% native (dynamic) |
| GC spikes during play | worst frame 133 ms | none > 8 ms |
| APK size | 150 KB | < 30 MB (characters included) |
| Daily track | differs per player | identical worldwide |

---

## Lanes (work streams)

Every lane keeps both the desktop and phone layouts working, and every lane ends with a phone test.

### Lane 0 · Foundation
- ✅ `git init` and baseline commit (`a0af378`, local only).
- Add Vite (`dev` / `build` → `dist/` / `preview`). Three.js pinned and bundled, with no CDN.
- Move Playwright into `devDependencies` (AUDIT B9). Point the APK build at `dist/`.
- Add a `?debug=1` overlay showing fps, the frame graph, draw calls, render scale and tempo.

### Lane A · Engine correctness (first, on the current renderer)
1. Fixed 120 Hz step plus render interpolation (B1, B8). Honest units: 1 unit = 1 m, km/h = m/s × 3.6 (B10).
2. Swept collision for obstacles and shards (B1).
3. RNG split (world vs fx) and a UTC daily key (B2).
4. Path-guarantee generator (GAME-DESIGN §3); fixes `droneSweep` (B11), B3 and B4.
5. A solver bot test across thousands of runs at every tempo.
6. Zero-allocation hot path (M3–M5); trail sampled by distance.
7. Progress safety (B5) and a frame-loop guard (B6).

### Lane G · Gameplay and content (GAME-DESIGN §1–5, §7–8, §10)
- G1 · Health redesign, Repair Cell with a pity timer, mode table (Hardcore replaces Survival).
- G2 · Speed curve, the **act timeline**, and one tempo scalar driving everything.
- G3 · Shape language (jump / slide / dodge / phase silhouettes).
- G4 · Moving obstacles: trains, **rooftops via ramps**, hover-traffic, sliders, drones, swing arms, pop-ups, rotating gates. Plus stomp.
- G5 · The Architect's Hands: 6 moves plus Architect Encounters.
- G6 · Glitch traps (8 types), fair-surprise rules, "the Architect learns your habits".
- G7 · Vertigo levels V0–V5, the Vertigo FX setting, and the flash limit.
- G8 · 16 sectors (8 new) with memory gates.

### Lane B · Renderer 2.0 (WebGL / Three.js, everything built in code except humans)
- B1 · Scene, camera, interpolation, and a **Lite** fallback (today's Canvas renderer).
- B2 · Shader road (grid, lanes, wet mirror), shader sky and sun, draw distance of about 300 m with fog.
- B3 · Obstacle meshes using the G3 shapes, instanced; physical gate shatter.
- B4 · Sector environments ×16, GPU weather, memory-gate transitions.
- B5 · Hands (articulated, translucent, shadows) and the Vertigo camera/road deformation (curves, hills, rolls, inversions).
- B6 · GPU particles, trails and the Drift Boards (crafts become hoverboards).
- B7 · Post FX tiers: half-res bloom, vignette, chromatic and speed blur.
- B8 · AUTO quality, dynamic resolution and WebGL context-loss recovery.

### Lane H · Human characters (GAME-DESIGN §6, owner chose Mixamo; download list in MIXAMO-DOWNLOADS.md)
- Asset pipeline: glTF → meshopt + KTX2 compression, a 15–20k triangle budget, one shared skeleton.
- Animation state machine: run blended by speed, jump, slide, stomp, lean, stumble, fall, board ride, lobby idle and emotes.
- The neon suit shader (phase colour on the suit lines) and the 5 runners with their perks.

### Lane E · Front door: lobby, HUD, first launch (GAME-DESIGN §11)
- Photosensitivity warning → intro story → tutorial run → lobby.
- 3D rooftop lobby with tap-to-run and a camera swoop; 5 bottom tabs.
- Minimal HUD with a clear centre; a comms card for story transmissions; the game-over card.
- A display font bundled locally; follow the OS reduced-motion setting by default.

### Lane S · Story (GAME-DESIGN §9)
- The intro motion-comic (5 panels), 12 chapters by distance, and a Story archive with illustrated memory pages.
- Character bios unlocked by chapter 6, ECHO by chapter 10, the ending and Overdrive by chapter 12.

### Lane I · Leaderboard (GAME-DESIGN §12)
- Cloudflare Workers + D1 with an anonymous ID and a nickname. Daily, all-time and around-you boards.
- Plausibility checks for everyone, replay verification for the top 100, an offline queue.
- **Needs the owner's Cloudflare account. No deploy without explicit OK.**

### Lane C · Mobile and Android
- C1 quick wins on the current build: throttle rendering when paused or hidden, suspend AudioContext, `pauseTimers`, haptic patterns with amplitude, same-direction chained swipes.
- C2: AUTO quality and dynamic resolution tuned on real phones, Gradle wrapper, version bump, adaptive icon, splash, signed sideload APK. (Play Store items wait, per Q4.)
- PWA icons and a service worker.

### Lane D · Audio
- Pre-render the soundtracks to buffers (`OfflineAudioContext`) and cross-fade stems on tempo, hyper and chrono.
- Boss music for Architect Encounters; beat grid exposed to the gameplay (beat-synced sliders and hands).
- An SFX voice pool and ducking, plus new sounds for traps, the Repair Cell, trains, horns and indicators.

### Lane F · Tests (alongside everything)
- Determinism, swept collision at 20/30/60/144 fps, solver sweep, RNG isolation, and the act timeline (nothing unlocks early).
- Playwright smoke tests for WebGL and Lite on desktop and phone sizes, with screenshots of every sector and runner.
- A real-phone perf log per tier in `docs/upgrade/PERF.md`.

---

## Milestones (each one ends with a playable build, a phone test and a local commit)

| # | Name | Lanes | You get |
|---|---|---|---|
| M1 | **Fair & Fast** | 0, A, G1–G3, C1 | The current-look game with the new speed curve, gradual acts, HP plus the Repair Cell, and no more unfair rows or tunnelling |
| M2 | **New Look** | B1–B3, B7–B8 | The WebGL world, new obstacles, bloom and AUTO quality, with a Lite fallback |
| M3 | **Runners** | H, B6 | Human runners on Drift Boards with full animations, plus the board ride (double-tap) |
| M4 | **Front Door** | E, S (intro only) | The new lobby and HUD, the first-launch intro and tutorial, player level/XP, achievements, daily streak, left-handed and one-hand layouts |
| M5 | **Living Drift** | G4–G8, B4–B5 | Trains and rooftops, the Hands, traps, Vertigo, 16 sectors |
| M6 | **Story & Ranks** | S, I, D | 13 chapters, leaderboard + cloud save (deployed only after your OK), ghost racing, beat-synced world, pre-rendered music |
| M7 | **Polish** | C2, F | Real-phone tuning, signed sideload APK, PWA |
| M8 | **Live & Extras** | X | Memory Runs, weekly sector events, shareable run clip, lobby photo mode |
| M9 | **Underworld & Realms** (in progress) | U, R | Done: LUMENS, collapsing road, the first Underdrift (lane fight), weapons store, gravity chambers, real boards, the Snow World with its snowboard. Left: more real worlds (R4), each with its own board. See GAME-DESIGN §15. |
| M10 | **Hell 2.0** (done 2026-11-30, APK 2.0.0-m10) | V | A real fight: landscape on landing, joystick/buttons + layout editor, open arenas, scattered enemies that hunt you (one more per 500 m), clear them all to leave, headshots, finishers, hell power-ups, Embers, falls never cost health. GAME-DESIGN §16.2–16.6, 16.8 |
| M11 | **Armory & Hub** (done 2026-11-30, APK 2.0.0-m11) | W | Weapon upgrades with Embers (caps per weapon), weapon on show + photo with it, the hub: preview everything, then BUY or EQUIP; much more character customisation. §16.7, 16.10 |
| M12 | **Hell Ground** (done 2026-11-30, APK 2.0.0-m12) | T | The Tower: 100 floors, bosses every 10, rewards at 50 and 100, endurance growth, drops, cutscenes, the hell board. §16.9 |
| M13 | **Multiplayer I** (planned, needs deploy OK) | N | The MULTI lobby, accounts and matchmaking, live RACE with spectating. §16.11 |
| M14 | **Multiplayer II** (planned, needs deploy OK) | N | Tower co-op and versus (team-scaled difficulty), DUEL. §16.11 |

M1 goes first, so the game feels right before it looks new.

## Defaults (unless the owner says otherwise)

- Three.js pinned and bundled; procedural meshes for everything except the humans.
- A 120 Hz fixed step; AUTO quality as the default tier; Vertigo FX defaults to Full, with the warning and a setting.
- Save v4 migration that keeps shards, unlocks and best scores.
- Commits stay local; **nothing is pushed or deployed without an explicit OK.**

## Open questions

All answered on 2026-11-26. Mixamo for characters, Cloudflare for the leaderboard, story and names approved, go.

Still needed later, from the owner:
- The Mixamo downloads before M3.
- An explicit OK before the first Cloudflare deploy in M6.
