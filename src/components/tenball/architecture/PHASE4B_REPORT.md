# Phase 4B Completion Report — Shot Lifecycle & Physics Coordination

**Date:** 2026-11-29  
**Status:** Complete — **accepted.** Phase 4C delivered separately (`PHASE4C_REPORT.md`).  
**Prerequisite:** Phase 4A accepted (`play-pool-arch-phase4a-accepted`); full suite confirmed before 4B.

---

## 1. Pre-4B verification (required)

| Check | Result |
| --- | --- |
| Full `npm run test:play-pool` before 4B | **192 pass / 0 fail** (executed) |
| `attachTestHarness` removed from `session/index.js` | Done |
| Test injection not a player command | Confirmed |
| Phase 4A acceptance tags (both repos) | `play-pool-arch-phase4a-accepted` |

---

## 2. Scope delivered

| Item | Status |
| --- | --- |
| Authoritative physical table init (`createRack` + cue) | Done |
| `SUBMIT_SHOT_INTENT` → `BEGIN_SHOT` lifecycle | Done |
| Authority-owned `resolveStrikeFromIntent` (temporary) | Done |
| Explicit `shot_in_flight` / `awaiting_settlement` / `simulation_fault` | Done |
| Overlapping-shot rejection | Done |
| Incremental `stepPhysicsFrame` + headless `runPhysicsUntilRest` | Done (same `simulateFrame`) |
| `PhysicalShotResult` + immutable pre-shot context | Done |
| Settlement handoff only (no production rules apply) | Done |
| Simulation safety limits + structured faults | Done |
| Performance measurement (actual) | Done |
| Production React settle unchanged | Confirmed |

---

## 3. Files created / modified

### Created
| File | Role |
| --- | --- |
| `session/physicalTable.js` | Table init / clone / finite checks |
| `session/shotExecution.js` | Flight, step, until-rest, finalize, faults |
| `architecture/tests/session.phase4b.test.js` | 4B production-module tests |
| `architecture/fixtures/phase4b-perf-break.json` | Actual break timing |
| `architecture/PHASE4B_REPORT.md` | This report |
| `architecture/PHASE4A_ACCEPTANCE.md` | 4A acceptance (pre-4B) |

### Modified
| File | Change |
| --- | --- |
| `session/contracts.js` | Lifecycle + `BEGIN_SHOT` / fault / handoff commands; `4b.1` |
| `session/authorize.js` | In-flight locks; new commands |
| `session/shotPolicyBoundary.js` | Temporary local-deterministic resolver |
| `session/createGameSession.js` | Table ownership + physics scheduling APIs |
| `session/index.js` | Production exports; harness still excluded |
| `architecture/tests/run-phase1.mjs` | Include 4B tests |
| Architecture status docs | 4B complete; 4C awaiting approval |

---

## 4. Public session API (4B additions)

```js
session.dispatch(SUBMIT_SHOT_INTENT, trustedCtx)
session.dispatch(BEGIN_SHOT, trustedCtx) // authority resolves strike
session.stepPhysicsFrame()               // incremental (same simulateFrame)
session.runPhysicsUntilRest({ maxFrames? })
session.getSettlementHandoff()           // 4C input; rules NOT applied
session.dispatch(CLEAR_SETTLEMENT_HANDOFF, host) // dismiss handoff until 4C
session.dispatch(ACK_SIMULATION_FAULT, host)
```

**Not exported from production index:** `attachTestHarness` (import `./testHarness.js` only).

---

## 5. Shot lifecycle

```
rack_active
  → SUBMIT_SHOT_INTENT → intent_accepted
  → BEGIN_SHOT → shot_in_flight
       ├─ stepPhysicsFrame* → …
       └─ runPhysicsUntilRest
  → awaiting_settlement (PhysicalShotResult + handoff)
       └─ CLEAR_SETTLEMENT_HANDOFF → rack_active (4B only)
  → simulation_fault → ACK_SIMULATION_FAULT → rack_active
```

Competing gameplay commands rejected with `shot-in-progress` while `shot_in_flight` or `awaiting_settlement`.

---

## 6. Shot execution policy (temporary)

| Item | Value |
| --- | --- |
| Profile | `local-deterministic` |
| Behavior | Shipping timing→aim math **without** `Math.random` jitter |
| Competitive | **Not** suitable for MP authority (Phase 5) |
| Flag on strike | `temporary: true`, `notForCompetitiveAuthority: true` |

---

## 7. Incremental vs headless

Both use `simulateFrame` / `LIVE_SUBSTEPS` from `engine/poolPhysics.js`.  
No second physics implementation. Equivalence verified on identical frozen tables (rack jitter otherwise differs across `createRack` calls).

---

## 8. Simulation safety

| Limit | Behavior |
| --- | --- |
| Non-finite positions/velocities | `simulation_fault` / `invalid-physical-state` |
| `maxFrames` (default 20000) | `simulation_fault` / `step-limit` — **not** treated as legal completion |
| Diagnostics | shotId, frames, strike, preShotContext, event sample |
| Recovery | `ACK_SIMULATION_FAULT` restores pre-shot table |

Exactly-once: `completionEmitted` on flight; lifecycle prevents second `runPhysicsUntilRest` completion.

---

## 9. Performance (actual measurement)

From `fixtures/phase4b-perf-break.json` (this machine):

| Metric | Value |
| --- | --- |
| Shot | 8-ball full-rack break-ish, power 0.95 |
| Frames | 283 |
| Session-reported elapsed | **~132 ms** |
| Wall clock | **~136 ms** |
| Physics engine | `2a.0.0` |
| Node | v20.14.0 win32 x64 |

These are **measured**, not estimates. Includes finalize + immutable snapshot work.

---

## 10. Automated tests

| Suite | Result |
| --- | --- |
| Pre-4B confirmed | 192 pass |
| **Post-4B `npm run test:play-pool`** | **218 pass / 0 fail** |

---

## 11. Production gameplay

**Unchanged.** `SimplePoolGame.jsx` still owns live settle. No React migration. No physics retune. No rules changes.

---

## 12. Known limitations / open decisions

1. Settlement handoff is explicit stub until **4C**.  
2. Temporary deterministic policy omits shipping RNG jitter.  
3. `createRack` still uses `Math.random` layout jitter (engine parity unaffected when table frozen).  
4. Animation/presentation still host-owned.  
5. No Phase 5 fixed timestep / authority seed.

---

## 13. Proposed Phase 4C (awaiting approval)

**Scope:** Atomic rules + table settlement from `settlementHandoff` / `PhysicalShotResult` + pre-shot context; commit or fault; replace `CLEAR_SETTLEMENT_HANDOFF` with real apply; still no React cutover.

**Draft acceptance:**
- All four disciplines settle only via session commit path in Node  
- Spotting/BIH/rerack validated before commit (no partial state)  
- Pending decisions + rack win/loss from rules outcomes  
- Production React path still untouched until later subphase  
- `test:play-pool` green + new 4C tests  
- Stop before 4D  

---

**Stop — Phase 4B complete. Do not start Phase 4C.**
