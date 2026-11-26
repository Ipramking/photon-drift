# Photon Drift: Audit (2026-11-26)

> **Status after M1 "Fair & Fast" (2026-11-26):** fixed: B1, B2, B3, B4, B5, B6, B7, B8, B10, B11, M6, M7, M8,
> and from B9 the haptics, swipe and hard-coded test path. Still open: M1–M3/M5 (Canvas renderer, replaced in M2),
> M9 (audio pre-render, M6), M10, the PWA icons and service worker, and the server serving the whole folder.

What the game is: a neon endless runner with 3 lanes. You dodge, jump, duck and switch between two colour phases to break through same-coloured gates. It has 5 modes, 4 crafts, 5 trails, 4 palettes, 8 biomes, 6 power-ups, missions, upgrades, a story log and procedural synth music. It is plain ES modules (no build step), rendered as **fake 3D on Canvas 2D**, and wrapped for Android as an offline WebView APK.

Size: about 7,000 lines of JS in `src/`, 1,371 lines of CSS, and a hand-rolled APK build (`android-app/build-apk.mjs`).

## Baseline measured today

| Check | Result |
|---|---|
| `node --test tests/engine.test.mjs` | 10/10 pass |
| `node tests/verify-browser.mjs` (headless Edge, desktop + 390×844 touch) | ok, 0 console errors |
| `node tests/bench-mobile.mjs` (390×844 @3x, software GPU) | avg 28.8 ms (34.7 fps), p95 66.7 ms, worst 133 ms |
| `android-app/app/src/main/assets/www` vs root | identical (the build script syncs it) |

Headless software rendering is slower than a real phone, so treat the bench as a relative number only. Real-device numbers are still unmeasured.

## What's already good (keep it)

- The engine, patterns, config, storage and renderer are cleanly separated. The engine has no DOM dependencies and is unit-testable.
- The HUD is dirty-checked and throttled to 15 Hz. Glow sprites are cached and there's no `shadowBlur`.
- The Android wrapper is solid: assets load over `appassets.androidplatform.net`, external navigation is blocked, the back-button bridge works, and it runs immersive fullscreen.
- Missions, upgrades, the save migration from v1 and v2, and the 8/10 lethal bag are all sound.

---

## Bugs: confirmed (with proof)

### B1 · CRITICAL · Collision tunnelling: obstacles get skipped at speed or on slower phones
`src/engine.js:758-773`. Collision only checks whether an obstacle's z falls inside a small window (`depth/2 + 0.42`, which is 1.74 units total for a barrier) on each frame. At top speed (83 to 108 units/s) one frame moves 2.8 to 3.6 units at 30 fps, so the obstacle jumps straight over the window.
Probe result (scratch script, a barrier or gate dead ahead in your lane):

| | 60 fps, 350 km/h | 60 fps + boost | 30 fps, 350 km/h | 30 fps + boost |
|---|---|---|---|---|
| barrier hits | 40/40 | 39/40 | **22/40** | **21/40** |
| phase gate hits | 40/40 | 38/40 | **21/40** | **18/40** |

At 30 fps about half of all barriers and gates pass straight through you. On slow phones the game gets easier and buggier, and phase-gate shatters (score, flux) are silently lost. Shard pickup (`engine.js:639`, window ±1.45) has the same problem at low fps.

### B2 · HIGH · Daily mode is not the same track for everyone
`src/engine.js:1064`: `_spawnBurst` draws particle randomness from **the same RNG that generates the track**. Every jump, phase switch or hit shifts the sequence. Probe: same seed, one run with inputs and one without, gives different obstacles (`identical: false`).
`src/config.js:642`: the daily key uses the **local** date, so players in different timezones get different "daily" tracks.

### B3 · HIGH · Shards lure you into rearranged pillars
`src/patterns.js:378-433`. In the "rearranging" stage (750 m+) and the "phantom hand" stage (1200 m+), pillars slide into the old safe lane, but the shard line placed earlier stays there. The shards now lead straight into a lethal pillar.

### B4 · MEDIUM · Wrong exit lane after a rearrange
`src/patterns.js:398, 432` overwrite `exitLane` with the new safe lane of the **first** row. Multi-row patterns (`slalomPillars` at `:245`, `jumpThenDuck`, `gauntletMix`) actually exit somewhere else. The next wave can then require a two-lane jump with little time.

### B5 · MEDIUM · Quitting from pause loses the run's shards and story
`src/main.js:1059-1066`: Android Back while paused calls `returnToTitle()` without banking anything. `src/main.js:944` (Restart from pause) does the same. Progress is also only saved at game over (`src/storage.js:188`), so if Android kills the app mid-run, everything from that run is lost.

### B6 · MEDIUM · One exception freezes the game forever
`src/main.js:1102-1135`: the `requestAnimationFrame` loop has no try/catch, so a single thrown error stops the loop and leaves a frozen screen with no recovery.

### B7 · MEDIUM · Prism Matrix model draws back faces over front faces
`src/renderer.js:1740-1751`: the 8 faces are drawn in a fixed order. Depth is only used to choose the colour, not the draw order, so the octahedron looks inside-out for part of each rotation.

### B8 · MEDIUM · Frame-rate-dependent feel
- `src/renderer.js:275-278`: camera smoothing is a fixed `0.14` per frame. It's twice as snappy at 120 Hz as at 60, and sluggish at 30.
- `src/engine.js:532-546`: the trail stores 28 points **per frame**, so it is twice as long at 30 fps as at 60.
- The whole simulation uses a variable `dt` (clamped at 0.05), so jump arcs and timings change slightly with device speed.

