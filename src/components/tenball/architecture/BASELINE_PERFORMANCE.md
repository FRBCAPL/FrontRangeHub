# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-11-29T08:55:52.144Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 5.43 | 36805300 |
| englishFromControl | 200000 | 25.82 | 7747134 |
| eightPocketOutcome | 50000 | 32.48 | 1539470 |
| timingMeter+error | 100000 | 15.42 | 6483024 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
