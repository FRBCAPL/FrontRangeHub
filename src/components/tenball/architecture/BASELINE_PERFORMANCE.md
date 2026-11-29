# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-11-29T02:51:21.884Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 4.49 | 44515670 |
| englishFromControl | 200000 | 13.24 | 15106767 |
| eightPocketOutcome | 50000 | 20.63 | 2424207 |
| timingMeter+error | 100000 | 14.54 | 6877106 |

## Limitations

- No Canvas / rAF frame timing / mobile break stutter (needs approved browser diagnostic)
- Headless full-shot / break timings: see `fixtures/phase2b-perf-break.json` and parity suite
- Use helper ops/sec as relative baseline only
