# Phase 4F.1 Completion Report — Shipping Behavior Parity

**Status:** **Accepted** (`play-pool-arch-phase4f1-accepted`). StrikeKind trust hardened in 4F.2 kickoff.  
**Date:** 2026-11-29  
**Precondition:** Phase 4E accepted (`play-pool-arch-phase4e-accepted`); baseline **288** pass  
**Contracts:** `SESSION_CONTRACT_VERSION = '4f.1'`

---

## 1. Dual-authority confirmation

Production `SimplePoolGame` remains the **sole** live gameplay authority.  
No React bridge, no experimental cutover, no default-on change.

---

## 2. Approved decision log (implemented)

| ID | Decision | Implementation |
| --- | --- | --- |
| **D1** | Session-strict BIH; free-position foul restore | `validateCuePlacement`; keep BIH until `BEGIN_SHOT`; `placementCommitted` gate; `placeCueBallInHand` search |
| **D2** | ACK pre-shot recover **and** separate Restart rack | Existing ACK paths + diagnostics retained; `allowHostRestart` opt-in; ACK emits `restartAuthorized: false` |
| **D3** | Host default through 4F.4 | Unchanged production path; proposal wording fixed |
| **D4** | step-per-rAF (bridge later) | Documented; no React wiring in 4F.1 |
| **D5** | Injectable RNG | `createShippingLocalPolicy({ random })` / `policyRandom` on session |

---

## 3. Shipping-local policy architecture

| Piece | Role |
| --- | --- |
| `session/shippingLocalPolicy.js` | `createShippingLocalPolicy` + `legacyHandleShootStrikeReference` |
| `session/shotPolicyBoundary.js` | Profiles: `local-deterministic` (harness) + `shipping-local` (parity) |
| Intent `strikeKind` | `human` \| `computer` — computer path = handleShoot CPU jitter only |
| AI adapter | Sets `strikeKind: 'computer'`; planner aim miss stays in `angle` (**no double apply**) |
| Meter / difficulty / aim-assist | Remain **presentation**; policy receives post-meter `timingOffset` and assisted `angle` |

RNG is trusted construction only — never from player command envelopes.

---

## 4. Strike parity results

Compared `createShippingLocalPolicy` vs independent `legacyHandleShootStrikeReference` (grounded in `handleShoot` ~1860–1888) under controlled sequences:

- Human sweet spot (0 samples)  
- In-green residual (0 samples)  
- Outside sweet (2 samples, order angle then power)  
- Computer 0.15 jitter (2 samples)  
- Power / english extremes  
- Invalid intent / velocity smuggling rejected  

**Production `handleShoot` was not modified.**

Tolerances: exact float equality (`1e-12`) under identical inputs + RNG sequence.

---

## 5. BIH — approved differences vs shipping

| Behavior | Shipping | Session 4F.1 | Status |
| --- | --- | --- | --- |
| Overlap on commit | Allowed | **Rejected** | Approved improvement |
| Invalid release | May leave bad pose | No mutation; BIH kept | Approved |
| Shoot without valid pose | Possible if overlapped | Blocked (`cue-placement-not-committed` / illegal) | Approved |
| Foul cue restore | Fixed ~(100,150) | Free-position search | Approved |
| Kitchen | Enforced | Enforced | Parity |
| Drag preview feedback | Host UI | **4F.2** | Deferred |

---

## 6. Fault recovery

| Action | Effect | Restart? |
| --- | --- | --- |
| `ACK_SIMULATION_FAULT` / `ACK_SETTLEMENT_FAULT` | Full pre-shot table+rules restore; diagnostics kept | **No** |
| `AUTHORIZE_LOCAL_RESTART` | Physical rerack; requires `allowHostRestart: true` | Explicit only |

Not a general undo-shot command — only after genuine fault lifecycles.

---

## 7. Browser performance baseline

See `PHASE4F1_BROWSER_BASELINE.md` + `fixtures/phase4f1-browser-baseline.json`.

**Limitation:** No fabricated browser frame timings. Operator capture procedure documented for 4F.4 comparison. Headless Node timings remain separate.

---

## 8. Files

### Created
- `session/shippingLocalPolicy.js`
- `architecture/tests/session.phase4f1.test.js`
- `architecture/PHASE4F1_REPORT.md`
- `architecture/PHASE4F1_BROWSER_BASELINE.md`
- `architecture/fixtures/phase4f1-browser-baseline.json`

### Modified
- `session/shotPolicyBoundary.js`, `createGameSession.js`, `contracts.js`, `physicalTable.js`, `tablePlacement.js`, `cuePlacementRules.js`, `testHarness.js`, `index.js`
- `session/adapters/*` (strikeKind, comparison doc, contract 4f.1)
- `architecture/PHASE4F_CUTOVER_PROPOSAL.md`, `PLAY_POOL_ARCHITECTURE.md`, `STATE_OWNERSHIP.md`
- Prior session tests version gates; `run-phase1.mjs`

### Removed
- none

---

## 9. Test results

```
npm run test:play-pool
# tests 306
# pass  306
# fail  0
```

Pre-4F.1 baseline: **288**. Phase 4F.1 net **+18** tests.

---

## 10. Production confirmation

- `SimplePoolGame.jsx` authority **unchanged**  
- No dual settle  
- No React bridge / experimental switch  

---

## 11. Remaining gaps (out of 4F.1)

- Presentation BIH invalid-drag feedback (4F.2)  
- Coaching/event React map (4F.2)  
- Experimental Play Pool switch (4F.3)  
- Operator browser numbers (procedure ready)  
- Coin-flip / play-again bridges (4F.2)  
- Default-on (4F.5 only)

---

## 12. 4F.2 acceptance criteria (updated)

1. Isolated React bridge consumes snapshots/events without becoming production default.  
2. Foul/tip/splash map preserves instructional copy.  
3. Canvas uses lightweight projection; no per-frame full authority clone into React tree.  
4. BIH preview indicates illegal placements; commit still session-strict.  
5. Dispose/unsubscribe safe under remount.  
6. Suite green; host authority unchanged.  

---

## 13. Git

| Tag | Purpose |
| --- | --- |
| `play-pool-arch-phase4e-accepted` | Pre-4F.1 recovery |
| `play-pool-arch-phase4f1` | This delivery |

---

## 14. Stop

Phase 4F.1 complete. **Await review.** Do not start 4F.2 without authorization.
