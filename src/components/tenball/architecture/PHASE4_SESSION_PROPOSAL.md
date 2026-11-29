# Phase 4 Proposal — Unified Game Session Controller

**Status:** Architecture review — **not authorized for implementation**.  
**Prerequisite:** Phase 3E provisionally accepted (legacy settle removed; four disciplines on rules path).  
**Date:** 2026-11-29  
**Preserves:** Existing `engine/poolPhysics.js` and `rules/*` packages unchanged in responsibility (session *calls* them; does not fork them).

---

## 0. Review ask

This document is for **architectural review only**. Do not implement any Phase 4 code until a subphase (recommended: **4A only**) is explicitly authorized.

Operator guidance reviewed for this revision:

- One authoritative game-state owner  
- Standardized commands for human / AI / remote / replay / tests  
- Incremental subphases **4A → 4F**  
- Networking connects *to* the session later; it is not part of the session  

---

## 1. Why Phase 4

Phase 3 delivered independently executable **physics** and **rules** for 8 / 9 / 10 / One Pocket and deleted the obsolete host settle path. Coordination still lives in **`SimplePoolGame.jsx`** (~4505 lines): rAF loop, dual RulesState↔React mirrors, AI, tips, match format, decisions.

A **GameSession** controller moves authoritative game coordination out of React so the engine does not care whether a command came from mouse, touch, AI, a remote client, or a Node test.

### Current

```
React (state · match · commands · UI · coordination)
        ├── physics engine (independent)
        └── rules engine (independent)
```

### Target

```
Human · AI · Remote · Replay/tests
              │
              ▼  standardized commands
      ┌───────────────────────┐
      │  Game Session         │  single authoritative owner
      │  validate · lifecycle │
      │  table · rules · match│
      │  decisions · faults   │
      └───────────┬───────────┘
          ┌───────┴───────┐
          ▼               ▼
     physics engine   rules engine
          │
          ▼  snapshots + structured events
   Canvas · coaching · audio · player UI
```

---

## 2. Goals

1. `createGameSession` / `dispatch` (or `applyCommand`) / `getSnapshot` / subscribe(events).  
2. One atomic snapshot: table + RulesState + match slice + policy/engine versions.  
3. Same command surface for human, AI, remote, replay, tests.  
4. React becomes a shell: intents → commands; snapshots/events → render/tips.  
5. Preserve shipping behavior of all four disciplines (no silent CSI “fixes”).  
6. **Do not rewrite** physics or rules engines — session orchestrates them.  
7. Browser-independent session core (Runnable under Node).  
8. No Supabase, networking, or multiplayer framework inside session.

### Illustrative end-state API (aspirational; not all of Phase 4A)

```js
const session = createGameSession({
  discipline: 'tenball',
  matchFormat: { raceTo: 5 },
  players: [{ id: 'player1' }, { id: 'player2' }]
});

session.dispatch({ type: 'START_MATCH' });
session.dispatch({
  type: 'SHOOT',
  playerId: 'player1',
  angle: 1.24,
  power: 0.72,
  spin: { x: 0, y: 0.3 }
});

const snapshot = session.getSnapshot();
```

Phase 4A does **not** require full Node-only shot execution; that lands across 4B–4C.

---

## 3. Non-negotiable requirements

| # | Requirement |
| --- | --- |
| 1 | **One authoritative game-state owner** (session snapshot). UI/AI never mutate table/rules/match directly. |
| 2 | **One validated command interface** — all actors use it. |
| 3 | **Explicit shot lifecycle and game phases** (idle → aiming → in-flight → settling → decision/idle). |
| 4 | **Atomic rules + table-state transitions** after balls stop (single commit or fault). |
| 5 | **Structured events** for coaching, audio, presentation (tips/splash consume events). |
| 6 | **Safe rejection** of invalid, stale, duplicated, or unauthorized commands. |
| 7 | **Browser-independent** session logic (no React/DOM/Canvas/rAF inside `session/`). |
| 8 | **No** Supabase / network / Colyseus inside session. |
| 9 | Preserve `engine/` and `rules/` as the only physics/rules SoTs. |
| 10 | Per-subphase approval gates; no auto-advance to 4B–4F or Phase 5. |

