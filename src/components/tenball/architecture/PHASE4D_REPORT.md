# Phase 4D Completion Report — Decisions, Game & Match Lifecycle

**Date:** 2026-11-29  
**Status:** Complete — **stopped. Phase 4E not started.**  
**Prerequisite:** Phase 4C provisionally accepted (`play-pool-arch-phase4c-accepted`) after re-verified **252/252**.

---

## 1. Pre-4D verification (required)

| Check | Result |
| --- | --- |
| Full suite re-run | **252 pass / 0 fail** |
| Atomic placement failure cannot partial-commit | Confirmed in code + 4C tests |
| Exactly-once settle by `shotId` | Confirmed |
| Settlement events only after commit | Confirmed |
| Reentrant / subscriber isolation | Confirmed |
| Sim vs settlement fault recovery | Confirmed |
| `CLEAR_SETTLEMENT_HANDOFF` retired | Confirmed |
| Production React unchanged | Confirmed |
| 4C acceptance tags (both repos) | `play-pool-arch-phase4c-accepted` |

---

## 2. Scope delivered

| Item | Status |
| --- | --- |
| Authoritative pending decisions (all shipping kinds) | Done |
| Atomic decision → rules + table commit | Done |
| Match format config (single / race / bestof + break rules) | Done — reuses `matchFormat.js` |
| `matchId` / `gameId` / table-rack identities | Done |
| Exactly-once game-win accounting | Done |
| Exactly-once match completion / clinch | Done |
| `START_NEXT_GAME` + breaker assignment | Done |
| One Pocket `choose-pocket` before break | Done |
| Illegal-break rerack without awarding a game | Done |
| Physical restart ≠ game/match reset | Done |
| Fault ACK ≠ restart authorization | Done |
| `recoveryPolicy.allowHostRestart` gate | Done |
| Headless game/match command sequences | Done |
| Production React path unchanged | Confirmed |

---

## 3. Files created / modified / removed

### Created
| File | Role |
| --- | --- |
| `session/matchLifecycle.js` | Match format, identities, clinch, next breaker |
| `session/decisionSettlement.js` | Atomic decision prepare + placement |
| `architecture/tests/session.phase4d.test.js` | 4D production-module tests |
| `architecture/fixtures/phase4d-perf-lifecycle.json` | Actual lifecycle timings |
| `architecture/PHASE4C_ACCEPTANCE.md` | 4C acceptance checkpoint |
| `architecture/PHASE4D_REPORT.md` | This report |

### Modified
| File | Change |
| --- | --- |
| `session/contracts.js` | `4d.1`; `START_NEXT_GAME`; `AUTHORIZE_LOCAL_RESTART`; reject reasons; events |
| `session/authorize.js` | Match/game lifecycle command gates; restart policy |
| `session/createGameSession.js` | Identities, clinch, decisions, next game, OP pocket choice |
| `session/index.js` | 4D exports |
| Prior 4A–4C tests | OP `choosePocket` boot; single-format → `match_complete` |
| Architecture docs | 4D complete; 4E awaiting approval |

### Removed
None (CLEAR already retired in 4C).

---

## 4. Public session API (4D additions)

```js
createGameSession({
  discipline,
  matchFormat: { type: 'single'|'race'|'bestof', length, breakRule },
  recoveryPolicy: { allowHostRestart: true|false }
})

session.dispatch(START_MATCH, host)           // matchId; optional choosePocket
session.dispatch(START_NEXT_GAME, host)       // after GAME_COMPLETE; breaker rule
session.dispatch(RESOLVE_DECISION, player)    // atomic rules+table
session.dispatch(AUTHORIZE_LOCAL_RESTART, host) // physical rerack; not via ACK
session.dispatch(ACK_SIMULATION_FAULT, host)  // restore only — no restart grant
session.dispatch(ACK_SETTLEMENT_FAULT, host)  // restore only — no restart grant

snapshot.match = { matchId, gameId, gameIndex, wins, complete, winner, lastBreaker, ... }
snapshot.units = { matchId, gameId, gameIndex, tableRackGeneration }
```

---

## 5. Lifecycle diagrams

### Session / match / game / rack

```
session
  └── match (matchId)
        └── game (gameId, gameIndex)
              └── table_rack (tableRackGeneration)
```

Physical rerack increments `tableRackGeneration` only — **same `gameId`**, scores unchanged.

### Command lifecycle

