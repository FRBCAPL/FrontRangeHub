# Phase 3C Completion Report — 8-Ball Rules Extraction

**Date:** 2026-11-28 (accepted 2026-11-29 after smoke + post-smoke fixes)  
**Status:** **Accepted** — see `PHASE3C_ACCEPTANCE.md`. Phase 3D authorized separately.  
**Prerequisite:** Phase 3B accepted (`play-pool-arch-phase3b-accepted`) after operator smoke.

---

## 0. Phase 3B carry-forward review

### Invalid outcome recovery (addressed)

| Requirement | Behavior now |
| --- | --- |
| No partial authoritative apply | On `plan.ok === false`, host does **not** call `commitRotationPlan` / does not mutate `rulesStateRef` |
| Prevent further shooting | `settlementFault` lock; `handleShoot` + Shoot button disabled via `isSettlementLocked` |
| Diagnostic reproduction | `createSettlementFault` stores serializable `diagnostic` (state before, physical, ctx, outcomes, errors); also `window.__playPoolLastSettlementFault` |
| Safe recovery | Tip + **Restart rack** clears fault and resets rules state via `startFreshRack` |

Module: `rules/host/settlementGuard.js`.

### Pending-decision validation (confirmed)

`authorizePlayerDecision` rejects missing pending, id mismatch, unauthorized actor, invalid option, stale `expectedStateVersion`. Covered in 3B/3C tests.

### Instructional foul messages (addressed)

**Gap found in 3B:** rotation `presentFoul` used shortened copy (`Foul (Scratch). … has ball in hand`) and dropped:
- specific why (e.g. required N-ball first)
- push-out-after-break-foul clause
- combined three-foul warning sentence in the same tip

**Fix:** `rules/host/foulPresentation.js` `buildFoulInstruction` restores shipping instructional strings; host maps structured foul codes → tips/splash (rules stay free of coaching).

### Legacy-versus-new rotation comparisons (documented limits)

| What 3B did | Limitation |
| --- | --- |
| Node outcome-summary fixtures for expected shipping behaviors | Not a dual-run of pre-extract React settle vs new on identical host snapshots |
| Production uses **only** the rules path for 9/10 | Avoids dual-authority; comparative harness is scenario→outcome types/events |

Same approach used for 8-ball in 3C (scenario summaries + `eightBallLogic` as shared pure core).

---

## 1. Files created and modified

### Created
| File | Role |
| --- | --- |
| `rules/eightBall.js` | 8-ball `evaluateShot` orchestrating `eightBallLogic.js` |
| `rules/host/settlementGuard.js` | Invalid-plan lock / diagnostics / tip |
| `rules/host/foulPresentation.js` | Instructional foul mapping |
| `architecture/tests/rules.phase3c.test.js` | 8-ball + guard + presentation tests |
| `architecture/PHASE3C_REPORT.md` | This report |

### Modified
| File | Change |
| --- | --- |
| `rules/registry.js` / `index.js` | Register eightball; export guards/presentation |
| `rules/invariants.js` | Allow discipline bags (`eight`, …) in patch-state; forbid still critical keys |
| `rules/serialize.js` | Proper DFS circular detection (shared DAG refs OK) |
| `rules/host/rotationCommit.js` | `syncEightGroups`; legal-ids on eval input |
| `SimplePoolGame.jsx` | Rules-driven settle for **8 + 9 + 10**; fault lock UI; foul presentation |
| Architecture docs | Status updates |

**Physics:** unchanged. **One Pocket:** legacy settle unchanged. **`eightBallLogic.js`:** retained as sole helper source of truth (re-exported via `eightBallRules.helpers`).

---

## 2. Git checkpoints

| Tag | Meaning |
| --- | --- |
| `play-pool-arch-phase3b-accepted` | Phase 3B acceptance |
| `play-pool-arch-phase3c` | Initial Phase 3C tip |
| `play-pool-arch-phase3c-accepted` | 3C accepted after 8/9/10 smoke + post-smoke fixes |

---

## 3. Public 8-ball interface