---

## 4. Non-goals (later phases)

| Deferred | Phase |
| --- | --- |
| Full reproducibility, fixed timestep policy, authority RNG | 5 |
| Serialization / restore / replay file format | 6 |
| Straight Pool | 7 |
| Online multiplayer | 8+ |
| Accounts, ranked, tournaments, prizes, real-money | 9–13 |
| Broad coaching rewrite; physics retune | separate |

---

## 5. Authoritative state ownership (Phase 4 target)

Builds on `STATE_OWNERSHIP.md` (post-3E inventory). Phase 4 **collapses dual mirrors**.

| Domain | Owner after Phase 4 | Notes |
| --- | --- | --- |
| RulesState | Session (via `rules.evaluateShot` / `applyDecision`) | Same contracts as Phase 3 |
| Physical table (positions, pocketed, cue) | Session (via `engine.simulate*`) | React reads snapshot for Canvas |
| Shot sensors / PhysicalShotResult | Session builds at settle | Input to rules only |
| Pending decisions | Session (`pendingDecision` + auth) | UI only presents options |
| Match format / rack wins / clinch | Session match slice | Play-again UI remains shell |
| Aim / power / english / timing UI | React (intent) → `SET_AIM` / `STRIKE` after policy | Policy resolves strike *before* physics |
| Tips / splash / audio | Presentation adapters on events | Must not invent outcomes |
| Settlement fault | Session | UI offers Restart rack command |

**Forbidden:** React or AI writing `currentPlayer`, scores, groups, owes, or push-out flags except by applying a session snapshot.

---

## 6. Session lifecycle

```
UNINITIALIZED
    → (createGameSession) READY
    → START_MATCH / START_RACK → RACK_ACTIVE
         ├── SHOT_LIFECYCLE (see §8)
         ├── PENDING_DECISION (blocks strike)
         ├── RACK_COMPLETE → (next rack | MATCH_COMPLETE)
         └── SETTLEMENT_FAULT → (RESTART_RACK | END_SESSION)
    → END_SESSION → CLOSED
```

Match vs rack:

- **Rack** = one RulesState + table for a discipline rack.  
- **Match** = race/best-of wrapper (breaker rotation, clinch) owned by session match slice.  
- UI “Play again” votes remain outside or as `VOTE_PLAY_AGAIN` commands — decision in 4D.

---

## 7. Standardized player commands

Proposed command vocabulary (names bike-shedable in 4A; semantics fixed):

| Command | Actor | Purpose |
| --- | --- | --- |
| `START_MATCH` | host/test | Init match + first rack |
| `START_RACK` / `RESTART_RACK` | host/test | New/reset rack (fault recovery) |
| `PLACE_CUE` | shooter | BIH / break placement |
| `SET_AIM` / `LOCK_AIM` | shooter | Aim intent |
| `SET_CALL` | shooter | Call ball/pocket when required |
| `STRIKE` | shooter | Resolved strike (post timing/policy) |
| `RESOLVE_DECISION` | authorized player | Pending decision option |
| `FORFEIT_RACK` / `END_SESSION` | player/host | Terminal |
| `VOTE_PLAY_AGAIN` | players | Optional match shell |

AI and remote emit the **same** types. Tests may inject `INJECT_PHYSICAL` (dev/test only) to skip live sim in 4A.

---

## 8. Command validation and authorization

Before mutation, session must reject with structured errors (no throw-into-UI):

| Check | Example |
| --- | --- |
| Schema | Unknown type / missing fields |
| Lifecycle | `STRIKE` while `PENDING_DECISION` or `SETTLEMENT_FAULT` |
| Turn | Wrong `playerId` for shooter-only commands |
| Decision auth | Stale `decisionId`, wrong actor, wrong `expectedStateVersion` (reuse Phase 3 helpers) |
| Duplicate | Idempotency key or sequence number ( esp. for remote later) |
| Placement | Cue outside legal region for BIH/kitchen |

Invalid commands → `{ ok: false, errors[] }`; snapshot unchanged.

---

## 9. Physical shot execution

