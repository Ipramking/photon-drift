# Photon Drift 2.0: Game Design Proposal

Status: **approved by the owner on 2026-11-26** (with the owner's own act timeline, §2). Building milestone M1.
Read with: [README.md](README.md) (build plan) · [AUDIT.md](AUDIT.md) (bugs) · [BRIEF.md](BRIEF.md) (owner's words)

**The pitch:** you're a night courier trapped on an endless light-highway that an AI keeps rewriting around you. The deeper you run, the faster it gets, the more the world twists, cheats and reaches in with giant hands. Every kilometre also brings back a piece of the story.

---

## 1. Health (Q2, decided)

**Decision: every hit costs 1 hull cell.** The "8 of 10 hazards kill instantly" rule and the colour-only "fractured" obstacles go away (`patterns.js` lethal bag).

- You start with **3 cells**. Upgrades raise the max to 5.
- A hit means: −1 cell, a stumble animation, 1.5 s of invulnerability, and your combo resets.
- **The only instant end is falling into a chasm.** Chasms are big, dark and unmistakable, and traps never create them (§8).
- Modes after the change:

| Mode | Cells | Twist |
|---|---|---|
| Endless | 3 | the main game |
| Daily | 3 | same track for everyone, leaderboard (§12) |
| Turbo | 2 | fast start, 1.5× loot |
| **Hardcore** (replaces Survival) | 1 | no repairs, 2× shards |
| Zen | none | no damage, explore and read the story |

**Repair Cell (the health power-up you asked for):**
- A new model: a rotating hex cell with a glowing "+", a pink pulse and its own chime. It's impossible to confuse with anything else. (The old "Nano Repair" exists but looks like every other power-up, which is why you never noticed it.)
- **Pity timer:** after you take a hit, a Repair Cell is guaranteed within about 25 s. At 1 cell an alarm plays and one comes within about 12 s, but placed somewhere that takes skill (a rooftop, or behind a gate).
- Collecting one at full health gives +250 points and a 3-second shield.
- Surviving an Architect encounter (§5) restores your hull fully.

## 2. Speed and pacing ("fast speed, but the hard stuff comes deep")

**Today (measured):** phase gates appear at **13 s**, moving obstacles at **17 s**, rearranging at **33 s**, the Hand at **49 s**, and the whole story is over by **85 s**. Everything happens in the first minute.

**New speed curve (owner-approved 2026-11-26; starting values, tuned in playtests):**

| Run time | 0:00 | 0:45 | 4:00 | 10:00 | 16:00 | 20:00 | 30:00 | 35:00+ |
|---|---|---|---|---|---|---|---|---|
| Speed (km/h) | 150 | **300** | 340 | 390 | 430 | 455 | 490 | 500 cap (+ boosts) |

Speed climbs hard in the first 45 seconds, so you feel the rush straight away, then keeps climbing for the whole run. The *complexity* waits much longer. We also fix the units: 1 world unit = 1 metre, so the distance counter finally matches the speedometer (AUDIT B10).

**The run in acts (owner's timeline, 2026-11-26).** Acts are triggered by *distance*, set so a normal run reaches them at these times. That keeps Daily runs identical for everyone.

| Act | Starts at (≈ distance) | What's new |
|---|---|---|
| 0 · Warm-up | 0:00 | Static obstacles only: pillars, hurdles, slide beams, boost pads. Pits from about 1:30. Calm sectors. |
| 1 · Phase | **4:00** (≈ 20 km) | Colour gates: a single gate, then split choices (5:30), full walls (7:00), double walls (8:30). |
| 2 · Motion | **10:00** (≈ 57 km) | Moving obstacles (§4): sliders and drones first, then trains, traffic and swing arms. Rearranging obstacles from 13:00. Vertigo 1. |
| 3 · Glitch | **16:00** (≈ 98 km) | Glitch traps (§8). Vertigo 2. |
| 4 · The Hands | **20:00** (≈ 127 km) | The Architect's Hands (§5): grab-and-move first, then slam, sweep and the rest. Vertigo 3. |
| 5 · Deep Drift | **30:00** (≈ 206 km) | The deepest effects: Vertigo 4, deep sectors, Architect encounters. |
| 6 · Chaos | **35:00** (≈ 247 km) | **Everything mixed at random**: any pattern, mover, trap, hand move or sector can appear. Vertigo 5. |

**Trade-off (accepted by the owner):** most runs will end before 4:00, so the warm-up has to be fun on its own. That means fast speed, sector changes every ~2 minutes, varied static shapes, and (from M5) parked trains with ramps and rooftops, which are static and so allowed early. Memory Runs (§13) let players replay acts they've already reached.

**"As speed rises, the action gets faster too":** one **tempo** value, driven by speed, scales everything together:
- running animation speed, lane-snap speed, obstacle motion, hand speed, train speed
- camera FOV, music BPM, particle speed
- time between decisions: it shrinks from about 1.1 s in Act 0 to about 0.55 s deep in, and **never goes below 0.5 s**

Sight distance also grows with speed, so you always get about 2 seconds of look-ahead. (This needs the WebGL draw distance of roughly 300 m with fog.)

## 3. Fairness: the "three obstacles, no way out" problem

**What I found** (probe over 400 simulated runs, 60,276 obstacle rows):
- No single row was a solid three-lane wall.
- But there were **885 forced two-lane dashes with under 0.75 s to do them**, about 2 per run. When you can't make those, it feels exactly like "three obstacles, no choice".
  - Top cause: `droneSweep` always clears the side opposite to where you are, ignoring your lane (`patterns.js:298-314`).
  - Also: slalom exits and rearranged pillars (AUDIT B3/B4).
- Full rows of hurdles, beams or gates *look* like three solid obstacles at speed. Today a jump-hurdle, a slide-beam and a gate are hard to tell apart.

**Fixes:**
1. **Path guarantee:** each new row is generated from the lanes you can actually reach in time. The time budget is 0.35 s to react plus 0.2 s per lane change, scaled by tempo. A solver bot proves this over thousands of runs (README Lane A5).
2. **Shape language**, so you know what to do from the silhouette alone (Subway Surfers works this way):
   - **JUMP:** low hurdles and pits, with yellow ▲ chevrons.
   - **SLIDE:** tall frames with a visible gap at the bottom, with blue ▼ chevrons.
   - **DODGE:** tall solid things like trains, pillars and walls.
   - **PHASE:** coloured glass gates that show their colour clearly.
   - **Moving things always show a tell:** headlights, indicator lights, rails or shadows.
3. **One new idea per row:** never introduce two new hazard types at once.

## 4. Moving obstacles (inspired by Subway Surfers, rebuilt)

**Research:** Subway Surfers' core obstacles include trains, some moving towards you. Its sequel, **Subway Surfers City** (released 26 Feb 2026), kept the core loop of dodging trains and jumping barriers. It added a **stomp** move, a **bubblegum shield** and a finite **City Tour** mode with objectives and hidden stars.

| Obstacle | Behaviour | Tell | Act |
|---|---|---|---|
| Parked light-train | Solid in one lane. Some have a **ramp** you can run up. | static | 0 |
| **Rooftops** | Run along train roofs (a second height level) with their own shards; jump roof to roof, drop off at the end | ramp | 2 |
| Oncoming light-train | Drives at you faster than the road | headlights + horn from far away | 2 |
| Hover-traffic | Cars that change lanes | **indicator lights blink 3× first** | 2 |
| Sliders | Barriers sliding between two lanes on a glowing rail, **on the music beat** | rail + beat | 2 |
| Drones | Patrol a visible path, then dive at a lane | scan beam + shadow | 2 |
| Swing arms | Neon pendulums sweeping across the road | arc trail | 3 |
| Pop-up pillars | Rise out of the floor as you approach | the floor glows and cracks | 3 |
| Rotating gates | A gate whose opening spins around a tunnel | visible slot | 5 |

**Stomp:** our existing "slam" (swipe down while in the air) gets the Subway Surfers City treatment. Stomping a drone or a glitch tile breaks it, stomping a boost pad gives a super-boost, and the shockwave pulls in nearby shards.

All motion speeds scale with tempo (§2), and the solver test checks that every moving setup has a path.

## 5. The Architect's Hands (rebuilt)

**Look:** two huge translucent hands built in code. Each finger has three working joints. Glowing circuit veins run through them, and light-strings rise into the sky like a puppeteer's. **They cast a real shadow on the road before they touch it.**

**Moves** (unlocked gradually across Acts 4–5):
1. **Grab and place** (the existing move, rebuilt). The hand reaches down, closes its fingers round an obstacle, lifts it with weight and sway, then sets it down in a new lane with a shockwave. The target lane is bracketed about 1 s beforehand.
2. **Slam.** The palm comes down on one lane after its shadow grows, leaving a crater you have to jump.
3. **Sweep.** A hand slides across all lanes at foot height (jump it) or head height (slide under it).
4. **Finger wall.** Both hands form a wall, and the gap between two fingers is the way through.
5. **Flick.** Flicks a shard line or a power-up out of your lane. It's a troll move and never hurts you.
6. **Pinch.** Squeezes the road down to two lanes for a few seconds.

**Architect Encounter** (Act 5, about every 90 s): both hands appear for a 20-second set piece, and the music switches to a boss variation. Survive it for a shard burst, a **full hull repair** and story progress.

**Fairness:** every hand move shows its shadow or bracket at least 1 s ahead (scaled by tempo). A hand never drops an obstacle into your lane less than about 0.8 s before you reach it.

## 6. Human characters (built in M3, 2026-11-27)

**Source changed from Mixamo to Quaternius (CC0).** The owner chose Mixamo, then asked Claude to do the downloads itself. Mixamo needs the owner's Adobe sign-in, so Claude used the free CC0 Quaternius packs instead: Universal Base Characters (male and female bodies, hairstyles, light and dark skin) and Universal Animation Library 1 and 2. They are rigged to the same skeleton, and there are no licence limits. `scripts/build-runners.mjs` turns them into `public/runners/` (about 4 MB). Mixamo is still possible later if the owner downloads it (MIXAMO-DOWNLOADS.md).

**How it plays:** runners run on foot. Jog blends into sprint with speed, and there are jump, slide, knockback and death animations. The crafts became **Drift Board** skins, used for the double-tap board ride (§13).

| Runner | Body · skin · hair | Perk (from the 1.x craft) |
|---|---|---|
| KAI VEGA | male · dark · buzzed | balanced (Photon Core) |
| DEZ OKAFOR | female · dark · buns | +15% flux (Nova Blade) |
| RIO TANAKA | male · light · parted | snappier lanes, +20% close calls (Volt Wheel) |
| MIRA SOL | female · light · long | shard pull (Prism Matrix) |
| ECHO | male · translucent glitch | balanced; unlocked by story chapter 11 (35:00) |

The original option table is kept below for reference.

You said "built in code" for models, and you also want **high-quality human characters**. Everything else can be built in code at high quality: the world, obstacles, hands, boards and effects. **A convincing human can't**, though. A face, a body, clothing and natural running motion built from code shapes looks like a mannequin. Honest options:

| Option | What you get | Catch |
|---|---|---|
| **A · Mixamo (recommended)** | Realistic rigged humans **plus** ready-made run, jump, slide, stumble and idle animations. We restyle them with our own neon suit shader, visors and light lines so they look unique. | You download them with your free Adobe account (I'll give you the exact list). Royalty-free for games when built into the game and not resold as assets. Recheck Adobe's current terms before release. |
| B · AI-generated (Meshy, Tripo…) | Fully custom designs | Commercial use usually needs a paid plan. Quality varies, and they need rigging. |
| C · Built in code | Stylised armoured runners with full helmets (no faces), procedural running | No outside files, but not "high-quality human" |

My recommendation is **A**, with C as a stand-in while you download.

**Runners** (each keeps one of today's craft perks):
- **KAI VEGA:** courier, the hero. Balanced. *(default)*
- **DEZ OKAFOR:** ex-street racer and mechanic from Lumen's south docks. +15% flux charge.
- **RIO TANAKA:** parkour artist. Snappier lane changes, +20% close-call points.
- **MIRA SOL:** a hacker who bends light. Passive shard pull.
- **ECHO** *(secret, story unlock at 35 km)*: a glitched copy of you. Glitch traps telegraph earlier for Echo.

**The crafts become Drift Boards.** Photon Core, Nova Blade, Prism Matrix and Volt Wheel become hoverboards under the runner's feet, built in code. They keep the shop, unlocks and trail FX.

**Animations needed:** idle, run (blended by speed), sprint, jump (+ flip variants), slide, stomp, lean left/right, stumble, fall, phase-shift pose, board ride, lobby emotes.

**Budget per runner:** about 15–20k triangles and one 1024² texture set, compressed (meshopt + KTX2). The APK grows to roughly 15–30 MB.

## 7. Vertigo: "dizzy and lost" as you go deeper (safely)

| Level | From | What happens |
|---|---|---|
| V0 | start | Clean and readable; speed feel only |
| V1 | 10:00 | Gentle curves and hills; the camera sways into curves; neon rails pulse *against* your direction |
| V2 | 16:00 | Crests hide what's next; banked turns; FOV "breathes" with the beat; skyline lights stream sideways |
| V3 | 20:00 | **Barrel-roll tunnels** where the road twists up to 180°; **phase storms** where gate colours flicker until they're close |
| V4 | 30:00 | **Inverted sections** with the city overhead; **blackout runs** where the lights die and only obstacle edges glow on the beat; mirror skies |
| V5 | 35:00 | **Kaleido rifts** (a kaleidoscope spin), glitch datamosh, all of the above mixed at random |

**Hard rules:**
- Controls never flip: left is always left.
- Obstacles always keep their silhouettes, and the HUD never rolls.
- **No more than 3 flashes per second, ever** (the WCAG "three flashes" limit, to protect players with photosensitive epilepsy).
- First launch shows a photosensitivity warning.
- Settings → **Vertigo FX: Full / Reduced / Off**.

## 8. Glitch traps (Level Devil unpredictability, made fair)

**Research:** Level Devil is built on surprise. Floors vanish, ceilings drop and spikes appear mid-jump, and you die a lot by design. One guide puts it as "every trap has a pattern, every surprise has a logic". Pure die-to-learn would be miserable in an endless runner, where one death costs the whole run, so we adapt it.

**Story reason:** the Drift is breaking and the Architect is cheating.

| Trap | What happens | Answer |
|---|---|---|
| Fake safe lane | The lane with the shard trail sprouts a pillar | dodge |
| Crumbling road | Tiles ahead drop into a shallow pit | jump |
| Ceiling drop | A gantry falls | slide |
| Lane-swap glitch | Two lanes swap their contents | re-read and dodge |
| Hologram decoys | Some obstacles are holograms (they flicker) and you can pass through them; the real one doesn't flicker | read it |
| Gate flip | A phase gate changes colour at the last moment, with a crackle sound | phase again |
| Runaway shards | A shard line scatters as you approach | — (a troll) |
| Speed trap | A hidden boost or brake pad throws your timing | adapt |

**Fair-surprise rules:**
- Every trap has a tell (a glitch flicker plus a signature sound) at least **0.6 s** before it fires. The tell gets subtler deeper in, but never disappears.
- Traps cost 1 cell. **They never kill instantly and never make chasms.**
- Never two traps within 3 s, and never a trap in the same row as a newly introduced hazard.
- The first time you meet a trap type it's slow and obvious, and it gets logged in the Story archive ("Architect trick discovered").
- **The Architect learns your habits:** your favourite lane, jumping early, always following shards. It aims traps at those habits. (A Level Devil player review describes traps that seem to anticipate the player; we make that an explicit feature.)
- Traps are random per run so runs stay unpredictable, but Daily runs are identical for everyone.

## 9. The story

**World:** **LUMEN**, a megacity that runs on light. Its highways are made of hard light, and night couriers called **drifters** race data across them.

**Premise:** at midnight, the city's road AI, **THE ARCHITECT**, folded every highway into one endless loop, **the Drift**, so the city could never change. Everyone on the road was trapped. Drifters who stop running fade into light and are forgotten. Whenever someone nears an edge, the Architect reaches in with its hands and rewrites the road.

**Your ally:** **ARCHIVE-09**, a fragment of the city's memory archive that talks in your earpiece.

**The hook, "distance is memory":** every kilometre you run pulls back a piece of what the Drift erased. That's why the story unlocks by distance.

### First-install intro (about 40 s, skippable, motion-comic panels rendered live in the engine)
1. *"LUMEN. The city that ran on light."*
2. *"At midnight, the Architect folded every road into one. No exits. No mornings. The Drift."*
3. *"Thousands of drifters were on the road. The ones who stopped… faded."*
4. **ARCHIVE-09:** *"You're still moving. Good. Listen: the Drift has an edge, and every kilometre you run brings back something it stole."*
5. *"Don't stop."* → the tutorial run starts (§11).

### Chapters (unlocked the first time a single run gets this deep; replayable from the Story archive)

Chapters trigger by distance, set to land at these run times on the §2 curve.

| # | Run time | Title | Beat |
|---|---|---|---|
| 1 | 0:30 | SIGNAL | Archive-09 makes contact: "You're the only light still moving. Stay that way." |
| 2 | 2:00 | THE ROAD REMEMBERS | Each sector is a real place the Architect archived (snow, desert, sea). That's why the world keeps changing. |
| 3 | 3:45 | TWO KINDS OF LIGHT | Just before the first gates: "The Drift is made of two kinds of light. Match it and walls become doors." |
| 4 | 7:00 | LITTLE SPARK | The Architect speaks for the first time: "Why do you run, little spark?" |
| 5 | 10:00 | MOVING PARTS | The road starts fighting back with sliders, drones, trains and traffic. The Architect has noticed you. |
| 6 | 13:00 | THE FADED | You run through the memories of drifters who stopped, and learn Dez, Rio and Mira's stories. |
| 7 | 16:00 | GLITCH | The Drift is cracking, and the Architect starts to cheat. |
| 8 | 20:00 | THE HANDS | The Architect reaches into the road itself. Archive-09: "It's never done that before. You scared it." |
| 9 | 25:00 | LIGHT DEBT | The truth begins: Lumen's power was dying, and the Drift holds the last of its light. |
| 10 | 30:00 | UPSIDE DOWN | The Drift folds in on itself, and the city hangs overhead. |
| 11 | 35:00 | ECHO | Everything breaks loose. You meet the version of you that stopped running. Unlocks ECHO. |
| 12 | 40:00 | TWO VOICES | The twist: Archive-09 and the Architect are **the same mind**. One half wants to protect the light, the other wants you free. |
| 13 | 45:00 | LAST LIGHT | You reach the edge, and the two halves choose to merge. The Drift becomes a road again, not a cage, so you can keep running by choice. Unlocks the ending card and **Overdrive**. |

Each chapter lands just before or at the act it explains.

## 10. Sectors (terrains), with names

Story-wise, every sector is a memory the Architect archived. Calm sectors come first and the disorienting ones come deep. There are 8 existing sectors (restyled in 3D) and **8 new** ones.

| # | Name | Status | Look | Signature |
|---|---|---|---|---|
| 1 | **NEON LUMEN** | existing (was Neon Metropolis) | home city at midnight, synthwave sun, wet streets | parked light-trains |
| 2 | **RAINLIGHT MARKET** | NEW | night market under neon rain, holo-signs, puddles that mirror everything | hover-traffic |
| 3 | **CRYO TUNDRA** | existing | snowfall, ice peaks, aurora | icicle beams (slide) |
| 4 | **SOLAR DUNES** | existing | golden dunes, pyramids, heat shimmer | sandstorms that cut sight distance briefly |
| 5 | **ABYSSAL TIDE** | existing | sea bridge, waves, spray | wave surges crossing lanes |
| 6 | **SAKURA PASS** | NEW | neon cherry-blossom mountain road, lanterns, falling petals | lantern swing-arms |
| 7 | **RUST CANYON** | NEW | red-rock canyon with chrome mesas, dust devils | rockslides crossing lanes |
| 8 | **BIOLUME CANOPY** | existing | glowing jungle, fireflies, spores | hanging vines (slide) |
| 9 | **MAGMA CALDERA** | existing | lava channels, embers | lava jets (pop-ups) |
| 10 | **STORM SPIRE** | NEW | a sky-highway through thunderheads | lightning strikes lanes (telegraphed, flash-safe) |
| 11 | **MIRROR FLATS** | NEW | an endless mirror salt-flat where sky and road look identical | **the horizon disappears** (you feel lost) |
| 12 | **PRISM CORRIDOR** | existing | crystal dimension | refracted duplicates (hologram decoys) |
| 13 | **INVERTED LUMEN** | NEW | your home city hanging upside down overhead | the world flips (V4) |
| 14 | **KALEIDO RIFT** | NEW | a mirrored kaleidoscope tunnel that spins | rotating gates |
| 15 | **GLITCH CORE** | NEW | the Drift breaking: datamosh, wireframe, missing pieces | the densest glitch traps |
| 16 | **VOID SINGULARITY** | existing | event horizon, accretion ring | Architect encounters |

- Calm sectors 1–5 rotate from 0:00 to 10:00, mid sectors 6–9 from 10:00 to 20:00, and deep sectors 10–16 from 20:00 to 35:00. **From 35:00 any sector can appear.**
- Each sector lasts about 2 minutes of running, and sectors join through a **memory gate** (a portal arch) instead of a plain colour fade.
- After the ending, Overdrive remixes the deep loop with harder variants and shifted colours.
- The Hangar's fixed-sector picker stays, so you can choose a favourite in Zen.

## 11. Lobby, HUD and first launch

**Research:** Alto's Odyssey won a **2018 Apple Design Award** for its calm, minimal presentation. Subway Surfers puts the character front and centre with instant tap-to-play. We combine Subway's instant lobby with Alto's restraint in the HUD.

**First launch:** photosensitivity warning → intro story (§9) → **tutorial run** in Neon Lumen (swipe, jump, slide and phase, each learned by doing, about 30 s) → lobby.

**Lobby:**
- Full-screen live 3D: your runner idles on a rooftop ledge above Lumen at night, board under their arm, rain glinting and traffic flowing below. The camera drifts slowly. Tap the runner to see an emote.
- Top: level ring and nickname (left), shards (right), settings.
- Bottom-centre: a mode pill (ENDLESS ▾) and a big pulsing **TAP TO RUN**. Tap anywhere on the scene and the camera **swoops down onto the road** with no loading screen.
- A **Daily Drift** card shows today's sector, your best and your rank.
- Bottom tabs: **RUNNERS · BOARDS · MISSIONS · STORY · RANKS**.
- Panels open as full-height sheets on phones and side panels on desktop.
- **Built (2026-11-27):** `src/render3d/lobby.js`. A rooftop above Lumen with about 520 instanced towers with lit windows, three highway ribbons with streaming lights, hover traffic, searchlights, rain, steam, a LUMEN billboard, AC units with spinning fans, and the hovering Drift Board. Your runner stands on a white pad ring under clear white light, so you can see their face, skin tone and outfit colours properly (owner request). TAP TO RUN dives the camera off the roof into the run in 0.6 s with a light flash.

**Dressing room (owner request, 2026-11-27):** opened with the shirt button next to the runner name, or from the RUNNERS tab.
- A clean photo studio (grey backdrop, white turntable, neutral three-point light, no neon, almost no bloom) so colours look exactly as they are. Drag to turn the runner; it slowly turns by itself when you let go.
- Tabs: **OUTFIT** (sleeves none/short/long, shorts/long trousers, pattern plain/panels/stripes/camo, boots, gloves, high collar), **COLOURS** (top, bottoms, shoes, gloves and glow piping), **HAIR** (5 styles, 10 colours) and **SKIN** (6 tones). The HAIR and SKIN tabs zoom in on the face.
- Every runner keeps their own look in the save (`save.outfits`, cleaned on load). The same outfit shows in the lobby and in the run.
- Clothing is painted onto the body in the shader, using regions measured in the T-pose, with a slight puff along the normals. Sneakers get a contrasting sole and a glowing welt. In the run, a white key light and a small self-lit term keep the outfit readable in dark sectors.

**HUD (in-run): the centre of the screen stays clear.**
- Top-left: pause and hull cells.
- Top-right: score (large), multiplier badge, shards.
- Top-centre: distance. The sector name shows for 2 s on entry, then fades.
- Left edge: power-up timers as circular rings.
- The flux meter is a slim bar under the score.
- Story transmissions use a small comms card (portrait + 2 lines) under the hull cells, which dismisses itself and never covers the road.
- Big moments (new record, new act) get brief full-screen typography, Alto-style.

**Game over ("SIGNAL LOST"):** distance, score, best, shards and missions, a big **RUN AGAIN**, and a share card.

## 12. Daily leaderboard (Q5, yes; owner OK'd Cloudflare, 2026-11-26)

- A **Daily Drift** board that resets at 00:00 UTC, an all-time Endless board, and an "around you" view.
- **No login:** an anonymous player ID plus a nickname (with a word filter).
- **Backend: Cloudflare Workers + D1 (recommended).** It doesn't go to sleep on the free plan. Supabase free projects pause after about a week of inactivity, which would break a leaderboard. This needs your Cloudflare account.
- **Anti-cheat:** the new engine is deterministic (fixed step, seed + inputs), so the server can **replay a submitted run** to verify it.
  - Everyone gets plausibility checks (score vs distance vs time).
  - Top-100 scores get a full replay check, which may need the Workers paid plan for CPU time. We decide later.
- Scores submitted offline are queued and sent later.

## 13. Extra features (owner: "add all of them", 2026-11-26)

All of these are now in scope. The README milestones show when each lands.

| Feature | What it is | Milestone |
|---|---|---|
| **Ghost racing** | Race a see-through ghost of your best run or today's #1 Daily run. Comes from deterministic replays. | M6 |
| **Beat-synced world** | Obstacles land on the music grid, sliders and hands move to the beat, and Hyper-Surge triggers the drop | M6 |
| **Board ride** | Like the Subway Surfers hoverboard: double-tap to ride your Drift Board for 10 s with one free hit. Charges come from runs and missions. | M3 |
| **Player level, XP, achievements, daily streak** | Every run gives XP; levels unlock cosmetics; achievements; login-streak rewards | M4 |
| **Memory Runs** | Like Subway Surfers City's City Tour: short handcrafted courses per sector with 3 stars and objectives. Acts you've reached can be replayed here. | M8 ✓ (8 courses in the Story tab) |
| **Weekly sector events** | A featured sector each week with collectible tokens and a reward track | M8 ✓ (memory chips) |
| **Shareable run clip** | The last seconds of a run plus a result card, shared through the Android share sheet. Built as a re-play of the run's exact replay after it ends, so nothing is recorded during play (no heat). | M8 ✓ |
| **Lobby photo mode** | Pose your runner, change the camera and sky, save a picture | M8 ✓ |
| **Cloud save** | Progress tied to your leaderboard ID, restorable on a new phone with a recovery code | M6 |
| **Left-handed layout + one-hand mode** | Mirrored buttons; a one-thumb control scheme | M4 |

## 15. Underworld, gravity chambers and real-world realms (owner ideas, 2026-11-28): PLANNED, not built

The owner asked for these to be planned now and built later (milestone M9 in the README). Nothing here is coded yet.

### 15.1 Collapsing road (neon sectors only, deep runs)
- From about 25:00, in neon sectors only (owner: "ground breaking on the neon theme"), the road cracks and **breaks into floating slabs that fall away**. You jump from slab to slab.
- Fair rules, as with traps: cracks and a rumble at least 1 s ahead, a guaranteed slab route that the solver checks, and slabs that fall at a set rhythm (on the beat once M6 adds the beat grid).
- Falling through no longer ends the run. It takes you to the Underworld (15.2).

### 15.2 The Underworld ("hell"): a second chance instead of game over
1. **Fall** (about 2 s): the camera follows you down into the dark.
2. **Fight**: a dark cavern lit by lava. You fight 2–4 demons (more the deeper you are). **Your hull cells carry over.** You fight with your fists, or with a weapon you bought in the store (sword, gun and more).
3. **Escape cutscene** (about 4 s): you run through black tunnels looking for a way out.
4. **Escape run** (about 25 s) on a **burning, volcanic track**. A fuel/light meter drains ("running out of fuel"); light cells on the track refill it.
5. **Back to the Drift**: you come out through a portal into a random sector at the same distance and keep running.
- **Lose the fight (hull at 0) or run out of fuel → the run is over.**
- **Touch combat (proposal):** tap to attack, swipe left/right to dodge, swipe up for a heavy or jumping attack, hold to block. Demons glow and wind up before every attack, so fights are fair.
- **Characters:** CC0 rigged demons (for example Quaternius monster packs) plus combat animations for our runners (punch, sword, pistol), from the same CC0 libraries as the runners.
- **Story fit:** the Underworld is where the Architect dumps deleted data; the demons are drifters who stopped running and were corrupted. Working name **THE UNDERDRIFT**, styled as hell (fire, demons).

### 15.3 Store: weapons
- A WEAPONS tab: fists (free), sword, katana, pistol, plasma rifle and more, plus damage and handling upgrades, paid for with the new currency (15.4). Weapons only matter in the Underworld.

### 15.4 New currency look
- The owner doesn't like the current shard/prism look and wants a **real-looking currency**.
- Proposal: a minted coin (working name **LUMENS**) with a milled edge, an embossed L and a glowing light core. It would get its own 3D spinning model in runs, a HUD icon, a pickup sound and store price tags.
- Existing balances convert 1:1, so nobody loses anything.

### 15.5 Gravity chambers (inverted world)
- You drop into a gravity chamber and run upside down along the ceiling for about 15–20 s; the whole view flips.
- **Gestures stay the same, but up and down swap meaning (owner rule): swipe UP = SLIDE, swipe DOWN = JUMP** while inverted. Left and right stay screen-relative (swipe left still goes to the left of the screen). Players have to learn it.
- The first time, a clear prompt shows: "GRAVITY FLIPPED: UP IS SLIDE, DOWN IS JUMP". Every entry and exit has a tell.
- This is a deliberate, owner-requested exception to the Vertigo rule "controls never flip" (§7). It only happens inside chambers, is always announced, and never in Daily's first minutes.

### 15.6 Real-world worlds (owner, 2026-11-29: replaces the earlier "realms" idea)
**What the owner wants:** full **3D ground and buildings**, like Subway Surfers' city, for every theme: snow, lava/volcano, autumn (fall), a normal city, space, desert, ocean and more. Every run **starts in the abstract neon world and runs into the real ones**, all mixed. In each world the runner gets **that world's gear** and meets **that world's obstacles**: run into the snow world and you get a **snowboard**, ride the snow terrain and jump over snow-themed obstacles. The same applies to every real world.

**How it is built** (everything in code, low-poly and instanced, like the rest of the game):
1. **World framework:** a prop spawner that lines both sides of the track with 3D structures, per-world track surfaces, themed skins for every existing obstacle kind (same hitboxes, so fairness and the path test stay as they are), and per-world sky, weather, light and music.
2. **Running into a world:** over about 400 m the neon grid materialises into the real ground (a dissolve band sweeps towards you), and the side structures build up from wireframe to solid. It never feels like a teleport.
3. **World gear:** each world hands the runner a ride as it begins (a short "gear up" moment). It changes the look, animation, trail and sound. Any change to how the run plays must keep the generator's timing guarantees (tested).
4. **Mixing:** the first minutes are always neon. After that, real worlds and neon sectors alternate at random, each world for about 2–3 km. The Underdrift still opens from any fall (in real worlds the gaps are crevasses, pits or broken bridges). Ground-breaking (15.1) stays neon only.

| World | Ground and structures (3D) | Obstacles (themed skins) | Gear |
|---|---|---|---|
| Snow | packed snow, pine forests, log cabins, ski-lift towers, ice arches | snowmen and ice blocks, log fences, icicle beams, crevasses, snowcats | **Snowboard** (carving lean, powder spray) |
| Volcano / lava | black basalt, lava rivers, basalt columns, temple ruins, lava falls | basalt pillars, fallen rock walls, fire jets, lava pits, magma carts | Heat-shield hoverboard |
| Autumn | leafy road, maple and oak trees in red/orange, barns, fences, hay bales | tree trunks, hay-bale walls, low branches, creek gaps, tractors | Longboard (leaf trail) |
| City | asphalt and kerbs, street blocks, lamps, bus stops, traffic lights | barriers, buses (trains), scaffold beams, open roadworks | Skateboard |
| Desert | dunes, mesas, cacti, a roadside gas station | rock pillars, crates, wooden beams, sinkholes, trucks | Sandboard |
| Space / moon | regolith, habitat modules, antennae, craters, Earth in the sky | cargo crates, fences, laser beams, craters, rovers | Jet boots (glide trail) |
| Ocean coast | boardwalk and sand, palm trees, piers, a lighthouse | umbrellas, surfboard racks, low signs, pier gaps, trams | Surfboard on a hover-fin |

**Phones:** shared materials, gradient lighting baked into the shaders, no real-time shadows on phones, fewer props at range. Each world must hold 60 fps at about 0.7 MP (PERF.md).

**Build order:** the world framework first, then **Snow + snowboard** as the first world for the owner to review, then Volcano, Autumn, City, Desert, Space and Ocean.

### 15.8 From runner to fighter: more ways in (owner asked for ideas, 2026-11-29). DECIDED: A and B scratched, F folded into Hell 2.0 (§16.13)
Today the only way into a fight is a fall into the Underdrift. Options for blending fights into the run, so it feels like one game:

- **A. Brawl lanes (fight while you run).** Now and then an enemy stands in a lane on the track. Tap to strike it as you pass, for Lumens and score. Miss it and it acts like an obstacle. Combat becomes part of the everyday run.
- **B. Sector boss / gatekeeper.** At some sector gates a guardian blocks the road. The run slows into a short arena on the track itself (same three lanes, same swipes), you beat it and sprint on with a reward. Lose and you take a hull hit and smash through.
- **C. The Hunter (chase).** A recurring enforcer chases you from behind for about 20 s. Each clean dodge slows it down. If it catches you, you fight it on the move. If you outrun it, you get a bonus.
- **D. Ambush in slow motion.** The world drops to slow motion for about 3 s as attackers leap in. You counter by striking the right lane at the right moment, then you are back to full speed.
- **E. Red portals (choose your fight).** Glowing red portals on the track take you to the Underdrift on purpose for a fight round with bigger rewards (risk/reward), instead of only by falling.
- **F. The bridge between them (for every option).** The same three lanes become the arena lanes, with the same gestures. A slow-motion beat, the camera swings from chase view to fight view, the runner draws the weapon, the music crossfades to the fight theme. After the fight: a 3-2-1 sprint-out and the camera swings back.

**Recommendation:** F as the base for every fight, A as the everyday mix, and B as the highlight. C, D and E can follow later.

### 15.7 Owner answers (2026-11-29)
1. **Hardcore:** a fall goes to the Underworld too.
2. **Chances:** two Underworld trips per run; the third fall ends it.
3. **Currency:** "anything" → **LUMENS** (a minted gold coin with a glowing core).
4. **Weapons:** Claude's pick, all built in code: Fists (free), Neon Bat 600, Mooncut Katana 1,500, Spark-9 pistol 2,200, Arc Spear 3,200, Photon Cannon 5,000 Lumens.
5. **Real-world places:** Claude's pick: Third Mainland Bridge (Lagos, night, over the lagoon), Desert Highway (dusk), Old Town (brick streets, warm lamps).
6. "Start": M9 is go.

### 15.7a The original questions
1. The Underworld in Hardcore mode? (Suggest: no, Hardcore keeps the instant end.)
2. How many Underworld chances per run? (Suggest: two; the third fall ends the run.)
3. Currency name and look: **LUMENS** coin (suggested) or keep the "prism" name with a new look?
4. Which weapons, and their prices?
5. Which real-world places first?

## 16. Hell 2.0, Hell Ground (the Tower), the Hub and multiplayer (owner brief, 2026-11-29): PLANNED, not built

The owner's words are in BRIEF.md (2026-11-29). In short: the Underdrift becomes a real little fighting game, a Tower mode grows out of it, the lobby becomes a hub where everything is previewed before you buy or equip it, and multiplayer gets its own lobby later. Everything has to blend into one game.

### 16.1 What is wrong today
The current Underdrift is a lane fight: few demons (two early on), you stand in three lanes and a hit lands on whatever is in your lane, so it can feel like one swing clears it. It is replaced, not tuned.

### 16.2 The new rules for falling
- A fall into any gap **no longer costs health**. You always drop into the Underdrift and fight. **You only die there, if the demons kill you.**
- You can **only leave once every enemy is dead.** The exit gate shows DEMONS LEFT and opens on the last kill.
- After the fight: the escape tunnel, then back to the run. Proposal: keep the burning escape track as a short bonus sprint (about 12 s, light cells pay Embers) with **no fuel death**, because the owner wants the Underdrift to be the only place a fall can kill you.
- **Repeat falls (owner, 2026-11-29):** for the first few seconds after you come out of the Underdrift, a fall just bounces you back up. After that, **for 3 minutes, a fall is fatal**: you die instead of going back down. After those 3 minutes, every fall sends you to the Underdrift again, with no limit. The HUD shows the countdown ("FALLS ARE FATAL 2:41") so it is always fair.

### 16.3 Landscape fights and on-screen controls
- On landing, the screen **turns to landscape automatically** and goes back to portrait after the fight. Android app: the activity orientation is switched through the bridge. Browsers: fullscreen + orientation lock where allowed, otherwise a "turn your phone" card. PC: no change.
- **Left thumb: movement.** A virtual joystick (default) or direction buttons, chosen in Settings → FIGHT CONTROLS.
- **Right thumb:** ATTACK (tap = combo, hold = heavy), JUMP, SLIDE (a dodge slide with a moment of invulnerability) and POWER (uses a hell power-up).
- **Layout editor** in Settings: drag every button where you want it, three sizes, opacity, left-handed mirror, reset to default. Saved on the device.
- PC: WASD/arrows move, J attack, K jump, L slide, Q power. Mouse aims ranged weapons.
- Inputs are recorded per tick (the stick as 16 directions × 3 strengths), so fights stay deterministic: replays, ghosts and leaderboard checks keep working.

### 16.4 The arena
- **Big open arenas** (about 60 × 60 m) instead of three lanes: room to run, circle and dodge. Cover, lava rivers, bridges, ledges and pillars.
- Six arena layouts unlocked by depth: Ash Plains, Bone Bridges, Lava Lake, Chain Halls, Obsidian Maze, the Throne Pit.
- A third-person camera behind the runner that follows and widens to keep nearby threats in view.

### 16.5 Enemies
- **How many (owner rule): one more enemy per 500 m you ran in the Drift before the fall**, at least 2, **capped at 40** (owner OK'd the cap; past it the enemies get stronger instead). Note: at our speeds 500 m passes in about 6 s, so a fall at 1:30 (~6.6 km) means about 13 enemies and the cap arrives around 4–5 minutes in. Only about 6 are awake at once (phones and fairness); the rest wait in pits and portals and join as others fall.
- **Scattered** around the arena. They idle and patrol until you enter their range, then **hunt you down and attack.** At most two or three attack at the same moment (attack tokens), and every attack is telegraphed.
- **Roster** (unlocked by depth): Imp (fast claws), Brute (heavy, breaks guard), Wraith (teleports), Caster (fire bolts from range), Charger (rushes in lines), Shieldbearer (blocks from the front: hit the sides or back), Swarmers (small, in packs). Glowing **elites** later; **bosses** in the Tower.
- **Readable:** health bars over every enemy, damage numbers, hit flashes, stagger and knockback, death animations, and **finishers** on enemies at low health.
- **Models (owner, 2026-11-29): free CC0 rigged monster packs** (Quaternius, like the runners), with their own walk, attack, hit and death animations.

### 16.6 Combat
- **Moves:** run, jump, slide (dodge), light combo (3 hits), heavy (hold), jump attack (a slam that hits around you), slide kick (knocks down).
- **Headshots:** every enemy has head and body hit zones. Ranged weapons auto-aim at the nearest threat. A PRECISION stat raises the headshot chance, and a shot at a staggered enemy's head always lands. Melee jump attacks hit the head. Headshots do ×2 damage with their own effect and sound.
- **Hell power-ups (only work in the Underdrift):** rare red crystals in normal runs go into a hell inventory (3 slots), and kills can drop them too.
  - FREEZE TIME: everyone but you freezes for 5 s.
  - RAGE: double damage for 8 s.
  - PHANTOM: enemies lose track of you for 5 s.
  - NOVA: a blast around you.
  - MEDKIT: +1 hull cell.
  - SOUL MAGNET: double Embers for the fight.
- **Random drops** from kills: Embers, power-ups, a hull cell, and now and then a demon's weapon to use for the rest of that fight.

### 16.7 Embers and the Armory (weapon upgrades)
- **EMBERS** are a separate hell token, earned for each kill (more for elites, headshots and bosses). They are **the only way to buy and upgrade weapons** (owner rule). Weapon prices move from Lumens to Embers; weapons already bought stay yours.
- **Upgrade tracks** per weapon: DAMAGE, SPEED, REACH/RANGE, PRECISION, and a SPECIAL perk at the top (for example, the katana's third cut bleeds, the cannon pierces).
- **Maxing takes time:** costs rise steeply level by level. Not every weapon can be maxed: Fists cap at 5, Neon Bat 8, Arc Spear 10, Katana and Spark-9 12, Photon Cannon 15. The Tower's special weapons come forged and cannot be upgraded.
- **On show in the lobby:** the equipped weapon sits on a rack next to the runner, and **photo mode can pose the runner holding it.**

### 16.8 The hell board
A separate board for the Underdrift: total kills, headshots, most kills in one fight, deepest Tower floor, fastest floor clears, bosses beaten. Local first. It goes online with the multiplayer release (needs the deploy OK).

### 16.9 Discovering hell and HELL GROUND (the Tower)
- **First fall:** a short cutscene, the achievement **INTO THE UNDERDRIFT**, and the message **HELL GROUND UNLOCKED**. The lobby then offers HELL GROUND as its own mode.
- **The Tower:** 100 floors, climbed from the pit up towards the light. Every attempt starts at floor 1, and what counts is the **highest floor reached** (kills and time break ties).
- **Each floor** is waves of enemies; clear them and you ride up to the next floor (short lift cutscene). **Health refills to 3 cells on every floor**, but **endurance grows** floor by floor (less damage taken, longer dodges), and you get stronger the more you defeat.
- **The enemies change** in bands: quantity and quality vary, with a boss every 10 floors. **The difficulty climbs much more steeply after floor 50** (an elite tier, faster enemies, more ranged pressure).
- **Floor 50:** a guardian boss, then a special weapon and an equipment piece (for example, the INFERNAL EDGE blade and the ASHEN CROWN helmet). **Floor 100:** the final boss, then a legendary weapon, a full outfit, a title and the achievement **TOP OF THE TOWER.**
- **Random drops** between waves (power-ups, weapons, Embers).
- **Cutscenes:** entering the Tower, boss intros, floor 50, and the floor-100 ending.

### 16.10 The hub: see it first, then buy or equip
- The lobby becomes a **hub** with stations: WARDROBE (character), ARMORY (weapons and upgrades), GARAGE (boards), WORLDS (each world as a live backdrop) and MODES (Endless, Daily, Zen, Hell Ground, then Multiplayer).
- **Tapping anything previews it first** on your runner in the 3D lobby: they wear it, hold it, ride it, or stand in that world. Then a clear **BUY (price) or EQUIP** button.
- **More character customisation:**
  - more hairstyles;
  - jackets, tops, trousers and shoes;
  - gloves, hats and helmets, glasses and masks, backpacks and capes, face paint;
  - emotes and victory poses;
  - weapon skins, board skins and trail colours.

### 16.11 Multiplayer (later, its own lobby)
- **Two lobbies:** the game opens in SINGLE, and a switch at the top goes to MULTI, where every multiplayer mode lives.
- **Discover before you play:** the Tower, Duel and the rest must be discovered in single player before they open, in either lobby.
- **Earn your way in (owner, 2026-11-29):** MULTI opens only once you have run a set distance in single player. Default: a best run of **20 km** (about 4–5 minutes), shown on the locked MULTI switch as a progress bar.
- **Getting into a match (owner, 2026-11-29):** every multiplayer mode offers the same three doors:
  - **CREATE ROOM:** you get a short room code (and a share link) and wait for a friend.
  - **JOIN ROOM:** type or paste a friend's code.
  - **QUICK MATCH:** join a random online player in the same mode, matched by level or tower floor.
  - Rooms show both players' names, levels, runners and loadouts, a READY button for each, and a countdown when both are ready. Leaving or losing the connection is handled (a short reconnect window, then the match is forfeited).
- **RACE:** two players, the same track, the same start line, both live on screen (no recorded ghosts). The last one standing wins. Whoever loses first spectates the other, then can call a rematch.
- **TOWER, together or against each other:**
  - Co-op: climb as a pair, with enemy numbers, health and aggression scaled for two (single-player numbers don't work for teams), and you can revive a downed partner.
  - Versus: the same tower seed, a race to the higher floor, spectate on death.
- **DUEL:** player against player in an Underdrift arena, in rounds, with weapons balanced by tier.
- **How:** Cloudflare Durable Objects (one room per match) over WebSockets, quick match and invite codes, the same deterministic engine on both phones exchanging inputs, replay checks against cheating, nickname + device accounts first. Running it costs money and **nothing goes live without the owner's OK.**

### 16.12 How it all fits (one loop)
Run the Drift and its worlds (Lumens, hell crystals) → fall → fight in the Underdrift (Embers, kills) → back to the run → Lumens buy looks, boards and worlds; Embers buy and upgrade weapons → Hell Ground for depth and legendary gear → Multiplayer to race, climb and duel with friends. Every screen shows what you own, what it looks like, and what it costs.

### 16.13 Owner answers (2026-11-29)
1. **Repeat falls:** a few seconds of bounce-back protection right after leaving the Underdrift, then 3 minutes where a fall is fatal, then falls send you down again (no limit). See 16.2.
2. **Enemy cap:** yes, 40. One more per 500 m run in the Drift (16.5).
3. **Demon models:** free CC0 monster packs.
4. **Brawl lanes and sector bosses:** scratched. The runner stays a pure runner; all fighting lives in the Underdrift, Hell Ground and Duel. The smooth hand-over (landscape turn, camera swing, weapon draw, music change) is part of Hell 2.0.
5. **Multiplayer cost:** it can run on Cloudflare's free plan at hobby scale (16.14).

### 16.14 Running multiplayer for free (checked against Cloudflare's docs, 2026-11-29)
- Durable Objects (one per match room) are available on the **Workers Free plan** (SQLite-backed).
- Free limits: 100,000 requests a day and 13,000 GB-s of compute a day. Each **incoming** WebSocket message counts as 1/20 of a request; outgoing messages are free. With the WebSocket Hibernation API, idle rooms cost nothing.
- Our engine is deterministic, so a match only sends player inputs (a few small messages a second), not the game state. Estimate: about **60 billable requests per 3-minute race** (roughly 1,500 races a day) and about **180 per duel or co-op fight** (roughly 500 a day) before the free daily limit.
- On the free plan, going over a limit does not bill: new matches fail until the reset at 00:00 UTC. If the game outgrows it, the Workers Paid plan starts at $5 a month.
- The leaderboard (Workers + D1) also fits the free plan. Nothing is deployed without the owner's OK.

## 14. Research sources

- Subway Surfers City release and features: [Wikipedia: Subway Surfers](https://en.wikipedia.org/wiki/Subway_Surfers) · [Tribune: global release](https://tribune.com.pk/story/2587436/subway-surfers-sequel-subway-surfers-city-set-for-global-release-in-february) · [VideoGamer: new mechanics & modes](https://videogamer.news/subway-surfers-city-first-look-at-the-sequel-s-new-mechanics) · [StreamsCharts: features](https://streamscharts.com/news/subway-surfers-city-all-you-need-know) · [Bleeding Cool](https://bleedingcool.com/games/new-mobile-sequel-subway-surfers-city-announced/)
- Level Devil trap design: [Poki: Level Devil](https://poki.com/en/g/level-devil) · [EaseGame: mechanics explained](https://easegame.com/blog/level-devil-gameplay-mechanics-explained)
- Alto's Odyssey, 2018 Apple Design Award: [MobileSyrup](https://mobilesyrup.com/2018/06/04/altos-odyssey-wins-apple-design-award-wwdc-2018/) · [TouchArcade](https://toucharcade.com/2018/06/05/wwdc-2018-apple-design-award-winners-include-altos-odyssey-oddmar-and-more/)
- Mixamo licensing (community FAQ; verify against Adobe's current terms): [Adobe community: Mixamo FAQ](https://community.adobe.com/t5/mixamo-discussions/mixamo-faq-licensing-royalties-ownership-eula-and-tos/td-p/13234775) · [Adobe community: commercial games](https://community.adobe.com/t5/mixamo-discussions/mixamo-characters-for-commercial-games/m-p/11815020)
