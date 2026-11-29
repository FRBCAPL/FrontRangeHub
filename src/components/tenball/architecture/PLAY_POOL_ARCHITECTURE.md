# Play Pool — Architecture Source of Truth

**Status:** Phase 3E **provisionally accepted**. Phase 4 = **architecture review** (not authorized).  
**Last updated:** 2026-11-29  
**Checkpoints:** `…` → `phase3d-accepted` → `phase3e`  
**Host:** `SimplePoolGame.jsx` **4505** lines post-legacy cleanup  
**Run tests:** `npm run test:play-pool` from `FrontEnd/` (163 pass at 3E)  
**Engine / rules:** frozen SoTs — session will orchestrate, not replace  
**Reports:** `PHASE3E_REPORT.md`, `PHASE3E_ACCEPTANCE.md`, `STATE_OWNERSHIP.md`, `PHASE4_SESSION_PROPOSAL.md`  
**Known 3E gaps (carry forward):** no new settle/frame perf numbers; golden fixtures are rules-shipping goldens, not legacy-oracle diffs  
**Next:** Review `PHASE4_SESSION_PROPOSAL.md`; authorize **4A only** when ready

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

## 3. Current architecture (as of Phase 3E)

```
TenBallTutorial / GameModeSelector / admin / visits
        │
        ▼
SimplePoolGame.jsx  ← UI + AI + tips + rAF + prediction@20
        │              ALL settle → rules.evaluateShot only (legacy host settle removed)
        ├── Canvas 2D render
        ├── engine/poolPhysics.js     ← frozen
        ├── rules/
        │     ├── contracts / ordering / invariants / decisions
        │     ├── common/… + rotation
        │     ├── nineBall / tenBall / eightBall / onePocket
        │     └── host/… + settlementGuard + foulPresentation
        ├── eightBallLogic.js (helpers; not a second settle engine)
        ├── onePocketLogic.js (helpers; used by rules/onePocket.js)
        └── policy / AI / constants
```

**Progress:** All four shipping disciplines on extracted rules; golden Physical→outcomes fixtures; obsolete dual-path settle deleted. See `STATE_OWNERSHIP.md`. Phase 4 owns full atomic rules+table session (`PHASE4_SESSION_PROPOSAL.md`).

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
| **3E** | Cross-discipline parity; retire legacy settle | **PROVISIONAL ACCEPT** |
| **4A–4F** | Session controller (see PHASE4 proposal) | Architecture review; implement only when authorized |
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
| `PHASE3E_REPORT.md` | Cross-discipline golden fixtures + legacy cleanup |
| `STATE_OWNERSHIP.md` | Authoritative ownership inventory (post-3E) |
| `PHASE4_SESSION_PROPOSAL.md` | Unified session controller (proposal only) |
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
