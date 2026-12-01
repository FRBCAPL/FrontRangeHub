# Phase 4F.5 — Staged Production Cutover

**Status:** **Step 1 in progress** — default-on complete; legacy code **retained** pending stability  
**Authorized by:** Operator (2026-12-01) — 4F.4 accepted; staged 4F.5 authorized  
**Prerequisite:** Phase 4F.4 Accepted (`PHASE4F4_REPORT.md`)  
**Default authority:** **Session** (GameSession)  
**Rollback:** Admin → uncheck Session engine → new match → `data-engine=legacy`  
**Legacy host settle code:** **Not deleted yet** (step 2 after stability)  
**Phase 5:** **Not authorized**

---

## 0. Staged plan

| Step | Action | Status |
| --- | --- | --- |
| 1 | Record 4F.4 acceptance + checkpoints | This pass |
| 2 | Session = production default | This pass |
| 3 | Keep legacy engine reachable as rollback | This pass |
| 4 | Full regression suite + report | **404 / 404** pass |
| 5 | Permanently remove obsolete legacy authority | **Blocked until operator confirms stability** |

---

## 1. What changed (step 1 only)

| File | Change |
| --- | --- |
| `session/experimentalEngine.js` | Default **session**; missing key → session; `false` → legacy |
| `admin/playPoolAdminStore.js` | `experimentalSessionEngine: true` default |
| `admin/PlayPoolAdminSettings.jsx` | Copy: production default / legacy rollback |
| Tests | 4F.3 expectations updated; `session.phase4f5.test.js` added |

**Not changed:** physics, playing rules, AI, coaching, splash/tip presentation, harness gates.

---

## 2. Performance note (honest)

Controlled comparative multi-run Chrome Phase A (matched legacy vs session full UI) remains **incomplete**.  
Prior single post-fix session sample looked favorable vs the preserved legacy baseline, but that is **not** claimed as definitive performance superiority. Accepted as known uncertainty with reversible cutover.

---

## 3. Rollback drill

1. Play Pool Admin → Settings → uncheck **Session engine (production default)**  
2. Start a **new** match  
3. Confirm `data-engine=legacy`  
4. Re-check session engine → new match → `data-engine=session`

Mid-match toggle must not switch engines (unchanged latch behavior).

---

## 4. Stop before step 2

Do **not** delete `animateBalls` host settle, dual mirrors, or legacy decision branches until the operator confirms post-default-on stability and explicitly authorizes legacy removal.

**Phase 5** (reproducibility / versioning) remains future work.
