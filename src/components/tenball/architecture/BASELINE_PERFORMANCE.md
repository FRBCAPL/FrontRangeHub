# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-11-29T02:14:24.769Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 4.84 | 41290749 |
| englishFromControl | 200000 | 23.01 | 8692213 |
| eightPocketOutcome | 50000 | 30.91 | 1617636 |
| timingMeter+error | 100000 | 17.1 | 5847201 |

## Limitations

- No Canvas / rAF frame timing / mobile break stutter (needs approved browser diagnostic)
- Headless full-shot / break timings: see `fixtures/phase2b-perf-break.json` and parity suite
- Use helper ops/sec as relative baseline only
