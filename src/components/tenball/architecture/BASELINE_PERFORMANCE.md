# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-11-29T02:27:48.502Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 4.64 | 43126685 |
| englishFromControl | 200000 | 20.3 | 9852896 |
| eightPocketOutcome | 50000 | 29.77 | 1679769 |
| timingMeter+error | 100000 | 8.71 | 11482638 |

## Limitations

- No Canvas / rAF frame timing / mobile break stutter (needs approved browser diagnostic)
- Headless full-shot / break timings: see `fixtures/phase2b-perf-break.json` and parity suite
- Use helper ops/sec as relative baseline only
