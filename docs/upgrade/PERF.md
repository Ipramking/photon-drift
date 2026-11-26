# Performance log

`npm run bench` runs 120 frames of Zen gameplay at 390×844 @3× (touch, headless Edge, **software GPU**). It's only useful for comparing builds with each other. Real-phone numbers go in the second table.

## Headless bench

| Build | Date | Avg frame | ~fps | p95 | Worst | Heap Δ / 120 frames |
|---|---|---|---|---|---|---|
| 1.0 baseline | 2026-11-26 | 28.8 ms | 34.7 | 66.7 ms | 133.4 ms | +0.64 MB |
| 2.0-M1 "Fair & Fast" | 2026-11-26 | 20.2 ms | 49.4 | 33.7 ms | 83.4 ms | +0.59 MB |

## Real phones (fill in per milestone, with `?debug=1` overlay or Chrome remote debugging)

| Build | Phone | Quality | Avg fps | p95 | Worst | Notes |
|---|---|---|---|---|---|---|
| 2.0-M1 | — | — | — | — | — | waiting on the owner's phone test |
