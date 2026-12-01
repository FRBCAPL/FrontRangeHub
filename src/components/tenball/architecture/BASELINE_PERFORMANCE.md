# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-12-01T21:23:07.582Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 3.22 | 62156199 |
| englishFromControl | 200000 | 12.75 | 15685167 |
| eightPocketOutcome | 50000 | 18.83 | 2655662 |
| timingMeter+error | 100000 | 9.7 | 10309916 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
