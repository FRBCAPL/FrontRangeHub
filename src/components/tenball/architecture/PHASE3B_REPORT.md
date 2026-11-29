# Phase 3B Completion Report — 9-Ball / 10-Ball Rules Extraction

**Date:** 2026-11-28  
**Status:** Complete — **stopped. Phase 3C not started.**  
**Prerequisite:** Phase 3A accepted (`play-pool-arch-phase3a-accepted`).

---

## 1. Files created and modified

### Created
| File | Role |
| --- | --- |
| `rules/invariants.js` | Batch validation; patch-state allow/deny lists; state invariants |
| `rules/decisions.js` | Decision IDs; `authorizePlayerDecision` (stale/dup/unauthorized) |
| `rules/common/callShot.js` | Illegal call detection (pure) |
| `rules/common/rotation.js` | Shared 9/10 `evaluateRotationShot` / `applyRotationDecision` |
| `rules/nineBall.js` / `tenBall.js` | Discipline modules |
| `rules/registry.js` | `getDisciplineRules` |
| `rules/host/rotationCommit.js` | Host commit + `buildRotationEvalInput` |
| `architecture/tests/rules.phase3b.test.js` | Conflict, auth, 9/10 settlement tests |
| `architecture/PHASE3B_REPORT.md` | This report |

### Modified
| File | Change |
| --- | --- |
| `rules/ordering.js` | Reject contradictory batches (no silent last-wins) |
| `rules/applyOutcomes.js` | Throws/`tryApply` on invalid; `tableHints`; `stateVersion++` |
| `rules/outcome.js` | Mandatory decision ids; foul-count helpers |
| `rules/contracts.js` | `stateVersion` |
| `rules/host/applyOutcomesAdapter.js` | `planAuthorizedDecision`; ok/errors |
| `rules/index.js` | Public exports |
| `SimplePoolGame.jsx` | 9/10 settle via rules once; 8/OP legacy; decisions authorized |
| `architecture/tests/rules.phase3a.test.js` | Updated for reject policy |
| `architecture/tests/run-phase1.mjs` | Includes 3B suite |
| `PLAY_POOL_ARCHITECTURE.md` / `PHASE3_PROPOSAL.md` | Status |

**Physics:** unchanged.

---

## 2. Git checkpoints

| Tag | Meaning |
| --- | --- |
| `play-pool-arch-phase3a-accepted` | Phase 3A acceptance |
| `play-pool-arch-phase3b` | This Phase 3B tip (FrontEnd + root) |

---

## 3. Public rules interfaces

```js
import {
  getDisciplineRules,
  planApplyOutcomes,
  planAuthorizedDecision,
  validateOutcomeBatch,
  authorizePlayerDecision
} from '../rules/index.js';

const rules = getDisciplineRules('nineball'); // or 'tenball'
const state = rules.createInitialState({ phase: 'break', shooter: 1 });
const outcomes = rules.evaluateShot(state, physicalShotResult, shotContext);
const plan = planApplyOutcomes(state, outcomes);
// plan.ok === false → errors[]; do not apply
// plan.tableHints → future atomic table commit (Phase 4)
// plan.presentationHints → tips/splash only

const authPlan = planAuthorizedDecision(plan.nextRulesState, {
  type: 'resolveDecision',
  decisionId: plan.pendingDecision.id,
  actorId: plan.pendingDecision.toPlayer,
  option: 'accept-table',
  expectedStateVersion: plan.nextRulesState.stateVersion
}, (d) => rules.applyDecision(plan.nextRulesState, d));
```

---

## 4. Dependency & state ownership

```
poolPhysics (frozen)
    → PhysicalShotResult (host builds)
         → nineBall/tenBall.evaluateShot (pure)
              → RulesOutcome[]
                   → validateOutcomeBatch (reject if invalid)
                   → applyOutcomes → RulesState + tableHints + presentationHints
                        → commitRotationPlan (host) — React setters / tips / splash
                        → Phase 4 session will own atomic rules+table commit
```

| State | Owner (3B) |
| --- | --- |
| Ball positions | Host / physics |
| `RulesState` (9/10) | Rules modules via `rulesStateRef` |
| 8-ball / One Pocket settle | Legacy `SimplePoolGame` |
| Match race / play-again | Host |

---

## 5. Outcome conflict-resolution policy (hardened)

