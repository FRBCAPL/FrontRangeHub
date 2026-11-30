# Phase 4F.2 Completion Report — Isolated React Presentation Bridge

**Status:** Complete — awaiting review (stop; no 4F.3)  
**Date:** 2026-11-29  
**Precondition:** Phase 4F.1 accepted (`play-pool-arch-phase4f1-accepted`)  
**Contracts:** `SESSION_CONTRACT_VERSION = '4f.2'` · `PRESENTATION_BRIDGE_VERSION = '4f.2'`

---

## 1. Dual-authority confirmation

Production `SimplePoolGame` remains the **sole** live gameplay authority.  
Bridge `productionWiring: 'isolated-until-4f3'`. No experimental Play Pool switch.

---

## 2. Outstanding 4F.1 verification (closed / documented)

| Item | Result |
| --- | --- |
| strikeKind forgeable via command? | **Fixed.** Payload `strikeKind` stripped; assigned from trusted `players[].controller` at submit + begin |
| Difficulty / policy authority | Meter `skillLevel` → `timingErrorFromOffset` → `timingOffset` (presentation); strike policy session-owned |
| Aim assistance | Presentation mutates `angle` before intent; policy does not re-apply magnet |
| Resolved-strike vs input-to-strike | Resolved-strike parity remains 4F.1 RNG fixtures; input path documented (meter → offset → policy). Full UI e2e deferred to 4F.3/4F.4 |
| Browser baseline | Procedure retained; **actual measurements still required before 4F.3** — not fabricated |

---

## 3. Bridge architecture

```
GameSession (authority)
    │ snapshots / events / stepPhysicsFrame / getRenderTable
    ▼
createPresentationBridge  ← isolated
    ├── createRenderProjection   (high-freq Canvas)
    ├── createGameplayProjection (scores, decisions, match)
    ├── mapEventToPresentation   → buildFoulInstruction plans
    ├── previewCuePlacement      (read-only BIH feedback)
    ├── createAnimationScheduler (single rAF → stepPhysicsFrame)
    └── adapters (human / AI) optional
    ▼
PresentationBridgeMount.jsx  (harness only — not in SimplePoolGame)
```

### Public interfaces
- `createPresentationBridge({ session, humanAdapter, aiAdapter, onPresentation, onGameplay, onRender, names })`
- `getRenderProjection` / `getGameplayProjection` / `previewCuePlacement`
- `applyCoinFlipBreaker` / `requestPlayAgainNextGame` / `ackFault` / `requestLocalRestart`
- `canAiAct` / `dispose` / `generation`

---

## 4. Animation ownership

- One `createAnimationScheduler` per bridge; `start` rejected if already running.  
- Calls **only** `session.stepPhysicsFrame` — no second physics engine.  
- Dispose cancels rAF/timeout; disposed bridge cannot step.  
- Headless `runPhysicsUntilRest` retained for tests/MP-future.

---

## 5. Event → coaching

`SETTLEMENT_COMMITTED` now carries structured `outcomes` + `rulesSnapshot` for presentation.  
`mapEventToPresentation` uses `buildFoulInstruction` — foul tip/splash/handLine without re-evaluating rules in React.  
Dedup by `seq:kind:tipId`. Presentation gate delays AI without changing rules.

---

## 6. BIH preview

`previewCuePlacement` → `validateCuePlacement` (read-only).  
Illegal → `visual: 'illegal'`; no table mutation; commit path unchanged from 4F.1.

---

## 7. Presentation inventory

See `describePresentationInventory()` — every shipping concern mapped or explicitly deferred (TipManager host wiring, splashChain timing, aim-assist feel as presentation-local).

---

## 8. Files

### Created
- `session/bridge/*` (render/gameplay/event/bih/animation/createPresentationBridge/inventory/mount/index)
- `architecture/tests/session.phase4f2.test.js`
- `architecture/PHASE4F2_REPORT.md`
- `architecture/PHASE4F1_ACCEPTANCE.md` (acceptance checkpoint)

### Modified
- `createGameSession.js` — trusted strikeKind; `getRenderTable`; settlement outcomes on events; `players[].controller`
- `shotPolicyBoundary.js`, adapters, contracts `4f.2`, index exports, version gates, run-phase1
- Arch docs / cutover proposal

### Removed
- none

---

## 9. Tests

```
npm run test:play-pool
# tests 320
# pass  320
# fail  0
```

Baseline at 4F.1 accept: **306**. Phase 4F.2 net **+14**.

Node projection / bridge / lifecycle tests included. Full browser React harness: `PresentationBridgeMount.jsx` available; automated browser run not executed in CI — document as limitation.

---

## 10. Performance (Node)

Bridge projection creation is cheap object freezes (no full authority deep-clone per frame for Canvas — uses `getRenderTable`).  
React render frequency: mount updates gameplay on stateVersion; render tick only while animating.  
**Not** a substitute for browser frame baselines (still outstanding for 4F.3).

---

## 11. Production confirmation

- No SimplePoolGame authority migration  
- No dual settle  
- No 4F.3 experimental switch  

---

## 12. Phase 4F.3 proposal (next gate — not authorized)

**Goal:** Experimental Play Pool entry / flag (default **off**) connecting existing UI to session via this bridge; host settle disabled for that mount only.

**Acceptance draft**
1. Flag-off = shipping path unchanged  
2. Flag-on = session-only settle; zero host `commitRotationPlan` for that match  
3. Actual browser performance baseline captured **before** enabling experimental play  
4. Manual smoke (subset) on experimental path  
5. Rollback = flag off + new game  
6. Suite green; no mid-match engine switch  

---

## 13. Git

| Tag | Purpose |
| --- | --- |
| `play-pool-arch-phase4f1-accepted` | Pre-4F.2 recovery |
| `play-pool-arch-phase4f2` | This delivery |

---

## 14. Stop

Phase 4F.2 complete. **Await review.** Do not start 4F.3 without authorization.
