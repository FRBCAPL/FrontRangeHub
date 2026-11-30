# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-11-30T06:19:08.743Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 3.09 | 64804614 |
| englishFromControl | 200000 | 17.73 | 11279680 |
| eightPocketOutcome | 50000 | 29.06 | 1720720 |
| timingMeter+error | 100000 | 17.96 | 5568735 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
