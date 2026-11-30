# Phase 4 Proposal — Unified Game Session Controller

**Status:** Architecture **approved**. **4A–4F.2 complete**. **4F.3+ not authorized** — see `PHASE4F_CUTOVER_PROPOSAL.md`.  
**Prerequisite:** Phase 3 accepted.  
**Date:** 2026-11-29  
**Preserves:** `engine/poolPhysics.js` and `rules/*` — session orchestrates; does not fork.

---

## 0. Authorization state

| Subphase | Status |
| --- | --- |
| **4A** | **Accepted** |
| **4B** | **Accepted** — shot lifecycle + physics |
| **4C** | **Accepted** — atomic rules + table settlement |
| **4D** | **Accepted** — decisions, game/match lifecycle |
| **4E** | **Accepted** — human + AI adapters (isolated) |
| **4F.1** | **Accepted** — shipping-local parity |
| **4F.2** | **Complete** — isolated presentation bridge (`PHASE4F2_REPORT.md`) |
| **4F.3–4F.5** | **Not authorized** |

Do not implement 4F.3+ without explicit approval. **No dual authoritative settle.** Host remains default through 4F.4.

---

## 1. Approved direction

Single authoritative GameSession; standardized commands; browser-independent core; physics + rules preserved; networking **outside** the session; incremental **4A→4F**.

### Target

```
Human · AI · Remote · Replay/tests
        │  commands + trusted actor context
        ▼
┌─────────────────────────────┐
│ Game Session (authority)    │
│ validate · lifecycle · fault│
│ table · rules · match/game  │
└───────────┬─────────────────┘
     ┌──────┴──────┐
     ▼             ▼
  physics        rules
     │
     ▼ snapshots + events
Canvas · coaching · audio · UI
```

---

## 2. Approved refinements (binding)

### A. Player intent ≠ resolved physical strike

| Stage | Owner |
| --- | --- |
| Shot intent (angle, power, spin, timing input, call) | Player command `SUBMIT_SHOT_INTENT` |
| Validation / turn / phase | Session |
| Difficulty, timing eval, assistance, randomness | **Authority-owned policy** (4B/5) |
| Resolved strike (vx/vy/spin) | Session policy output |
| Simulation | Physics engine |

Clients must not supply authoritative resolved strikes in competitive play. Phase 4A establishes the boundary; full policy/RNG is later.

### B. AI simulation vs mutation

| Allowed | Forbidden |
| --- | --- |
| Read immutable snapshot | Mutate authoritative balls/scores/turns |
| Simulate on **copied** state via physics/rules | Bypass `dispatch` validation |
| Submit commands | Direct authority writes |

### C. Command identity + trusted actor

```js
session.dispatch({
  commandId, expectedStateVersion, type, payload
}, { actorId /* from adapter / server auth */ });
```

- No `actorId` / `playerId` auth proof inside the envelope.  
- Duplicates, stale versions, wrong seat → reject, **no mutation**.  
- Accepted commands record `commandId` and advance `stateVersion`.

### D. Presentation vs authority

Aim drag, meter animation, camera, cue preview = **local presentation**.  
Session commands only when gameplay is affected. Future opponent-aim viz = separate transient channel.

### E. Session ⊃ match ⊃ game ⊃ table rack

Physical rerack must not imply game over or score reset (Straight Pool–ready).  
4A exposes `tableRackGeneration` and `RESTART_TABLE_RACK` with optional `resetScores`.  
Do **not** implement Straight/Bank Pool in Phase 4.

### F. Atomic settlement

Prepare **rules + table** patches → validate combined proposal → commit all or fault.  
4A: `prepareSettlementProposal` dry-run. Production wiring: **4C**.

### G. Immutable snapshots & events

`getSnapshot()` / event payloads are deep-frozen clones.  
Subscriber exceptions must not corrupt authority. Ordered `seq` on events.

### H. Test-only injection isolation

`attachTestHarness` / `TEST_ONLY_INJECT_PHYSICAL` — not a player command; not a MP bypass.

---

## 3. Hierarchy & lifecycle

**Units:** session → match → game → table rack (physical).

**Lifecycle:** `ready` → `rack_active` ↔ `awaiting_decision` → `settlement_fault` | `match_complete` | `closed`

---

## 4. Module shape (4A landed)

```
tenball/session/
  createGameSession.js
  contracts.js
  authorize.js
  events.js
  shotPolicyBoundary.js
  settleBoundary.js
  testHarness.js
  index.js
```

---

## 5. Migration sequence

| Subphase | Responsibility | Status |
| --- | --- | --- |
| **4A** | Skeleton, contracts, validation, events, Node tests | **Accepted** |
| **4B** | Shot lifecycle + physics coordination | **Accepted** |
| **4C** | Atomic production settlement | **Accepted** — see `PHASE4C_REPORT.md` |
| **4D** | Decisions, game/match lifecycle, recovery | **Accepted** — see `PHASE4D_REPORT.md` |
| **4E** | Human + AI command integration (isolated) | **Accepted** — see `PHASE4E_REPORT.md` |
| **4F.1** | Shipping-local parity, BIH, fault, browser baseline proc | **Accepted** |
| **4F.2** | Isolated React presentation bridge | **Complete** — `PHASE4F2_REPORT.md` |
| **4F.3–4F.5** | Experimental → validate → default-on/cleanup | **Not authorized** |

---

## 6. Phase 4C (complete)

Atomic rules + table commit from physical shot handoff.  
`CLEAR_SETTLEMENT_HANDOFF` retired. No React cutover.  
See `PHASE4C_REPORT.md`.

---

## 7. Non-goals

Phase 5+ reproducibility/RNG authority; Phase 6 replay; Straight Pool; multiplayer; Supabase inside session; physics retune; silent CSI fixes.

---

## 8. Carry-forward from Phase 3E

No new settle/frame perf numbers; golden fixtures are rules-shipping (not legacy-oracle); post-cleanup smoke recommended for formal UX confidence — not blockers for 4A.
