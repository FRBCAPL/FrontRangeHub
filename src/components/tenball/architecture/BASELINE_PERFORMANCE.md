# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-12-01T20:43:23.333Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 3.58 | 55803571 |
| englishFromControl | 200000 | 12.99 | 15393970 |
| eightPocketOutcome | 50000 | 20.51 | 2437871 |
| timingMeter+error | 100000 | 11.15 | 8971104 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
