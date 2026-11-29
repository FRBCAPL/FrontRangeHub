# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-11-29T01:20:51.490Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 5.06 | 39556962 |
| englishFromControl | 200000 | 24.32 | 8222264 |
| eightPocketOutcome | 50000 | 35.83 | 1395471 |
| timingMeter+error | 100000 | 17.18 | 5820857 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
