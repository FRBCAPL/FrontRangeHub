# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-11-30T07:20:41.014Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 4.75 | 42146078 |
| englishFromControl | 200000 | 25.41 | 7870607 |
| eightPocketOutcome | 50000 | 29.5 | 1694800 |
| timingMeter+error | 100000 | 15.92 | 6280776 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
