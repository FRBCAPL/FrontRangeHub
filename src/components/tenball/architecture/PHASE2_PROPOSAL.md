# Phase 2 Proposal — Headless Physics Extraction

**Phase 2A completed 2026-11-29 — see `PHASE2A_REPORT.md`. Phase 2B still requires approval.**

## Goal

Move existing physics out of `SimplePoolGame.jsx` into a headless module that runs in browser and Node **without changing gameplay feel**.

Split:

| Stage | Scope |
| --- | --- |
| **2A Extract** | Cut-paste physics; same constants, collision order, substeps (16), pocket logic |
| **2B Validate** | Fixture parity hashes / snapshots vs pre-extract recordings |
| **Not in Phase 2** | Fixed timestep redesign, seeded RNG, retunes, rules modularization (Phase 3+), Colyseus |

## Extraction boundaries

### Move into `tenball/engine/` (proposed names)

| Symbol / area | From |
| --- | --- |
| Felt bounds, subSteps=16 loop | `SimplePoolGame` `step` |
| `resolveEqualBallHit` | `SimplePoolGame` |
| `isInPocket` + pocket list | `SimplePoolGame` |
| Cushion integrate + drag + spin decay | `step` |
| Re-export / keep | `constants.js` physics helpers (`feltDrag`, `applyRailEnglish`, `applyHitEnglish`) |

### Stay in React (Phase 2)

- Canvas draw, input, timing meter UI  
- Foul settle, win/loss, tips, AI arming  
- `handleShoot` policy (jitter) — may call `engine.applyStrike` but jitter stays outside engine core  

### Do not move into physics

- `SHOT_ANGLE_JITTER` / `SHOT_POWER_JITTER` usage (policy)  
- Timing meter → miss mapping (`shotTimingDifficulty.js`)  
- Discipline win/foul rules  

## Suggested API (sketch)

```js
// Pure; no React / DOM / rAF
createTableState({ balls, cueBall })
simulateUntilRest(state, { subSteps = 16 }) → { state, events[] }
// events: cushion, collision, pocket, scratch
```

`SimplePoolGame` replaces inline `step` physics with `simulateUntilRest` (or tick-by-tick if animation frames must match) and keeps settle/rules on `events` / final state.

**Animation strategy options (decide at 2A start):**

1. **Batch:** run full `simulateUntilRest` then tween/render keyframes (behavior risk)  
2. **Preferred for feel parity:** export `simulateFrame(state)` matching one current rAF iteration (16 substeps), React still pumps rAF  

## Dependencies

- Node-testable: no Canvas  
- May import `./constants.js` only  
- Must not import React, CSS modules, admin, visits  

## Acceptance criteria

1. Manual smoke (`MANUAL_SMOKE_TESTS.md`) passes for all four disciplines + AI rack  
2. Existing Phase 1 unit tests still pass  
3. New physics fixtures: at least 5 canned strikes produce **identical** end-state hashes before/after extract (recorded in 2A branch)  
4. No intentional constant changes  
5. `SimplePoolGame.jsx` line count decreases; physics file(s) own the loop  
6. Document any unavoidable behavior deltas; **stop** if feel regresses  

## Risks

| Risk | Mitigation |
| --- | --- |
| In-place mutation vs immutable state | Match current mutation semantics first |
| Settle logic timing vs mid-frame React sets | Keep foul evaluation triggers identical |
| Prediction path uses subSteps 20 | Leave prediction alone in 2A or document separately |
| Large PR | Vertical slice: collision helpers first, then full frame |

## Out of scope (explicit)

Rules extraction, session commands, multiplayer, Straight Pool, physics retunes, new frameworks.
