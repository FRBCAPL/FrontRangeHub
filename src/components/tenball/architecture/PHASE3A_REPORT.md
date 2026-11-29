# Phase 3A Completion Report — Rules Contracts & Shared Foul Primitives

**Date:** 2026-11-28  
**Status:** Complete — **stopped. Phase 3B not started.**  
**Authorization:** Overall Phase 3 direction approved; **only 3A** implemented.

---

## 1. Files created and modified

### Created (`tenball/rules/`)

| File | Role |
| --- | --- |
| `contracts.js` | `PhysicalShotResult`, `RulesState`, foul/outcome/decision constants, factories |
| `outcome.js` | Pure outcome builders |
| `ordering.js` | Precedence, conflict resolution, decision-required detection |
| `applyOutcomes.js` | Atomic pure applicator → next `RulesState` + presentation hints |
| `serialize.js` | `assertSerializable`, JSON round-trip, deep freeze helpers |
| `common/fouls.js` | `classifyFoul`, `classifyPushOutFoul`, `foulInputFromPhysical` |
| `common/threeFoul.js` | `evaluateThreeFoulProgress`, clear helper |
| `common/pushOut.js` | Push-out eligibility primitives |
| `host/applyOutcomesAdapter.js` | Host/session boundary: `planApplyOutcomes` / decision / snapshot |
| `index.js` | Public package surface |

### Created (tests / docs)

| File | Role |
| --- | --- |
| `architecture/tests/rules.phase3a.test.js` | 24 Phase 3A tests |
| `architecture/PHASE3A_REPORT.md` | This report |

### Modified

| File | Change |
| --- | --- |
| `SimplePoolGame.jsx` | `detectFouls` delegates to `classifyFoul` (behavior-preserving) |
| `architecture/tests/run-phase1.mjs` | Includes `rules.phase3a.test.js` |
| `architecture/PLAY_POOL_ARCHITECTURE.md` | Phase 3A status + layer diagram |
| `architecture/PHASE3_PROPOSAL.md` | Marked 3A implemented / 3B+ awaiting |
| `architecture/BASELINE_PERFORMANCE.md` | Limitations note preserved after perf regen |

**Physics engine:** untouched.

---

## 2. Git checkpoint

| Repo | Recoverable tag | Notes |
| --- | --- | --- |
| FrontEnd | `play-pool-arch-phase3a` | Tip includes feat `5d8c47032` + report docs |
| Root | `play-pool-arch-phase3a` | FrontEnd submodule at Phase 3A tip |

Recoverable prior gate: `play-pool-arch-phase2-accepted`.

---

## 3. Public contracts (representative)

```js
import {
  createPhysicalShotResult,
  createInitialRulesState,
  classifyFoul,
  evaluateThreeFoulProgress,
  requestPushOutDecision,
  planApplyOutcomes,
  foul, patchState, switchShooter, ballInHand, warning
} from '../rules/index.js';

const physical = createPhysicalShotResult({
  physicsEngineVersion: 'phase2',
  cueScratched: false,
  firstBallHitId: 3,
  contactMade: true,
  railAfterContact: true,
  objectCushionIds: [],
  table: { balls: [/* … */], cueBall: {/* … */} }
});

const foulCode = classifyFoul({
  isPushOut: false,
  cueVisible: true,
  phase: 'play',
  firstBallHitId: 3,
  contactMade: true,
  railAfterContact: true,
  objectCushionCount: 0,
  cueCushionBeforeContact: false,
  balls: physical.table.balls,
  lowestBallId: 1,
  disciplineFamily: 'rotation'
}); // → 'wrong_ball_first'

const state = createInitialRulesState('tenball', { shooter: 1, phase: 'play' });
const progress = evaluateThreeFoulProgress({
  enabled: true, consecutiveBefore: 1, warnedBefore: false
});
const plan = planApplyOutcomes(state, [
  foul(foulCode, 1),
  patchState({ consecutiveFouls: { 1: progress.consecutive, 2: 0 } }),
  warning('three-foul-warning', 1),
  switchShooter(2),
  ballInHand(2, 'anywhere')
]);
// plan.awaitingDecision === false
// plan.presentationHints → host maps to tips/splash (not executed by rules)
```

Pending decision example:

```js
planApplyOutcomes(state, [requestPushOutDecision(2)]);
// → rulesState.pendingDecision = { kind: 'push-out-accept-return', toPlayer: 2, options: [...] }
```

---

## 4. State ownership & dependency diagram

