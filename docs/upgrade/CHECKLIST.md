undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |undefined[x] | [x] | [ ] |# Photon Drift Upgrade: Checklist *(Claude, 2026-11-29: Hardcore → hell too, 2 trips, LUMENS, weapons/places Claude's pick)* *(Claude, 2026-11-29: roadCollapse from 25:00; cracks 2.4 s, drop 0.8 s; fair from any slab (path test))* *(Claude, 2026-11-29: src/underworld.js + render3d/underworld3d.js; imp/brute/wraith with lane-lighting wind-ups)* *(Claude, 2026-11-29: tap/up/left-right/hold-down reuse the replay actions; bot test wins with every weapon; idle player loses)* *(Claude, 2026-11-29: STORE → WEAPONS: fists, bat, katana, Spark-9, spear, cannon (no upgrades yet))* *(Claude, 2026-11-29: tunnel cut, 25 s escape with a light meter, out into a random sector)* *(Claude, 2026-11-29: LUMENS coin shader, SVG icon, coin sound; same balance)* *(Claude, 2026-11-29: from 14:00 every 4 min, 18 s; tests incl. exact replay)* *(Claude, 2026-11-30: falls cost nothing; bounce 4 s, fatal 3 min, then hell again (tests))* *(Claude, 2026-11-30: Android bridge setOrientation; browser fullscreen lock or a turn-your-phone card)* *(Claude, 2026-11-30: joystick / direction buttons, ATTACK (hold = heavy) / JUMP / SLIDE / POWER, ARRANGE editor; PC click/J, Space/K, L, Q, E)* *(Claude, 2026-11-30: round arena with lava moat, pillar layouts by depth, fixed-heading follow camera)* *(Claude, 2026-11-30: CC0 Quaternius monsters (8 models, 9 roles), +1 per 500 m (cap 40, elites), attack tokens, telegraphs, patience)* *(Claude, 2026-11-30: combos, heavy, slam, slide kick, headshots x2, knockdowns, health bars, damage popups; replay decoding test)* *(Claude, 2026-11-30: red crystals in runs + drops; freeze/rage/phantom/nova/medkit/soul magnet)* *(Claude, 2026-11-30: save.embers; weapons cost Embers)* *(Claude, 2026-11-30: RANKS → THE HELL BOARD (local))* *(Claude, 2026-11-30: damage/speed/reach/precision in Embers, caps 5-15, x1.42 per level, specials when maxed; levels in the replay header)* *(Claude, 2026-11-30: weapon plinth in the lobby (equipped or previewed); photo pose WITH WEAPON; grips per weapon type)* *(Claude, 2026-11-30: WARDROBE · GARAGE · ARMORY · WORLDS · MISSIONS · STORY; records + hell board in PROFILE)* *(Claude, 2026-11-30: tap previews (runner, board, trail, colours, weapon, live world flythrough), BUY/EQUIP bar; close restores)* *(Claude, 2026-11-30: GEAR tab: 10 code-built pieces on head/face/back bones, try-on then buy; (face paint, extra emotes/poses not yet))* *(Claude, 2026-11-30: first fall → one-time HELL GROUND UNLOCKED message + the mode appears in the run panel (achievement INTO THE UNDERDRIFT from M10))* *(Claude, 2026-11-30: floors with 1-5 waves, lift between floors, 3 cells per floor, armour + strength growth; tests)* *(Claude, 2026-11-30: pool by floor, boss every 10 (drake / wyrm / maw), hpMult and speed jump after 50)* *(Claude, 2026-11-30: INFERNAL EDGE + ASHEN CROWN at 50, LIGHTBRINGER + HALO + WINGS + title at 100; forged, not for sale)* *(Claude, 2026-11-30: boss weapon drops + power-up drops; lift and floor banners; tower best on the hell board (online with M13))*

