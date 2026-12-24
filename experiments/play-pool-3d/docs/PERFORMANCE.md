# Performance findings

## Integrated Play Pool 3D

Measured on 23 December 2026 in the Cursor browser against local Vite, admin 8-ball, Balanced, Table camera, idle aiming.

| Viewport | CSS canvas | Drawing buffer | Frames | Average | FPS |
|---|---|---|---:|---:|---:|
| Desktop 1192 × 783, DPR 1 | 420 × 290 | 420 × 290 | 90 | 33.37 ms | 30.0 |
| Phone 390 × 844, DPR 2 | 382 × 191 | 764 × 526 | 60 | 33.37 ms | 30.0 |

Every sampled frame was over 20 ms and none was over 40 ms. The Cursor browser held a 30 Hz cadence, so this is not a dedicated GPU benchmark. JS heap was about 198–205 MB. Earlier practice-room Edge measurements below are a different page and renderer.

On 24 December 2026, after the stationary-refine correction, settled Balanced buffers were 630 × 435 on a 420 × 290 desktop canvas and 1146 × 789 on a 382 × 263 phone canvas at DPR 2. That is the intended 150% still resolution, and 300% on the phone because of device pixel ratio.

## Conditions

Recorded measurements used headless Microsoft Edge 159 on Intel HD Graphics 4600 through ANGLE D3D11, at 1920 × 1080 and device pixel ratio 1. Intervals include browser scheduling and are not direct GPU timings. Results vary between runs.

## Current resolution

| Preset | Ball movement | Interactive aiming | Settled view |
|---|---:|---:|---:|
| Eco | 75% | 75% | 100% |
| Balanced | 100% | 100% | 150% |
| High | 100% | 100% | 150% |
| Ultra | 150% | 150% | 200% |

## Balanced comparison

Previous means the state after Codex's clarity pass. Updated means the current clarity settings.

| View | Previous settled buffer | Updated settled buffer | Previous aiming FPS | Updated aiming FPS | Previous break FPS | Updated break FPS |
|---|---|---|---:|---:|---:|---:|
| [Table](../clarity/final-Balanced-table.png) | 1920 × 1080 | 2880 × 1620 | 46.72 | 51.13 | 53.24 | 60.02 |
| [Overhead](../clarity/final-Balanced-overhead.png) | 1920 × 1080 | 2880 × 1620 | 49.39 | 54.68 | 53.97 | 56.85 |
| [Cue](../clarity/final-Balanced-cue.png) | 1920 × 1080 | 2880 × 1620 | 41.67 | 46.79 | 45.94 | 49.53 |

Before Codex's clarity pass, Balanced used 1366 × 768 and ran at about 60 FPS.

## Supersampling during active aiming

A trial that supersampled interactive aiming measured:

| Preset | Aiming scale | Table FPS | Overhead FPS | Cue FPS |
|---|---:|---:|---:|---:|
| Balanced | 125% | 40.38 | 39.53 | 35.37 |
| High | 150% | 30.49 | 28.10 | 24.10 |

That trial was not retained. Settled supersampling draws one extra frame after activity stops.

Ultra aiming measured 21.65–29.04 FPS. Eco aiming measured about 60 FPS.

## Implications for a full game

Adding match interface elements should avoid extra continuous rendering while idle. Session projections should update the 3D scene from the session's animation frames. The session-connected 8-ball page was measured on Intel HD Graphics 4600 at 1920 × 1080 with Balanced quality:

| Activity | Average FPS | Median frame | 95th percentile | Drawing buffer |
|---|---:|---:|---:|---|
| Aiming with arrow keys | 59.18 | 16.7 ms | 16.8 ms | settled at 2880 × 1620 |
| Break and ball movement | 58.89 | 16.7 ms | 16.8 ms | 1920 × 1080 |

Raw results: [../clarity/before.json](../clarity/before.json), [../clarity/after.json](../clarity/after.json), [../clarity/handoff.json](../clarity/handoff.json), [../clarity/final.json](../clarity/final.json), [../clarity/dpr2.json](../clarity/dpr2.json).

Earlier equipment benchmarks are in [../../hero-table/corner-lab/PERFORMANCE.md](../../hero-table/corner-lab/PERFORMANCE.md).
