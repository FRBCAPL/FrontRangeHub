# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-11-30T08:10:23.813Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 4.79 | 41761500 |
| englishFromControl | 200000 | 16.97 | 11784532 |
| eightPocketOutcome | 50000 | 31.12 | 1606844 |
| timingMeter+error | 100000 | 16.45 | 6078214 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
