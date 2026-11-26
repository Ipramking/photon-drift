> **Superseded (2026-11-26):** this describes the 1.0 build. Photon Drift 2.0 lives in docs/upgrade/: README (plan, milestones), GAME-DESIGN, AUDIT, CHECKLIST, PERF. Milestone M1 "Fair & Fast" is done (APK v2.0.0-m1).

# Photon Drift — Living World & Story Edition State

## Done & Verified
- **8/10 Lethal Precision + Hull Health System (`src/patterns.js`, `src/engine.js`):**
  - Exact 8-out-of-10 shuffled bag ratio (`80%` instant-kill lethal hazards, `20%` fractured amber hull-damage hazards dealing `-1 HP`).
  - **5 Modes:** `ENDLESS` (3 HP, 8/10 Lethal), `SURVIVAL` (4 HP Health-Bar Endless where every hit costs 1 HP), `TURBO` (high-speed 1.5x loot), `ZEN DRIFT` (no-crash exploration), and `DAILY` (deterministic date-seeded track).
- **4-Stage Living-World Escalation (`src/patterns.js`, `src/engine.js`, `src/renderer.js`):**
  - `0–349m`: Standard obstacles.
  - `350m+`: Obstacles unlock gliding lateral movement with floor rail cues (`SHIFTING`).
  - `750m+`: Waves telegraph target lane holo-brackets and rearrange themselves mid-approach (`REARRANGING`).
  - `1200m+`: A colossal 3D translucent **Spectral Phantom Hand** descends from above with articulated cyber-fingers & arcane energy tethers, physically lifting and sliding obstacles into new solvable lanes (`PHANTOM HAND`).
- **Interactive Story & Lore Log (`src/story.js`, `src/main.js`, `src/storage.js`):**
  - 9 narrative transmissions from `ARCHIVE-09`, `THE ARCHITECT`, and `PHOTON CORE` trigger across distance milestones in a non-blocking upper-sky comms banner and unlock permanently in the Home **Story & Tech → Story** log.
- **8 Seamlessly Intertwining 3D Terrains (`src/config.js`, `src/renderer.js`):**
  - Smooth RGB cross-fading across `NEON METROPOLIS`, `CRYO TUNDRA` (aurora sky, falling snow, white-capped ice peaks), `SOLAR DUNES` (golden pyramids, rolling dunes, sand streaks), `ABYSSAL TIDE` (animated 3D neon ocean waves & sea spray), `MAGMA CALDERA` (glowing lava channels & rising embers), `BIOLUME CANOPY` (glowing neon jungle fronds & fireflies), `PRISM CORRIDOR`, and `VOID SINGULARITY` (black-hole accretion ring).
- **350 km/h Base Speed & 6 Power-Ups (`src/config.js`, `src/engine.js`, `src/renderer.js`):**
  - Base speed ramps smoothly from `130 km/h` to `350 km/h` (with speed-scaled wave beats & sharper lane handling).
  - 6 Power-Ups: `Aegis Shield`, `Shard Magnet`, `Chrono Slow` (0.62x obstacle time warp), `2X Overclock`, `Spectral Ghost` (phase through solid hazards), and `Nano Repair` (+1 Hull HP).
- **Euphoric Adaptive Soundtrack Engine (`src/audio.js`, `src/main.js`, `src/storage.js`):**
  - 3 selectable full 8-bar (128-step) Verse → Build → Drop soundtracks (`NEON RUSH`, `SOLAR JOY`, `HYPERDRIFT`) synthesized via Web Audio API with master `DynamicsCompressorNode`, pumping sidechain supersaw chords, soaring dual-detuned hero lead melodies through dotted-8th feedback echo delay, driving octave bass, gated snare build rolls, crash drops, and live speed/combo/Chrono/Hyper-Surge reactivity.
  - Verified cleanly via `node --test tests/engine.test.mjs` (10/10) and `tests/verify-browser.mjs` (`ok: true`, zero console/page errors).