```
engine/poolPhysics.js          (frozen — physical facts)
        │
        ▼
PhysicalShotResult + ShotContext   (host builds today; session later)
        │
        ▼
rules/common/*  →  RulesOutcome[]
        │
        ▼
applyOutcomes / planApplyOutcomes  (atomic RulesState transition)
        │
        ├── presentationHints → coaching / audio / splash (host only)
        └── pendingDecision   → explicit state (not merely a React dialog)

SimplePoolGame (3A): still owns settle application via React setters;
                     foul *classification* only moved to rules/common/fouls.js
```

Rules modules import **nothing** from React, Canvas, DOM, Supabase, or tips.

---

## 5. Shared primitives extracted

| Primitive | Shipping mirror |
| --- | --- |
| `classifyFoul` | `SimplePoolGame.detectFouls` |
| `classifyPushOutFoul` | Push-out settle scratch special-case |
| `evaluateThreeFoulProgress` | Warning-before-loss policy in `handleFoul` |
| `isPushOutAvailableAfterBreak` / `…AfterBreakFoul` | Break + foul push-out eligibility |
| Outcome builders + ordering | New contract (not yet driving full settle) |

---

## 6. Outcome ordering & atomic application

**Precedence (low → high rank number):**  
`request-decision` → terminal win/loss → foul → warning → score/owe → spot/rerack → ball-in-hand → turn control → patch-state → event

**Conflicts:** at most one pending decision; at most one terminal; last turn-control wins; multiple score/owe deltas kept.

**Atomicity:** `applyOutcomes` clones state once, applies the resolved batch, returns the next state. Host must treat the batch as a single commit (Phase 4 session will enforce this for React).

---

## 7. Pending-decision representation

`RulesState.pendingDecision: PendingDecision | null` with `kind`, `toPlayer`, `options`, optional `payload`/`id`.

Kinds reserved: `push-out-accept-return`, `illegal-pocket-accept`, `choose-pocket`, `generic`.

Play must not continue until an authorized `PlayerDecision` is applied (`planApplyDecision`). React dialogs are presentation of this state, not the source of truth.

---

## 8. Automated tests

`npm run test:play-pool` → **91/91 pass** (prior 67 + **24** Phase 3A).

Coverage: serialization, immutability, repeatable apply, foul matrix (scratch, wrong-ball, no-contact, no-rail, break fouls, 8-ball legal ids, One Pocket no WBF, push-out split), three-foul, push-out helpers, ordering, pending decisions, multi-outcome One Pocket-like batch.

Behavior regression vs compliance remain separate suites.

---

## 9. Known discrepancies & limitations

| Item | Note |
| --- | --- |
| Push-out scratch | Still special-cased in host settle; `classifyFoul` returns null during push-out (shipping). Use `classifyPushOutFoul`. |
| `handleFoul` / money-ball / illegal-call settle | Still in `SimplePoolGame` (3B+) |
| Host does not yet commit via `planApplyOutcomes` | Adapter exists; React still applies transitions piecemeal |
| CSI gaps | Unchanged; see `RULES_COMPLIANCE.md` — not corrected in 3A |
| Straight / Bank | Bags reserved only |

---

## 10. Remaining responsibilities in `SimplePoolGame.jsx`

- Physics host loop / Canvas / AI / tips / audio / splash  
- Full foul **penalty** application (`handleFoul`)  
- Illegal call-shot detection & decision cards  
- Money-ball spot/win, 8-ball group/eight outcomes, One Pocket scoring glue  
- Match format / race-to-N racks  
- Building `PhysicalShotResult` from sensors (optional next; 3B will need it)

---

## 11. Proposed Phase 3B (awaiting separate approval)

**Scope:** Extract 9-Ball / 10-Ball `evaluateShot` / `applyDecision` using 3A contracts; shared rotation + push-out + three-foul + money ball; host switches **only** 9/10 settle to `planApplyOutcomes`.

**Acceptance (draft):**
1. 9/10 settle through rules modules; 8 / One Pocket remain legacy.  
2. Behavior regression for push-out-after-foul-break, three-foul warning/loss, money spot/win, illegal 10 call.  
3. No player-facing intentional changes; document any delta.  
4. Physics unchanged; 91+ tests green; operator smoke 9 + 10.  
5. No automatic start of 3C.

---

## 12. Guarantees checklist (3A)

| Guarantee | Status |
| --- | --- |
| Pure evaluation | Yes — classify / three-foul / apply |
| No input mutation | Tested |
| Explicit outcome ordering | `ordering.js` |
| Atomic state transitions | `applyOutcomes` batch |
| Serializable contracts | JSON round-trip tested |
| Pending decision as state | `pendingDecision` |
| Host adapter ≠ second rules engine | `planApplyOutcomes` applies only |

**Stop — awaiting review. Do not start Phase 3B without approval.**
