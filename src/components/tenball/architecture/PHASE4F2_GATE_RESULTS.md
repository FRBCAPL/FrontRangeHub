# Phase 4F.2 → 4F.3 Pre-Cutover Verification Gate

**Date:** 2026-11-30  
**FrontEnd commit at capture:** `d173634bd` (plus uncommitted harness/gate fixes)  
**Node suite:** `# tests 324` / `# pass 324` / `# fail 0`  
**Status:** Gate **satisfied** for authorizing Phase 4F.3 (with documented measurement caveats).

---

## Gate checklist

| # | Item | Result |
| --- | --- | --- |
| 1 | Full regression suite | **Pass** — 324/324 (was 320; +gate tests) |
| 2 | Trusted strikeKind cannot be forged | **Pass** — `session.phase4f2.gate.test.js` |
| 3 | Separate bridges cannot dual-advance | **Pass** — session `claimAnimationOwner` + gate test |
| 4 | Remount / StrictMode ownership | **Pass** — bridge no longer disposes parent adapters; harness single `bridge ready` |
| 5 | `stateVersion` during physics frames | **Pass** — stable across `stepPhysicsFrame` |
| 6 | Gameplay UI not every physics frame | **Pass** — `PHYSICS_STEPPED` skips `publishGameplay`; mount uses DOM for render ticks |
| 7 | Render projections not mutable auth | **Pass** — frozen shallow copies from `getRenderTable` |
| 8 | Presentation event dedupe | **Pass** — `seenPresentationKeys` in bridge |
| 9 | Isolated harness in real browser | **Pass** — `#/play-pool/bridge-harness` |
| 10 | Init / anim / command / settle / dispose | **Pass** — see harness log in baseline JSON |
| 11 | Legacy browser performance baseline | **Pass** — captured (caveats below) |

---

## Caveats (honest)

- Performance sampled in **Cursor embedded Chromium**, viewport **909×435**, not standalone desktop Chrome.
- Break/soft shots at **50% power** (max-power UI not driven by automation).
- React Profiler render counts **not** captured (extension unavailable).
- Repeated-game heap deltas **not** measured.

These are still **actual browser rAF measurements**, not Node timings. Re-measure on desktop Chrome before Phase 4F.4 acceptance.

Artifact: `fixtures/phase4f1-browser-baseline.json`

---

## Explicit confirmation (authorization prerequisite)

| Concern | Documented result |
| --- | --- |
| Multi-bridge animation ownership | Pass — session `claimAnimationOwner` / owner mismatch rejects rogue steppers |
| Gameplay projection update frequency | Pass — physics frames do not bump `stateVersion`; UI publish skipped on `PHYSICS_STEPPED` |
| Structured event deduplication | Pass — bridge presentation key set |
| Trusted strikeKind authorization | Pass — controller-derived; command payload cannot select computer policy |

## Phase 4F.3 authorization

Conditional authorization from the operator prompt is **met** and **4F.3 was implemented**.  
Do **not** default-on production. See `PHASE4F3_REPORT.md`.