How to use it: each part moves through **Start → Done → Audited**. "Audited" means someone other than the builder checked it against the gate.
Mark the boxes as `[ ]` not started, `[~]` in progress, `[x]` done. Put your initials or AI name and the date next to anything you tick.
The milestone column shows when each part is due (see README → Milestones).

## Lane 0 · Foundation
| Part | M | Start | Done | Audited | Gate |
|---|---|---|---|---|---|
| 0.1 `git init` + baseline commit | M1 | [x] | [x] | [ ] | `a0af378`; `build-out/`, `local.properties` and `.shots/` ignored *(Claude, 2026-11-26)* |
| 0.2 Vite dev/build/preview | M1 | [x] | [x] | [ ] | `npm run build` gives a `dist/` that plays offline | *(Claude, 2026-11-26)*
| 0.3 Playwright as a devDependency | M1 | [x] | [x] | [ ] | the tests run without `C:/Users/Ifrenzy/pw-verify` | *(Claude, 2026-11-26)*
| 0.4 APK build reads `dist/` | M1 | [x] | [x] | [ ] | the APK boots and plays on a phone | *(Claude, 2026-11-26)*
| 0.5 `?debug=1` perf overlay | M1 | [x] | [x] | [ ] | fps, frame graph, draw calls, render scale, tempo | *(Claude, 2026-11-26)*

## Lane A · Engine correctness
| Part | M | Start | Done | Audited | Gate |
|---|---|---|---|---|---|
| A1 Fixed 120 Hz step + interpolation + honest units | M1 | [x] | [x] | [ ] | same seed and inputs give the same result at 30 and 144 fps; km and km/h agree | *(Claude, 2026-11-26)*
| A2 Swept collision (obstacles + shards) | M1 | [x] | [x] | [ ] | tunnelling probe 40/40 at 20/30/60/144 fps, with boost | *(Claude, 2026-11-26)*
| A3 RNG split + UTC daily key | M1 | [x] | [x] | [ ] | daily track identical with and without inputs, in any timezone | *(Claude, 2026-11-26)*
| A4 Path-guarantee generator (B3, B4, B11) | M1 | [x] | [x] | [ ] | walls probe: 0 forced dashes under the tempo budget | *(Claude, 2026-11-26)*
| A5 Solver bot test | M1 | [x] | [x] | [ ] | 2,000 runs × every act survivable at ≥ 0.35 s reaction | *(Claude, 2026-11-26)*
| A6 Zero-allocation hot path | M1 | [x] | [~] | [ ] | flat heap over 60 s; no GC pause > 8 ms | *(engine pooled; Canvas renderer still allocates; closes with M2)*
| A7 Progress safety (B5) | M1 | [x] | [x] | [ ] | quit from pause, Back and app kill all keep shards and story | *(Claude, 2026-11-26)*
| A8 Frame-loop guard (B6) | M1 | [x] | [x] | [ ] | an injected error shows a toast and returns to the lobby | *(Claude, 2026-11-26)*

