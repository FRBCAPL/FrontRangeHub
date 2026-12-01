# Phase 7 — Straight Pool (14.1 Continuous)

**Status:** Implemented (awaiting operator gameplay acceptance)  
**Authorized by:** Operator (2026-12-01) — A–H with CSI clarifications  
**Prerequisite:** Phase 6 Accepted (`PHASE6_REPORT.md`)  
**Baseline preserved:** Phase 6 final **442** tests; suite now **460** with Phase 7 fixtures  
**Out of scope (honored):** Phase 8 / multiplayer networking · ranked · cloud · separate engines · physics retune

---

## 0. Goal (delivered)

Ship **Straight Pool (14.1 Continuous)** as a fifth discipline on the existing architecture:

- Same GameSession authority, physics engine, shot policy, presentation bridge, adapters, persist/replay  
- New rules module + continuous scoring / subsequent-rack lifecycle — **not** a second engine  
- Vs computer + local human vs human  
- Coaching tips + tutorial  
- Full CSI §6 verification notes and focused regression tests  

---

## 1. Official rules basis

| Item | Value |
| --- | --- |
| Source | [CSI / BCAPL Official Rules](https://www.playcsipool.com/bcapl-rules.html) |
| Edition file | `official_rules_of_csi__08122025.pdf` |
| Cover effective note | June 1, 2023 (revision-phase document) |
| Primary section | **Section 6 — 14.1 Continuous** |
| Also applied | General Rules §1 (call shot, safeties, successive fouls framework, deliberate foul acts, spotting) |
| Internal map | `CSI_14_1_RULES_REF.md` |

**CSI wins** where informal house rules conflict. Documented referee-dependent gaps (deliberate-act judgment, obvious-shot disputes, true referee stalemate, jump-cue-only) are listed in `CSI_14_1_RULES_REF.md` and not silently replaced with rotation-game rules.

---

## 2. Design clarifications (operator)

| Area | Implementation |
| --- | --- |
| Name | Straight Pool (14.1 Continuous) |
| Discipline id | `straightpool` |
| Points default | **25** (casual) |
| Presets | 25 / 50 / 75 / 100 / 150 + custom positive integer |
| Negatives | Allowed (CSI 6-14) |
| Rerack | Same game / scores / inning when rules allow |
| AI | Offensive runs + defensive safeties + decision accept-table defaults |
| Coaching | Discipline-specific tips incl. break-ball preservation |
| Persist | Phase 5/6 save / resume / sequential replay from launch |
| Physics | Unchanged feel constants; optional fact `cueRailAfterContact` derived from existing cushion events |

---

## 3. Architecture (A–H)

| Step | Delivered |
| --- | --- |
| A | `rules/straightPoolLogic.js` + scoring / foul math fixtures |
| B | Opening break (6-3…6-6) + call-shot settle path in `rules/straightPool.js` |
| C | Subsequent 14-ball rack + Fig 6-2 interference in `session/straightPoolPlacement.js` |
| D | Successive (6-18) / deliberate (6-17) penalties + decisions — **not** rotation three-foul loss |
| E | Points-to-win clinch + HUD / setup (PlayerSetupModal, matchFormat) |
| F | AI adapter + computerOpponent + tutorial / learn topics |
| G | Hub cards, admin toggle, ResumeMatchPanel, decision catalog |
| H | `session.phase7.test.js`, full suite, build, report |

**GameSession remains sole authority.** Continuous scoring, innings, current/high run, successive fouls, and physical rack generation stay distinct. Atomic settle applies score + placement + rerack together.

---

## 4. Key files

- `rules/straightPool.js`, `rules/straightPoolLogic.js`, `rules/registry.js`  
- `gameRules.js` — `GAME_STRAIGHT`, opening + subsequent racks  
- `session/straightPoolPlacement.js`, `session/tablePlacement.js`, `session/settleBoundary.js`  
- `session/createGameSession.js` (SHIPPING + pointsToWin)  
- `session/host/decisionOptionCatalog.js` (v7.0)  
- `session/benchmark/decisionFixtures.js`  
- UI: `GameModeSelector`, `PlayerSetupModal`, `SimplePoolGame`, `TenBallTutorial`, tips/learn  
- Tests: `architecture/tests/session.phase7.test.js`  
- Docs: `CSI_14_1_RULES_REF.md`, this report  

---

## 5. Verification

| Check | Result |
| --- | --- |
| Phase 7 focused tests | 16/16 pass |
| Full `npm run test:play-pool` | **460/460** pass (was 442) |
| Production `npm run build` | See build log at acceptance |
| Browser smoke | Operator: open Straight Pool vs computer, short 25-pt game, foul, safety, resume |

### Manual smoke checklist

1. Mode card → setup → points 25 → vs computer  
2. Legal opening break (cushions) then a called pot  
3. Explicit **Safety?** → inning ends; pocketed ball spotted  
4. Two successive fouls → warning; third → −16 path + full rerack (not game loss)  
5. Reach 14 pocketed → subsequent rack (apex vacant); scores unchanged  
6. Refresh → resume mid-run; replay last completed after a finished short game  

---

## 6. Limitations

1. Deliberate foul requires explicit assertion (not auto-classified from every intentional miss).  
2. Stalemate uses consecutive scoreless-inning heuristic (CSI 6-21 referee judgment).  
3. Digital lag omitted after stalemate; original breaker retained.  
4. Jump-shot cue-only (6-19) not instrumented.  
5. Obvious-shot waiver is best-effort via explicit call UI.  

---

## 7. Git references

| Ref | Value |
| --- | --- |
| Phase 7 start tag | `play-pool-arch-phase7-start` |
| FrontEnd HEAD at start | `0230ba48d5954ad283a73ce69e5364462cd81dcf` (settle-feel 2a.0.1) |
| Root repo at report time | `cc30c23bba93c104dbaa6b81d345bd4f56835019` |
| Implementation commit | *(set when Phase 7 changes are committed)* |

---

## 8. Gate

Phase 7 code complete pending operator gameplay acceptance.  
**Do not begin Phase 8 / private online multiplayer until explicitly authorized.**
