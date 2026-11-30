# Phase 4F Production Cutover Proposal (NOT AUTHORIZED)

**Status:** Proposal only — **do not implement without explicit approval.**  
**Date:** 2026-11-29  
**Depends on:** Phase 4E accepted (isolated adapters validated)  
**Prerequisite reading:** `PHASE4E_REPORT.md`, `STATE_OWNERSHIP.md`, `SimplePoolGame.jsx`

---

## 1. Cutover principle (non-negotiable)

At any moment, **exactly one** authoritative gameplay engine may settle a live production game.

| Mode | Allowed |
| --- | --- |
| Current production | React / `SimplePoolGame` authority only |
| Phase 4E | Isolated session + adapters; production unchanged |
| Phase 4F target | `GameSession` authority only; React presentation |

**Forbidden:** host `endShot` / `commitRotationPlan` (or equivalent) running in parallel with session settle on the same match.

Rollback = feature flag off (restore host authority on a **new** session). Never dual-run for “safety.”

---

## 2. `SimplePoolGame.jsx` responsibility map

### 2.1 Become session snapshot projections

| Today (host) | After 4F |
| --- | --- |
| Ball positions / velocities | `snapshot.table.balls` (+ optional presentation lerp) |
| `currentPlayer` / phase / fouls | `snapshot.rules.*` |
| Groups / One Pocket bag / scores | `snapshot.rules` / match |
| `pendingDecision` | `snapshot.pendingDecision` → decision cards |
| Match race / clinch / breaker | `snapshot.match` (`matchFormat` already shared) |
| Ball-in-hand rights / kitchen flags | session placement rights + `PLACE_CUE` |
| Settlement fault lock | `lifecycle === settlement_fault` + recovery commands |

### 2.2 Remain legitimate local presentation state

- Aim angle, stick drag, touch pointers, aim lock
- Timing meter open / animation frames / sweet-spot UX
- Highlighted pocket, cue preview geometry
- Tips, splash, coaching copy, audio trigger scheduling
- Menu / play-again chrome / coin-flip **presentation**
- Canvas image caches and draw-only helpers
- Transient “thinking…” UI for AI (delay owned by adapter, not physics)

### 2.3 Become adapter inputs (commands)

| Interaction | Command path |
| --- | --- |
| Meter commit / human shoot | `SUBMIT_SHOT_INTENT` → `BEGIN_SHOT` |
| Call ball / pocket | `SET_CALL` (and/or intent.call) |
| Cue drag release (BIH) | `PLACE_CUE` |
| Decision card buttons | `RESOLVE_DECISION` |
| Local restart after fault | `REQUEST_HOST_RESTART` (local `allowHostRestart: true`) |
| AI arm / shoot / decisions | `createAiPlayerAdapter` → same commands |

---

## 3. Integration plan (ordered)

1. **Feature flag** `useGameSessionAuthority` (default **off**).  
2. Under flag: `createLocalPlaySession` + human adapter + optional AI adapter; **disable** host settle / rotation commit path entirely for that mount.  
3. Subscribe to session events/snapshots; drive React state as **projections** only.  
4. Physics presentation choice (pick one, measure both):  
   - A) `stepPhysicsFrame` on rAF while `lifecycle` simulating, or  
   - B) run-until-rest in session then animate recorded path  
5. Wire ball-in-hand drag to validate via `PLACE_CUE` (reject overlaps/kitchen illegally).  
6. Remap coaching / audio / splash from host settle hooks → session event types.  
7. Once flag defaults **on** and smoke passes: delete obsolete authoritative host paths.  
8. Document rollback: flag off; do not leave half-wired dual settle.

---

## 4. Gaps that must be closed before 4F acceptance

| Gap | Risk if ignored | Proposed resolution |
| --- | --- | --- |
| `local-deterministic` omits shipping `Math.random` jitter | Feel change (easier/harder) | Authority-owned policy profile mirroring shipping human + CPU jitter **before** cutover (not full Phase 5 seeding) |
| Host BIH drag allows some overlaps; session rejects | UX difference | Align UX to session rules **or** document approved host-stricter delta |
| Coin-flip / play-again still presentation-owned | OK if commands start/restart match | Map vote → session match start / rematch commands |
| AI admin “strength” unused in planner | Preserve current behavior | Do not “fix” in 4F; keep shipping planner |
| Audio/tips wired to host settle events | Missing feedback | Event → presentation bridge |
| Mobile touch aim + meter | Command mapping bugs | Explicit mobile smoke |
| Incomplete inventory of host-only side effects | Surprise regressions | Complete `SimplePoolGame` audit during 4F kickoff |

### Remaining production behaviors not yet supported by isolated session (inventory seed)

- Full timing-meter random jitter + assist feel as shipped  
- Host-permissive BIH overlap during drag preview (session is commit-time strict)  
- Entire Canvas/audio/coaching presentation pipeline  
- Coin-flip UX and play-again vote UX  
- Admin overlays / visit tracking / tutorial chrome  
- Any Supabase / online path (out of scope)  
- Straight Pool / Bank Pool (out of scope)

---

## 5. Validation plan (4F)

**Automated**
- Full `npm run test:play-pool` green  
- Adapter + session regression retained  
- Optional flagged integration smoke if added under test harness (not dual settle)

**Manual (required — most extensive of the project)**
- Desktop + mobile: all four disciplines  
- Human vs computer full race  
- Decision cards: push-out, illegal call, illegal break, One Pocket pocket choose  
- BIH drag + kitchen + invalid place rejection  
- Timing meter feel vs pre-cutover baseline  
- Fault recovery + local restart  
- Match progression / breaker / rematch  
- Perf: frame time with chosen stepping strategy  
- Rollback drill: flag off (new game only)

**Success criterion (player-facing):** ideally players cannot tell the engine changed.

---

## 6. Draft acceptance criteria

1. Production live games settle **only** via `GameSession`.  
2. No dual authority paths remain reachable under the default flag.  
3. Shipping shot feel matched **or** explicitly approved documented delta.  
4. Human + AI adapters drive production UI commands.  
5. Presentation-only state remains outside authority.  
6. Automated suite green; manual smoke signed off.  
7. Documented rollback works without dual settle.  
8. Obsolete host settle code removed or permanently unreachable.

---

## 7. Explicit non-goals for 4F

- Phase 5 full reproducibility / engine versioning redesign  
- Networking, Supabase, persistence inside session core  
- AI strategy redesign / difficulty retune  
- Physics retune / CSI compliance “fixes”  
- Straight Pool / Bank Pool / multiplayer  
- UI redesign unrelated to cutover wiring  

---

**Stop — proposal only. Await Phase 4E review, then separate 4F authorization.**
