# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-11-29T01:46:22.772Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 4.1 | 48795960 |
| englishFromControl | 200000 | 21.39 | 9350207 |
| eightPocketOutcome | 50000 | 29.91 | 1671615 |
| timingMeter+error | 100000 | 14.25 | 7017445 |

## Limitations

- No Canvas / rAF frame timing / mobile break stutter (needs approved browser diagnostic)
- Headless full-shot / break timings: see `fixtures/phase2b-perf-break.json` and parity suite
- Use helper ops/sec as relative baseline only
