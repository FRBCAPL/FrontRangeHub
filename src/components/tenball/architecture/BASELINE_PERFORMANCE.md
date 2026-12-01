# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-12-01T05:31:27.784Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 3.59 | 55685488 |
| englishFromControl | 200000 | 12.72 | 15726980 |
| eightPocketOutcome | 50000 | 20.41 | 2450068 |
| timingMeter+error | 100000 | 9.57 | 10445937 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
