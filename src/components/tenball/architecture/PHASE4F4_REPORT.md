# Phase 4F.4 — Cross-Discipline Validation & Performance

**Status:** **In progress — not accepted** (engineering validation continuing; stop at operator gate)  
**Kickoff:** 2026-12-01  
**Prerequisite:** Phase 4F.3 **Accepted** (`PHASE4F3_REPORT.md`)  
**Default authority:** still **Legacy** (no production default change)  
**Suite:** **385 / 385** pass (`npm run test:play-pool`)  
**New coverage:** `session.phase4f4.test.js` + `session.phase4f4.perf.test.js` + `session.phase4f4.render.test.js`  
**Browser baseline (preserve):** `fixtures/phase4f1-browser-baseline.json`  
— idle median **16.7 ms** · break median **16.8 ms** · break p95 **33.5 ms** · break duration **~6.8 s** · frames >50 ms **7**  
**Session browser capture:** `fixtures/phase4f4-browser-session.json` (post-integration-fix Phase A)  
**Measurement boundaries:** `fixtures/phase4f4-perf-boundaries.md`  
**Git checkpoint:** FrontEnd + root commits this pass (see §13); existing `play-pool-arch-phase4f3` tag **not moved**  
**4F.5:** **Not authorized**

---

## 0. Goal

Prove experimental `GameSession` feel + correctness across all four shipping disciplines **before** any 4F.5 host-authority cleanup or default-on change.

**Out of scope for 4F.4:** production default-on · deleting legacy settle · Phase 5 · CSI rule “fixes” · AI redesign · UI redesign.

**Gate reminder:** Completing a game in all four disciplines is a major milestone — it is **not** acceptance.

---

## 1. Priority board (operator-adjusted)

| ID | Issue | Priority | Status |
| --- | --- | --- | --- |
| F4-1 | Comparative browser performance (legacy vs session) | **High** | Fixes + render-correctness suite landed; Phase A sample improved; **5-run Chrome / soft-cut still open** |
| F4-2 | Decision-option parity (exhaustive matrix) | **High** | Node/catalog complete; **live decision-card click-through still open** |
| F4-3 | Race / best-of progression + score sync | **High** | Absolute wins + Node race/best-of; play-again Yes→flip observed; rematch still open |
| F4-4 | Splash-chain presentation parity | **Medium** | Gate timings + AI wait; clinch chain host-owned; copy parity still open |
| F4-5 | AutoSync re-enablement | **Low** (optional) | Deferred — acceptable |
| F4-6 | Remount / white-screen root-cause verification | **High** | Dev root cause documented; **dist preview lifecycle exercised** |

---

## 2. Carry-in from 4F.3 operator smoke

| Item | Status | Classification |
| --- | --- | --- |
| One game — 8-ball | Passed | Operator smoke |
| One game — 9-ball | Passed | Operator smoke |
| One game — 10-ball | Passed | Operator smoke |
| One game — One Pocket | Passed | Operator smoke |
| Open-table foul / aim / telegraph / spin | Fixed + tests | Shipping-behavior restoration |
| Scoreboard | Absolute projection | Session: `onMatchWins`; legacy: incremental `onGameEnd` |
| Automated tests | 340 → **371** | Additive 4F.4 coverage |

No silent playing-rule changes.

---

## 3. F4-2 Decision-option verification

### Catalog (single source)

`session/host/decisionOptionCatalog.js` — kinds, option ids, host flags, **`HOST_DECISION_ACTION_OPTIONS`**.

| Kind | Options | Host flag | Disciplines |
| --- | --- | --- | --- |
| `choose-pocket` | foot pocket ids | `showPocketChoice` | One Pocket |
| `push-out-accept-return` | `accept-table`, `return-shot` | `showPushOutDecision` | 9 / 10 |
| `illegal-pocket-accept` | `accept-table`, `shooter-again` | `showIllegalPocketOption` | 9 / 10 (call-shot) |
| `illegal-break-rerack` | `incoming-breaks`, `original-breaks` | `showIllegalBreakOption` | 8-ball |

### Automated matrix (`session.phase4f4.test.js`)

- [x] Host flags mutually exclusive per kind  
- [x] Choose-pocket / illegal-break / push-out — every valid option + reject unauthorized / invalid / stale / duplicate  
- [x] Illegal-pocket-accept: **both** options every run (deterministic fixture)  
- [x] Three-foul warning + third-foul terminal via session settle  
- [x] Human + AI decision resolution paths  
- [x] **Browser decision cards:** `SimplePoolGame` imports and uses `HOST_DECISION_ACTION_OPTIONS` for all resolveDecision option ids (static source regression)  
- [ ] Live in-browser click-through of every card under dist (operator / remaining engineering)  
- [ ] Presentation splash/tip **copy** parity per decision (ties F4-4)

---

## 4. F4-3 Match score ownership

**Architecture (verified in code):**

