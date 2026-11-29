# Phase 4C Completion Report — Atomic Rules & Table Settlement

**Date:** 2026-11-29  
**Status:** Complete — **accepted.** Phase 4D delivered separately (`PHASE4D_REPORT.md`).  
**Prerequisite:** Phase 4B accepted (`play-pool-arch-phase4b-accepted`)

---

## 1. Pre-4C verification

| Check | Result |
| --- | --- |
| Phase 4B acceptance checkpoint (FrontEnd) | `play-pool-arch-phase4b-accepted` @ `2fe3cdeaa` |
| Phase 4B acceptance checkpoint (root) | `play-pool-arch-phase4b-accepted` @ `68a027ef` |
| Full suite before 4C work | **218 pass** (4B baseline) |
| Unrelated legends CSS | Preserved unstaged |

---

## 2. Scope delivered

| Item | Status |
| --- | --- |
| Connect physical completion → discipline `evaluateShot` | Done |
| One authoritative settle path (all four disciplines) | Done |
| Prepare / validate / atomic commit (rules + table) | Done |
| Structured gameplay events after successful commit | Done |
| Pending decisions + game completion outcomes | Done |
| Exactly-once settlement by `shotId` | Done |
| Settlement fault + `ACK_SETTLEMENT_FAULT` recovery | Done |
| Simulation fault recovery restores full pre-shot state | Done |
| Retire `CLEAR_SETTLEMENT_HANDOFF` as normal bypass | Done |
| Rules decide spot targets; placement helpers place | Done |
| Production React settle path unchanged | Confirmed |
| Automated tests (preserve 218 + add 4C) | **252 pass / 0 fail** |
| Actual performance measurements | Done |

---

## 3. Files created / modified / removed

### Created
| File | Role |
| --- | --- |
| `session/settleShot.js` | Evaluate + prepare atomic settlement |
| `session/tablePlacement.js` | Spot / BIH / rerack placement (no rules decisions) |
| `architecture/tests/session.phase4c.test.js` | 4C production-module tests |
| `architecture/fixtures/phase4c-perf-break.json` | Actual break+settle timings |
| `architecture/fixtures/phase4c-perf-onepocket.json` | Actual multi-outcome OP settle |
| `architecture/PHASE4B_ACCEPTANCE.md` | 4B acceptance checkpoint |
| `architecture/PHASE4C_REPORT.md` | This report |

### Modified
| File | Change |
| --- | --- |
| `session/contracts.js` | `4c.1`; `GAME_COMPLETE`; `ACK_SETTLEMENT_FAULT`; retired CLEAR; events |
| `session/authorize.js` | Settlement/sim fault gates; retired command reject |
| `session/settleBoundary.js` | `4c.1`; merge tableHints; describe boundary |
| `session/createGameSession.js` | Auto-settle; exactly-once; fault recovery; OP default targets |
| `session/shotExecution.js` | `rulesSnapshot` in pre-shot context |
| `session/shotPolicyBoundary.js` | Optional `isPushOut` intent flag |
| `session/physicalTable.js` | Preserve `ballInHand` / `region` on cue |
| `session/testHarness.js` | Same atomic settle path as live shots |
| `session/index.js` | 4C exports |
| `architecture/tests/session.phase4b.test.js` | Auto-settle expectations; CLEAR retired |
| `architecture/tests/run-phase1.mjs` | Include 4C tests |
| Architecture status docs | 4C complete; 4D awaiting approval |

### Removed
| Item | Notes |
| --- | --- |
| `CLEAR_SETTLEMENT_HANDOFF` as gameplay command | Retired (`RETIRED_COMMAND_TYPES`); dispatch rejected |

---

## 4. Public session API (4C)

```js
session.dispatch(SUBMIT_SHOT_INTENT, trustedCtx)
session.dispatch(BEGIN_SHOT, trustedCtx)
session.stepPhysicsFrame()
session.runPhysicsUntilRest({ maxFrames? })
// Physical complete → auto atomic settle (or settlement_fault)
session.getSettlementHandoff()        // null after successful settle
session.getLastSettleTimings()        // actual timing breakdown when present
session.dispatch(ACK_SIMULATION_FAULT, host)   // restore full pre-shot state
session.dispatch(ACK_SETTLEMENT_FAULT, host)   // restore pre-shot table+rules
// CLEAR_SETTLEMENT_HANDOFF → rejected (retired-command)
```

**Not exported from production index:** `attachTestHarness`.

---

## 5. Settlement lifecycle

```
shot_in_flight
    │ physical complete (exactly-once finalize)
    ▼
awaiting_settlement          ← handoff validated (shotId, physical, preShotContext)
    │ prepareAtomicSettlement
    │   evaluateShot(rulesBefore, physical, ctx)
    │   planApplyOutcomes → tablePatch
    │   applyTablePlacement (spot / BIH / rerack)
    │
    ├─ success ─► atomic commit
    │               ├── rack_active
    │               ├── awaiting_decision  (pendingDecision)
    │               └── game_complete      (rack-win / game-loss)
    │
    └─ failure ─► settlement_fault
                    │ ACK_SETTLEMENT_FAULT
                    ▼
                  rack_active (pre-shot table + rules restored)
```

**Simulation fault** (distinct): physics step-limit / invalid state → `simulation_fault` → `ACK_SIMULATION_FAULT` restores table, rules, clears intent/flight/sensors/physical result.

---

## 6. Atomic transaction boundary

| Prepared before commit | Committed together | Published after commit |
| --- | --- | --- |
| Rules outcomes + next rules state | `auth.rules` | `rules-evaluated` |
| Spot / BIH / rerack table | `auth.table` | `settlement-committed` |
| Pending decision / game terminal | lifecycle | `decision-required` / `game-complete` |
| ShotId membership in settled set | `settledShotIds` | `state-committed` |