```
ready
  │ START_MATCH
  ▼
[onepocket?] awaiting_decision (choose-pocket) → RESOLVE_DECISION
  ▼
rack_active ↔ intent_accepted → shot_in_flight → settle
  ├── awaiting_decision → RESOLVE_DECISION → rack_active
  ├── game_complete → START_NEXT_GAME → (new gameId) rack_active
  └── match_complete → START_MATCH (new matchId) | END_SESSION
```

Faults: `simulation_fault` / `settlement_fault` → ACK_* → rack_active (no auto restart).

---

## 6. Atomic decision settlement

1. Validate decisionId / actor / option / rules stateVersion  
2. `applyDecision` → outcomes (discipline module)  
3. Derive + validate table patch; `applyTablePlacement`  
4. Commit rules + table together; record `resolvedDecisionIds`  
5. Emit `decision-resolved` only after commit  

Illegal-break rerack applies `rerack` table patch **without** `applyGameTerminal`.

---

## 7. Exactly-once completion

| Identity | Guard |
| --- | --- |
| `commandId` | `seenCommandIds` |
| `shotId` | `settledShotIds` |
| `decisionId` | `resolvedDecisionIds` |
| `gameId` | `completedGameIds` (wins++) |
| `matchId` | `completedMatchIds` (clinch) |

Duplicate `applyGameTerminal` for the same `gameId` is suppressed (no second win).

---

## 8. Match scoring & breaker assignment

- Reuses shipping `matchFormat.js`: `gamesNeeded`, `leadingWinner`, `nextBreaker`  
- Formats: `single`, `race`, `bestof` with `winner` / `alternate` / `loser` break rules  
- Clinch → `MATCH_COMPLETE` + structured event  
- `START_NEXT_GAME` uses `resolveNextBreakerSeat`  

Play-again UI remains presentation-only; authoritative rematch is `START_MATCH` from `match_complete`.

---

## 9. Rerack / restart distinctions

| Action | gameId | Match wins | Authority |
| --- | --- | --- | --- |
| Illegal-break decision rerack | same | unchanged | Player decision |
| `AUTHORIZE_LOCAL_RESTART` / `RESTART_TABLE_RACK` | same | unchanged unless `resetScores` | Host + `allowHostRestart` |
| `START_NEXT_GAME` | **new** | keep series wins | Host after game_complete |
| `START_MATCH` | new match+game | reset wins | Host |

ACK fault ≠ restart permission (`recoveryPolicy.ackGrantsRestart: false`).

---

## 10. Automated tests

```
npm run test:play-pool
# tests 272
# pass 272
# fail 0
```

Preserved 252; added Phase 4D suite (+20).

---

## 11. Performance (actual)

Fixture: `phase4d-perf-lifecycle.json` (development machine, Node).

| Step | Typical |
| --- | --- |
| Game/match init | ~1–3 ms |
| Decision resolution | ~1 ms when exercised |
| Game completion inject | ~1–5 ms |
| Next-game progression | ~1–3 ms |

Physics remains dominant for live shots (~100 ms+).

---

## 12. Production gameplay

React `SimplePoolGame.jsx` decision/match path **unchanged**. No 4E/4F cutover.

---

## 13. Known limitations

1. Temporary local-deterministic strike policy  
2. Free BIH cue drag UX still default legal pose (session `PLACE_CUE` available)  
3. Coin-flip opening breaker UX remains presentation (session takes `breakerSeat`)  
4. Play-again votes remain UI-only  
5. Competitive restart denial requires adapter to set `allowHostRestart: false`  
6. No human/AI production wiring (4E)

---

## 14. Proposed Phase 4E (awaiting approval)

**Not authorized.**

### Objectives
- Wire human local adapter and AI adapter to session commands  
- Trusted actor context from adapters  
- Keep React presentation separate; still no full settle cutover (4F)

### Draft acceptance
- Local human can complete a match via session commands through a thin adapter  
- AI issues same command types  
- All 272+ tests green; production React settle still dual until 4F  

---

## 15. Git checkpoints

| Repo | Tag / commit |
| --- | --- |
| FrontEnd 4C accepted | `play-pool-arch-phase4c-accepted` @ `ae643646f` |
| Root 4C accepted | `play-pool-arch-phase4c-accepted` @ `aad48c63` |
| FrontEnd 4D delivery | (this commit) + `play-pool-arch-phase4d` |

---

**Stop — Phase 4D complete. Do not start Phase 4E.**
