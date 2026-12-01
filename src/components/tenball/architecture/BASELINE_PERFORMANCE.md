# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-12-01T21:09:39.992Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 3.29 | 60720141 |
| englishFromControl | 200000 | 12.34 | 16204435 |
| eightPocketOutcome | 50000 | 18.48 | 2706257 |
| timingMeter+error | 100000 | 10.05 | 9952824 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