### B10 · MEDIUM · The distance counter and speedometer disagree
`src/engine.js:428` adds `dz × 0.55` metres, while `src/config.js:527` shows km/h as units/s × 4.2. At "350 km/h" the distance rises at about 46 m/s instead of 97 m/s. Fix: 1 unit = 1 m and km/h = m/s × 3.6 (README Lane A1).

### B11 · HIGH · Forced two-lane dashes ("three obstacles, no way out")
Probe over 400 simulated runs (60,276 obstacle rows): **0 rows are solid three-lane walls**, but there are **885 places where you must cross two lanes in under 0.75 s**, about 2 per run.

| Cause | Cases |
|---|---|
| `slalomPillars → droneSweep` | 113 |
| `slalomPillars → slalomPillars` | 47 |
| `boostCorridor+glide → droneSweep` | 35 |
| `twinPillarsGap+hand → droneSweep` | 32 |

`droneSweep` (`src/patterns.js:298-314`) picks its clear lane from a coin flip and ignores which lane you're coming from. Full-width rows of hurdles, beams or gates also *look* like three solid obstacles at speed (GAME-DESIGN §3).

### B9 · LOW · Smaller bugs
- `src/haptics.js:38`: on Android only the **first** pulse of each vibration pattern plays, so a crash (`[70,35,90]`) is a single 70 ms buzz.
- `src/input.js:78`: swiping the same direction twice without lifting your finger (left-left) is ignored, which feels unresponsive.
- `src/renderer.js:1466`: the pulse trail resets `globalAlpha = 1`, which overrides the ghost or invulnerability flicker alpha for that frame.
- `src/patterns.js:451-455`: power-ups spawn in a random lane with no fairness check.
- `manifest.json`: `"icons": []` and no service worker, so the web build can't be installed as a PWA or played offline.
- `tests/bench-mobile.mjs:6`, `tests/verify-browser.mjs:8`: Playwright is loaded from a hard-coded `C:/Users/Ifrenzy/pw-verify/...` path, so the tests only run on this PC.
- `server.mjs` serves the whole folder, including `android-app/local.properties`. It's localhost-only, so the risk is low.

---

## Mobile smoothness and battery problems

| # | Where | Problem |
|---|---|---|
| M1 | Architecture | **Canvas 2D does all the "3D" on the CPU.** Every frame rebuilds hundreds of paths. This is the hard ceiling on smoothness and visual quality. |
| M2 | `src/config.js:477-511` | The quality tiers cap resolution at 1.25× or 1.5× DPR, so on a 3× phone the game renders at about 42% of native resolution and looks soft. This was done to save CPU, which is a symptom of M1. |
| M3 | `src/renderer.js:292-304` | `project()` allocates a new object for every vertex, every frame. The render queue and trail points also allocate per frame. This feeds garbage-collection spikes (the worst frame is 133 ms). |
| M4 | `src/engine.js:1137`, `main.js:1111` | `getSnapshot()` builds a fresh object every frame, plus `Array.from(storyIds)` and a copy of the stats. |
| M5 | `src/engine.js:787-800` | Phantom hands use `filter`, `map`, `reduce` and `Math.max(...spread)` every frame. |
| M6 | `src/main.js:1133` | The full 3D scene keeps rendering at 60 fps while paused, in menus and in drawers, which drains the battery. |
| M7 | `src/main.js:1038`, `audio.js:237-287` | The AudioContext is never suspended in the background, only the music timer stops, so the audio thread stays alive. |
| M8 | `android-app/.../MainActivity.java:143-149` | `onPause` doesn't call `webView.pauseTimers()`. |
| M9 | `src/audio.js:298-323` | Music is synthesised note-by-note from a 50 ms main-thread `setInterval` with only 130 ms of lookahead. Rendering spikes cause audio dropouts, and the many oscillators per step are heavy for low-end audio threads. |
| M10 | `src/renderer.js:66` | The `desynchronized: true` canvas can tear on some Android GPUs. |

## Visual quality and the "models"

- The 4 crafts are flat 2D drawings. Photon Core is three ellipses and two rings. Nova Blade is three triangles with two white dots for engines. Prism has the face-order bug (B7). Volt Wheel is ellipses. None of them have lighting, materials or real depth.
- The obstacles are flat-shaded boxes with a stroke. There's no bevel, emissive edge glow, bloom or real reflection. The "reflections" are a translucent quad.
- On a portrait phone the trail projects towards the camera and becomes a **wide opaque bar over the bottom-centre of the screen** (see `tests/.shots/mobile-desert-gameplay.png`).
- On desktop the mountains are long wireframe triangles slicing across the sky (`desktop-survival-gameplay.png`).
- There's no post-processing: no bloom, no motion blur or speed shader, no chromatic aberration on boost. Glow is faked with sprites.

## Game design notes (owner decisions, not bugs)

- **Everything happens too early.** Measured in a Zen run: phase gates at 13 s (240 m), gliding obstacles at 17 s (350 m), rearranging at 33 s (750 m), the Phantom Hand at 49 s (1,200 m), and the last story chapter at 85 s (2,650 m). The new act timeline is in GAME-DESIGN §2.

- **The HP bar mostly doesn't matter.** 8 of every 10 hazards kill instantly, yet the HUD shows 3 to 4 hull cells. The non-lethal ("fractured") hazards differ only in colour, amber instead of red, which you can't read at 350 km/h.
- There's no tutorial. The first 4 waves are scripted but nothing explains swipe, tap-to-phase or why gates matter.
- Daily mode has no leaderboard, so there's nothing to compare against.
- The reduced-motion setting ignores the OS `prefers-reduced-motion` setting.
