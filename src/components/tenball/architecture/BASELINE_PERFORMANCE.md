# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-12-01T05:20:24.159Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 3.48 | 57487784 |
| englishFromControl | 200000 | 14.67 | 13630106 |
| eightPocketOutcome | 50000 | 24.38 | 2050449 |
| timingMeter+error | 100000 | 10.63 | 9408577 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