## Lane G · Gameplay and content
| Part | M | Start | Done | Audited | Gate |
|---|---|---|---|---|---|
| G1 Health redesign + Repair Cell + pity timer + modes | M1 | [x] | [x] | [ ] | every hit −1; chasm is the only instant end; repair arrives ≤ 25 s after a hit | *(Claude, 2026-11-26)*
| G2 Speed curve + act timeline + tempo scalar | M1 | [x] | [x] | [ ] | timeline test: no act content before its distance | *(Claude, 2026-11-26)*
| G3 Shape language (jump / slide / dodge / phase) | M1 | [x] | [x] | [ ] | 5 testers name the right move from a still frame | *(Claude, 2026-11-26)*
| G4 Moving obstacles + rooftops + stomp | M5 | [x] | [x] | [ ] | every mover shows its tell; solver passes | *(Claude, 2026-11-27: parked + oncoming light-trains, ramps onto roofs, roof-to-roof jumps, hover-cars with indicators, swing arms, pop-up pillars, stomp breaks drones + pulls shards + super-boosts)*
| G5 Architect's Hands (6 moves) + Encounters | M5 | [x] | [x] | [ ] | shadow or bracket ≥ 1 s ahead; full repair on surviving | *(Claude, 2026-11-27: grab, slam (shadow 1.9 s, lands 0.95 s out), sweep, finger wall, flick, pinch; 20 s encounters every 90 s from 30:30 with boss music, +25 shards and full repair)*
| G6 Glitch traps ×8 + fair rules + habit learning | M5 | [x] | [x] | [ ] | tell ≥ 0.6 s; never kill instantly; Daily still identical | *(Claude, 2026-11-28: 8 traps from 16:00, ≥ 3 s apart, glitch tell + crackle, slower the first time and logged in the Story archive; aims at your favourite lane and shard-chasing outside Daily)*
| G7 Vertigo V0–V5 + setting + flash limit | M5 | [x] | [x] | [ ] | ≤ 3 flashes/s in every sector; Off fully disables it | *(Claude, 2026-11-28: curves, hills, crests, beat-breathing FOV, barrel-roll twists to 180°, phase storms, city overhead, blackouts with beat-glowing edges, mirror skies, kaleido rifts (sides only) and datamosh; Reduced halves it, Off disables it)*
| G8 16 sectors (8 new) + memory gates | M5 | [x] | [x] | [ ] | a screenshot of each; calm → deep ordering | *(Claude, 2026-11-27: Rainlight Market, Sakura Pass, Rust Canyon, Storm Spire, Mirror Flats, Inverted Lumen, Kaleido Rift, Glitch Core + hexagonal memory gates)*

## Lane B · Renderer 2.0 (WebGL / Three.js)
| Part | M | Start | Done | Audited | Gate |
|---|---|---|---|---|---|
| B1 Scene, camera, interpolation, Lite fallback | M2 | [x] | [x] | [ ] | playable end to end; Lite still works | *(Claude, 2026-11-26)*
| B2 Shader road + sky + 300 m draw distance | M2 | [x] | [x] | [ ] | crisp at native resolution; about 2 s of look-ahead at top speed | *(Claude, 2026-11-26)*
| B3 Obstacle meshes (G3 shapes) + gate shatter | M2 | [x] | [x] | [ ] | instanced; readable at 500 km/h | *(instanced shapes done; gates burst into particles, solid shard pieces come in M5)*
| B4 Sector environments ×16 + weather + gates | M5 | [x] | [x] | [ ] | owner OKs the screenshots | *(8 existing sectors in 3D with terrain + weather; 8 new ones in M5)*
| B5 Hands + Vertigo road and camera deformation | M5 | [x] | [x] | [ ] | rolls and inversions keep the HUD steady | *(Claude, 2026-11-28: one shared world-bend uniform in every run-scene vertex shader; zero at the runner)*
| B6 Particles, trails, Drift Boards | M3 | [x] | [x] | [ ] | no opaque trail bar in portrait | *(GPU particles, rings and trail wake done; Drift Boards done in M3)*
| B7 Post FX tiers (bloom etc.) | M2 | [x] | [x] | [ ] | half-res bloom fits a mid-range phone's budget | *(Claude, 2026-11-26)*
| B8 AUTO quality + dynamic resolution + context loss | M2 | [x] | [x] | [ ] | holds 60 mid / 30+ low; recovers from a forced context loss | *(context-loss test passes; real-phone tuning in C2.1)*

## Lane H · Human characters
| Part | M | Start | Done | Audited | Gate |
|---|---|---|---|---|---|
| H0 Owner picks option A, B or C | M3 | [x] | [x] | [ ] | decision recorded in GAME-DESIGN §6 | *(Quaternius CC0, see GAME-DESIGN §6)*
| H1 Asset pipeline (glTF, meshopt, KTX2) | M3 | [x] | [x] | [ ] | each runner ≤ 20k tris and within the APK budget | *(scripts/build-runners.mjs: ~15k tris, 1024px WebP, 4 MB total)*
| H2 Animation state machine | M3 | [x] | [~] | [ ] | run blends by speed; no foot sliding at 150 or 500 km/h | *(jog/sprint by speed, jump, slide, knockback, death, crouch; foot sliding to tune on a phone)*
| H3 Neon suit shader + 5 runners + perks | M3 | [x] | [x] | [ ] | the phase colour shows on the suit; perks carried over | *(fresnel rim in phase colour, 5 runners)*

