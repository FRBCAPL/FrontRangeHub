# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-12-01T05:39:06.510Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 3.29 | 60792121 |
| englishFromControl | 200000 | 13.69 | 14611018 |
| eightPocketOutcome | 50000 | 21.99 | 2274009 |
| timingMeter+error | 100000 | 9.33 | 10716391 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
