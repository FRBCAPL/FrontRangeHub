# Phase 3E Completion Report — Cross-Discipline Validation & Legacy Cleanup

**Date:** 2026-11-29  
**Status:** Complete — **stopped. Phase 4 not started.**  
**Prerequisite:** Phase 3D accepted (`play-pool-arch-phase3d-accepted`) + operator One Pocket validation.

---

## 1. Scope delivered

| Item | Status |
| --- | --- |
| Golden `PhysicalShotResult` → outcomes fixtures (all four disciplines) | Done |
| Dedicated One Pocket production regressions | Done |
| Remove obsolete legacy host settle | Done (~25KB / ~990 lines from `SimplePoolGame.jsx`) |
| Eliminate duplicated rules responsibilities | Done (no second foul/OP/money settle path) |
| Preserve 8 / 9 / 10 / One Pocket + prior gameplay fixes | Done (rules path unchanged; tests green) |
| Authoritative state ownership inventory | Done — `STATE_OWNERSHIP.md` |
| Phase 4 session architecture proposal | Done — `PHASE4_SESSION_PROPOSAL.md` (proposal only) |
| Full `npm run test:play-pool` | **163 pass / 0 fail** |

---

## 2. Files created / modified

### Created
| File | Role |
| --- | --- |
| `architecture/fixtures/phase3e-golden-outcomes.json` | Re-evaluable golden settle fixtures |
| `architecture/tests/rules.phase3e.test.js` | Golden + OP production + purity smoke |
| `architecture/STATE_OWNERSHIP.md` | Who owns which state |
| `architecture/PHASE4_SESSION_PROPOSAL.md` | Session controller proposal (not authorized) |
| `architecture/PHASE3E_REPORT.md` | This report |
| `architecture/validation/phase3e-legacy-cleanup.mjs` | One-shot CRLF-safe host cleanup helper |

### Modified
| File | Change |
| --- | --- |
| `SimplePoolGame.jsx` | Legacy settle / `handleFoul` / `detectFouls` / `applyOnePocketPocketed` removed; push-out enable owned by rules |
| `architecture/tests/run-phase1.mjs` | Include `rules.phase3e.test.js` |
| `PLAY_POOL_ARCHITECTURE.md` / `PHASE3_PROPOSAL.md` | Status → 3E complete; next = Phase 4 (awaiting approval) |

**Unrelated working tree left untouched:** root `apps/legends/...` CSS; FrontEnd architecture baseline JSON churn from perf runner may appear in status.

---

## 3. Golden fixtures (summary)

Fourteen fixtures covering:

- **9-Ball:** legal money win; scratch → BIH anywhere; legal break → push-out offer  
- **10-Ball:** called continue; illegal-call decision; money wrong-pocket → illegal-call (shipping)  
- **8-Ball:** group continue; illegal break → rerack decision (no BIH); wrong-pocket 8 → game-loss  
- **One Pocket:** score continue; scratch kitchen; no-rail no BIH; race win; opponent pocket → switch  

Each fixture is re-run through `getDisciplineRules(id).evaluateShot` + `planApplyOutcomes` (must `ok`).

---

## 4. One Pocket production regressions (extra)

Beyond Phase 3D suite:

- Helper identity vs `onePocketLogic`  
- Illegal hold spots on miss  
- Foul penalty → owe when no scored balls  
- Owes clear then race win path  
- Break insufficient cushions foul without BIH  
- Choose-pocket → legal break continue  
- Scratch kitchen after scoring (player 2)

---

## 5. Legacy cleanup detail

Removed from host (dead under `isRulesDriven` for all four shipping games):

- Push-out / regular / break foul host settle  
- Illegal-call host branch  
- Eight group continue / money-ball / One Pocket race win host blocks  
- `detectFouls`, `detectIllegallyPocketedBalls`, `handleFoul`, `applyOnePocketPocketed`, `foulShortLabel`  
- Host `shouldEnablePushOut` enable after break (rules `pushOutOffer` / `clearPushOutOffer` remain SoT)

Left intentionally:

- Helper modules (`eightBallLogic`, `onePocketLogic`)  
- Decision UI + `commitRotationPlan` presentation  
- `turnStateMachine.shouldEnablePushOut` helper (unused by host; kept for unit tests / future)

---

## 6. Behavior deltas

| Item | Notes |
| --- | --- |
| Shipping settle | No intentional rules change in 3E |
| Push-out enable | Host no longer re-enables via `shouldEnablePushOut` (closes dual-path drift; rules already clear/offer) |
| Documented CSI quirks | Still in `RULES_COMPLIANCE.md`; not “fixed” here |

Operator smoke of all four disciplines was completed prior to 3E authorization (3C + 3D gates). 3E does not require a new manual gate beyond automated coverage, but a quick post-deploy smoke remains recommended.

---

## 7. Test count

| Suite | Result |
| --- | --- |
| Prior (through 3D) | 140 |
| Phase 3E added | +23 net in phase3e file (fixtures + OP + registry) |
| **Total `test:play-pool`** | **163 pass** |

---

## 8. Phase 3 overall status

| Gate | Status |
| --- | --- |
| 3A Contracts / fouls | Accepted |
| 3B 9/10 | Accepted |
| 3C 8-Ball | Accepted |
| 3D One Pocket | Accepted |
| **3E Cross-discipline + cleanup** | **Complete — awaiting acceptance** |

Phase 3 acceptance criteria from `PHASE3_PROPOSAL.md` §13 are met for engineering delivery. Formal operator acceptance of 3E (and Phase 3 as a whole) is a separate checkpoint tag if desired (`play-pool-arch-phase3e-accepted` / `play-pool-arch-phase3-accepted`).

---

## 9. Phase 4 readiness

Ready to design/implement **4A session skeleton** after explicit approval. Proposal: `PHASE4_SESSION_PROPOSAL.md`.  
**Do not begin Phase 4 without approval.**

---

**Stop — Phase 3E complete. Do not start Phase 4.**
