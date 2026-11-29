# Phase 4A Completion Report — Session Skeleton & Contracts

**Date:** 2026-11-29  
**Status:** Complete — **stopped. Phase 4B not started.**  
**Prerequisite:** Phase 3 accepted (`play-pool-arch-phase3-accepted`); Phase 4 architecture + refinements approved; **4A only** authorized.

---

## 1. Scope delivered

| Item | Status |
| --- | --- |
| Browser-independent `tenball/session/` module | Done |
| `createGameSession` / `dispatch` / `getSnapshot` / `subscribe` | Done |
| Session / match / game / table-rack hierarchy seam | Done |
| Command envelope + trusted actor context | Done |
| State-version + command-id semantics | Done |
| Shot intent vs resolved-strike boundary | Done (contract; policy not implemented) |
| Atomic settlement boundary (prepare/validate) | Done (dry-run; production settle remains 4C) |
| Structured events + subscriber isolation | Done |
| Test-only physical injection harness | Done (not a player command) |
| Node tests for 4A behaviors | Done (28) |
| Preserve prior `test:play-pool` suite | Done |
| Production React settle unchanged | Confirmed |
| Physics / rules engines preserved | Confirmed |

---

## 2. Files created / modified

### Created
| File | Role |
| --- | --- |
| `session/contracts.js` | Versions, lifecycle, commands, events, immutability |
| `session/authorize.js` | Envelope validation + trusted-actor authz |
| `session/events.js` | Ordered bus; subscriber failure isolation |
| `session/shotPolicyBoundary.js` | Intent vs resolved strike seam |
| `session/settleBoundary.js` | Atomic prepare/validate proposal helper |
| `session/createGameSession.js` | Session factory |
| `session/testHarness.js` | Test-only `injectPhysicalAndSettle` |
| `session/index.js` | Public exports |
| `architecture/tests/session.phase4a.test.js` | 4A behavior tests |
| `architecture/PHASE4A_REPORT.md` | This report |

### Modified
| File | Change |
| --- | --- |
| `architecture/tests/run-phase1.mjs` | Include `session.phase4a.test.js` |
| `architecture/PHASE4_SESSION_PROPOSAL.md` | Approved refinements A–H |
| `architecture/PLAY_POOL_ARCHITECTURE.md` | Phase 4A status |
| `architecture/STATE_OWNERSHIP.md` | Session tier note |

**Unrelated:** root `apps/legends/...` CSS left unstaged.

---

## 3. Public session API

```js
import {
  createGameSession,
  createCommandEnvelope,
  COMMAND_TYPES,
  attachTestHarness
} from '../session/index.js';

const session = createGameSession({
  discipline: 'tenball',
  matchFormat: { type: 'single' },
  players: [{ id: 'p1', seat: 1 }, { id: 'p2', seat: 2 }]
});

session.subscribe((event) => { /* immutable */ });

session.dispatch(
  createCommandEnvelope({
    commandId: 'cmd-1',
    type: COMMAND_TYPES.START_MATCH,
    expectedStateVersion: 0,
    payload: {}
  }),
  { actorId: 'host', allowSystem: true } // trusted adapter context
);

const snapshot = session.getSnapshot(); // frozen deep clone
```

AI may `getSnapshot()` / simulate on **copies** outside the session; authoritative mutation only via `dispatch`.

---

## 4. Command envelope & authorization

```js
// Envelope (serializable) — NO actorId / playerId as auth proof
{
  commandId: 'unique-command-id',
  expectedStateVersion: 42,
  type: 'SUBMIT_SHOT_INTENT',
  payload: { angle: 1.24, power: 0.72, spin: { x: 0, y: 0.3 } }
}

// Trusted context from adapter (local / future server auth)
session.dispatch(command, { actorId: authenticatedPlayerId, adapter: 'local' });
```

| Rule | Behavior |
| --- | --- |
| Duplicate `commandId` | Reject; no mutation |
| Stale `expectedStateVersion` | Reject; no mutation |
| Wrong seat / decision actor | Reject |
| Missing trusted context | Reject |
| Accepted command | Record `commandId`; bump `stateVersion` |

---

## 5. Snapshot schema (authoritative fields)

- `sessionId`, `contractVersion` (`4a.1`), `lifecycle`, `stateVersion`
- `discipline`, `players`, `matchFormat`, `match` (wins, indices)
- `units.tableRackGeneration` — physical rerack without implying game reset
- `table` — placeholder until 4B/4C
- `rules` — RulesState from Phase 3 modules
- `pendingShotIntent`, `pendingDecision`, `lastSettlementFault`
- `boundaries.shotPolicy` / `boundaries.settle` — documented seams

---

## 6. Lifecycle

`ready` → `rack_active` ↔ `awaiting_decision` → `settlement_fault` | `match_complete` | `closed`

Gameplay player commands require `rack_active` (or `resolve` when `awaiting_decision`).

---

## 7. Shot execution policy boundary

Player submits **intent** (`SUBMIT_SHOT_INTENT`).  
Payload must not include `vx`/`vy` / resolved strike.  
`resolveStrikeFromIntent` is explicitly unimplemented (4B/5).  
Aim drag / meter animation remain presentation-only (not session commands).

---

## 8. Atomic settlement boundary

`prepareSettlementProposal` runs `planApplyOutcomes` + table-patch validation **before** commit.  
`commitSettlementProposal` / `lockSettlementFault` are internal.  
Production host settle **unchanged** (4C migrates).

---

## 9. Test-only injection

`attachTestHarness(session).injectPhysicalAndSettle(...)`  
- Not registered in `COMMAND_TYPES`  
- Dispatch of `TEST_ONLY_INJECT_PHYSICAL` → `unknown-command`  
- Used only for Node rules demos in 4A

---

## 10. Automated tests

| Suite | Result |
| --- | --- |
| Prior through 3E | 163 |
| Phase 4A `session.phase4a.test.js` | **28 pass** |
| **Total `npm run test:play-pool`** | **191 pass** (expected) |

---

## 11. Production gameplay

**Unchanged.** `SimplePoolGame.jsx` still owns live settle. No React migration (4F). No physics/rules retune.

---

## 12. Known limitations / open decisions

1. Live physics coordination deferred to **4B**.  
2. Atomic production settle wiring deferred to **4C**.  
3. Shot policy / RNG authority deferred to **4B/5**.  
4. Match clinch / play-again votes deferred to **4D**.  
5. AI command integration deferred to **4E**.  
6. Command name `SUBMIT_SHOT_INTENT` vs aspirational `SHOOT` — intent-first naming preferred; may alias later.  
7. Phase 3E perf / legacy-oracle gaps unchanged (documented).

---

## 13. Proposed Phase 4B (awaiting approval)

**Scope:** Shot lifecycle + physics coordination — accept intent, (stub or local) policy → call engine until rest → build `PhysicalShotResult`; still no React cutover.

**Acceptance (draft):**
- Headless strike→stop→physical in Node  
- Sensors populated for rules  
- Policy boundary still authority-owned (even if local stub)  
- No production React migration  
- `test:play-pool` green + new 4B tests  
- Stop before 4C  

---

**Stop — Phase 4A complete. Do not start Phase 4B.**