```js
import { getDisciplineRules, planApplyOutcomes } from '../rules/index.js';

const rules = getDisciplineRules('eightball');
const state = rules.createInitialState({ phase: 'break', shooter: 1 });
const outcomes = rules.evaluateShot(state, physical, {
  isBreakShot: true,
  call: { ballId: null, pocketId: null },
  legalObjectIdsAtStrokeStart: rules.helpers.legalObjectBallIds(balls, groups, shooter, { isBreak: true })
});
const plan = planApplyOutcomes(state, outcomes);
```

Helpers (same functions as `eightBallLogic.js`): `eightPocketOutcome`, `assignGroupsFromShot`, `legalObjectBallIds`, `tableIsOpen`, `isOnEight`, …

---

## 4. Disposition of `eightBallLogic.js`

**Not duplicated.** `rules/eightBall.js` imports and calls existing pure helpers. Host UI still imports `eightBallLogic` for display (legal balls, labels). One authoritative evaluation path for settle: `eightBallRules.evaluateShot`.

---

## 5. Dependency & state ownership

```
engine/poolPhysics (frozen)
    → PhysicalShotResult
         → eightBall.evaluateShot  ──uses──► eightBallLogic.js
         → nineBall / tenBall.evaluateShot
              → validate → applyOutcomes → tableHints + presentationHints
                   → commitRotationPlan (host)
                   → settlementFault lock if invalid
One Pocket → legacy SimplePoolGame settle only
```

| State | Owner |
| --- | --- |
| 8/9/10 `RulesState` | rules modules + `rulesStateRef` |
| `playerGroups` | Host mirror of `RulesState.eight.groups` |
| One Pocket scores/owes | Legacy host |
| Match race | Host |

---

## 6. Legacy-versus-new 8-ball comparisons

Node scenarios (shipping summaries): open-table group assign + continue; wrong-ball BIH; early-eight loss; legal eight win; 8-on-break spot; missed call end-inning (no decision card); legal break switch; scratch-on-eight loss. Helpers identity-equal to `eightBallLogic` exports.

---

## 7. Automated tests

`npm run test:play-pool` → green (Phase 3C base + illegal-break / push-out-clear regression cases; count grows with suite).

---

## 8. Host integration

- `isRulesDriven = isRotation || isEight` → single evaluate/plan/commit per shot  
- Legacy blocks gated with `!rotationSettledThisFrame`  
- Invalid plan → fault lock + Restart rack (no legacy fallback)  
- Groups synced via `syncEightGroups`  

---

## 9. Coaching / instructional messages

Restored via `buildFoulInstruction` for rules-driven fouls (rotation + 8-ball). Event tips for group-assign, miss-eight, break-legal-eight, illegal-call-eight preserved in host `presentEvent`.

---

## 10. Manual smoke (operator)

1. 8-Ball: open table → groups; early 8 loss; legal 8 win; scratch on 8; break 8 spot; missed call  
2. Confirm 9/10 still OK (push-out, three-foul, call)  
3. One Pocket unchanged  
4. Force-reject path (if injectable) → Shoot locked → Restart rack recovers  

---

## 11. Remaining in `SimplePoolGame.jsx`

- **~4971 lines** (still large; One Pocket + UI/AI dominate)  
- One Pocket full settle  
- Match / play-again / Canvas / AI / timing  
- Phase 4 atomic rules+table session  

---

## 12. Known discrepancies / limitations

| Item | Note |
| --- | --- |
| 8-ball missed call | Shipping end-inning (no accept card) — preserved |
| Comparative React dual-run | Not built; outcome-summary fixtures instead |
| CSI gaps | Documented elsewhere; not gold-plated |
| Illegal 8-ball break (2-3-3) | Fixed: re-rack choice (incoming/original), **not** BIH — even with scratch |
| Three-foul warn + foul | May surface as foul tip then warning tip (instructional content preserved) |

---

## 13. Post-smoke fixes (included in acceptance)

Documented in `PHASE3C_ACCEPTANCE.md`: illegal-break CSI 2-3-3, push-out window clear, tip-before-push-out UI, hit-meter position.

## 14. Phase 3D

**Authorized** after this acceptance — One Pocket extraction only. See `PHASE3D_REPORT.md` when complete. **Do not auto-start 3E.**