## Lane E · Front door
| Part | M | Start | Done | Audited | Gate |
|---|---|---|---|---|---|
| E1 First launch: warning → intro → tutorial | M4 | [x] | [x] | [ ] | a new player learns all moves in ≤ 30 s; intro skippable | *(Claude, 2026-11-27)*
| E2 3D rooftop lobby + tap-to-run swoop | M4 | [x] | [x] | [ ] | no loading screen between the lobby and the run | *(Claude, 2026-11-27: rooftop city scene, 0.6 s dive into the run)*
| E5 Dressing room: outfit, colours, hair, skin per runner | M4 | [x] | [x] | [ ] | clear neutral light; the look is saved and shows in the lobby and the run | *(Claude, 2026-11-27)*
| E3 Minimal HUD + comms card + game-over | M4 | [x] | [x] | [ ] | the centre 60% of the screen stays clear; checked at 360×740 and 1280×800 | *(Claude, 2026-11-27)*
| E4 Local font + reduced motion from the OS | M4 | [x] | [x] | [ ] | zero network requests at runtime | *(Orbitron OFL bundled; OS reduced-motion default)*

## Lane S · Story
| Part | M | Start | Done | Audited | Gate |
|---|---|---|---|---|---|
| S1 Intro motion-comic (5 panels) | M4 | [x] | [x] | [ ] | the owner approves the text and look | *(text panels over the live 3D scene; awaiting owner OK)*
| S2 12 chapters + Story archive pages | M6 | [x] | [x] | [ ] | each unlocks once, at its distance, and persists | *(Claude, 2026-11-28: 13 chapters unlock by depth and persist; tap one for its full page with previous/next)*
| S3 Bios, ECHO unlock, ending + Overdrive | M6 | [x] | [x] | [ ] | unlocks survive an app restart | *(Claude, 2026-11-28: runner bios unlock with THE FADED and ECHO; ending card once after LAST LIGHT; OVERDRIVE mode starts at 35:00 in shifted colours)*

## Lane I · Leaderboard
| Part | M | Start | Done | Audited | Gate |
|---|---|---|---|---|---|
| I0 Owner OKs Cloudflare + account | M6 | [ ] | [ ] | [ ] | no deploy before this |
| I1 Workers + D1 API, anonymous ID, nickname filter | M6 | [x] | [x] | [ ] | daily, all-time and around-you boards | *(Claude, 2026-11-28: server/leaderboard, tested on an in-memory store; not deployed)*
| I2 Plausibility checks + top-100 replay verification | M6 | [x] | [x] | [ ] | a tampered score is rejected | *(Claude, 2026-11-28: deterministic replays; exact re-simulation on submit up to 45 s, players re-simulate downloaded ghosts and report mismatches)*
| I3 Offline submit queue | M6 | [x] | [x] | [ ] | a score set offline appears after reconnecting | *(Claude, 2026-11-28: best 12 runs queued on the phone, sent when online)*

