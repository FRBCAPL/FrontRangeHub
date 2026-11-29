# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-11-29T09:51:26.471Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 5.77 | 34632634 |
| englishFromControl | 200000 | 26.53 | 7537641 |
| eightPocketOutcome | 50000 | 35.35 | 1414459 |
| timingMeter+error | 100000 | 14.73 | 6790803 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
