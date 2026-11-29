# Phase 2B Completion Report — Physics Parity & Validation

**Date:** 2026-11-29  
**Status:** Complete — **stopped. Phase 3 not started.**  
**Recommendation:** **Accept Phase 2 (2A+2B)** for physics extraction, contingent on your personal manual smoke of each discipline.

---

## 1. Baseline recovery method

| Step | Detail |
| --- | --- |
| Source | Git tag `play-pool-arch-phase1-accepted` (`88b72c21e`) |
| Method | Temporary worktree: `FrontEnd-phase1-physics` (sibling of `FrontEnd/`) |
| Isolation | Current `main` / Phase 2A tree **not reverted**; unrelated legends CSS undisturbed |
| Artifact | `architecture/validation/phase1EmbeddedPhysics.generated.js` |
| Builder | `architecture/validation/build-phase1-baseline.mjs` (re-runnable if worktree present) |
| Production instrumentation | **None** — no diagnostic hooks added to shipping game |

`resolveEqualBallHit` was byte-extracted from Phase 1 `SimplePoolGame.jsx`. The live frame loop was ported to a Node-runnable `simulateFrame` / `simulateUntilRest` matching Phase 1 ordering (sensors on plain objects instead of React setters).

---

## 2. Numerical tolerances

| Metric | Tolerance | Justification |
| --- | --- | --- |
| Table state hash | **Exact match** (`round4` = 1e-4 display quantize, then string equality) | Same IEEE ops + order → any drift is an extract bug |
| Frame count | Exact | Same stop thresholds |
| Pocketed IDs, first hit, scratch, collision order, first-contact list, railContact | Exact | Event / settle inputs |

Tolerances were **not** loosened to pass. All scenarios matched exactly.

---

## 3. Pre vs post extraction comparisons

**14/14 scenarios exact hash + event parity**, including:

straight-in, stun, thin cut, bank, draw, follow, english, combination, scratch path, slow creep, cluster, near-jaw, extended soft, **full-rack breakish**

Summary written to `fixtures/phase2b-parity-summary.json` (`allExact: true`).

---

## 4. Automated tests

`npm run test:play-pool` → **67/67 pass**

Includes Phase 1 suites + Phase 2A physics fixtures + Phase 2B parity / perf / host contract.

---

## 5. Integration validation

- Host still consumes `simulateFrame` events (`first-contact`, `object-cushion`) and sensor fields (`allStopped`, `railContact`, `cueRailBeforeContact`, `pocketedIds`).
- Contract test asserts event surface on a forced first-frame collision.
- Rules / AI / tips / foul settle code paths were **not** refactored in 2B (no production gameplay edits beyond validation assets).

**Caveat:** Event→React batching timing vs mid-loop `setState` in Phase 1 is covered by physics parity of sensors at rest, not by a React render test. Manual play remains important for tip/foul UX timing.

---

## 6. Performance

| Measurement | Result |
| --- | --- |
| Headless full-rack break (extracted) | ~170 ms on this machine (`fixtures/phase2b-perf-break.json`) |
| Soft budget | < 2000 ms (pass) |
| Browser rAF / p95 frame time / React render frequency | **Not obtained** — no production instrumentation (propose separately if required) |
| Helper micro-benchmarks | Still in `BASELINE_PERFORMANCE.md` |

---

## 7. Manual smoke — operator tasks

Automated suite cannot replace your feel as a player. Please run:

1. `cd FrontEnd && npm run dev` → `#/play-pool`
2. Follow `MANUAL_SMOKE_TESTS.md` for **10 / 9 / 8 / One Pocket** + one **vs Computer** rack
3. Especially check: break weight, draw/follow leave, thin cuts, scratch fouls, push-out after foul break (9/10)

Mark results here when done (operator):

| Discipline | Played | Feels same as pre-2A? | Notes |
| --- | --- | --- | --- |
| 10-Ball | ☐ | ☐ | |
| 9-Ball | ☐ | ☐ | |
| 8-Ball | ☐ | ☐ | |
| One Pocket | ☐ | ☐ | |
| vs Computer | ☐ | ☐ | |

---

## 8. Regressions / discrepancies / limitations

| Item | Status |
| --- | --- |
| Physics outcome regressions (headless parity) | **None found** |
| Browser frame metrics | Missing (by design this phase) |
| Prediction path still @ 20 substeps inline | Preserved; not compared to live @16 |
| Cue-rail-before-contact host filter | Unchanged |
| Worktree left on disk | `../FrontEnd-phase1-physics` — remove with `git worktree remove` when finished |

---

## 9. Recommendation

**Fully accept Phase 2 (extraction + parity)** after you complete the manual smoke checklist above.

Automated evidence supports: extracted engine ≡ Phase 1 embedded physics for representative resolved strikes.

---

## 10. Proposed Phase 3 (not authorized)

**Scope:** Modular discipline rules — move foul/win/settle from `SimplePoolGame` into `rules/` modules (8/9/10/One Pocket), host becomes thinner session shell.

**Acceptance criteria (draft):**
1. Rules modules pure / Node-testable; no React imports  
2. Host only dispatches engine events + player commands into rules  
3. Behavior regression + CSI compliance tests per discipline  
4. No physics retune; no multiplayer  
5. Manual smoke still green  

Stop — await approval before Phase 3.

---

## 11. Files added this phase

- `architecture/validation/build-phase1-baseline.mjs`
- `architecture/validation/phase1EmbeddedPhysics.generated.js`
- `architecture/tests/physicsParity.phase2b.test.js`
- `architecture/fixtures/phase2b-parity-summary.json`
- `architecture/fixtures/phase2b-perf-break.json`
- `architecture/PHASE2B_REPORT.md`