| Path | Behavior |
| --- | --- |
| `GameSession.match.wins` | Sole authoritative match score |
| Session → `SimplePoolGame.applyAuthoritativeWins` | Absolute wins object |
| Session → `TenBallTutorial.handleMatchWins` | Projects absolute `{1,2}` into HUD; **never increments** |
| Legacy → `recordWin` / `handleGameEnd` | Incremental tally preserved when `sessionEngine` false |
| Duplicate absolute apply | Idempotent (`authoritativeWinsRef` + parent equality guard) |

| Check | Status |
| --- | --- |
| Session `match.wins` increments exactly once per game terminal | Automated |
| `START_NEXT_GAME` preserves prior wins | Automated |
| Best-of / race clinch rejects further gameplay when complete | Automated (partial) |
| Remount / duplicate terminal cannot diverge scores | Automated helper + absolute projection |
| Play-again / rematch UX | Operator checklist |

---

## 5. F4-4 Splash-chain / presentation gate

| Item | Status |
| --- | --- |
| `presentationGate.js` foul=3000 / win=5000 | Implemented + tested |
| Bridge extends gate for foul / warning / terminal plans | Implemented |
| AI `setCanAct` waits on `bridge.canAiAct` | Wired in `createSessionMatchRuntime` |
| TipManager / instructional explanations | Preserved (not simplified) |
| Multi-step clinch splash chains | Still presentation-owned in host `queuePlayAgain` — not fully sessionized |

---

## 6. F4-6 Remount / white-screen

### Classification

| Cause | Role | Production risk |
| --- | --- | --- |
| **FrontRangePoolHub-AutoSync** stash/pop while Vite watches `FrontEnd` | Mid-match full reloads in playtest | **Dev/ops only** |
| **Vite HMR / full reload** | Remount without registry → white screen | **Dev only** |
| React remount / leave-reenter | Mitigated by `acquireSessionMount` | Exercised on **dist preview** |
| Stale AI / dispose | Epoch + cancel | Automated |

**AutoSync may remain disabled** during validation (F4-5 deferred).

### Production `dist` preview results (this pass)

URL: `http://127.0.0.1:4173/#/play-pool` · experimental flag on · 9-ball

| Check | Result |
| --- | --- |
| Initial session create | Pass — `data-engine=session`, canvas visible |
| Start and play (break) | Pass — no white screen |
| Reset match | Pass — coin flip returns; new table |
| Leave → re-enter Play Pool | Pass — new session match, no white screen |
| Rollback: flag off + **new** match | Pass — `data-engine=legacy` |
| Unexpected legacy authority under session flag | Not observed |
| Node remount tests alone | **Not** treated as production acceptance |

---

## 7. F4-1 Performance comparison

Preserve `phase4f1-browser-baseline.json` (do **not** overwrite). Boundaries: `phase4f4-perf-boundaries.md`.

### Profiled bottlenecks (confirmed before optimizing)

| Source | Evidence | Fix |
| --- | --- | --- |
| Full `getSnapshot()` each physics rAF | `stepPhysicsFrame` returned `snapshot: getSnapshot()`; scheduler also called `getSnapshot()` for lifecycle | `getLifecycle()`; omit snapshot unless `includeSnapshot` |
| React `setGameState` every flight frame | `useSessionEngineHost.onRender` → full `SimplePoolGame` re-render + draw | `onFlightRender` canvas paint via refs (no setState in flight) |
| Physics constants / friction / substeps | — | **Not changed** |

### Before / after (session break)

| Metric | Pre-fix (unbounded) | Post-fix Phase A | Legacy baseline |
| --- | ---: | ---: | ---: |
| Break median (ms) | 16.7 | **16.7** | 16.8 |
| Break p95 (ms) | 50 | **16.8** | 33.5 |
| Break duration (ms) | 9180 | **5915** | ~6751 |
| Frames >33 / >50 | 151 / 14 | **9 / 0** | 129 / 7 |

| Metric | Legacy baseline | Session post-fix | Notes |
| --- | ---: | ---: | --- |
| Idle aiming median / p95 | 16.7 / 16.8 | **16.7 / 16.8** | Matched |
| Soft cut | documented | *not captured* | Still open |
| 5-run matched Chrome series | — | *pending* | Prefer standalone Chrome |

**Assessment:** Prior 9.2s / p95=50 sample mixed physics with settle→overlay and paid for per-frame snapshot clones + React thrash. After narrow integration fixes, a Phase A session break sample is **comparable or better** than the legacy baseline on this machine/browser — still a **single** embedded-Chromium sample. No physics retune. Soft-cut + ≥5 Chrome runs still required before operator feel acceptance. Long multi-run CDP automation in the IDE browser aborted; do not treat that as a product defect.

### Rendering correctness (post-optimization safeguards)

| Check | Status |
| --- | --- |
| No full `getSnapshot` on normal physics hot path | Automated (`session.phase4f4.perf.test.js`) |
| Flight path skips React setState (`onFlightRender`) | Automated (`session.phase4f4.render.test.js`) |
| Settle clears flight paint; `isAnimating` false (aim restore) | Automated |
| Exactly one animation owner; rogue steppers rejected | Automated |
| One `onFrame` per drained tick | Automated |
| Render projection frozen (no mutable authority leak) | Automated |
| Dispose releases animation owner | Automated |
| Engine latch at match start (`latchEngineModeForNewMatch`) | Automated + browser: mid-match admin flip left `data-engine=session` |

