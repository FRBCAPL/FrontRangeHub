# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-11-30T06:08:10.223Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 4.54 | 44027649 |
| englishFromControl | 200000 | 21.12 | 9468755 |
| eightPocketOutcome | 50000 | 32.78 | 1525227 |
| timingMeter+error | 100000 | 12.63 | 7915839 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
