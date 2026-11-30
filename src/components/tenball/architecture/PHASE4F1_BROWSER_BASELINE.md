# Phase 4F.1 — Pre-cutover Browser Performance Baseline

**Status:** Procedure + documentation (4F.1). Actual browser measurements require operator hardware.  
**Date:** 2026-11-29  
**Build under test:** Existing **shipping** `SimplePoolGame` authority (not session-driven)  
**Purpose:** Capture comparable browser metrics **before** 4F.3 experimental cutover / 4F.4 comparison.

---

## 1. Limitation (honest)

Automated Node `test:play-pool` and headless physics timings **are not** substitutes for browser frame-time measurement.

This phase did **not** fabricate browser FPS numbers. Use the procedure below on the operator machine (desktop ± mobile) and paste results into `fixtures/phase4f1-browser-baseline.json` when collected.

Temporary instrumentation must be **opt-in**, removable, and must not alter gameplay authority.

---

## 2. Environment to record

| Field | Example |
| --- | --- |
| Hardware | CPU / GPU / RAM |
| OS | Windows 10… |
| Browser | Chrome 131… |
| Display refresh | 60 Hz / 120 Hz |
| Viewport | 1280×720, device pixel ratio |
| Build | `npm run dev` vs production `dist` |
| URL | `#/play-pool` mode + discipline |
| Date / commit | git SHA |

---

## 3. Scenarios (repeatable)

1. **Idle aiming** — locked aim, no shot, 10 s  
2. **Full-rack break** — max power break, strike → rest  
3. **Soft cut** — low power thin cut → rest  
4. **Repeated games** — start → finish/rematch × 5 (watch growth)  
5. **Mobile** (if available) — touch aim + break  

---

## 4. Metrics

| Metric | How |
| --- | --- |
| Frame time median / p95 | PerformanceObserver `measure` or DevTools Performance |
| Long frames >33 ms / >50 ms | Count in recording |
| React renders / shot | React Profiler or instrumentation counter |
| Shot duration strike→rest | `performance.now()` markers |
| Memory / subscriptions | Heap snapshot before/after 5 rematches; confirm tip listeners cleared |

---

## 5. Operator procedure (Chrome)

1. `cd FrontEnd && npm run dev`  
2. Open Play Pool (shipping path — flag off).  
3. DevTools → Performance → record scenario 1–3.  
4. DevTools → React Profiler (if extension) for render counts.  
5. Save traces; fill `fixtures/phase4f1-browser-baseline.json` from template below.  
6. Do **not** enable any session experimental switch (none exists until 4F.3).

### Optional isolated profiler (future 4F.2 bridge)

A presentation-only `performance.mark('pp-shot-start')` / `pp-shot-rest` pair may be added behind `localStorage.PLAY_POOL_PERF=1` during 4F.2 — **not** implemented in 4F.1 to avoid touching production UI.

---

## 6. Template — `fixtures/phase4f1-browser-baseline.json`

```json
{
  "version": "4f.1",
  "status": "awaiting-operator-capture",
  "environment": {
    "hardware": null,
    "os": null,
    "browser": null,
    "refreshHz": null,
    "viewport": null,
    "build": "dev",
    "commit": null,
    "capturedAt": null
  },
  "scenarios": {
    "idleAiming": { "medianFrameMs": null, "p95FrameMs": null, "longFramesOver33": null, "longFramesOver50": null },
    "fullRackBreak": { "medianFrameMs": null, "p95FrameMs": null, "shotDurationMs": null, "reactRenders": null },
    "softCut": { "medianFrameMs": null, "p95FrameMs": null, "shotDurationMs": null },
    "repeatedGames": { "runs": 5, "heapDeltaApproxMb": null, "notes": null },
    "mobile": { "available": false, "notes": null }
  },
  "notes": "Compare like-for-like in Phase 4F.4 against session-driven experimental path."
}
```

---

## 7. Headless reference (not browser)

Node suite still records headless break timings under Phase 4B/4C fixtures. Use those only as engine-side reference, never as browser baseline substitutes.
