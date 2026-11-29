# Play Pool — Authoritative State Ownership Inventory

**Phase:** 3E (provisionally accepted)  
**Date:** 2026-11-29  
**Purpose:** Single inventory of who owns each class of state after rules extraction. Phase 4 session work must respect this map.  
**Host note:** `SimplePoolGame.jsx` is **4505** lines and still holds dual mirrors (tier B) until Phase 4 collapses them.

---

## 1. Ownership tiers

| Tier | Owner | May mutate |
| --- | --- | --- |
| **A — Rules authority** | `rules/*` via `evaluateShot` / `applyDecision` + `planApplyOutcomes` | RulesState only (pure outcomes) |
| **B — Host projection** | `SimplePoolGame` / `commitRotationPlan` | React/UI mirrors of rules + table presentation |
| **C — Physics facts** | `engine/poolPhysics.js` → host builds `PhysicalShotResult` | Ball kinematics only; never rules |
| **D — Presentation** | Tips, splash, decision cards, canvas | Display only; must not invent rules outcomes |
| **E — Match/session shell** | Match format, play-again, visits, admin | Outside rack rules |

---

## 2. RulesState (tier A)

| Field | Owner | Notes |
| --- | --- | --- |
| `disciplineId` | Rules create | Fixed per rack |
| `phase` (`break`/`play`) | Rules settle / syncPhase | Host may also call `nextPhaseAfterShot` for animating→stopped |
| `shooter` | Rules (`switch` / `continue`) | Host `currentPlayer` mirrors |
| `scores` | Rules (esp. One Pocket) | Host `pocketScores` mirrors |
| `consecutiveFouls` / three-foul warn | Rules | Host mirrors for UI |
| `pushOut.available` | Rules (`pushOutOffer` / `clearPushOutOffer`) | Host `pushOutAvailable` mirrors; **host `shouldEnablePushOut` no longer enables** |
| `pendingDecision` | Rules | Host shows card; decisions authorized via `planAuthorizedDecision` |
| `call` | Shot intent at stroke | Host `shotCallRef` / called ball-pocket feed ctx |
| `eight.groups` | Rules + helpers | Host `playerGroups` mirrors |
| `onePocket.*` (targets, owed, scoredIds, heldIllegalIds, inningScored) | Rules | Host refs mirror for HUD |
| `stateVersion` | `planApplyOutcomes` | Stale-decision guard |

**Not rules:** cue placement coordinates during BIH (host/physics placement constrained by `ballInHand` + `scratchOccurred` region).

---

## 3. Physical / table facts (tier C → input)

| Fact | Built by | Consumed by |
| --- | --- | --- |
| Positions / velocities | Engine + host rAF | Render; settle when `allStopped` |
| `PhysicalShotResult` | `buildRotationEvalInput` | `evaluateShot` |
| Pocket ids on balls | Host/engine pocketing | Rules pocket classification |
| First contact / rail / cushions | Engine events → host refs | Foul classification |

Physics must not import rules. Rules must not import React/DOM/Canvas.

---

## 4. Host-only (tier B/D) — allowed

| Concern | Location |
| --- | --- |
| Aim, power, english, timing meter | Host UI / policy |
| AI planner → same shoot path | `computerOpponent` |
| Tips / splash copy | Host `presentFoul` / `presentEvent` |
| Illegal-call / push-out / choose-pocket / illegal-break cards | Host UI bound to `pendingDecision` |
| Settlement fault lock + Restart rack | `settlementGuard` + host |
| Match clinch / play-again / breaker rotation across racks | Host match helpers |

---

## 5. Explicit non-owners (anti-duplication)

After Phase 3E these **must not** reappear as a second settle engine in the host:

- Legacy `detectFouls` / `handleFoul` settle
- Legacy `applyOnePocketPocketed` scoring
- Legacy money-ball / race-win blocks gated by `!rotationSettledThisFrame`
- Host `shouldEnablePushOut` enabling push-out after break

Helpers remain SoT for pure classification:

- `eightBallLogic.js` ← `eightBallRules.helpers`
- `onePocketLogic.js` ← `onePocketRules.helpers`

---

## 6. Dual mirrors (temporary until Phase 4)

Until a unified session controller owns one atomic snapshot:

| Rules field | Host mirror |
| --- | --- |
| `shooter` | `gameState.currentPlayer` |
| `phase` | `gameState.gamePhase` |
| `scores` / One Pocket bag | `pocketScores` + OP refs |
| `eight.groups` | `playerGroups` |
| `pushOut.available` | `pushOutAvailable` |
| BIH region | `ballInHand` + `scratchOccurred` |

**Invariant:** after settle, `commitRotationPlan` / sync helpers write host from plan; host must not invent contradictory turn control.

---

## 7. Phase 4 implication

Phase 4 should collapse dual mirrors into a single `GameSession` snapshot (rules + table + policy seeds) with commands in / events out. See `PHASE4_SESSION_PROPOSAL.md`.
