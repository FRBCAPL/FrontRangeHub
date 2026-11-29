# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-11-29T08:49:18.803Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 7.02 | 28489623 |
| englishFromControl | 200000 | 24.74 | 8083715 |
| eightPocketOutcome | 50000 | 45.4 | 1101375 |
| timingMeter+error | 100000 | 17.62 | 5673791 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
