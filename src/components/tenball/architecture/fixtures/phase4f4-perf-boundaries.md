# Phase 4F.4 — Controlled performance measurement boundaries

Use these boundaries for legacy vs session comparisons. Do **not** conflate coaching overlays with physics.

## Environment (record every capture)

- Machine / OS
- Browser (prefer standalone desktop Chrome)
- Viewport + DPR
- Display refresh rate
- Build: production `dist` + `vite preview` (not Vite HMR)
- Commit SHA
- Discipline + matched strike (angle, power, timingOffset, english)

## Shot-cycle phases (measure separately)

| Phase | Start | End | Notes |
| --- | --- | --- | --- |
| **A. Strike → physical rest** | pointer-up / BEGIN_SHOT | first frame where all balls stopped | Physics + render loop only |
| **B. Physical rest → authoritative settlement** | allStopped | SETTLEMENT_COMMITTED / host settle complete | Rules eval; not overlay |
| **C. Settlement → presentation complete** | settlement | splash/tip/decision UI finished | Coaching — **exclude from physics comparison** |
| **D. Total player-visible cycle** | strike | player can act again | Optional UX metric |

## Scenarios

1. Idle aiming (≥5 samples, ~8s each)  
2. Full-power break (matched strike; ≥5 samples)  
3. Soft cut  
4. Ordinary mid-rack shot  
5. Representative spin shot  

## Reporting

Per engine × scenario: median, p95, long-frame counts (>33 / >50), long-frame **rate**, sample count, variability (min/max).

Preserve raw JSON fixtures (`phase4f1-browser-baseline.json`, `phase4f4-browser-session.json`). Do not overwrite the legacy baseline.
