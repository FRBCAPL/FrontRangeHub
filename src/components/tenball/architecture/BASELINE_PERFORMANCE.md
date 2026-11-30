# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-11-30T05:42:02.611Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 5.61 | 35681790 |
| englishFromControl | 200000 | 23.62 | 8467042 |
| eightPocketOutcome | 50000 | 33.5 | 1492689 |
| timingMeter+error | 100000 | 17.15 | 5829782 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