- **Android Studio Project & Signed APK (`android-app/`, `C:\Users\Ifrenzy\Desktop\PhotonDrift.apk`):**
  - Full Android Studio project created at `android-app/` (`com.photondrift.game`, `minSdk 24`, `targetSdk 35`, `compileSdk 36`, `MainActivity.java` serving offline `assets/www/` over `https://appassets.androidplatform.net/assets/www/index.html` with zero CORS issues, hardware-accelerated immersive fullscreen WebView, native `AndroidBridge.vibrate` haptics, hardware Back button bridge, lifecycle auto-pause, and custom HD `ic_launcher.png` icons across `mdpi`–`xxxhdpi`).
  - Built, POSIX-path-normalized, 4-byte zipaligned, and signed via Android Studio's JBR (`javac`, `jar`) + Android SDK `36.1.0` (`aapt2`, `d8`, `zipalign`, `apksigner` using `~/.android/debug.keystore`) via `node android-app/build-apk.mjs`.
  - Verified with `zipalign -c -v 4`, `apksigner verify --verbose` (v2 & v3 signatures verified), and `aapt2 dump badging`, and copied to `C:\Users\Ifrenzy\Desktop\PhotonDrift.apk` (`153.8 KB`).
- **Mobile Performance, Memory & Touch Responsiveness Optimization (`src/renderer.js`, `src/audio.js`, `styles.css`, `src/main.js`, `src/input.js`, `MainActivity.java`):**
  - Removed all `backdrop-filter: blur(...)` GPU readback stalls over the 60fps canvas and replaced with high-contrast dark obsidian panels + CSS `contain: layout style paint`.
  - Eliminated `ctx.shadowBlur` and per-frame `createRadialGradient`/`createLinearGradient` GC churn via cached `64×64` offscreen glow sprites, cached backdrop gradients, batched star/grid passes, quantized biome caching, and smart mobile DPR caps (`1.25x` High / `1.5x` Ultra).
  - Eliminated Web Audio node & AudioParam queue leaks with shared persistent filter buses, explicit `onended` disconnects, burst-safe scheduling, and change-gated filter updates.
  - Added dirty-checked HUD updates (15Hz numeric throttle, GPU `scaleX` flux bar), instant `pointerdown` on `#btn-phase`, 18px chained multi-touch swipes, and disabled WebView long-press selection.
  - Measured on mobile 390×844 @ 3x DPR benchmark (`tests/bench-mobile.mjs`): canvas fill `1.67 MP -> 0.51 MP`, avg frame `45.62 ms (21.9 FPS) -> 20.75 ms (48.2 FPS in software SwiftShader)`, p95 `99.8 ms -> 33.4 ms`, worst spike `283.7 ms -> 83.3 ms`, JS heap delta over 120 frames `+2.84 MB -> -0.15 MB`.
  - Rebuilt and replaced `C:\Users\Ifrenzy\Desktop\PhotonDrift.apk` (`149.8 KB`, v2/v3 verified).
- **Automated Verification:**
  - `node --test tests/engine.test.mjs`: **10/10 passed** (exact 80/100 lethal ratio, Endless lethal vs fractured damage, Survival 4 HP + Repair, Ghost/Chrono/2X power-ups, 350 km/h base speed, Moving → Rearranging → Phantom Hand lift animation, 8 intertwining biomes, Story chapter unlock, Daily determinism, 500-wave solvability).
  - `tests/verify-browser.mjs` (headless Edge): passed across Desktop (`1280x800`) and Mobile (`390x844`, touch) with **0 console/page errors** and **0 horizontal overflow**, verifying Cryo Snow & Solar Desert live 3D biomes, Story Log tab, Survival 4-cell Health Bar, Mobile Touch Buttons, Android Back bridge, and visual screenshot inspection.

## Not Verified
- Live speaker audio output and physical Android touchscreen/vibration motor (headless Chromium runs muted with emulated touch).
- Android Studio APK wrapper project (game bundle is offline-ready whenever you want to package it).

## Next Steps
1. Start the local server (`node server.mjs`) to playtest all 8 terrains, Survival HP mode, new power-ups, and Story progression.
2. Package into an Android Studio WebView / APK project when ready.
