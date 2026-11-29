# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-11-29T09:46:45.662Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 2.78 | 71901064 |
| englishFromControl | 200000 | 12.78 | 15655577 |
| eightPocketOutcome | 50000 | 26.83 | 1863363 |
| timingMeter+error | 100000 | 14.56 | 6868745 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
