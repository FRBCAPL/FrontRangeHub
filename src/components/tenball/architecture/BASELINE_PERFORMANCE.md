# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-12-01T22:02:19.671Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 5.36 | 37307169 |
| englishFromControl | 200000 | 12.05 | 16595582 |
| eightPocketOutcome | 50000 | 19.06 | 2623460 |
| timingMeter+error | 100000 | 9.52 | 10509390 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
