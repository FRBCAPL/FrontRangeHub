# Play Pool — Architecture Source of Truth

**Status:** Phase 3B **complete** (9/10 rules path + hardened outcome validation). Phase 3C+ requires explicit approval.  
**Last updated:** 2026-11-28  
**Checkpoints:** `…` → `phase3a-accepted` → `phase3b`  
**Run tests:** `npm run test:play-pool` from `FrontEnd/`  
**Engine:** `tenball/engine/poolPhysics.js` (frozen in Phase 3)  
**Rules:** `tenball/rules/` — contracts, validation, nineBall/tenBall modules  
**Reports:** `PHASE3A_REPORT.md`, `PHASE3B_REPORT.md`  
**Next:** Phase 3C (8-ball) — awaiting approval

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

## 3. Current architecture (as of Phase 3B)

```
TenBallTutorial / GameModeSelector / admin / visits
        │
        ▼
SimplePoolGame.jsx  ← UI + AI + tips + rAF + prediction@20
        │              9/10 settle → rules once; 8 / One Pocket → legacy settle
        ├── Canvas 2D render
        ├── engine/poolPhysics.js     ← frozen
        ├── rules/
        │     ├── contracts / ordering / invariants / decisions
        │     ├── common/fouls|threeFoul|pushOut|callShot|rotation
        │     ├── nineBall.js / tenBall.js
        │     └── host/applyOutcomesAdapter + rotationCommit
        ├── eightBallLogic / onePocketLogic (still host-driven for 8 / OP)
        └── policy / AI / constants
```

**Progress:** 9-Ball and 10-Ball physical + rules evaluation run outside React. Outcome batches are validated (reject, don’t silently last-wins). Phase 4 will atomically commit rules + table.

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
| **3B** | 9-Ball / 10-Ball extraction + conflict hardening | **COMPLETE — await review** |
| **3C** | 8-Ball extraction | Approval required |
| **3D** | One Pocket extraction | Approval required |
| **3E** | Cross-discipline parity; retire legacy settle | Approval required |
| **4** | Session controller + command interface | Approval required |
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
| `tests/` | Node regression / compliance harness |
| `fixtures/` | Representative scenarios (documented) |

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
