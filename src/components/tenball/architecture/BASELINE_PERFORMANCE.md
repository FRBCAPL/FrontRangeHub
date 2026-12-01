# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-12-01T06:51:07.224Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 3.16 | 63213123 |
| englishFromControl | 200000 | 13.62 | 14682024 |
| eightPocketOutcome | 50000 | 20.87 | 2396059 |
| timingMeter+error | 100000 | 11.86 | 8432770 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
