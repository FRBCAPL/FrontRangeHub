# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-12-01T21:16:28.825Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 3.07 | 65199674 |
| englishFromControl | 200000 | 13.02 | 15366176 |
| eightPocketOutcome | 50000 | 19.12 | 2615637 |
| timingMeter+error | 100000 | 9.88 | 10119614 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