On any prepare/placement failure: **no** score, foul, owe, spot, or turn mutation is committed.

---

## 7. Ownership

| Concern | Owner |
| --- | --- |
| Fouls, scores, owed balls, wins, decisions | Discipline `rules/*` via `evaluateShot` / `applyOutcomes` |
| Which balls to spot / BIH / rerack | Rules outcomes → `tablePatch` |
| Valid physical positions | `tablePlacement.js` (`spotObjectBalls` / `spotMoneyBall` / BIH candidates) |
| Orchestration + exactly-once + lifecycle | `createGameSession` |

Session does **not** re-decide fouls or discipline wins.

---

## 8. Shot identity & exactly-once settlement

- Each `BEGIN_SHOT` allocates unique `shotId`.
- Physical finalize is exactly-once (`completionEmitted`).
- Successful settle adds `shotId` to `settledShotIds`.
- Duplicate commit throws / rejects; stale/missing handoff → `settlement_fault`.
- Reentrant settle blocked by `settleGate`.

---

## 9. Spotting & placement

- Rotation single money-ball: prefer foot spot via `spotMoneyBall`; grid fallback if occupied.
- One Pocket / multi-spot: `spotObjectBalls` grid; **fail closed** on unresolved overlap.
- BIH: kitchen or anywhere candidate search; fail closed if no free pose.
- Rerack: `createInitialPhysicalTable` with incremented `tableRackGeneration`.

---

## 10. Fault recovery semantics

| Fault | Cause | Recovery command | Restores |
| --- | --- | --- | --- |
| `simulation_fault` | Physics safety / invalid state | `ACK_SIMULATION_FAULT` | Pre-shot table **and** rules; clears intent, flight, physical result, handoff |
| `settlement_fault` | Rules prepare / placement / handoff | `ACK_SETTLEMENT_FAULT` | Pre-shot table **and** rules; keeps diagnostic `lastPhysicalResult` / `lastSettlementFault` |

---

## 11. Cross-discipline integration

| Discipline | Headless physical+settle | Inject coverage |
| --- | --- | --- |
| 9-Ball | Pass | Fouls, BIH, money-ball win, three-foul path |
| 10-Ball | Pass | Called-shot / illegal call, money win |
| 8-Ball | Pass | Illegal break rerack decision, open-table stroke |
| One Pocket | Pass | Scoring, scratch/owe/spot, neutral pocket spot |

Temporary: One Pocket default foot-pocket targets assigned at rack start until Phase 4D pocket-choice decision.

---

## 12. Automated tests

```
npm run test:play-pool
# tests 252
# pass 252
# fail 0
```

Preserved prior 218; added Phase 4C suite (`session.phase4c.test.js`).

---

## 13. Performance (actual measurements)

### Full-rack 9-Ball break + settle (`phase4c-perf-break.json`)

| Metric | Value |
| --- | --- |
| Wall-clock (intent→settled) | **~108 ms** |
| Physics frames | 266 |
| Rules eval | ~0.1 ms |
| Prepare | ~0.14 ms |
| Placement | ~0.06 ms |
| Commit | ~0.64 ms |
| Total settle (post-physics) | ~1.0 ms |

### Multi-outcome One Pocket inject settle (`phase4c-perf-onepocket.json`)

| Metric | Value |
| --- | --- |
| Wall-clock | **~4.6 ms** |
| Outcomes | foul, spot-balls, switch-shooter, ball-in-hand, … |

These are **actual** development-machine measurements, not estimates. Not a controlled A/B vs Phase 4B break-only (~136 ms) because shot seeds and settle path differ.

---

## 14. Production gameplay

React `SimplePoolGame.jsx` settle path **unchanged**. No Canvas/DOM/Supabase/network wiring. Session remains available for Node / future host migration (4F).

---

## 15. Known limitations / unresolved decisions

1. Temporary `local-deterministic` strike policy (competitive policy deferred).
2. One Pocket pocket-choice decision deferred to 4D (default targets at rack start).
3. Full free-placement UX for ball-in-hand deferred (session places a legal default pose).
4. Match race / series lifecycle incomplete (4D).
5. Game completion increments `match.wins` but does not auto-start next game.
6. Unseeded rack jitter still out of scope for competitive reproducibility (Phase 5).
7. Assessment of this report is implementation-complete; independent source audit optional.

---

## 16. Proposed Phase 4D scope (awaiting approval)

**Not authorized. Do not start without explicit approval.**

### Objectives
- Complete player decision flows (push-out, illegal call, illegal break rerack, One Pocket pocket choice).
- Game and match lifecycle (next rack/game, race-to, match complete).
- Cue ball free placement under ball-in-hand rights.
- Keep session browser-independent; still no React cutover.

### Acceptance criteria (draft)
- All pending-decision kinds resolvable via `RESOLVE_DECISION` with trusted actor.
- Match format (single / race) advances correctly without resetting unrelated units.
- Full Node game can be played start→match-complete without React.
- Preserve all 252+ tests; add 4D decision/match suite.
- Production React path still unchanged until 4F.

---

## 17. Git checkpoints

| Repo | Tag / commit |
| --- | --- |
| FrontEnd | `play-pool-arch-phase4b-accepted` @ `2fe3cdeaa` |
| Root | `play-pool-arch-phase4b-accepted` @ `68a027ef` |
| FrontEnd 4C delivery | (this commit) + tag `play-pool-arch-phase4c` |

---

**Stop — Phase 4C complete. Do not start Phase 4D.**
