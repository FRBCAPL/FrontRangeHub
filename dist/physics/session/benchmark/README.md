# Play Pool browser harnesses (Phase 4F.4+)

**Access:** Vite DEV **or** authenticated hub admin (`PlayPoolHarnessGate`). Ordinary production users are redirected to `#/play-pool`.

| Route | Purpose | Engines |
| --- | --- | --- |
| `#/play-pool/benchmark-harness` | **Isolated** session Phase A (empty onRender) | Session only — **not** definitive vs legacy UI |
| `#/play-pool/decision-harness` | Controlled decision fixtures | Session fixtures |
| `#/play-pool/lifecycle-harness` | Race / best-of / rematch / stale | Session fixtures |
| `#/play-pool/bridge-harness` | Presentation bridge smoke | Session |

## Two measurement classes

1. **Isolated session** — this harness. No `SimplePoolGame` canvas/React flight path.  
2. **Full Play Pool integration** — `#/play-pool` with experimental on/off; use DevTools snippet from the benchmark page (`integrationPhaseACapture.js`). **Required** for matched legacy/session conclusions.

See `architecture/OPERATOR_HANDOFF_4F4.md` and `architecture/fixtures/phase4f4-perf-boundaries.md`.

## Commands

```bat
cd FrontEnd
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

Chrome foreground: `http://127.0.0.1:4173/#/play-pool/benchmark-harness` (admin on preview).

Keep tab focused. Discard runs with p95 ≳ 100 ms or multi-second frame spikes.
