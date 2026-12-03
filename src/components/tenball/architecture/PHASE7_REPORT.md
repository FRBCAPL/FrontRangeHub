# Phase 7 — Straight Pool (14.1 Continuous)

**Status:** **Accepted** (operator full-game vs computer, 2026-12-02)  
**Authorized by:** Operator (2026-12-01) — A–H with CSI clarifications  
**Prerequisite:** Phase 6 Accepted (`PHASE6_REPORT.md`)  
**Baseline preserved:** Phase 6 final **442** tests → suite **460** with Phase 7 fixtures (**460/460** at acceptance)  
**Out of scope (honored):** Phase 8 / private online multiplayer · ranked · cloud · separate engines · physics retune for other games  

**Phase 8:** **Do not begin until explicitly authorized.**

---

## 0. Goal (delivered)

Ship **Straight Pool (14.1 Continuous)** as a fifth discipline on the redesigned architecture:

- Same GameSession authority, physics engine, shot policy, presentation bridge, adapters, persist/replay  
- New rules module + continuous scoring / subsequent-rack lifecycle — **not** a second engine  
- Vs computer + local human vs human  
- Coaching tips + tutorial + hub mode cards  
- CSI §6 verification map + focused regression tests  

**Operator milestone (2026-12-02):** Completed an entire Straight Pool game vs the computer after minor post-implementation gameplay fixes. Gameplay reported satisfactory.

---

## 1. Official rules coverage

