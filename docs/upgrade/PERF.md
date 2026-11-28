# Performance log

`npm run bench` runs 120 frames of Zen gameplay at 390×844 @3× (touch, headless Edge, **software GPU**). It's only useful for comparing builds with each other. Real-phone numbers go in the second table.

## Headless bench

| Build | Date | Avg frame | ~fps | p95 | Worst | Heap Δ / 120 frames |
|---|---|---|---|---|---|---|
| 1.0 baseline | 2026-11-26 | 28.8 ms | 34.7 | 66.7 ms | 133.4 ms | +0.64 MB |
| 2.0-M1 "Fair & Fast" | 2026-11-26 | 20.2 ms | 49.4 | 33.7 ms | 83.4 ms | +0.59 MB |
| 2.0-M2 "New Look" (WebGL, AUTO, 0.95 MP: ~2x the pixels) | 2026-11-26 | 17.3 ms | 57.9 | 16.9 ms | 66.7 ms | +1.04 MB |
| 2.0-M3 "Runners" (animated human, AUTO, 1.07 MP) | 2026-11-27 | 17.7 ms | 56.7 | 17.0 ms | 82.9 ms | +1.99 MB |
| 2.0-M5 "Living Drift" (trains, hands, traps, vertigo bend; run shaders pre-compiled in the lobby, AUTO, 1.07 MP) | 2026-11-28 | 16.4 ms | 61.0 | 16.9 ms | 17.1 ms | −7.3 MB (GC) |
| 2.0-M5.1 cooler phones (60 fps cap, 30 fps lobby, phone resolution ceiling 0.64–0.73 MP, Android 60 Hz + sustained mode) | 2026-11-28 | 16.4 ms | 61.0 | 16.9 ms | 17.1 ms | lobby 30 fps; ~3.5x less GPU work in a run on a 120 Hz phone |

## Real phones (fill in per milestone, with `?debug=1` overlay or Chrome remote debugging)

| Build | Phone | Quality | Avg fps | p95 | Worst | Notes |
|---|---|---|---|---|---|---|
| 2.0-M1 | — | — | — | — | — | waiting on the owner's phone test |
| 2.0-M2 | — | AUTO | — | — | — | waiting on the owner's phone test |
