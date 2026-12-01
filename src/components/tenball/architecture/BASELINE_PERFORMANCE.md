# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-12-01T07:49:47.015Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 3.49 | 57313159 |
| englishFromControl | 200000 | 16.38 | 12209714 |
| eightPocketOutcome | 50000 | 20.41 | 2449347 |
| timingMeter+error | 100000 | 14.07 | 7106411 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
