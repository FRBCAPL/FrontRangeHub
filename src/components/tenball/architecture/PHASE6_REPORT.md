# Phase 6 — Serialization, Restoration and Replay

**Status:** **Accepted** (operator final review 2026-12-01 — sequential replay + coverage gaps closed)  
**Authorized by:** Operator (2026-12-01) — A–G with autosave / stable-state / isolated-replay clarifications  
**Prerequisite:** Phase 5 Accepted (`PHASE5_REPORT.md`)  
**Phase 7:** Proposal only (`PHASE7_PROPOSAL.md`) — **do not implement until authorized**

---

## 0. Goal (delivered)

Local casual-play ability to:

1. Auto-save one active match at stable authority commits  
2. Resume after refresh / leave without coin flip or re-setup  
3. Restore table, rules, scores, match config, pending decisions, BIH, RNG streams, identity sets  
4. Keep bounded shot/decision history  
5. Replay last completed match in an **isolated** session (never mutates live)  
6. **Sequentially play recorded shots** (Prev / Play Shot / Next) from history — not merely the final table  
7. Reject corrupt / incompatible saves safely  

---

## 1. Design clarifications (implemented)

| Area | Implementation |
| --- | --- |
| Auto-save | Default on via `attachAutosave` (not every rAF frame) |
| Storage | `localStorage` keys `playPool.activeMatch.v6` / `playPool.lastCompletedMatch.v6` |
| Slotting | One resumable active match; last completed kept for replay |
| Mid-shot interrupt | Export refused while unstable; last stable autosave retained |
| Pending decisions | Fully restored with same decision id/kind |
| New match replace | UI `confirm` + store `active-save-exists` without `replace: true` |
| Replay | Isolated `replayMode` session; no AI autoplay; no autosave |
| Sequential playback | `createShotReplayPlayer` + `ReplayControls` (setup → play → next) |
| Bad saves | Validate before hydrate; no partial apply |
| History bound | `MAX_HISTORY_ENTRIES` (400) |
| Cloud | Out of scope |

---

## 2. Final-review confirmations (2026-12-01)

| Ask | Finding |
| --- | --- |
| Replay reproduces shots / progression (not only final table) | **Was incomplete** → added sequential shot player + on-table Prev/Play/Next controls |
| New match confirms before replacing unfinished save | **Already present** in `TenBallTutorial` + store reject without `replace`; tests added |
| Interrupted-shot recovery | **Covered** — mid-flight export refused; last stable autosave kept; test added |
| Multi-game match restoration | **Covered** — race format + wins + gameIndex restore test |
| Bounded history | **Covered** — `MAX_HISTORY_ENTRIES` + test |

---

## 3. Modules

**New (core)**

- `session/persist/*` (snapshot, store, hydrate, autosave, replay, **shotReplayPlayer**)
- `tenball/persist/ResumeMatchPanel.jsx`, `ReplayControls.jsx`
- `architecture/tests/session.phase6.test.js`
- `architecture/PHASE6_REPORT.md`

**Updated**

- `createGameSession.js`, host runtime / hook, `SimplePoolGame.jsx`, `TenBallTutorial.jsx`, exports, runner

Storage I/O remains **outside** GameSession authority.

---

## 4. Verification

| Check | Result |
| --- | --- |
| `npm run test:play-pool` | **442 / 442** pass |
| Phase 6 focused tests | schema, restore×4, RNG, decisions, isolation, **sequential replay**, interrupt, multi-game, bounds, replace-confirm |
| `npm run build` | **OK** (prior close) |
| Browser smoke | autosave → Continue Match restored session + Lock aim |

Operator still performs normal gameplay save / refresh / resume / replay checks.

---

## 5. Limitations

- One active save only (by design).  
- Mid-flight positions are not snapshotted (last stable commit).  
- Replay controls are intentionally minimal (not a timeline editor / scrubber).  
- Sequential replay advances recorded resolved strikes; it does not re-run AI/policy/meter.  
- Local saves are untrusted casual-play data — not competitive authority.  
- Cross-runtime float determinism remains Phase 5’s acknowledged limit.

---

## 6. Git checkpoints

| Repo | Ref | SHA |
| --- | --- | --- |
| FrontEnd | Tag `play-pool-arch-phase6-start` | `a578e2e81` |
| FrontEnd | Implementation close | `8dfc5276b` |
| FrontEnd | Tag `play-pool-arch-phase6-accepted` | *(final-review commit)* |
| Root | Phase 6 close | see final-review bump |

---

## 7. Stop

Phase 6 **Accepted**. Phase 7 proposal is planning-only. **Do not implement Straight Pool until explicitly authorized.**
