# Phase 4 Proposal — Unified Game Session Controller

**Status:** Proposal only — **not authorized**. Do not implement without explicit approval.  
**Prerequisite:** Phase 3E complete (all four disciplines on rules path; legacy settle removed).  
**Date:** 2026-11-29

---

## 1. Why Phase 4

Phase 3 made discipline rules pure and host-settled through one path. The remaining bottleneck is **`SimplePoolGame.jsx`**: it still owns rAF, dual mirrors (RulesState ↔ React), AI, tips, match format, and decisions.

A **GameSession** controller lets local play, AI, multiplayer, tournaments, and replay share one command → physics → rules → event pipeline without forking settle logic.

---

## 2. Goals

1. Introduce `session/` with `createGameSession` / `applyCommand` / subscribe(events).
2. Atomic snapshot: table + RulesState + policy seeds + engine/ruleset versions.
3. Same command types for human, AI, remote, replay, tests.
4. Keep React as shell: subscribe to snapshots/events; render Canvas; forward UI intents as commands.
5. Preserve shipping behavior of all four disciplines (no silent CSI “fixes”).
6. Leave physics engine frozen except approved bugfixes.

---

## 3. Non-goals (still later)

| Deferred | Phase |
| --- | --- |
| Full reproducibility / authority RNG | 5 |
| Serialization + replay file format | 6 |
| Straight Pool | 7 |
| Online multiplayer / Colyseus | 8+ |
| Broad coaching rewrite | — |
| Physics retune | separate |

---

## 4. Proposed module shape

```
tenball/session/
  createGameSession.js   // factory
  commands.js            // typedefs + validators
  events.js              // outbound event types
  applyCommand.js        // reducer-style
  adapters/
    reactHostBridge.js   // thin: snapshot → existing UI props (optional first cut)
```

### Command types (initial)

| Command | Meaning |
| --- | --- |
| `placeCue` | BIH / break placement |
| `lockAim` / `setAim` | Aim state |
| `strike` | Resolved strike (after timing/policy) |
| `resolveDecision` | Pending decision option |
| `startRack` / `restartRack` | Rack lifecycle |
| `forfeit` / `endSession` | Match shell |

AI emits the same commands. Online later: server applies; clients predict optionally.

### Outbound events

- `shot-settled` (outcomes summary + next snapshot)
- `decision-required`
- `rack-won` / `match-clinched`
- `settlement-fault`
- `tip` / `splash` (optional: keep mapping in host initially)

---

## 5. Migration plan (incremental)

### 4A — Session skeleton (lowest risk)

- Create session package; wrap existing `evaluateShot` + `simulateFrame` without moving all React yet.
- Unit tests: command → physical stub → outcomes → snapshot.
- Host still owns rAF; session owns rules + decision auth only.

### 4B — Host bridge

- Move settle path from `animateBalls` into `session.applyCommand('strikeSettled', physical)`.
- Keep Canvas and tips in React.
- Collapse dual mirrors gradually (RulesState primary).

### 4C — AI & match shell

- Computer opponent submits commands.
- Match format / play-again sit above session (session = one rack or race configurable).

**Stop after each 4A/4B/4C for operator approval.**

---

## 6. Acceptance criteria (when authorized)

1. Human local rack for all four disciplines via session commands.  
2. AI rack uses the same `applyCommand` path.  
3. No rules logic reintroduced in React.  
4. `npm run test:play-pool` green + new session tests.  
5. Manual smoke 8/9/10/One Pocket.  
6. Docs updated; Phase 5 not started without approval.

---

## 7. Risks

| Risk | Mitigation |
| --- | --- |
| Large `SimplePoolGame` rewrite | 4A adapter first; no big-bang |
| Tip/splash timing drift | Keep presentation in host initially |
| Dual-mirror drift during bridge | Prefer RulesState; assert mirrors in tests |
| Scope creep into MP/replay | Explicit non-goals |

---

## 8. Approval ask

Approve **Phase 4A only** (session skeleton + tests) when ready. Do not treat this document as authorization to start coding.