| Step | Owner |
| --- | --- |
| UI timing / assistance / jitter | Policy (existing) → produces resolved strike params |
| `STRIKE` accepted | Session stores in-flight shot metadata |
| Integrate until rest | Session calls `engine` (`simulateFrame` / headless until stopped) |
| Build `PhysicalShotResult` | Session (same fields as Phase 3 contracts) |
| No rules during flight | Physics-only |

**4A:** may stub physical with injected facts.  
**4B:** live engine coordination under Node + optional host rAF bridge.  
Physics package stays frozen except approved bugfixes.

---

## 10. Atomic rules and table-state settlement

When balls stop (or injected physical arrives):

1. Build `PhysicalShotResult` + `ShotContext`.  
2. `discipline.evaluateShot(rulesState, physical, ctx)`.  
3. `planApplyOutcomes` — if `!ok` → **settlement fault** (no partial commit).  
4. If ok → **single atomic commit**: next RulesState + table patches (spot/rerack/cue BIH) + clear in-flight.  
5. Emit structured events from outcomes (foul, continue, rack-win, decision-required, …).

No second settle path in React (Phase 3E invariant).

---

## 11. Pending player decisions

Reuse Phase 3 decision kinds:

- Illegal pocket accept/return  
- Push-out accept/return  
- Illegal 8-ball break rerack choice  
- One Pocket choose foot pocket  

Session holds `pendingDecision`; only `RESOLVE_DECISION` from `toPlayer` with valid id/version applies `applyDecision` then `planAuthorizedDecision`. UI shows cards from events/snapshot only.

---

## 12. Rack and match lifecycle

| Concern | Session responsibility |
| --- | --- |
| Breaker assignment | Match rules (alternate / winner-breaks) |
| Rack win / loss | From rules `rack-win` / `game-loss` |
| Clinch / race-to-N | Match slice |
| Re-rack after illegal break | Decision → `RESTART_RACK` semantics with chosen breaker |
| Three-foul loss | Rules outcomes already; session records rack |

Play-again modal can stay React-driven initially if it only dispatches `START_MATCH` / discipline change commands (4D/4F).

---

## 13. Human and AI integration

| Actor | Integration |
| --- | --- |
| Human | React captures input → commands (`PLACE_CUE`, `SET_AIM`, `STRIKE`, `RESOLVE_DECISION`) |
| AI | Existing planner outputs **commands**, not React setState (4E) |
| Tests | Dispatch command sequences; assert snapshots/events |
| Remote (future) | Network adapter translates messages → commands; server session is authority |

AI must not call rules/physics directly once 4E lands.

---

## 14. Structured presentation events

Session emits (examples):

- `shot-started` / `shot-settled`  
- `decision-required` / `decision-resolved`  
- `foul` / `continue` / `rack-won` / `match-clinched`  
- `settlement-fault`  
- `ball-in-hand` / `push-out-offered`  
- Optional: `presentation-hint` (mapped from RulesEvent; tips stay in adapter)

Coaching, audio, and Canvas subscribe; they never invent turn control.

---

## 15. React state synchronization

Migration rule: **snapshot is source of truth**.

1. Early (4A–4B): React may keep local aim UI; rack authority gradually moves to session.  
2. Mid (4C–4D): After each commit, React replaces mirrors from snapshot (or renders snapshot directly).  
3. Late (4F): Delete obsolete React rack mirrors; keep only ephemeral UI (aim drag, meter open, muted tips).

Invariant tests: after settle, `snapshot.rules.shooter === ui.currentPlayer` (until UI drops its copy).

---

## 16. Settlement fault recovery

Reuse Phase 3C guard semantics:

- Invalid outcome batch → lock striking  
- Preserve diagnostic (errors, prior state, physical, outcomes)  
- UI offers **Restart rack** → `RESTART_RACK`  
- No silent “best effort” partial apply  

---

## 17. Future server-authoritative execution

Session design must allow:

- Same `dispatch` on server  
- Clients send commands (or intents); server returns snapshots/events  
- Optional client prediction later — never a second rules implementation  
- Authority-owned seeds (Phase 5) plugged into session config  

**Networking adapters are outside `session/`.** Colyseus/WebSocket/etc. wrap the session; they do not own rules/physics.

---

## 18. Proposed module shape