**Rejected (fail visible — `plan.ok === false`):**
- Multiple contradictory terminals
- Multiple pending decisions / missing decision id
- Contradictory `switchShooter` targets
- `switchShooter` + `continueShooter`
- Terminal + turn-control or terminal + pending decision
- Contradictory ball-in-hand players
- Ball-in-hand not matching switch / fouling player
- `patchState` of forbidden keys (`shooter`, `scores`, `pendingDecision`, …)

**Allowed:**
- Multiple score/owe/spot deltas
- Duplicate same-player switch (collapsed with note)
- Foul + switch + BIH + push-out-offer (explicit valid combo)

---

## 6. State invariants & patchState

- `PATCH_STATE_ALLOWED_KEYS`: consecutiveFouls, threeFoulWarned, phase, call, pushOut, rotation, rulesetVersion  
- Prefer `setConsecutiveFouls` / dedicated outcomes for critical transitions  
- `stateVersion` increments on every successful apply  
- `checkRulesStateInvariants` after apply  

---

## 7. Pending-decision identity & authorization

- Every `request-decision` requires a unique `id` (`createDecisionId`)  
- `authorizePlayerDecision` rejects: no pending, id mismatch, wrong actor, invalid option, stale `expectedStateVersion`  
- Host 9/10 push-out / illegal-call UI goes through `planAuthorizedDecision`  

Full network idempotency remains Phase 4 / MP.

---

## 8. Legacy-versus-new settlement

Node fixtures compare **expected shipping summaries** (outcome types / events) for:

| Scenario | 9 | 10 |
| --- | --- | --- |
| Legal break → switch + push-out | ✓ | (shared) |
| Scratch on break → foul + BIH + push-out | ✓ | |
| Money on break win / spot | ✓ win | ✓ spot |
| Wrong ball / no contact | ✓ | ✓ |
| Three-foul warn → loss | ✓ | |
| Push-out decision / scratch | ✓ | ✓ |
| Illegal call decision | | ✓ |
| Legal called money win | | ✓ |

Not a byte-identical React dual-run (would fork authority). Production 9/10 uses **only** the rules path (`rotationSettledThisFrame` skips legacy).

---

## 9. Automated tests

`npm run test:play-pool` → **109/109 pass** (91 prior + Phase 3B suite).

---

## 10. Host integration validation

- `isRotation` → single `evaluateShot` + `planApplyOutcomes` + `commitRotationPlan`  
- Legacy push/foul/break/money blocks gated with `!rotationSettledThisFrame`  
- Invalid plan: tip + no apply (no silent fallback to legacy — avoids dual authority)  
- Decision buttons authorized for 9/10  

---

## 11. Manual smoke (operator)

Please verify on local/dev:

1. 9-Ball: break, push-out accept/return, scratch, wrong ball, three-foul warning  
2. 10-Ball: call shot, illegal pocket accept/reshot, money win, money spot on break  
3. 8-Ball and One Pocket unchanged  
4. AI rack still plays  

---

## 12. Remaining in `SimplePoolGame.jsx`

- 8-ball / One Pocket full settle  
- Tip/splash copy still partly host-side for rotation fouls (structured events → strings)  
- Match format / play-again  
- Canvas, AI, timing, prediction  
- Atomic rules+table transaction (Phase 4)  

---

## 13. Known discrepancies / limitations

| Item | Note |
| --- | --- |
| Foul tip wording | Rotation tips simplified vs full `handleFoul` prose — behavior (BIH, turn, counts) from rules |
| Dual React setState in commit | Not yet one atomic React transaction; `tableHints` prepared for Phase 4 |
| CSI gaps | Not corrected |
| Comparative React snapshot harness | Not built; Node outcome-summary fixtures instead |

If tip-string parity is required before 3C, authorize a follow-up to map hints through the full `handleFoul` copy tables without re-entering legacy settle.

---

## 14. Proposed Phase 3C (awaiting approval)

**Scope:** Extract 8-ball `evaluateShot` / `applyDecision` using the same contracts; host switches 8-ball only; keep One Pocket legacy.

**Acceptance (draft):**
1. 8-ball settle through rules; groups, call, eightPocketOutcome, open table  
2. Behavior regression for early/wrong/foul-on-eight, scratch on eight, break spot  
3. Conflict/invariant tests still green; no 9/10 regressions  
4. Physics unchanged; operator smoke 8-ball  
5. No automatic 3D  

---

**Stop — awaiting review. Do not start Phase 3C without approval.**
