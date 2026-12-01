# Phase 5 — Reproducibility and Versioning

**Status:** **Accepted** (operator final review 2026-12-01 — narrow tuple/outcome confirmations closed)  
**Authorized by:** Operator (2026-12-01) — full A–F with clarifications (independent RNG streams, resolved-strike recording, breaker via match RNG)  
**Prerequisite:** Phase 4F.5 Accepted (`PHASE4F5_REPORT.md`)  
**Phase 6:** Proposal only (`PHASE6_PROPOSAL.md`) — **do not implement until authorized**

---

## 0. Goal (delivered)

Supported runtime can reproduce table outcomes from:

1. Known starting table state (incl. seeded rack)
2. Controlled, seeded randomness (independent streams)
3. Recorded resolved strike parameters (no re-run of meter / AI / policy)
4. Fixed physics stepping (not wall-clock / rAF rate)

**In scope:** within Node harness + shipping browser session path.  
**Out of scope:** universal cross-runtime bit-identical floats; persistence / replay UI; multiplayer; Straight Pool; physics retune.

---

## 1. Deliverables A–F

| Step | Work | Status |
| --- | --- | --- |
| A | Versioned mulberry32 PRNG; `createSessionRngBundle`; production `freshMatchSeed()` | Done |
| B | Rack shuffle + spot jitter via rack stream; same seed → same rack hash (4 disciplines) | Done |
| C | AI planner / One Pocket break side via AI stream (`session.getRngStream('ai')`) | Done |
| D | `lastResolvedStrike` + `reproducePhysicalShot`; incremental vs run-to-rest parity | Done |
| E | `describeReproducibilityTuple` on snapshots / resolved strike | Done |
| F | Coin flip uses match stream; presentation retained; breaker remains explicit init input | Done |

### Independent streams

Derived from match seed + `SESSION_RNG_VERSION` + stream id (`match` | `rack` | `strike` | `ai`). Draws on one stream never advance another.

### Resolved strike

On `BEGIN_SHOT`, session records `tableBefore`, `tableHashBefore`, resolved strike (`angle` / `power` / spins / `seedRef`), policy profile, and reproducibility tuple. Physical reproduction uses only table + strike through `reproducePhysicalShot`.

### Match / coin flip

`TenBallTutorial` creates a fresh match seed per flip; `CoinFlipBreak` accepts injectable `random` (match stream). Winner’s breaker choice remains the authoritative seat passed into session start. Presentation animation unchanged.

### Physics

No constant / collision / friction / substep changes. One `simulateFrame` authority path; `LIVE_SUBSTEPS` fixed. Presentation rAF only schedules steps.

---

## 2. Reproducibility tuple

Exposed via `session.getReproducibilityTuple()` / snapshot `reproducibility`:

| Field | Source |
| --- | --- |
| `rng.version` / `algorithm` / `streams` | `SESSION_RNG_VERSION` (`5.0`), `mulberry32` |
| `physics` | `PHYSICS_ENGINE_VERSION` |
| `tableConfig` | `TABLE_CONFIG_VERSION` |
| `rackGeneration` | `RACK_GENERATION_VERSION` |
| `shotExecution` | `SHOT_EXECUTION_VERSION` |
| `shotPolicyBoundary` / `shippingLocalPolicy` / profile | existing policy constants |
| `tablePlacement` | `TABLE_PLACEMENT_VERSION` |
| `settleShot` (rules settle) | `SETTLE_SHOT_VERSION` |
| `decisionSettlement` | `DECISION_SETTLEMENT_VERSION` |
| `matchLifecycle` | `MATCH_LIFECYCLE_VERSION` |
| `sessionContract` | `SESSION_CONTRACT_VERSION` |
| `matchSeed` / `discipline` | session auth |

Compatibility: same tuple + same seed + same resolved inputs → same gameplay hashes **within** the supported JS runtime. Cross-engine / cross-CPU float parity is **not** claimed.

**Physical** equivalence uses `hashTableState` (cue + balls). **Gameplay** equivalence (Phase 5 close-out) also asserts lifecycle, shooter, rules state version, foul/settlement fields, match wins, and pending decision kind/toPlayer across identical seeded runs. Presentation state, wall-clock timestamps, and ephemeral command IDs are excluded.

