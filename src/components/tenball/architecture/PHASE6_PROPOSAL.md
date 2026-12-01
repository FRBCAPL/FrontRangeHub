# Phase 6 Proposal — Serialization, Restoration and Replay

**Status:** **Accepted** — see `PHASE6_REPORT.md` (authorized + final review 2026-12-01)  
**Prerequisite:** Phase 5 Accepted (`PHASE5_REPORT.md`)  
**Preserve:** current gameplay / physics / rules / AI / controls / coaching; Phase 5 reproducibility tuple + seeds  
**Out of scope:** Multiplayer networking · Straight Pool · ranked / economy · physics retune · redesign  
**Phase 7:** Proposal only (`PHASE7_PROPOSAL.md`) — not authorized for implementation

---

## 0. Goal

Make GameSession **saveable and restorable** so a player can:

1. Save a match in progress (local)
2. Restore after refresh / close / remount
3. Resume with scores, ball positions, turn, and pending decisions intact
4. Keep enough authoritative history to reproduce shots / games later
5. Leave a clean foundation for future multiplayer reconnection (Phase 8+)

Phase 6 is product-facing (save / resume / replay) built on Phase 4–5 authority — not a second engine.

---

## 1. Deliverables (practical)

### 6.1 Versioned session snapshot format
- Define a single **serializable authority blob** from GameSession (not React / canvas / tips).
- Include: lifecycle, discipline, players, match format + wins, rules state, table, pending decision, match seed, **RNG draw counts / stream resume state**, reproducibility tuple, last resolved strike (if any), shot/command history refs.
- Bump a `SESSION_SNAPSHOT_VERSION` (or equivalent) when the schema changes.

### 6.2 RNG stream restore
- Persist enough to resume independent streams (`match` / `rack` / `strike` / `ai`) at the same draw position.
- Restored session must continue random draws identically to an uninterrupted run.

### 6.3 Save / resume (local)
- Persist snapshot to browser storage (and optionally downloadable JSON for debugging).
- Resume: validate → hydrate GameSession → remount presentation host against restored authority.
- Pending decisions must reopen with the same options / toPlayer.

### 6.4 Shot and command history
- Append-only log of authoritative inputs (intents / resolved strikes / decisions / match commands) sufficient for replay.
- Distinguish **checkpoint snapshot** (fast resume) from **event log** (replay / audit).

### 6.5 Replay from recorded inputs (isolated session)
- Headless (and optionally presentation-driven) replay: start from seed + initial state, re-apply recorded resolved strikes / decisions.
- **Replay must never mutate the active live match.** Run replay in a separate, disposable GameSession (or equivalent isolated authority instance) loaded from history / checkpoint — not by rewinding the live session in place.
- Physical shot replay uses recorded resolved strike (Phase 5) — no meter / AI / policy re-roll.
- Full gameplay replay also requires rules + match progression from the log.
- After replay ends, discard or park the replay session; the live match continues from its own authority unchanged.

### 6.6 Compatibility and failure handling
- Reject or migrate incompatible `SESSION_SNAPSHOT_VERSION` / reproducibility tuple mismatches.
- Safe UX for corrupt / truncated / foreign-version saves (clear message; do not half-apply).
- Document which older saves remain loadable.

### 6.7 Practical local UI
- Minimal save / resume / replay entry points on Play Pool (no full media-player chrome).
- Auto-save on meaningful authority commits optional but recommended for refresh survival.
- Do not block the competitive path on fancy timeline UI.

### 6.8 Multiplayer reconnection foundation (no network yet)
- Snapshot + history contracts should be reusable later as reconnect payloads.
- Explicit non-goal: no sockets, lobbies, or anti-cheat in Phase 6.

---

## 2. Suggested sequence

| Step | Work | Risk |
| --- | --- | --- |
| A | Snapshot schema + serialize / deserialize helpers; version gate | Low |
| B | RNG resume + round-trip tests (seed + drawCounts) | Med |
| C | Full authority restore (table, rules, match, pending decision) | Med |
| D | Local persistence + remount wiring | Med |
| E | History log + replay harness (headless first) | Med |
| F | Minimal save/resume/replay UI + corrupt-save UX | Low–med |
| G | Docs + focused tests + suite/build/smoke; consolidated report | Low |

Stop after G. No Phase 7 / 8 work.

---

## 3. Verification (proposed)

- Round-trip: serialize → restore → identical gameplay-relevant snapshot fields.
- RNG continuity across restore.
- Pending decision restore.
- Replay of recorded resolved strikes matches live outcome hashes (Phase 5 path).
- Incompatible / corrupt save rejected safely.
- Preserve full `npm run test:play-pool` baseline; production build; basic browser smoke (save → refresh → resume).

---

## 4. Explicit non-goals

- Online multiplayer / lockstep / host authority server
- Straight Pool
- Cloud save accounts / cross-device sync (optional later)
- Bit-identical cross-runtime guarantees beyond Phase 5
- Redesigning AI, coaching, or controls

---

## 5. Gate

This document authorizes **planning only**. Begin implementation only after explicit operator approval of this proposal (or a revised slice).
