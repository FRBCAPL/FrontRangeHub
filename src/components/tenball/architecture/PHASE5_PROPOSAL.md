# Phase 5 Proposal — Reproducibility and Versioning

**Status:** **Accepted** — see `PHASE5_REPORT.md` (authorized + completed + final review 2026-12-01)  
**Prerequisite:** Phase 4 complete (`PHASE4F5_REPORT.md`)  
**Preserve:** regression baseline (+ Phase 5 tests), historical fixtures/docs, Git checkpoints, current gameplay / physics / rules / AI / controls / coaching  
**Out of scope:** Multiplayer · persistence · replay UI · Straight Pool · redesign · physics retune · CSI “fixes”  
**Phase 6:** Proposal only (`PHASE6_PROPOSAL.md`) — not authorized for implementation

---

## 0. Goal

Make a supported runtime able to **reproduce table outcomes** from:

1. Known starting table state (incl. rack)  
2. Controlled, seeded randomness  
3. Recorded resolved shot parameters  
4. Fixed physics stepping (not wall-clock / rAF rate)

Distinguish **within one supported runtime** (Node harness + shipping browser path) from **bit-identical results across every OS/browser/CPU** (extra verification; not a Phase 5 gate).

---

## 1. Current randomness ownership

| Source | Owner today | Affects outcome? | Seeded? |
| --- | --- | --- | --- |
| Strike jitter (shipping-local policy) | `session/shippingLocalPolicy.js` via `policyRandom` (`createGameSession`) | Yes | Injectable; default `Math.random`; `seedRef` still null |
| Rack shuffle + spot jitter | `gameRules.js` → `createInitialPhysicalTable` | Yes | No (`Math.random`) |
| AI planner miss / One Pocket break side | `computerOpponent.js` (via AI adapter) | Yes (intent before strike) | No |
| Coin flip / who breaks | `CoinFlipBreak.jsx` (`crypto` / `Math.random`) | Match setup only | No — outside session |
| Timing meter animation | Presentation (`performance.now` + rAF) | Only via committed `timingOffset` | N/A — record the offset |
| Session / command IDs | Various | No | N/A |

**Already helpful:** `local-deterministic` profile (0 random samples for strike bands); production uses `shipping-local`. Physics `simulateFrame` uses fixed `LIVE_SUBSTEPS=16` with **no wall-clock dt**.

---

## 2. Proposed deliverables

### 5.1 Seeded session RNG
- Add a small deterministic PRNG (e.g. mulberry32 / xorshift32) owned by GameSession.  
- Construct from a match/rack seed; expose streams or sequenced draws.  
- Wire as `policyRandom`; populate strike `seedRef` / draw counters.  
- Default production: still random seed at match start unless a seed is supplied (behavior feel unchanged for casual play).

### 5.2 Reproducible rack generation
- Pass session RNG into rack shuffle + spot jitter (no hard-coded `Math.random`).  
- Record `rackSeed` (or match seed + rack index) on snapshot / events.  
- Same seed + discipline + version → same initial ball layout.

### 5.3 Reproducible resolved shot execution
- Authority path already resolves intent → strike once in policy.  
- Persist enough to re-run: table hash/state, resolved strike (`angle`, `power`, spins), policy profile + version, RNG stream position / samples used.  
- AI planner draws must come from the same session RNG (or a dedicated AI stream derived from the match seed)—not a second `Math.random`.

### 5.4 Physics stepping vs presentation
- Keep **one `simulateFrame` per authority step** with fixed substeps (already true).  
- Headless reproduction: advance by **frame count** (or until rest), never by wall clock.  
- Browser rAF remains the *driver* of when steps are requested; outcomes must match headless N-step runs for the same strike + table.  
- Do **not** introduce a second live physics owner.

### 5.5 Version identifiers
Publish / assert a **reproducibility tuple** on snapshots and tests, reusing existing constants where possible:

| Concern | Current constant (approx.) |
| --- | --- |
| Physics | `PHYSICS_ENGINE_VERSION` (`2a.0.0`) |
| Shot execution | `SHOT_EXECUTION_VERSION` |
| Shot policy | `SHIPPING_LOCAL_POLICY_VERSION` / `SHOT_POLICY_BOUNDARY_VERSION` |
| Table placement | `TABLE_PLACEMENT_VERSION` |
| Rules / settle / match | existing `4c` / `4d` module versions |
| Session contract | `SESSION_CONTRACT_VERSION` |

Bump versions only when Phase 5 changes the contract; no silent drift.

### 5.6 Automated reproducibility tests
- Same seed + rack → identical initial table hash.  
- Same table + resolved strike + seed stream → identical post-shot hash (headless).  
- Browser/session path vs headless N-step parity for a small fixture set.  
- Policy: shipping-local with seeded PRNG vs recorded samples.  
- Keep all existing 407 tests green; add tests only.

---

## 3. Cross-runtime determinism (known limits)

Phase 5 **guarantees** reproducibility inside the supported harness (Node) and parity checks against the shipping step path.

**Not guaranteed in Phase 5 without further work:**

- Float differences across JS engines / CPU / WASM later  
- Future native/server ports without shared golden vectors  
- Presentation-only randomness (coin flip UI) unless moved under session seed

Document these limits in the Phase 5 report; optional “strict cross-runtime” is a later gate.

---

## 4. Implementation sequence (practical)

| Step | Work | Risk |
| --- | --- | --- |
| A | Session PRNG + seed plumbing; fill `seedRef`; wire `policyRandom` | Low |
| B | Seeded rack generation + record rack/match seed | Low–med |
| C | Route AI planner RNG through session streams | Med (feel must stay) |
| D | Headless replay-of-shot tests (frame-count) + table hashes | Low |
| E | Version tuple on snapshot / describe helpers; bump docs | Low |
| F | Optional: coin-flip under session seed (only if needed for match parity) | Low |

Stop after F. No persistence format, no network, no Straight Pool.

---

## 5. Explicit non-goals

- Redesigning AI difficulty or controls  
- Changing pocket/rail physics constants  
- Building save/resume/replay product UI (Phase 6)  
- Online authority / lockstep (Phase 8+)  
- Endless comparative perf campaigns

---

## 6. Phase 4 checkpoints (confirmed)

| Repo | Ref | SHA |
| --- | --- | --- |
| FrontEnd | Tag `play-pool-arch-phase4f5-pre-legacy-removal` | `9f0b150d7` |
| FrontEnd | Tag `play-pool-arch-phase4f5-accepted` | `a49c465e5` |
| FrontEnd | Phase 4 close HEAD (report SHA record) | `0eb893882` |
| Root | Phase 4 close (`FrontEnd` @ `0eb893882`) | `247f36884` |
| FrontEnd | This proposal doc | `095bbc321` |
| Root | After proposal bump (`FrontEnd` @ `095bbc321`) | `c7f5002b1` |

Suite at close: **407 / 407**. Comparative multi-run Chrome legacy-vs-session perf: **accepted limitation**.

---

## 7. Gate

This document authorizes **planning only**. Begin implementation only after explicit operator approval of this proposal (or a revised slice).
