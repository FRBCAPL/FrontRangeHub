# Phase 4F.4 — Cross-Discipline Validation & Performance

**Status:** **In progress — not accepted**  
**Kickoff:** 2026-12-01  
**Prerequisite:** Phase 4F.3 **Accepted** (`PHASE4F3_REPORT.md`)  
**Default authority:** still **Legacy** (no production default change)  
**Suite:** **367 / 367** pass (`npm run test:play-pool`)  
**New coverage:** `architecture/tests/session.phase4f4.test.js` (+ decision catalog)  
**Browser baseline (preserve):** `fixtures/phase4f1-browser-baseline.json`  
— idle median **16.7 ms** · break median **16.8 ms** · break p95 **33.5 ms** · break duration **~6.8 s** · frames >50 ms **7**  
**Git checkpoint:** FrontEnd commit created this pass (see §12); existing `play-pool-arch-phase4f3` tag **not moved**

---

## 0. Goal

Prove experimental `GameSession` feel + correctness across all four shipping disciplines **before** any 4F.5 host-authority cleanup or default-on change.

**Out of scope for 4F.4:** production default-on · deleting legacy settle · Phase 5 · CSI rule “fixes” · AI redesign · UI redesign.

**Gate reminder:** Completing a game in all four disciplines is a major milestone — it is **not** acceptance.

---

## 1. Priority board (operator-adjusted)

| ID | Issue | Priority | Status |
| --- | --- | --- | --- |
| F4-1 | Comparative browser performance (legacy vs session) | **High** | Pending browser capture |
| F4-2 | Decision-option parity (exhaustive matrix) | **High** | Deterministic illegal-pocket + three-foul session tests landed; browser card wiring still to verify |
| F4-3 | Race / best-of progression + score sync | **High** | Absolute `match.wins` projection via `onMatchWins` (no parent increment in session mode) |
| F4-4 | Splash-chain presentation parity | **Medium** | Open |
| F4-5 | AutoSync re-enablement | **Low** (optional) | Deferred — must not close lifecycle by re-enabling alone |
| F4-6 | Remount / white-screen root-cause verification | **High** | Root cause narrowed; Node remount suite landed; production nav still needs operator/browser proof |

---

## 2. Carry-in from 4F.3 operator smoke

| Item | Status | Classification |
| --- | --- | --- |
| One game — 8-ball | Passed | Operator smoke |
| One game — 9-ball | Passed | Operator smoke |
| One game — 10-ball | Passed | Operator smoke |
| One game — One Pocket | Passed | Operator smoke |
| Open-table foul regression | Fixed + regression test | **Shipping-behavior restoration** (derive `legalObjectBallIds` when stroke-start ids omitted) |
| Aim-line regression | Fixed + projection tests | **Shipping-behavior restoration** (gameplay owns `isAnimating`) |
| Computer aim telegraph | Fixed + adapter test | **Shipping-behavior restoration** (legacy computer armed aim UI before stroke) |
| Scoreboard advancement | Fixed → absolute projection | **Shipping-behavior restoration** — session mode projects `GameSession.match.wins` via `onMatchWins`; legacy still uses incremental `onGameEnd` |
| Spin / english reset | Fixed | **Shipping-behavior restoration** (session shoot path clears control after intent, matching legacy) |
| Session mount registry | Fixed | **Dev + remount reliability** (HMR/reattach); not a playing-rule change |
| Automated tests | 340 → **363+** | Additive 4F.4 coverage |

No silent playing-rule changes. Approved intentional improvements from earlier decisions (BIH strict overlap, etc.) unchanged.

---

## 3. F4-2 Decision-option verification

### Catalog (single source)

`session/host/decisionOptionCatalog.js` — kinds, option ids, host flags:

| Kind | Options | Host flag | Disciplines |
| --- | --- | --- | --- |
| `choose-pocket` | foot pocket ids | `showPocketChoice` | One Pocket |
| `push-out-accept-return` | `accept-table`, `return-shot` | `showPushOutDecision` | 9 / 10 |
| `illegal-pocket-accept` | `accept-table`, `shooter-again` | `showIllegalPocketOption` | 9 / 10 (call-shot) |
| `illegal-break-rerack` | `incoming-breaks`, `original-breaks` | `showIllegalBreakOption` | 8-ball |

### Automated matrix (`session.phase4f4.test.js`)

- [x] Host flags mutually exclusive per kind  
- [x] Choose-pocket: every valid option → rack continues; unauthorized / invalid / stale / duplicate rejected  
- [x] Illegal-break: every valid option → re-rack, no win awarded; wrong actor / unknown option rejected  
- [x] Push-out: every valid option when decision raised → rack continues  
- [x] Human adapter `resolveDecision` with catalog ids  
- [x] AI adapter choose-pocket does not leave game stuck  
- [x] Illegal-pocket-accept: both options every run (deterministic fixture) + reject unauthorized/invalid/duplicate  
- [x] Three-foul warning + third-foul terminal via session settle  
- [ ] Browser decision cards use catalog option ids (UI wiring check)  
- [ ] Presentation splash/tip copy parity per decision (ties F4-4)

---

## 4. F4-3 Match lifecycle / score sync

| Check | Status |
| --- | --- |
| Session `match.wins` increments exactly once per game terminal | Automated |
| `START_NEXT_GAME` preserves prior wins (no double-count) | Automated |
| Best-of / race clinch path rejects further gameplay when complete | Automated (partial) |
| Session mode: absolute wins → parent HUD (`onMatchWins`) | Implemented — no independent increment |
| Session mode: duplicate absolute apply is idempotent | Automated helper + host `authoritativeWinsRef` |
| Legacy mode: incremental `onGameEnd` / `recordWin` preserved | Preserved when `sessionEngine` false |
| Single / race / best-of formats | Covered in 4D + 4F.4; operator race play still required |
| Play-again / rematch UX | Operator checklist |

**Rule:** In session mode, `GameSession.match.wins` is the sole match-score authority. React and `TenBallTutorial` only display projected absolute values.

---

## 5. F4-6 Remount / white-screen root cause

### Findings (engineering)

| Cause | Role | Production risk |
| --- | --- | --- |
| **FrontRangePoolHub-AutoSync** stash/pop while Vite watches `FrontEnd` | Triggered full reloads mid-match during playtest | **Dev/ops only** — not present in static `dist` deploy |
| **Vite full page reload / HMR** on module graph changes | Remounted React; without registry restarted rack → white screen / home | **Dev only** — production build has no Vite HMR |
| **React remount** (StrictMode / parent key) | Mitigated by `acquireSessionMount` reattach | Must keep working in production leave/re-enter |
| Stale AI timers | Adapter epoch + dispose cancel | Covered by dispose tests |
| Session init/dispose leaks | Mount map + `dispose()` | Automated ×5 init/dispose |

**Conclusion so far:** The catastrophic mid-match white-screen seen in playtest is **primarily a development-environment coupling** (AutoSync + Vite reload), not proof of a production GameSession authority bug. Disabling AutoSync is a valid **validation workaround**, not a lifecycle root-cause closure.

**Still required before accept:**

- [ ] Leave Play Pool → re-enter (production-like nav) under session flag  
- [ ] Reset match / new flip under session  
- [ ] Production `dist` build: start → play → leave → re-enter  
- [ ] Confirm no stuck rAF / duplicate animation owners after remount  
- AutoSync may stay disabled during validation — do **not** re-enable merely to check a box (F4-5).

### Automated remount suite

- [x] acquire → release → re-init new session id  
- [x] reattach same runtime without factory restart  
- [x] dispose cancels AI schedule  
- [x] repeated init/dispose × 5  

---

## 6. F4-1 Performance comparison

Preserve `phase4f1-browser-baseline.json` (do not overwrite).

