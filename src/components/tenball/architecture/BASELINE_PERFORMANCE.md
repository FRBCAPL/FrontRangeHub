# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-12-01T21:02:01.491Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 3.3 | 60674089 |
| englishFromControl | 200000 | 13.07 | 15305615 |
| eightPocketOutcome | 50000 | 28.34 | 1764471 |
| timingMeter+error | 100000 | 9.16 | 10911313 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
