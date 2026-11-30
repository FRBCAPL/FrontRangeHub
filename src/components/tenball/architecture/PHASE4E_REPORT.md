# Phase 4E Completion Report — Human & AI Command Adapters

**Status:** **Accepted** (`play-pool-arch-phase4e-accepted`). Phase 4F proposal under review — no implementation.  
**Date:** 2026-11-29  
**Baseline:** Phase 4D accepted (272 tests) → Phase 4E **288 / 288** pass, **0** fail  
**Contracts:** `SESSION_CONTRACT_VERSION = '4e.1'`

---

## 1. Dual-authority clarification (critical)

Phase 4E **does not** wire adapters into production `SimplePoolGame`.

| Path | Role in 4E |
| --- | --- |
| Production React settle | **Unchanged** — sole live authority |
| Isolated `GameSession` + adapters | Dev/harness/tests only |
| Dual settle of one live game | **Forbidden** — never implemented |

“Dual until 4F” in earlier drafts meant **comparative validation in isolation**, not two engines settling the same active production match. Phase 4F is the sole authorized cutover.

---

## 2. Deliverables

### Adapters & harness
| File | Role |
| --- | --- |
| `session/adapters/humanLocalAdapter.js` | Trusted local human → `dispatch` |
| `session/adapters/aiPlayerAdapter.js` | Planner → same commands; epoch / seq cancel |
| `session/adapters/adapterCommon.js` | `createLocalPlaySession` (local restart opt-in), trusted context |
| `session/adapters/shotPolicyComparison.js` | Shipping vs `local-deterministic` inventory |
| `session/adapters/index.js` | Barrel |
| `session/cuePlacementRules.js` | Kitchen / overlap validation for `PLACE_CUE` |
| `session/contracts.js` / `createGameSession.js` | Contract `4e.1`; `allowHostRestart` **default `false`** |

### Tests & docs
| File | Role |
| --- | --- |
| `session/__tests__/session.phase4e.test.js` | Adapter / AI / BIH / e2e harness |
| `architecture/PHASE4E_ACCEPTANCE.md` | Acceptance criteria |
| `architecture/PHASE4E_REPORT.md` | This report |
| `architecture/PHASE4F_CUTOVER_PROPOSAL.md` | Production cutover plan (proposal only) |
| `architecture/PLAY_POOL_ARCHITECTURE.md` | Updated |
| `architecture/PHASE4_SESSION_PROPOSAL.md` | Updated |
| `architecture/STATE_OWNERSHIP.md` | Updated |

**Removed:** none  
**Production gameplay files:** not modified for authority

---

## 3. Adapter interfaces

### Human (`createHumanLocalAdapter`)
```js
const session = createLocalPlaySession({ /* config */ });
const human = createHumanLocalAdapter({
  session,
  playerId: 'human-local', // must match session players / trustedActors
});
human.submitShotIntent({ aimRad, power01, english });
human.beginShot();
human.setCall({ ballId, pocketId });
human.placeCue(x, y);
human.resolveDecision({ decisionId, choiceId, payload? });
human.dispose();
```
Actor identity comes from **construction context**, not from command claims.

### AI (`createAiPlayerAdapter`)
```js
const ai = createAiPlayerAdapter({
  session,
  playerId: 'ai-local',
  // planComputerShot / computerTakesTheTable reused by default
  thinkDelayMs: 700,
  decisionDelayMs: 700,
  scheduler,       // injectable (tests)
  cancelScheduled
});
ai.setAutoPlay(true); // schedule plan / decisions on turn
ai.cancelPending();   // bump actionSeq — in-flight work ignored
ai.dispose();
```
AI **never** mutates table/rules/scores directly. Hypothetical sims stay inside the existing planner on **copied** snapshot data.

### Local play harness
```js
const session = createLocalPlaySession({
  disciplineId: 'ten_ball',
  matchFormat: { /* shipping matchFormat shape */ }
  // recoveryPolicy.allowHostRestart forced true for local only
});
```

---

## 4. Command translation examples

| Intent | Command |
| --- | --- |
| Meter commit / AI launch | `SUBMIT_SHOT_INTENT` → `BEGIN_SHOT` |
| Call ball/pocket | `SET_CALL` |
| Free-ball place | `PLACE_CUE` (kitchen + overlap checks) |
| Push-out / illegal break / etc. | `RESOLVE_DECISION` |
| Local restart | `REQUEST_HOST_RESTART` (only if `allowHostRestart`) |

Human and AI produce the **same** command types; `trustedActors` + `assertTrustedActor` gate both.

---

## 5. AI scheduling & stale protection

- Each plan/decision cycle captures `{ sessionId, matchId, gameId, stateVersion, epoch }`.
- `cancel()` / game transitions / faults / dispose **bump epoch**.
- Delayed callbacks no-op if epoch or identity mismatch → **stale rejection**.
- Overlapping plans: previous epoch invalidated; no duplicate `BEGIN_SHOT` from stale work.
- After `match_complete` / closed session: AI stops scheduling.
- Thinking/shoot delays are **outside** physics/rules; session time advances only on settle/step.

---

## 6. Shot execution policy comparison

| Aspect | Shipping (`SimplePoolGame`) | Session 4E (`local-deterministic`) |
| --- | --- | --- |
| Aim / power / english | Meter + assist | Explicit intent fields |
| Random jitter | `Math.random` on aim/english (human) | **Omitted** (deterministic) |
| AI aim error | Planner + difficulty | Same planner via adapter |
| Timing meter | Presentation | Presentation (outside session) |
| BIH drag | Host allows some overlaps | Session rejects invalid place |

**4F plan:** restore shipping jitter/feel under an explicit policy before production cutover — **not** full Phase 5 reproducibility.

---

## 7. Cross-discipline & e2e (automated)

- Adapters exercise **8-ball, 9-ball, 10-ball, One Pocket** command paths in suite.
- Headless human-command matches and AI-vs-AI / human-vs-AI **sequences** use real physics + settle (not mocks).
- Automated “human” = command adapter, **not** browser input.

---

## 8. Test results

```
node scripts/run-phase1-regression.mjs
# tests 288
# pass  288
# fail  0
```

Baseline 4D: 272. Phase 4E added **16** tests (288 total).

---

## 9. Recovery policy

- Default: `allowHostRestart: false` (restrictive).
- `createLocalPlaySession` **explicitly** sets `true`.
- Competitive/future adapters must not inherit local restart by accident.
- Existing tests that restart opt in via `recoveryPolicy: { allowHostRestart: true }`.

---

## 10. Production confirmation

- No production dual authority.
- `SimplePoolGame.jsx` not cut over.
- Networking / Supabase / persistence still outside session core.

---

## 11. Known limitations / unresolved

1. Shipping jitter not yet in session shot policy (document + 4F).  
2. BIH overlap strictness differs from host drag.  
3. Presentation (canvas, audio, tips, meter) still host-owned until 4F.  
4. Coin-flip / play-again remain presentation until mapped.  
5. Phase 4F not authorized.

---

## 12. Git checkpoints

| Tag / note | Repo | Purpose |
| --- | --- | --- |
| `play-pool-arch-phase4d-accepted` | FrontEnd `f7e68c8e2` / root `67b9574d` | Pre-4E recovery |
| `play-pool-arch-phase4e` | FrontEnd feat `7c8de1f7d` (+ docs) · root tag same name | This completion |

Unrelated working tree changes (e.g. legends CSS) left unstaged.

---

## 13. Stop

Phase 4E complete. **Await review.** Do not start Phase 4F without authorization. See `PHASE4F_CUTOVER_PROPOSAL.md`.