| Item | Value |
| --- | --- |
| Source | [CSI / BCAPL Official Rules](https://www.playcsipool.com/bcapl-rules.html) |
| Edition file | `official_rules_of_csi__08122025.pdf` |
| Cover effective note | June 1, 2023 (revision-phase document) |
| Primary section | **Section 6 — 14.1 Continuous** |
| Also applied | General Rules §1 (call shot, safeties, successive fouls framework, deliberate foul acts, spotting) |
| Internal map | `CSI_14_1_RULES_REF.md` |

**CSI wins** where informal house rules conflict. Referee-dependent gaps remain documented (not silently replaced with rotation-game rules).

### 1.1 Section 6 → implementation (summary)

| CSI | Topic | Status |
| --- | --- | --- |
| 6-1 | Continuous game / points target | Done — `straightpool`, points-to-win |
| 6-2 | Opening rack (1 & 5 rear corners) | Done — `createStraightPoolRack` |
| 6-3 | Opening break (called pot **or** cue+≥2 object cushions after contact) | Done |
| 6-4 / 6-6 | Opening violation (−2; accept / re-rack) | Done — decisions |
| 6-5 | Legal break + foul (−1; successive; scratch → kitchen) | Done |
| 6-7 | Continuing play (any object legal) | Done |
| 6-8 | Subsequent 14-ball rack (apex vacant; inning continues) | Done |
| 6-9 / Fig 6-2 | Interference placements | Done — `resolveSubsequentRackPlacement` + `straightPoolPlacement.js` |
| 6-10 | Illegal / safety pockets spotted | Done |
| 6-11 | Declared safety | Done — UI Safety? + rules |
| 6-12 | Scoring (+1 called + extras same stroke) | Done |
| 6-13…6-16 | Fouls, negatives, scratch kitchen BIH, jumped object | Done (jump object limited by physics) |
| 6-17 | Deliberate foul (−16; options; not successive) | Done — explicit path |
| 6-18 | Three successive fouls (−15 extra + full re-rack + opening req.) | Done — **not** rotation game-loss |
| 6-19 | Jump cue only | Documented; not instrumented |
| 6-20 | All balls in kitchen + kitchen BIH | Partial / request path limited |
| 6-21 | Stalemate | Heuristic scoreless-inning path |

Full table: `CSI_14_1_RULES_REF.md`.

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
| Modes | Local H2H + vs computer |
| AI | Offensive runs + safeties + decision defaults |
| Coaching | Discipline-specific tips (break, fouls, subsequent rack) |
| Persist | Phase 5/6 save / resume / sequential replay |
| Physics | Unchanged feel constants; fact `cueRailAfterContact` from cushion events |

---

## 3. Architecture (A–H)

| Step | Delivered |
| --- | --- |
| A | `rules/straightPoolLogic.js` + scoring / foul math fixtures |
| B | Opening break (6-3…6-6) + call-shot settle in `rules/straightPool.js` |
| C | Subsequent 14-ball rack + Fig 6-2 in `session/straightPoolPlacement.js` |
| D | Successive (6-18) / deliberate (6-17) + decisions — **not** rotation three-foul loss |
| E | Points-to-win clinch + HUD / setup (`PlayerSetupModal`, matchFormat) |
| F | AI adapter + `computerOpponent` + tutorial / learn topics |
| G | Hub cards, admin toggle, ResumeMatchPanel, decision catalog |
| H | `session.phase7.test.js`, full suite, build, this report |

**GameSession remains sole authority.** Continuous scoring, innings, current/high run, successive fouls, and physical rack generation stay distinct. Atomic settle applies score + placement + rerack together.

### 3.1 Key files

- `rules/straightPool.js`, `rules/straightPoolLogic.js`, `rules/registry.js`  
- `gameRules.js` — `GAME_STRAIGHT`, opening + subsequent racks  
- `session/straightPoolPlacement.js`, `session/tablePlacement.js`, `session/settleBoundary.js`  
- `session/createGameSession.js` (SHIPPING + pointsToWin)  
- `session/host/decisionOptionCatalog.js`  
- UI: `GameModeSelector`, `PlayerSetupModal`, `SimplePoolGame`, `TenBallTutorial`, tips/learn  
- Tests: `architecture/tests/session.phase7.test.js`  
- Docs: `CSI_14_1_RULES_REF.md`, this report  

---

## 4. Post-implementation gameplay fixes (operator testing)

Minor issues found while playing Straight Pool after A–H land; fixed before acceptance. These are expected for a new discipline on the shared session stack.

| Issue | Cause | Fix |
| --- | --- | --- |
| Timing meter / Strike no-op | Mid-meter call sync cleared pocket while meter open | Freeze call while meter open; snap call into `shotCallRef` when meter opens |
| False “shoot from kitchen” after a legal make (not a scratch) | Sticky break tip + sticky cue `region:'kitchen'`; subsequent-14 could fire from sparse physical ball lists → Fig 6-2 kitchen BIH | Always clear cue region on `BEGIN_SHOT`; subsequent-14 from **bag tally** (15 − awaiting); refuse subsequent placement if too many live balls; dismiss `break-open` tip when phase → play; tip clarifies Fig 6-2 kitchen ≠ scratch |
| Auto-call miss on lined-up straight-in (“not called”) | SP only filled call on strict “obvious” prediction; unlike 8-Ball aim-lock | `peekStraightCallFromAim` / `confirmStraightCallFromAim`; Lock Aim fills ball+pocket; snap on break so opening pots can score; setCall on session for play + break |
| 10-Ball tip / lowest-ball fallthroughs | Shared TipManager / HUD copy | Straight Pool–specific tips, tutorial, foul presentation, aim copy |
| Safety + must-call gate | Declared safety still required a call | Safety skips must-call; intent cleared after stroke |

**Operator confirmation:** After these fixes, a full vs-computer Straight Pool game completed successfully; gameplay appeared correct.

---

## 5. Verification

| Check | Result |
| --- | --- |
| Phase 7 focused tests (`session.phase7.test.js`) | Pass (helpers + evaluateShot + session boot) |
| Full `npm run test:play-pool` | **460 / 460** pass (2026-12-02 acceptance re-run) |
| Production `npm run build` | **OK** — Vite build completed (~1m 8s; chunk-size warnings only) |
| Browser / operator smoke | **Full game vs computer completed** (post-fix fixes) |
| Prior four disciplines | Remain in suite; no Phase 7 carve-out that skips 8/9/10/One Pocket |

### 5.1 Manual smoke (operator)

1. Mode card → setup → points 25 → vs computer — **done (full game)**  
2. Legal opening + called pots / aim-lock call — exercised in play  
3. Kitchen-after-make false positive — **fixed then retested in play**  
4. Continuous scoring through physical racks — exercised to game end  
5. Save / resume / replay — Phase 6 path; Straight Pool on same serialize / hydrate contracts (see §6)

---

## 6. Save / resume / replay compatibility

| Concern | Result |
| --- | --- |
| Discipline in shipping set | `straightpool` in GameSession SHIPPING + Phase 5/6 snapshot schema |
| Match format | `pointsToWin` carried into rules initial state / matchFormat |
| Autosave / resume | Same `playPool.activeMatch.v6` path as other disciplines |
| Isolated replay | Same Phase 6 sequential shot player; discipline restored with table/rules/RNG |
| Mid-run / post-rerack | Physical rack generation + scores persist; subsequent rack is placement, not match reset |
| Version reject | Incompatible / corrupt saves still fail closed (Phase 6) |

No separate Straight Pool save format — one GameSession checkpoint covers all five shipping disciplines.

---

## 7. Known limitations

1. **Deliberate foul** — explicit assertion path; not auto-classified from every intentional miss (CSI 1-40 referee judgment).  
2. **Stalemate (6-21)** — consecutive scoreless-inning heuristic; not a human referee.  
3. **Digital lag** after stalemate omitted; original breaker retained.  
4. **Jump-shot cue-only (6-19)** — not instrumented.  
5. **Obvious-shot disputes (1-16)** — Lock Aim / aimed path is best-effort auto-call; banks/kicks/combos still require explicit pocket.  
6. **6-20** kitchen congestion — limited automated handling.  
7. **Jumped object balls** — physics does not fully simulate jump-off-table; foul path exists where facts allow.  

---

## 8. Shipping disciplines (post–Phase 7)

| Discipline | Status |
| --- | --- |
| 8-Ball | Shipping |
| 9-Ball | Shipping |
| 10-Ball | Shipping |
| One Pocket | Shipping |
| **Straight Pool (14.1)** | **Shipping (Phase 7 Accepted)** |

---

## 9. Program status

| Phase | Status |
| --- | --- |
| 1 — Architecture audit | Complete |
| 2 — Physics extraction | Complete |
| 3 — Rules extraction | Complete |
| 4 — Authoritative GameSession | Complete |
| 5 — Reproducibility and versioning | Complete |
| 6 — Serialization, restoration and replay | Complete |
| **7 — Straight Pool** | **Accepted** |
| 8 — Private online multiplayer | **Not started — await explicit authorization** |

---

## 10. Git checkpoints

| Ref | Value |
| --- | --- |
| Phase 7 start tag | `play-pool-arch-phase7-start` → `0230ba48d5954ad283a73ce69e5364462cd81dcf` |
| Implementation (A–H) | `60f449c69c250bfbb5e7873dd4c747b89ba1697b` |
| Impl report pin | `1067a44159289103e02f1069c7e35f6dff961bb9` (`play-pool-arch-phase7-impl`) |
| Root repo (latest submodule bump) | `6d42c29f8b04ab5952c512a495ad371dab9d3609` |
| Acceptance commit | `36fa73f28fadc174955a3b8963ac468eebe070ae` |
| Acceptance tag | `play-pool-arch-phase7-accepted` → `36fa73f28fadc174955a3b8963ac468eebe070ae` |
| FrontEnd tip (report pins) | `7d1222fdddb8bb8243b5d49f41e4862c56f3b240` |

---

## 11. Gate

**Phase 7 Accepted.** Straight Pool is a shipping fifth discipline on GameSession.

Phase 8 planning: see `PHASE8_PROPOSAL.md` (Private Online Multiplayer).  
**Do not implement Phase 8 until the operator explicitly authorizes that proposal.**