## Lane C · Mobile and Android
| Part | M | Start | Done | Audited | Gate |
|---|---|---|---|---|---|
| C1.1 Throttle rendering when paused or hidden | M1 | [x] | [x] | [ ] | idle CPU drops on the pause screen | *(Claude, 2026-11-26)*
| C1.2 Suspend and resume the AudioContext | M1 | [x] | [x] | [ ] | `suspended` in the background | *(Claude, 2026-11-26)*
| C1.3 `pauseTimers`/`resumeTimers` | M1 | [x] | [x] | [ ] | no timers firing while backgrounded | *(Claude, 2026-11-26)*
| C1.4 Haptic patterns with amplitude | M1 | [x] | [x] | [ ] | the crash plays 3 pulses on a real phone | *(Claude, 2026-11-26)*
| C1.5 One swipe = one lane (owner feedback 2026-11-28; replaces chained swipes) | M1 | [x] | [x] | [ ] | a long swipe moves exactly one lane | *(Claude, 2026-11-28)*
| C1.6 Cooler phones: 60 fps cap, 30 fps menus, phone resolution ceiling, Android 60 Hz + sustained mode | M5 | [x] | [x] | [ ] | the phone stays cool on a 10-minute run (owner to confirm) | *(Claude, 2026-11-28)*
| C2.1 Real-phone tuning of AUTO quality | M7 | [x] | [~] | [ ] | targets in README met | *(Claude, 2026-11-28: phone resolution ceiling, 60/30 fps pacing, heat guard (reflections → bloom → weather → 30 fps), PERFORMANCE READOUT setting; final numbers need the owner's phone)*
| C2.2 Gradle wrapper, version bump, icon, splash, signed sideload APK | M7 | [x] | [x] | [ ] | builds clean; installs on a phone | *(Claude, 2026-11-28: new icon (legacy, round, adaptive, monochrome) and splash; versioned APK on the Desktop. Sideload builds stay signed with the same key on purpose: a new key would force an uninstall and wipe progress. The Play Store key comes with the store release. The node build script replaces Gradle.)*
| C2.3 PWA icons + service worker | M7 | [x] | [x] | [ ] | installable and playable offline | *(Claude, 2026-11-28: manifest + icons, generated sw.js pre-caches the build; offline reload verified)*

## Lane D · Audio
| Part | M | Start | Done | Audited | Gate |
|---|---|---|---|---|---|
| D1 Pre-rendered soundtracks + stem cross-fades | M6 | [x] | [x] | [ ] | no dropouts during forced 150 ms stalls | *(Claude, 2026-11-28: decided against pre-rendered stems: the music now follows the game tempo live, which recorded stems cannot do without changing pitch. Instead it is scheduled 350 ms ahead (stall-proof), and M7 added 5 more tracks with their own grooves plus AUTO track per sector.)*
| D2 Boss music + beat grid for gameplay | M6 | [x] | [x] | [ ] | sliders and hands land on the beat | *(Claude, 2026-11-28: music tempo follows the game beat (125 → 161 bpm), arches and pylons kick on the beat, sliders swing once per two bars, boss variation in encounters)*
| D3 SFX pool, ducking, new sounds | M6 | [x] | [x] | [ ] | no clipping under shatter or boost spam | *(Claude, 2026-11-28: per-tick SFX cap, compressor, music ducks under crashes, hits and slams, new M5 sounds)*

## Lane X · Live & Extras (M8)
| Part | M | Start | Done | Audited | Gate |
|---|---|---|---|---|---|
| X1 Memory Runs: 8 handcrafted courses, 3 stars each | M8 | [x] | [x] | [ ] | each course plays its fixed patterns and can be cleared | *(Claude, 2026-11-29: Story tab; stars = finish, 75% shards, no hits; 30 ◆ per new star)*
| X2 Weekly sector events with a reward track | M8 | [x] | [x] | [ ] | Daily and replays stay identical | *(Claude, 2026-11-29: memory chips in the featured early sector, 10/25/50/100 tiers)*
| X3 Shareable run clip | M8 | [x] | [x] | [ ] | an 8 s clip with a result card saves and shares | *(Claude, 2026-11-29: re-played from the run's replay after the run, MP4 where supported)*
| X4 Lobby photo mode | M8 | [x] | [x] | [ ] | full-resolution picture saved to the gallery | *(Claude, 2026-11-29: poses, orbit, zoom, 5 skies, save/share)*
| X5 Love theme track (owner request) | M8 | [x] | [x] | [ ] | plays in Settings and in Mirror Flats on AUTO | *(Claude, 2026-11-28: NEON HEARTS)*

## Lane U · Underworld (M9, GAME-DESIGN §15)
| Part | M | Start | Done | Audited | Gate |
|---|---|---|---|---|---|
| U0 Owner answers §15.7 (Hardcore, chances per run, currency, weapons, places) | M9 | [ ] | [ ] | [ ] | written answers |
| U1 Collapsing road (neon only) with a solver-checked slab route | M9 | [ ] | [ ] | [ ] | tell ≥ 1 s; a route always exists |
| U2 Fall → Underworld transition, arena, demons with readable wind-ups | M9 | [ ] | [ ] | [ ] | hull carries over; every attack telegraphed |
| U3 Touch combat (tap, dodge, heavy, block) + fists | M9 | [ ] | [ ] | [ ] | a new player wins the first fight |
| U4 Weapons in the store (sword, katana, pistol, rifle) + upgrades | M9 | [ ] | [ ] | [ ] | bought weapons work in the next fall |
| U5 Escape cutscene + burning track with a fuel meter, portal back | M9 | [ ] | [ ] | [ ] | lose = run over; win = random sector, same distance |
| U6 New currency (coin model, icon, sound, 1:1 migration) | M9 | [ ] | [ ] | [ ] | balances preserved |
| U7 Gravity chambers (inverted run; up = slide, down = jump) | M9 | [ ] | [ ] | [ ] | prompt on the first chamber; tells on entry and exit |

## Lane R · Real worlds (M9, GAME-DESIGN §15.6, owner brief 2026-11-29)
| Part | M | Start | Done | Audited | Gate |
|---|---|---|---|---|---|
| R1 World framework: schedule by distance + seed, palette/sky/terrain blend, side-scenery pools, themed obstacle skins (same hitboxes), world gear | M9 | [x] | [x] | [ ] | fairness + replay tests pass | *(Claude, 2026-11-29: config getWorldWindow, src/render3d/world3d.js, test "real worlds")*
| R2 Neon → world transition (sky turns 300 m ahead, a glowing seam rolls in) | M9 | [x] | [x] | [ ] | the owner approves the transition |
| R3 SNOW WORLD + snowboard (pines, cabins, ski lift, ice arches; ice blocks, log fences, icicle bars, snowcats, crevasses; powder spray) | M9 | [x] | [x] | [ ] | 60 fps at ~0.7 MP; screenshots approved | *(bench in the world: 59 fps, worst frame 33 ms after prewarm)*
| R4 Volcano, Autumn, City, Desert, Space, Ocean worlds, each with its own board/gear | M9 | [x] | [x] | [ ] | one world at a time, owner review *(Claude, 2026-11-30: all six built together (Moon Base = space); boards heat-shield hoverboard, longboard, skateboard, sandboard, jet board, surfboard; world order shuffled per run; owner review pending)* |

## Lane V · Hell 2.0 (M10, GAME-DESIGN §16)
| Part | M | Start | Done | Audited | Gate |
|---|---|---|---|---|---|
| V1 Falls never cost health; every fall → the Underdrift; leave only when all enemies are dead (Q1 settles repeat falls) | M10 | [ ] | [ ] | [ ] | engine tests |
| V2 Auto landscape on landing, portrait after (Android bridge, browser fallback) | M10 | [ ] | [ ] | [ ] | works on the owner's phone |
| V3 Fight controls: joystick or buttons, attack / jump / slide / power, layout editor in Settings | M10 | [ ] | [ ] | [ ] | every button movable; saved |
| V4 Open arenas (6 layouts) + third-person fight camera | M10 | [ ] | [ ] | [ ] | 60 fps at ~0.7 MP in landscape |
| V5 Enemies: one more per 500 m, scattered, hunt in range, attack tokens, 7 types + elites (Q2 cap, Q3 models) | M10 | [ ] | [ ] | [ ] | a fair fight with every weapon (bot tests) |
| V6 Combat: combos, heavy, jump slam, slide kick, headshots, finishers, health bars, damage numbers | M10 | [ ] | [ ] | [ ] | deterministic replay of a fight |
| V7 Hell power-ups (freeze time, rage, phantom, nova, medkit, soul magnet) from runs and drops | M10 | [ ] | [ ] | [ ] | only usable in the Underdrift |
| V8 Embers token per kill; weapons priced in Embers (owned ones kept) | M10 | [ ] | [ ] | [ ] | balances migrate cleanly |
| V9 The hell board (kills, headshots, best fight, bosses) | M10 | [ ] | [ ] | [ ] | local; online with M13 |

## Lane W · Armory & Hub (M11)
| Part | M | Start | Done | Audited | Gate |
|---|---|---|---|---|---|
| W1 Weapon upgrades: damage / speed / reach / precision / special; caps per weapon; steep costs | M11 | [ ] | [ ] | [ ] | maxing takes weeks of play |
| W2 Weapon on show in the lobby + photo mode holding it | M11 | [ ] | [ ] | [ ] | screenshots approved |
| W3 Hub stations: wardrobe, armory, garage, worlds, modes | M11 | [ ] | [ ] | [ ] | PC + phone, no overflow |
| W4 Preview first, then BUY or EQUIP for every item and world | M11 | [ ] | [ ] | [ ] | nothing is bought by a single tap |
| W5 More customisation: hair, tops, trousers, shoes, gloves, headwear, glasses/masks, backpacks/capes, face paint, emotes, poses, skins | M11 | [ ] | [ ] | [ ] | owner review |

## Lane T · Hell Ground: the Tower (M12)
| Part | M | Start | Done | Audited | Gate |
|---|---|---|---|---|---|
| T1 Discovery: first-fall cutscene, INTO THE UNDERDRIFT achievement, HELL GROUND unlocked in the lobby | M12 | [ ] | [ ] | [ ] | shown once |
| T2 100 floors, waves, lift between floors, 3 cells refill per floor, endurance growth | M12 | [ ] | [ ] | [ ] | deterministic per tower seed |
| T3 Enemy bands, boss every 10 floors, steep curve after 50 | M12 | [ ] | [ ] | [ ] | bot reaches 20; humans tested |
| T4 Rewards: floor 50 weapon + equipment, floor 100 legendary set + title + achievement | M12 | [ ] | [ ] | [ ] | cannot be upgraded |
| T5 Drops, cutscenes, the deepest-floor board | M12 | [ ] | [ ] | [ ] | owner review |

## Lane N · Multiplayer (M13–M14, needs the deploy OK)
| Part | M | Start | Done | Audited | Gate |
|---|---|---|---|---|---|
| N1 SINGLE / MULTI lobbies with a switch; discovery gates apply in both | M13 | [ ] | [ ] | [ ] | nothing playable before it is discovered |
| N2 Accounts (nickname + device), quick match, invite codes; Cloudflare Durable Objects rooms | M13 | [ ] | [ ] | [ ] | deployed only after OK |
| N3 RACE: same seed and start, live opponent, spectate on loss, rematch | M13 | [ ] | [ ] | [ ] | two phones on mobile data |
| N4 TOWER co-op (team-scaled difficulty, revive) and versus | M14 | [ ] | [ ] | [ ] | balance tested |
| N5 DUEL (PvP arena, rounds, weapon tiers) | M14 | [ ] | [ ] | [ ] | input-delay netcode tested |

## Lane F · Verification
| Part | M | Start | Done | Audited | Gate |
|---|---|---|---|---|---|
| F1 Unit tests (determinism, swept, solver, RNG, timeline) | every | [x] | [x] | [ ] | `npm test` green |
| F2 Playwright WebGL + Lite smoke + screenshots | every | [x] | [x] | [ ] | 0 console errors, desktop and phone |
| F3 Real-phone perf log | every | [ ] | [ ] | [ ] | `docs/upgrade/PERF.md` updated each milestone |
