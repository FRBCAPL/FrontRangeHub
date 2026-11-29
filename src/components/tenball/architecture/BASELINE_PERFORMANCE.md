# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-11-29T01:36:00.834Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 4.69 | 42658476 |
| englishFromControl | 200000 | 16.02 | 12485719 |
| eightPocketOutcome | 50000 | 33.56 | 1489967 |
| timingMeter+error | 100000 | 21.67 | 4613844 |

## Limitations

- No Canvas / rAF frame timing / mobile break stutter (needs approved browser diagnostic)
- Headless full-shot timings covered by `poolPhysics.behavior.test.js` PF fixtures, not this table
- Use helper ops/sec as relative baseline only