```
tenball/session/
  createGameSession.js
  commands.js          // types + schema validation
  authorizeCommand.js  // turn / decision / lifecycle
  shotLifecycle.js
  settleShot.js        // physical → rules → atomic commit
  matchSlice.js        // race / breaker (4D)
  events.js
  adapters/
    reactBridge.js     // snapshot → props / command dispatch (4F)
    nodeHarness.js     // headless tests
```

Calls into existing:

- `tenball/engine/poolPhysics.js`  
- `tenball/rules/*`  

---

## 19. Migration subphases (4A–4F)

Recommended sequence (may adjust after review if dependencies warrant):

| Subphase | Responsibility | Acceptance (summary) |
| --- | --- | --- |
| **4A** | Session skeleton, snapshot contracts, command interface, validation stubs; rules settle via injected physical in Node tests | Session creates; rejects bad commands; evaluateShot path covered without React |
| **4B** | Shot lifecycle + physics coordination (engine until rest → PhysicalShotResult) | Headless strike→stop→physical fixture; host may still own rAF temporarily |
| **4C** | Atomic rules + table commit in session (replace host settle call sites) | All four disciplines settle only inside session; dual settle impossible |
| **4D** | Decisions, rack/match lifecycle, fault restart | Decision cards driven by session; match race clinch via session |
| **4E** | Human + AI command integration | AI emits commands only; human path uses dispatch |
| **4F** | React integration, delete obsolete mirrors, full validation | SimplePoolGame is shell; smoke all four; test:play-pool green |

**Stop after each authorized subphase** for operator review. Do not batch 4A–4F without gates.

### Suggested first authorization

**Approve 4A only** after this proposal is accepted. 4A does not move live gameplay off React yet; it establishes contracts and Node tests so 4B+ are safe.

---

## 20. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Big-bang rewrite of SimplePoolGame | 4A–4B adapter; 4F cleanup last |
| Tip/splash timing drift | Events first; keep string mapping in host initially |
| Dual-mirror drift mid-migration | Snapshot-primary asserts; 4F deletes mirrors |
| Scope into MP/replay | Explicit non-goals; no network in session |
| Accidental physics/rules retune | Code review: engine/rules off-limits except bugs |
| Golden fixture / perf gaps from 3E | Documented in PHASE3E_REPORT; not blocking 4A |

---

## 21. Carry-forward limitations (from Phase 3E)

These do **not** block Phase 4 design, but must stay visible:

1. **No Phase 3E performance measurements** of settle path / host frame time beyond existing Phase 1/2B helper and parity benches.  
2. **Golden outcome fixtures** were authored against the **current rules modules** (shipping behavior), not by replaying a frozen legacy host oracle side-by-side. Legacy host settle was already dead for shipping disciplines before deletion; direct legacy-vs-new comparison is **limited**.  
3. Post-cleanup **operator gameplay check** still recommended before tagging full Phase 3 acceptance.

---

## 22. Behavioral baseline that Phase 4 must preserve

Previously accepted gameplay fixes remain part of the regression baseline (rules + UI):

- CSI 8-ball illegal break → rerack choice (**not** BIH)  
- Push-out only on first shot after break (`clearPushOutOffer` on first play stroke)  
- Tip presentation order / decision-card layering (host UX)  
- Hit-meter placement (host UX)  
- One Pocket scoring-pocket highlight; launcher scroll (host UX)  
- All Phase 3A–3E rules unit + golden + behavior tests  

Phase 4 must keep `npm run test:play-pool` green and must not reintroduce a second settle engine.

---

## 23. Overall Phase 4 acceptance (after 4F)

1. Human local play all four disciplines through session commands.  
2. AI uses the same command interface.  
3. No rules/physics ownership in React.  
4. Node can drive a rack without Canvas.  
5. Settlement faults recoverable via Restart rack.  
6. Docs + tests updated; Phase 5 not started without approval.

---

## 24. Approval ask

1. Review this proposal + `STATE_OWNERSHIP.md`.  
2. Optionally complete post-cleanup gameplay smoke, then accept Phase 3 formally.  
3. When ready, authorize **Phase 4A only** (skeleton + contracts + Node tests).  

**Do not treat this document as implementation authorization.**
