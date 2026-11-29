# Phase 1 Completion Report

**Date:** 2026-11-29  
**Scope:** Documentation + regression harness only. No gameplay / physics / rules / UI changes.  
**Status:** Complete — **stopped pending review. Phase 2 not started.**

---

## 1. Git checkpoints

| Repo | Tag / commit | Purpose |
| --- | --- | --- |
| FrontEnd | tag `play-pool-arch-phase0-checkpoint` @ `ad871dcb1` | CSI/audit gameplay baseline before Phase 1 docs |
| Root monorepo | tag `play-pool-arch-phase0-checkpoint` @ `cecb268f` | Submodule pointer + play-pool migrations + hub links |

Unrelated legends CSS changes were left uncommitted in the root working tree.

---

## 2. Files created (Phase 1)

Under `FrontEnd/src/components/tenball/architecture/`:

| Path | Role |
| --- | --- |
| `PLAY_POOL_ARCHITECTURE.md` | **Source of truth** for all later phases |
| `BEHAVIOR_INVENTORY.md` | Current discipline behavior |
| `PHYSICS_INVENTORY.md` | Constants, loop, collision order |
| `STATE_AND_RNG_INVENTORY.md` | State, timers, RNG, versioning needs |
| `RULES_COMPLIANCE.md` | CSI gaps / suspects (no silent fixes) |
| `MANUAL_SMOKE_TESTS.md` | Manual QA checklist |
| `BASELINE_PERFORMANCE.md` | Generated micro-benchmarks |
| `PHASE2_PROPOSAL.md` | Extraction plan + acceptance criteria |
| `PHASE1_REPORT.md` | This report |
| `fixtures/` | PF scenario list + schema example |
| `tests/*.test.js` | Behavior + compliance harness |
| `tests/baseline-perf.mjs` | Perf runner |
| `tests/run-phase1.mjs` | Windows-safe suite entry |

Also: `FrontEnd/package.json` script `test:play-pool`.

**Production gameplay code:** not modified in Phase 1.

---

## 3. Test results

Command: `npm run test:play-pool` (from `FrontEnd/`)

| Suite | Result |
| --- | --- |
| node:test behavior + compliance | **35/35 pass** |
| baseline-perf.mjs | Wrote `BASELINE_PERFORMANCE.md` |
| legacy `eightBallLogic.test.js` | ok |

---

## 4. Baseline performance (summary)

See `BASELINE_PERFORMANCE.md` for full table. Approximate on this machine (Node v20.14, win32 x64):

| Helper | Ops/sec (order of magnitude) |
| --- | --- |
| feltDrag | ~4e7 |
| englishFromControl | ~8e6 |
| eightPocketOutcome | ~1.4e6 |
| timingMeter+error | ~5.8e6 |

---

## 5. Testing limitations

1. **Full physics loop not unit-testable** — still inside `SimplePoolGame.jsx` (React + rAF).  
2. **`gameRules.js` / several modules use extensionless imports** (`from './constants'`). Vite OK; **Node ESM fails**. Harness therefore uses a **mirrored flag snapshot** for discipline matrix instead of live `getGameRules`. Rack create tests deferred.  
3. **Proposed production fix (needs approval):** add `.js` extensions on Node-facing imports in `gameRules.js`, `computerOpponent.js`, `SimplePoolGame.jsx`, etc. No gameplay change — import path only.  
4. **No browser / Canvas FPS** baseline yet.  
5. **Three-foul warning / push-out-after-foul-break** live in host React code — covered by docs + smoke list, not automated end-to-end.  
6. **AI / timing meter RNG** not under seeded tests.

---

## 6. Discovered issues / discrepancies (documented, not fixed)

| Item | Notes |
| --- | --- |
| Live sim `subSteps=16` vs aim prediction `20` | `PHYSICS_INVENTORY.md` |
| Strike jitter constants in `constants.js` | Policy mixed with physics |
| Client-side `Math.random` for racks & misses | Authority/RNG inventory |
| Jump / off-table balls | Not simulated (`RULES_COMPLIANCE.md`) |
| Obvious-call heuristics vs strict CSI call shot | **SUSPECT** |
| One Pocket scratch + opponent winning ball edge cases | **SUSPECT** |
| Extensionless ESM imports | Blocks Node harness for `gameRules` |

---

## 7. Rules compliance concerns

See `RULES_COMPLIANCE.md`. No compliance item was auto-corrected. Recent CSI audit items (illegal 8 loss, push-out after foul break, three-foul warning) are treated as **current intended shipping behavior**.

---

## 8. Remaining testing gaps

- Headless full-shot fixtures (PF-01…05) — need Phase 2A  
- Integration tests for foul settle / push-out / three-foul host paths  
- Determinism / seed tests — Phase 5  
- Serialize/restore — Phase 6  
- Performance of full rack cascade — Phase 2B  

---

## 9. Risks discovered

- Extracting physics while settle logic stays in React may shift foul timing if not careful  
- Mirrored `gameRules` snapshot can drift if someone edits flags without updating tests  
- Large file still causes editor OOM risk until extract shrinks it  

---

## 10. Phase 2 ask

Approve **Phase 2A only** per `PHASE2_PROPOSAL.md` (extract existing physics, no retune), optionally including the **`.js` import extension** fix as a prerequisite for live `gameRules` tests.

**Do not** authorize Phase 2B/3+/multiplayer in the same breath unless intended.

---

## 11. How future agents must proceed

1. Read `PLAY_POOL_ARCHITECTURE.md` first.  
2. Obey phase gates.  
3. Prefer incremental extraction over rewrites.  
4. Document CSI bugs; do not gold-plate them in “refactor” PRs.  
