# Phase 6 — Serialization, Restoration and Replay

**Status:** **Complete**  
**Authorized by:** Operator (2026-12-01) — A–G with autosave / stable-state / isolated-replay clarifications  
**Prerequisite:** Phase 5 Accepted (`PHASE5_REPORT.md`)  
**Phase 7:** **Not authorized** — stop here

---

## 0. Goal (delivered)

Local casual-play ability to:

1. Auto-save one active match at stable authority commits  
2. Resume after refresh / leave without coin flip or re-setup  
3. Restore table, rules, scores, match config, pending decisions, BIH, RNG streams, identity sets  
4. Keep bounded shot/decision history  
5. Replay last completed match in an **isolated** session (never mutates live)  
6. Reject corrupt / incompatible saves safely  

---

## 1. Design clarifications (implemented)

| Area | Implementation |
| --- | --- |
| Auto-save | Default on via `attachAutosave` (not every rAF frame) |
| Storage | `localStorage` keys `playPool.activeMatch.v6` / `playPool.lastCompletedMatch.v6` |
| Slotting | One resumable active match; last completed kept for replay |
| Mid-shot interrupt | Export refused while unstable; last stable autosave retained |
| Pending decisions | Fully restored with same decision id/kind |
| Replay | `replayMode` session; no AI autoplay; no autosave |
| Bad saves | Validate before hydrate; no partial apply |
| Cloud | Out of scope |

---

## 2. Modules

**New**

- `session/persist/snapshotVersion.js`
- `session/persist/sessionSnapshot.js`
- `session/persist/localMatchStore.js`
- `session/persist/hydrateSession.js`
- `session/persist/attachAutosave.js`
- `session/persist/replaySession.js`
- `session/persist/index.js`
- `tenball/persist/ResumeMatchPanel.jsx` (+ CSS)
- `architecture/tests/session.phase6.test.js`
- `architecture/PHASE6_REPORT.md`

**Updated**

- `session/rng/sessionRng.js` — resume `drawCounts`
- `session/createGameSession.js` — `authorityRestore`, history, replay hooks
- `session/host/createSessionMatchRuntime.js` / `useSessionEngineHost.js`
- `SimplePoolGame.jsx`, `TenBallTutorial.jsx`
- `session/index.js`, `architecture/tests/run-phase1.mjs`
- `PHASE6_PROPOSAL.md` status → implemented

Storage I/O remains **outside** GameSession authority.

---

## 3. Verification

| Check | Result |
| --- | --- |
| `npm run test:play-pool` | **437 / 437** pass |
| Phase 6 focused tests | schema, unstable reject, 4-discipline restore, RNG continuity, decision restore, replay isolation, corrupt reject |
| `npm run build` | **OK** |
| Browser smoke | Start 10-Ball → force autosave → Back to Menu → **Continue Match** restores `data-engine=session` + Lock aim |

---

## 4. Limitations

- One active save only (by design).  
- Mid-flight positions are not snapshotted (last stable commit).  
- Replay UI is minimal (isolated restore of last completed); not a timeline editor.  
- Local saves are untrusted casual-play data — not competitive authority.  
- No cloud sync / multiplayer reconnect wire protocol yet (foundation only).  
- Cross-runtime float determinism remains Phase 5’s acknowledged limit.

---

## 5. Git checkpoints

| Repo | Ref | SHA |
| --- | --- | --- |
| FrontEnd | Tag `play-pool-arch-phase6-start` | `a578e2e81` |
| FrontEnd | Tag `play-pool-arch-phase6-accepted` | *(close commit)* |
| Root | Phase 6 close (`FrontEnd` bump) | *(root close)* |

---

## 6. Stop

Phase 6 complete. **Do not begin Phase 7 (Straight Pool) until explicitly authorized.**