---

## 3. Verification

| Check | Result |
| --- | --- |
| `npm run test:play-pool` | **425 / 425** pass (close-out +1 rules/match outcome test) |
| Focused Phase 5 tests | streams, racks (4 disciplines), resolved-strike repro, **rules/match outcome parity**, AI seed, tuple coverage, match/coin |
| Session vs headless stepping | `claimAnimationOwner` + `stepPhysicsFrame` N ≡ `runPhysicsUntilRest` (table **and** rules/match fields) |
| `npm run build` | **OK** (Vite production, ~49s) |
| Browser smoke `:5173` `#/play-pool` | Coin flip → Play 10-Ball; `data-engine=session`; canvas + Lock aim; HUD shows SESSION |

### Final-review confirmations (2026-12-01)

| Ask | Finding |
| --- | --- |
| Tuple covers rules / rack / table config / match lifecycle | **Was partial** → narrowly added `settleShot`, `decisionSettlement`, `matchLifecycle`, `rackGeneration`, `tableConfig` |
| Tests verify rules/match outcomes beyond table hash | **Was missing** → added seeded dual-run gameplay outcome assertion |
| Browser/session stepping parity (not only headless) | **Already covered** via animation-owner `stepPhysicsFrame` path (same API as presentation rAF); extended to assert rules/match fields |

### Test hardening (non-gameplay)

- Gate parity test no longer asserts `hasPendingSchedule()===false` after keep-table re-arm (seed-stable assertion on authority advance).
- Settlement handoff test uses fixed `matchSeed` for deterministic rack/strike path.

---

## 4. Limitations (explicit)

- Not universal cross-runtime determinism (OS / CPU / JS engine float variance).
- Reproducibility ≠ multiplayer security or cheat prevention.
- Coin-flip **UI timing** remains presentation-owned; only the random draws + recorded breaker seat are authoritative.
- No save/resume, replay UI, network lockstep, or Straight Pool in this phase.

---

## 5. Changed files (source of truth)

**New**

- `session/rng/sessionRng.js`
- `architecture/tests/session.phase5.test.js`
- `architecture/PHASE5_REPORT.md` (this file)

**Updated (Play Pool authority / wiring)**

- `session/createGameSession.js` — match seed, streams, `policyRandom`, `lastResolvedStrike`, tuple on snapshot
- `session/shotExecution.js` — `reproducePhysicalShot`
- `session/index.js` — exports
- `session/adapters/aiPlayerAdapter.js` — AI stream
- `session/host/createSessionMatchRuntime.js`, `useSessionEngineHost.js` — `matchSeed` plumb
- `gameRules.js` / `physicalTable.js` / `tablePlacement.js` — injectable `random` for racks
- `computerOpponent.js` — injectable `random`
- `shippingLocalPolicy.js`, `settleShot.js`, `decisionSettlement.js` — seed / version touchpoints as needed
- `CoinFlipBreak.jsx`, `TenBallTutorial.jsx`, `SimplePoolGame.jsx` — seed + match stream
- `architecture/tests/run-phase1.mjs`, `session.phase4b.test.js`, `session.phase4f4.test.js`
- Perf fixture / `BASELINE_PERFORMANCE.md` refresh from suite

**Not changed:** physics constants, rules outcome logic (beyond RNG injection), coaching/tips/splash copy, controls UX, dual-engine paths (already retired).

---

## 6. Git checkpoints

| Repo | Ref | SHA |
| --- | --- | --- |
| FrontEnd | Tag `play-pool-arch-phase5-start` | `8e8752bae` |
| FrontEnd | Tag `play-pool-arch-phase5-accepted` (final review) | `7977c1fc9` |
| FrontEnd | Implementation close (pre-final-review) | `ad1cdfe0a` |
| Root | Phase 5 accepted (`FrontEnd` @ `7977c1fc9`) | `c60f712e9` |

Prior Phase 4 tags remain valid for rollback before reproducibility work.

---

## 7. Stop

Phase 5 **Accepted**. Phase 6 proposal is planning-only (`PHASE6_PROPOSAL.md`). **Do not implement Phase 6 until explicitly authorized.**
