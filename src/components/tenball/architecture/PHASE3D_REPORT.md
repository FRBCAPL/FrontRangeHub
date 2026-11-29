# Phase 3D Completion Report — One Pocket Rules Extraction

**Date:** 2026-11-29  
**Status:** Complete — **stopped. Phase 3E not started.**  
**Prerequisite:** Phase 3C accepted (`play-pool-arch-phase3c-accepted`).

---

## 1. Scope delivered

| Item | Status |
| --- | --- |
| `rules/onePocket.js` over `onePocketLogic.js` | Done |
| `evaluateShot` / `applyDecision` (choose foot pocket) | Done |
| Owes, foul spot penalty, illegal hold/spot, kitchen BIH on scratch | Done |
| Race-to-8 win via `hasWonOnePocket` | Done |
| Host single rules path for One Pocket | Done (`isRulesDriven` includes OP) |
| Preserve 8 / 9 / 10 | Done (shared settle; no discipline regressions intended) |
| Physics unchanged | Done |

---

## 2. Files created / modified

### Created
| File | Role |
| --- | --- |
| `rules/onePocket.js` | One Pocket evaluate/apply + `settleOnePocketStroke` |
| `architecture/tests/rules.phase3d.test.js` | OP rules + helper identity tests |
| `architecture/PHASE3D_REPORT.md` | This report |

### Modified
| File | Change |
| --- | --- |
| `rules/registry.js` / `index.js` | Register / export onepocket |
| `rules/host/rotationCommit.js` | `syncOnePocket` |
| `SimplePoolGame.jsx` | Rules-driven OP settle; choose-pocket via decisions; tip events |
| `architecture/tests/run-phase1.mjs` | Include phase3d tests |
| Architecture status docs | 3D complete; 3E awaiting approval |

**`onePocketLogic.js`:** retained as sole helper SoT (re-exported via `onePocketRules.helpers`).

---

## 3. Public interface

```js
import { getDisciplineRules, planApplyOutcomes, requestChoosePocketDecision } from '../rules/index.js';

const rules = getDisciplineRules('onepocket');
let state = rules.createInitialState({ phase: 'break', shooter: 1 });
const offered = planApplyOutcomes(state, [requestChoosePocketDecision(1, state, { breaker: 1 })]);
// …authorize choose-pocket…
const outcomes = rules.evaluateShot(state, physical, {
  isBreakShot: true,
  shooterTargetPocket: state.onePocket.targets[1],
  threeFoulRule: true
});
```

---

## 4. Dependency & state ownership

```
engine/poolPhysics (frozen)
    → PhysicalShotResult
         → onePocket.evaluateShot ──uses──► onePocketLogic.js
         → eight / nine / ten (unchanged paths)
              → validate → applyOutcomes → commitRotationPlan
```

| State | Owner |
| --- | --- |
| OP scores | `RulesState.scores` (ball race) |
| targets / owed / scoredIds / held / inningScored | `RulesState.onePocket` |
| Host mirrors | `pocketScores*`, `targetPockets*`, etc. via `syncOnePocket` |
| Match race (session) | Host |

---

## 5. Shipping behavior preserved

| Topic | Behavior |
| --- | --- |
| Scratch | Kitchen BIH; foul ball penalty |
| Non-scratch foul | Spot/owe penalty; **no** BIH; table in position |
| Illegal pockets | Hold until inning end, then spot |
| Opponent pocket (legal) | Credits opponent |
| Scratch + opponent pocket | Treated illegal (spot) |
| Three foul | Shared progress / loss |
| Break | Own pocket **or** cushion after contact |

CSI gaps remain documented in `RULES_COMPLIANCE.md` (not gold-plated).

---

## 6. Automated tests

`npm run test:play-pool` includes `rules.phase3d.test.js`:
- helper identity vs `onePocketLogic`
- settle continue / foul penalty
- evaluate: continue, miss (no BIH), scratch kitchen, no-rail no BIH, race win, owes block win, choose-pocket, legal break continue

---

## 7. Manual / operator notes

- Operator should smoke one One Pocket rack after deploy (pocket choice, score, foul/kitchen, race).  
- Exhaustive dual-discipline parity is deferred to **Phase 3E**.

---

## 8. Proposed Phase 3E (awaiting approval)

Cross-discipline validation/cleanup: golden PhysicalShotResult→outcomes fixtures for all four; remove dead legacy settle; architecture update. **Do not start without approval.**

---

**Stop — Phase 3D complete. Do not start Phase 3E.**