| Metric | Legacy baseline | Session | Notes |
| --- | ---: | ---: | --- |
| Idle aiming median (ms) | 16.7 | *pending* | Same machine/viewport method |
| Idle aiming p95 (ms) | 16.8 | *pending* | |
| Break median (ms) | 16.8 | *pending* | |
| Break p95 (ms) | 33.5 | *pending* | |
| Break duration (s) | ~6.8 | *pending* | |
| Frames >33 / >50 | 129 / 7 | *pending* | |
| Soft cut | documented | *pending* | |
| React renders / projection ticks | n/a in baseline | *pending* | |
| Init/dispose repeated | n/a | *pending* | |

**Rules:** browser measurements only · matched scenarios · repeated samples · no Node substitute · no unmatched-shot inference.

---

## 7. Operator environment

| Field | Value |
| --- | --- |
| Browser | |
| OS | Windows 10 (dev machine) |
| Build | `dev` (Vite) / later `dist` |
| Commit / tree | Uncommitted 4F.3/4F.4 work atop prior tags |
| Legacy baseline JSON | Present |

---

## 8. Manual checklist (do not mark untested as passed)

### Setup / rollback

- [x] Admin enable experimental; new match → `data-engine=session`
- [ ] Admin disable; Reset match / new match → `data-engine=legacy`
- [ ] Flip flag mid-match — engine unchanged until remount
- [ ] Leave / re-enter / soft remount — no white screen (prod-like)

### Per discipline

| Check | 8 | 9 | 10 | OP |
| --- | --- | --- | --- | --- |
| Full game (session) | [x] | [x] | [x] | [x] |
| HvC after tip/splash | [ ] | [ ] | [ ] | [ ] |
| HvH | [ ] | [ ] | [ ] | [ ] |
| BIH legal/illegal | [ ] | [ ] | [ ] | [ ] |
| Foul tip + splash | [ ] | [ ] | [ ] | [ ] |
| Decisions (push-out / illegal / break / pocket) | [ ] | [ ] | [ ] | [ ] |
| Play-again / next game | [ ] | [ ] | [ ] | [ ] |
| Race clinch | [ ] | [ ] | [ ] | [ ] |

### Feel / coaching / mobile — deferred to operator after engineering pass

See §10.

---

## 9. Remaining operator gameplay checks (after engineering)

Provide to operator when F4-1/2/3/6 engineering is ready for sign-off (0/11):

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

---

## 10. Acceptance (4F.4 gate) — not met

- [ ] Checklist signed (applicable rows)  
- [ ] Perf deltas documented; no unexplained multi-frame stalls  
- [ ] Rollback drill verified  
- [ ] Production-blocking integration defects resolved  
- [ ] **Explicit written approval** to enter **4F.5**

**Until then:** experimental flag stays **off** by default. **Do not start 4F.5.**

---

## 11. Restrictions

No default-on · no legacy host deletion · no mid-match engine switch · no dual settle · no physics retune · no AI redesign · no UI redesign · no CSI “fixes” · no Phase 5.

---

## 12. Git references (checkpoint)

| Repo | Note |
| --- | --- |
| FrontEnd | Commit this engineering pass on `main` (ahead of origin); **do not move** `play-pool-arch-phase4f3` |
| Root monorepo | AutoSync script + FrontEnd submodule pointer; **exclude** unrelated Legends CSS |
| Tags | Existing acceptance tags unchanged |

- FrontEnd: `61de1fdcd` (`61de1fdcdfc83a776d62d81f0777d1fd3bbeaa8f`) — `feat(play-pool): 4F.4 engineering — decisions, absolute wins, regressions`  
- Root: `f4c9d071` (`f4c9d07150fd4ac276a8e689ce7b5561c0daa198`) — submodule pointer + AutoSync harden  
- Tag `play-pool-arch-phase4f3` unchanged (still points at prior 4F.3 cutover commit)
