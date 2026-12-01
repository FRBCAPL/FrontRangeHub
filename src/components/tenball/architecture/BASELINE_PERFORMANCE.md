# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-12-01T03:58:30.105Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 4.09 | 48841242 |
| englishFromControl | 200000 | 18.19 | 10995717 |
| eightPocketOutcome | 50000 | 33.52 | 1491820 |
| timingMeter+error | 100000 | 11.66 | 8579493 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
