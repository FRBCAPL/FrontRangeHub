# Phase 4F.5 — Production Cutover & Legacy Retirement

**Status:** **Complete** (step 2 accepted — legacy engine permanently removed)  
**Authorized by:** Operator (2026-12-01) — stable session gameplay; explicit step-2 authorization  
**Prerequisite:** Phase 4F.4 Accepted (`PHASE4F4_REPORT.md`)  
**Sole gameplay authority:** **GameSession**  
**Legacy host settle / dual-engine toggle:** **Removed**  
**Phase 5:** **Not authorized** — stop here

---

## 0. Staged plan (final)

| Step | Action | Status |
| --- | --- | --- |
| 1 | Record 4F.4 acceptance + session default-on | Done (prior pass) |
| 2 | Keep legacy reachable as rollback | Superseded by step 5 |
| 3 | Full regression suite at default-on | Done (404/404 prior) |
| 4 | Operator stability confirmation | Done (2026-12-01) |
| 5 | Permanently remove obsolete legacy authority | **This pass** |

---

## 1. What changed (step 2)

| Area | Change |
| --- | --- |
| `SimplePoolGame.jsx` | Removed host `animateBalls` settle, legacy strike `handleShoot`, legacy decision fallbacks, host AI arming/rAF/rack seed. Session host always enabled; `data-engine="session"`. |
| `TenBallTutorial.jsx` | Always mounts session + `onMatchWins`; engine latch / `onGameEnd` legacy path removed. |
| `session/experimentalEngine.js` | Session-only helpers; `legacyCodeRetained: false`. |
| `admin/playPoolAdminStore.js` + `PlayPoolAdminSettings.jsx` | Removed `experimentalSessionEngine` flag and UI toggle. |
| Tests | `session.phase4f5.test.js` rewritten for sole-engine; 4F.3/4F.4 latch expectations updated. Dual-engine assertions retired; session authority coverage kept. |

**Not changed:** physics module, rules modules, AI planner (via adapter), coaching/tips/splash, controls, canvas presentation, historical architecture docs/fixtures.

---

## 2. Performance note (accepted limitation)

Controlled comparative multi-run Chrome Phase A (matched legacy vs session full UI) remains **incomplete** and is recorded as an **accepted limitation** of Phase 4 close-out.  
Historical baseline fixtures are preserved for future reference; live dual-engine comparison is no longer possible after legacy retirement.

---

## 3. Remaining host responsibilities

`SimplePoolGame` remains the presentation / interaction host:

- Aim, lock, timing meter, call chrome, trajectory ghosts
- Cue placement UX → session `placeCue`
- Shot chrome → session `commitAndBeginShot`
- Decision cards → session `resolveDecision`
- Flight paint + gameplay projection from the presentation bridge
- Tips, splash, play-again, match HUD projection (`onMatchWins`)

Gameplay authority (physics step, settle, turn/match) lives only in GameSession + bridge.

---

## 4. Git checkpoints

| Ref | Meaning |
| --- | --- |
| Tag `play-pool-arch-phase4f5-pre-legacy-removal` → `9f0b150d7` | Recoverable point **before** legacy deletion |
| Tag `play-pool-arch-phase4f5-accepted` | Phase 4 closed after step 2 + suite/build (this commit) |

### Verification (this pass)

| Check | Result |
| --- | --- |
| `npm run test:play-pool` | **407 / 407** pass |
| `npm run build` | **OK** (Vite production) |
| Browser smoke `:5173` Play 10-Ball | `data-engine=session`, canvas + Lock aim |
| Approx. obsolete host code removed | **~1061 lines** from `SimplePoolGame.jsx` (~4818 → ~3757) |
| Comparative multi-run Chrome perf | **Accepted limitation** (incomplete; fixtures preserved) |

---

## 5. Stop

Phase 4 is complete. **Do not begin Phase 5** (reproducibility / versioning) until explicitly authorized.
