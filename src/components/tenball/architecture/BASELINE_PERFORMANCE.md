# Play Pool — Baseline Performance (Phase 1)

Captured: 2026-12-02T07:57:48.372Z
Node: v20.14.0
Platform: win32 x64

Micro-benchmarks of **pure helpers only**. Full-frame physics FPS awaits Phase 2 extraction.

| Helper | Iterations | Time (ms) | Ops/sec |
| --- | ---: | ---: | ---: |
| feltDrag | 200000 | 5.86 | 34125616 |
| englishFromControl | 200000 | 12.88 | 15529518 |
| eightPocketOutcome | 50000 | 29.82 | 1676907 |
| timingMeter+error | 100000 | 9.55 | 10466601 |

## Limitations

- No Canvas / rAF frame timing
- `create*Rack` benches omitted: `gameRules.js` cannot load under Node ESM until `import './constants.js'` is approved
- Use as relative baseline after Phase 2 extract
