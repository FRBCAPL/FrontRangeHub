# Play Pool — Architecture Source of Truth

**Status:** Phase **4C complete** (atomic rules + table settlement). 4D+ require approval.  
**Last updated:** 2026-11-29  
**Checkpoints:** `…` → `phase4a-accepted` → `phase4b-accepted` → `phase4c`  
**Host:** `SimplePoolGame.jsx` **4505** lines (production settle still here until 4F)  
**Session:** `tenball/session/` — table ownership, physics, **atomic settle** (Node-complete shot)  
**Run tests:** `npm run test:play-pool` from `FrontEnd/` (**252** pass at 4C)  
**Engine / rules:** frozen SoTs — session orchestrates, does not replace  
**Reports:** `PHASE4B_ACCEPTANCE.md`, `PHASE4C_REPORT.md`, `PHASE4_SESSION_PROPOSAL.md`  
**Known gaps:** temporary strike policy; OP pocket choice / full match lifecycle deferred to 4D  
**Next:** Phase **4D** (decisions, game/match lifecycle) — awaiting approval

This document is the permanent reference for Play Pool architecture. Future agents must follow it and must not invent a competing stack or skip phase gates.

---

## 1. Product intent

Play Pool is evolving from instructional browser games into a **commercial multiplayer pool platform**:

- Universal headless physics
- Modular CSI disciplines (8 / 9 / 10 / One Pocket / future Straight Pool)
- Practice, AI, local and online multiplayer
- Server-authoritative competitive play
- Replays, ratings, tournaments, eventual prize / real-money (subject to separate approval)

**Presentation:** React + Canvas (keep).  
**Not now:** Unity, Godot, Phaser, Pixi, Colyseus (until the engine is ready).

---

## 2. Non-negotiable architectural requirements

1. **React is the shell, not the engine.** Physics and rules must not depend on React, DOM, Canvas, or `requestAnimationFrame`.
2. **Discipline ≠ mode.** Disciplines supply rules; modes (tutorial, AI, online, tournament) host the same session.
3. **Unified command interface.** Human, AI, remote, replay, and tests all submit the same command types.
4. **Authority owns randomness.** Clients never supply authoritative seeds for competitive play. Local session controller owns seeds for local play.
5. **Physics ≠ difficulty.** Timing meter, aiming assistance, and random strike deviation resolve a strike *before* physics. Physics simulates the resolved strike only.
6. **Fixed timestep ≠ determinism.** Also control collision order, stopping thresholds, RNG, float policy, and **engine versioning**. Server result is always authoritative if clients diverge.
7. **Version every competitive record:** physics engine, ruleset, table config, shot-execution policy, initial state, authoritative seed, command history.
8. **Do not gold-plate CSI bugs.** Behavior-regression tests preserve current behavior; rules-compliance tests track intended CSI; discrepancies are documented, not silently “fixed” during refactors.
9. **Extract before retune.** Phase 2A moves code without changing feel; later phases may improve simulation separately.
10. **Phase gates.** No automatic progression. Each phase needs approval.

---

## 3. Current architecture (as of Phase 4C)

```
TenBallTutorial / GameModeSelector / admin / visits
        │
        ▼
SimplePoolGame.jsx  ← production UI + rAF + settle (unchanged through 4C)
        │
        ├── Canvas 2D render
        ├── engine/poolPhysics.js     ← frozen (also driven by session in Node)
        ├── rules/                    ← frozen SoT
        ├── session/                  ← 4A–4C: commands, physics, atomic settle
        │     intent → resolve strike → simulateFrame / untilRest
        │     → evaluateShot → place → atomic commit → events
        ├── eightBallLogic.js / onePocketLogic.js (placement helpers)
        └── policy / AI / constants
```

**Progress:** Session can execute **and adjudicate** complete pool shots headless in Node. Game/match lifecycle is **4D**. See `PHASE4C_REPORT.md`.

---

## 4. Target architecture

```
React UI (menus, controls, tips, lobbies)
Canvas renderer (draw only)
        │
GameSession controller (commands in → events + snapshots out)
        │
        ├── Shot execution policy (difficulty, timing→miss, assistance, deviation)
        ├── pool-engine (physics, table, fixed timestep)     [versioned]
        └── pool-rules modules (per discipline)            [versioned]
                │
        protocol: GameState snapshot + command log + seeds (authority-owned)
```

### Proposed packages (incremental; start under `tenball/` then promote)

