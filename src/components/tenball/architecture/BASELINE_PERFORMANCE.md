# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-11-29T09:30:21.632Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 5.25 | 38071308 |
| englishFromControl | 200000 | 21.52 | 9295840 |
| eightPocketOutcome | 50000 | 35.78 | 1397503 |
| timingMeter+error | 100000 | 16.43 | 6088132 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
