# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-11-29T09:57:16.399Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 4.63 | 43151808 |
| englishFromControl | 200000 | 15.64 | 12791322 |
| eightPocketOutcome | 50000 | 28.7 | 1741972 |
| timingMeter+error | 100000 | 15.53 | 6441058 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