| Module | Responsibility |
| --- | --- |
| `engine/` | Physics, cushions, pockets, simulate until rest |
| `rules/` | 8 / 9 / 10 / one-pocket / (later straight) |
| `session/` | `applyCommand`, turn ownership, event bus |
| `policy/` | Timing→strike, jitter, assistance (not physics) |
| `protocol/` | Schemas, versions, serialize/restore |
| `ai/` | Existing planner → emits commands |
| `render/` | Canvas |
| `ui/` | React |

---

## 5. Roadmap (approval per phase)

| Phase | Deliverable | Gate |
| --- | --- | --- |
| **1** | Behavior inventory, harness, docs, baselines | **ACCEPTED** |
| **2A** | Extract existing physics headless — no retune | **ACCEPTED** |
| **2B** | Parity validation vs pre-extract fixtures | **ACCEPTED** |
| **3A** | Rules contracts, outcomes, pending decisions, shared foul primitives | **ACCEPTED** |
| **3B** | 9-Ball / 10-Ball extraction + conflict hardening | **ACCEPTED** |
| **3C** | 8-Ball extraction + invalid-plan recovery | **ACCEPTED** |
| **3D** | One Pocket extraction | **ACCEPTED** |
| **3E** | Cross-discipline parity; retire legacy settle | **ACCEPTED** |
| **4A** | Session skeleton, commands, events, Node tests | **ACCEPTED** |
| **4B** | Shot lifecycle + headless physics coordination | **COMPLETE** |
| **4C–4F** | Atomic settle → match → AI → React | Approval required per subphase |
| **5** | Reproducible sim + versioning + authority RNG | Approval required |
| **6** | Serialization, restore, replay | Approval required |
| **7** | Straight Pool | Expansion |
| **8+** | Online MP, progression, ranked, tournaments, prizes | Separate approvals |

---

## 6. Companion documents (this folder)

| File | Purpose |
| --- | --- |
| `BEHAVIOR_INVENTORY.md` | How each discipline behaves today |
| `PHYSICS_INVENTORY.md` | Constants, loop, collision order, pockets |
| `STATE_AND_RNG_INVENTORY.md` | React state, refs, timers, random sources |
| `RULES_COMPLIANCE.md` | CSI intent vs code; open discrepancies |
| `MANUAL_SMOKE_TESTS.md` | Manual checks per discipline |
| `BASELINE_PERFORMANCE.md` | Phase 1 micro-benchmarks |
| `PHASE1_REPORT.md` | Completion report |
| `PHASE2_PROPOSAL.md` | Extraction plan + acceptance criteria |
| `PHASE2A_REPORT.md` / `PHASE2B_REPORT.md` | Physics extract + parity |
| `PHASE3_PROPOSAL.md` | Rules modularization plan (direction approved) |
| `PHASE3A_REPORT.md` | Contracts + shared foul primitives completion |
| `PHASE3B_REPORT.md` | 9/10 extraction + conflict rejection |
| `PHASE3C_REPORT.md` | 8-ball extraction + settlement fault recovery |
| `PHASE3D_REPORT.md` / `PHASE3D_ACCEPTANCE.md` | One Pocket extraction + acceptance |
| `PHASE3E_REPORT.md` / `PHASE3E_ACCEPTANCE.md` | Cross-discipline cleanup + Phase 3 accept |
| `STATE_OWNERSHIP.md` | Authoritative ownership inventory |
| `PHASE4_SESSION_PROPOSAL.md` | Session controller (approved + refinements) |
| `PHASE4A_REPORT.md` / `PHASE4A_ACCEPTANCE.md` | Session skeleton + acceptance |
| `PHASE4B_REPORT.md` | Shot lifecycle + physics coordination |
| `tests/` | Node regression / compliance harness |
| `fixtures/` | Physics + Phase 3E golden outcome fixtures |

---

## 7. How to run Phase 1 tests

From `FrontEnd/`:

```bash
npm run test:play-pool
```

Or:

```bash
node --test src/components/tenball/architecture/tests/*.test.js
node src/components/tenball/architecture/tests/baseline-perf.mjs
```

Legacy: `node src/components/tenball/eightBallLogic.test.js`

---

## 8. Forbidden without approval

- Gameplay / physics / rules / UI refactors
- Bug fixes discovered during inventory (document only)
- Multiplayer, Straight Pool, new player-facing features
- New rendering or game frameworks
- Proceeding to the next phase automatically