---

## 8. Operator environment

| Field | Value |
| --- | --- |
| Browser | Cursor embedded Chromium / Electron |
| OS | Windows 10 (10.0.19045) |
| Build | `vite preview` production `dist` (+ prior Vite notes for AutoSync) |
| Commit / tree | See §12 |
| Legacy baseline JSON | Preserved |
| Session capture JSON | Written this pass |

---

## 9. Manual checklist (do not mark untested as passed)

### Setup / rollback

- [x] Admin enable experimental; new match → `data-engine=session`
- [x] Admin disable; new match → `data-engine=legacy` (dist preview)
- [x] Flip flag mid-match — engine unchanged until remount (dist preview latch check)
- [x] Leave / re-enter — no white screen (dist preview)

### Per discipline

| Check | 8 | 9 | 10 | OP |
| --- | --- | --- | --- | --- |
| Full game (session) | [x] | [x] | [x] | [x] |
| HvC after tip/splash | [ ] | [ ] | [ ] | [ ] |
| HvH | [ ] | [ ] | [ ] | [ ] |
| BIH legal/illegal | [ ] | [ ] | [ ] | [ ] |
| Foul tip + splash | [ ] | [ ] | [ ] | [ ] |
| Decisions (push-out / illegal / break / pocket) | [ ] | [ ] | [ ] | [ ] |
| Play-again / next game | [ ] | partial* | [ ] | [ ] |
| Race clinch | [ ] | [ ] | [ ] | [ ] |

\*9-ball: “Another game?” → Yes returned to coin flip (not full rematch/race acceptance).

### Feel / coaching / mobile — deferred to operator after engineering pass

---

## 10. Remaining operator gameplay checks (after engineering)

Provide when F4-1 soft-cut / remaining presentation items are ready (0/11 still for operator sign-off):

1. Complete a multi-game race vs computer  
2. Complete a human-versus-human game  
3. Verify computer waits for coaching messages  
4. Compare aim assistance against legacy  
5. Compare timing meter against legacy  
6. Test soft shots, draw, follow, side spin  
7. Test legal and illegal ball-in-hand placement  
8. Verify play-again and rematch behavior  
9. Test touchscreen gameplay  
10. Leave and re-enter Play Pool  
11. Disable experimental mode and verify legacy gameplay  

**Preserve the four previously completed operator games.** Do not mark untested items passed.

---

## 11. Acceptance (4F.4 gate) — not met

- [ ] Checklist signed (applicable rows)  
- [ ] Perf deltas documented; soft-cut captured; no unexplained multi-frame stalls  
- [x] Rollback drill verified (new match → legacy)  
- [ ] Production-blocking integration defects resolved  
- [ ] **Explicit written approval** to enter **4F.5**

**Until then:** experimental flag stays **off** by default. **Do not start 4F.5.**

---

## 12. Restrictions

No default-on · no legacy host deletion · no mid-match engine switch · no dual settle · no physics retune · no AI redesign · no UI redesign · no CSI “fixes” · no Phase 5.

---

## 13. Git references (checkpoint)

| Repo | Note |
| --- | --- |
| FrontEnd | Engineering commits on `main` (ahead of origin); **do not move** `play-pool-arch-phase4f3` |
| Root monorepo | Submodule pointer only; **exclude** unrelated Legends CSS |
| Tags | Existing acceptance tags unchanged |

### Exact refs

- Tag `play-pool-arch-phase4f3` → `937379f271f86450783a94940ac3a8071381af56` (**unchanged**)  
- Tag `play-pool-arch-phase4f2-accepted` → `1a9201c776982af5135b96c1f072fc797e1ccb19` (**unchanged**)  
- FrontEnd this checkpoint: `ee05969dc` — `test(play-pool): 4F.4 render-correctness suite + latch/report update`  
- FrontEnd perf fix: `004f8f16a` — docs `d37baaa2c`  
- Root prior: `4c72468f` → FrontEnd `d37baaa2c`

---

## 14. Engineering handoff summary (this pass)

| ID | Resolution |
| --- | --- |
| F4-1 | Fixes + render-correctness suite; Phase A sample improved; **5-run Chrome / soft-cut / legacy Phase A rebaseline still open** |
| F4-2 | Catalog + Node complete; **live decision-card click-through still open** |
| F4-3 | Absolute wins; mid-match latch verified in browser; play-again Yes→flip observed; rematch/race browser still open |
| F4-4 | Gate timings + AI wait; clinch chain host-owned; copy parity pending |
| F4-5 | Deferred (acceptable) |
| F4-6 | Dist lifecycle pass; AutoSync/Vite = dev-only |

**Suite:** 385 / 385  
**4F.4 accepted?** No  
**4F.5 authorized?** No  
