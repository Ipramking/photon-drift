# Photon Drift — HD 3D Mobile Edition Plan

## Goal
Upgrade **Photon Drift** into a richly customizable, mobile-first HD 3D neon endless runner ready to package in Android Studio (WebView / offline bundle with zero external CDN dependencies).

## Key Upgrades
1. **Home Hub & Customization:**
   - Live 3D rotating showcase of the equipped runner craft, trail FX, and phase palette directly behind the Home UI.
   - **4 Game Modes:** `Endless`, `Turbo Overdrive` (high speed, 1.5x rewards), `Zen Drift` (no game-over on hit), and `Daily Circuit` (deterministic date-seeded run).
   - **Hangar Drawer:** 4 distinct 3D Runner Crafts (`Photon Core`, `Nova Blade`, `Prism Matrix`, `Volt Wheel`) with unique gameplay perks, 5 Trail FX styles, 4 Dual-Polarity Color Palettes (including colorblind-friendly presets), and World Sector Theme selector.
   - **Missions & Tech Upgrades Drawer:** 3 rotating shard-rewarding missions + 4 permanent Shard upgrades (`Flux Capacitor`, `Magnet Core`, `Aegis Start`, `Score Booster`).
   - **Mobile Settings Drawer:** Graphics quality (`ULTRA HD`, `HIGH`, `ECO`), Mobile Control Layout (`Swipe + Phase` or `Touch Arcade Buttons`), Haptic Vibration toggle, separate Music & SFX toggles, and Reduced Motion toggle.
2. **HD 3D Visual Engine (`src/renderer.js`):**
   - Mirror-wet highway reflections beneath obstacles, orbs, and arches.
   - 3D wireframe mountain ranges, overhead neon highway arches, parallax illuminated skyline, segmented synthwave sun with volumetric glow, and 3D abyssal chasms.
   - 4 detailed 3D articulated player models (`Photon Core`, `Nova Blade` hover-jet, `Prism Matrix` rotating octahedron, `Volt Wheel` neon light-disc) + 5 custom trail FX.
   - New **Neon Boost Pads** on the track + enhanced 3D beveled pillars, turret barriers, overhead gantries, crystalline phase gates, and scanning interceptor drones.
3. **Mobile & Android Studio Readiness:**
   - `manifest.json`, safe-area inset CSS, `overscroll-behavior: none`, `-webkit-touch-callout: none`, native vibration haptics (`src/haptics.js`), 3-2-1 resume countdown, optional on-screen touch arcade pad, and `window.PhotonAndroidBridge` hook for Android back button & lifecycle pause.

## Verification Plan
1. `node --test tests/engine.test.mjs` covering physics, modes (Endless/Turbo/Zen/Daily), craft perks, upgrades, boost pads, missions, and 500-wave solvability.
2. `node tests/verify-browser.mjs` in headless Edge across Desktop (`1280x800`) and Mobile (`390x844`, touch): verify Home drawers, craft/palette/mode/control switching, live 3D rendering, gameplay controls, pause/countdown resume, crash + shard banking, zero console/page errors, zero horizontal overflow, and inspect real screenshots.
