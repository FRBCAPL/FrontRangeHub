# Play Pool — Authoritative State Ownership Inventory

**Phase:** 4E accepted (human/AI adapters isolated; production host still sole live authority until authorized 4F.x)  
**Date:** 2026-11-29  
**Purpose:** Who owns each class of state. Phase 4 session collapses dual mirrors over 4A–4F.  
**Host note:** `SimplePoolGame.jsx` is **4505** lines and still holds dual mirrors (tier B) until 4F.  
**Session note:** `tenball/session/` is Node-authoritative for harness/tests; `session/adapters/` translate human/AI to `dispatch`. **Production React path unchanged.** Never dual-settle one live game.

---

## 1. Ownership tiers

| Tier | Owner | May mutate |
| --- | --- | --- |
| **S — Session authority (target)** | `session/createGameSession` via `dispatch` | Authoritative snapshot (table + rules + match) |
| **A — Rules engine** | `rules/*` called by session settle (host until 4F) | Pure outcomes only |
| **B — Host projection (temporary)** | `SimplePoolGame` / `commitRotationPlan` | React mirrors until 4F |
| **C — Physics engine** | `engine/poolPhysics.js` | Kinematics only; never rules |
| **D — Presentation** | Tips, splash, cards, canvas, aim drag | Must not invent outcomes; not every pointer move is a command |
| **E — Match shell UI** | Play-again votes, visits, admin | Outside or via session commands (4D+) |

**AI / human adapters (4E):** may read snapshots; AI may simulate on copies; both mutate authority **only** via `dispatch` + trusted actor context from the adapter. Presentation aim/meter/drag is tier D until a command commits.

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
