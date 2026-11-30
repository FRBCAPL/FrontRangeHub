# Phase 4F Production Cutover Proposal

**Status:** Architecturally **approved**. **4F.1–4F.3 complete** — stop; await 4F.4 operator acceptance.  
**Date:** 2026-11-30  
**Prerequisite:** Phase 4F.2 gate + browser baseline  
**Baseline tests:** **333** pass at 4F.3 (see `PHASE4F3_REPORT.md`)  
**Host:** `SimplePoolGame.jsx` — default live authority; session via admin experimental flag  
**Session:** policies + adapters + bridge + `session/host/` (4F.3 experimental)

---

## 0. Executive recommendation

**Adopt the proposed 4F.1 → 4F.5 subdivision**, with one dependency adjustment:

| Adjustment | Why |
| --- | --- |
| Treat **fault-recovery product choice** (host “Restart rack” vs session pre-shot ACK restore) as a **4F.1 decision**, not deferred to 4F.5 | Affects feel and coaching after settlement faults; must be intentional before players use session-driven mode |
| Keep **coin-flip / play-again** as presentation + thin command bridges in **4F.2**, with match progression already in session (**4D**) | Parent (`TenBallTutorial` + `CoinFlipBreak`) owns flip UX; session already has breaker / next-game commands |
| Do **not** merge 4F.3 and 4F.4 | Cutover switch and operator validation are different risk gates |
| Keep **4F.5 cleanup last** and irreversible only after 4F.4 sign-off | Avoid deleting host authority while a rollback flag may still be needed |

**Ideal player-facing outcome:** all four disciplines feel unchanged.  
**Ideal engineering outcome:** one authoritative `GameSession` per active game; React is presentation + adapters only.

**Non-negotiable:** exactly one authoritative engine per active game. No dual settlement. No mid-match engine switching.

---

## 1. Dual-authority and cutover modes

| Subphase | Default gameplay authority |
| --- | --- |
| **4F.1** | Existing host |
| **4F.2** | Existing host (bridge built/validated **in isolation**) |
| **4F.3** | Existing host; **experimental** session path available (flag off by default) |
| **4F.4** | Existing host; session undergoing validation |
| **4F.5** | Session, only after explicit 4F.4 operator acceptance |

| Mode | Authority | When |
| --- | --- | --- |
| **Production** | `SimplePoolGame` | Default through 4F.4 |
| **Isolated session (4E/4F.1)** | `GameSession` in Node / harness | Tests — no production mount |
| **Experimental (4F.3)** | `GameSession` only for that mount | Flag / entry — default **off** |
| **Production session (4F.5)** | `GameSession` only | After 4F.4 acceptance |
| **Forbidden** | Host settle **and** session settle on the same match | Never |

**4F.2 vs 4F.3 boundary:** 4F.2 builds the React presentation bridge in isolation (no Play Pool default wiring). 4F.3 connects the existing Play Pool experience via an explicit experimental switch. Neither changes production default.

Rollback = start a **new** game under the previous mode. Never flip authority mid-rack.

---

## 2. Inventory — authoritative responsibilities still in `SimplePoolGame`

### 2.1 Authoritative (must move to session under cutover)

| Concern | Shipping location (approx) | Session counterpart today |
| --- | --- | --- |
| Cue kinematics + object balls during shot | `gameState` + `animateBalls` / `simulateFrame` | `shotExecution` + table snapshot |
| Shot strike resolution | `handleShoot` (~1827–1989) | `validateShotIntent` / `resolveStrikeFromIntent` (**gap:** jitter) |
| Contact / rail / pocket sensors → settle input | refs in rAF loop | physical handoff / settle |
| Rules evaluate + apply | `evaluateShot` → `planApplyOutcomes` → **`commitRotationPlan`** (~1433–1786) | atomic `settleShot` / settle boundary |
| Pending decisions resolve | handlers ~2003–2220 + UI | `RESOLVE_DECISION` |
| BIH rights + cue place commit | drag ~840–913, pointer ~2408–2579 | `PLACE_CUE` + `cuePlacementRules` (**gap:** overlap strictness) |
| Match win / breaker / race | `endRackWin` + `matchFormat` | `matchLifecycle` (reuses `matchFormat`) |
| Settlement fault lock | `settlementFault` + Restart rack | ACK restore **or** restart (**product gap**) |
| AI mutations | plan/fire effects ~2254–2406 → `handleShoot` / decisions | `createAiPlayerAdapter` (isolated) |

**Note:** There is no `endShot` symbol. Settlement runs **inline** when `animateBalls` detects `allStopped`.

### 2.2 Presentation-only (must remain outside authority)

- Aim angle / lock / stick drag / touch smoothing / keyboard nudge  
- Timing meter open/animation (`ShotTimingMeter`); host submits `timingOffset`, not `vx/vy`  
- Trajectory preview, pocket highlight, call UX chrome (until commit → `SET_CALL` / intent.call)  
- Canvas `draw`, image caches, CSS, portals  
- Tips (`offerTableTip` / TipManager), splash (`showSplash`), foul notice dismiss  
- Decision **card chrome** (`TableDecisionCard`) — choice → command  
- Play-again prompt UI, player setup modal, menus  
- AI “thinking” delay UI (scheduling already outside physics in 4E adapter)  
- Coin-flip UI in parent (`TenBallTutorial` / `CoinFlipBreak`)

### 2.3 Side-effect bridges (authority → presentation)

Today, `commitRotationPlan` deps call **`presentFoul`**, **`presentEvent`**, **`presentWarning`**, **`endRackWin`** which invoke `buildFoulInstruction`, `offerTableTip`, `showSplash`.  

**4F requirement:** session emits **structured events**; React maps events → the **same** tip/splash/foul copy paths so coaching explanations are preserved.

**Audio:** no direct audio APIs inside `SimplePoolGame` today; any audio elsewhere must continue to key off the same presentation hooks / events (inventory at 4F.2 kickoff).

### 2.4 Related modules (not deleted in 4F.1–4F.3)

| Module | Role after cutover |
| --- | --- |
| `rules/*` | Unchanged SoT — called by session |
| `engine/poolPhysics.js` | Unchanged — stepped by session |
| `rules/host/rotationCommit.js` | Becomes obsolete for live path in 4F.5 |
| `rules/host/foulPresentation.js` | **Keep** — presentation mapping |
| `matchFormat.js` / `playAgain.js` | Keep; session already uses matchFormat |
| `computerOpponent.js` | Keep planner; adapter only |
| `ShotTimingMeter`, TipManager, decision cards | Keep as presentation |

---

## 3. Shipping vs isolated session — remaining differences

| # | Area | Shipping | Session today | 4F action |
| --- | ---: | --- | --- | --- |
| 1 | Human strike jitter | Outside sweet spot: `Math.random` × `SHOT_*_JITTER` | `local-deterministic` omits random | **4F.1** add `shipping-local` policy profile |
| 2 | CPU strike jitter | `jitter=0.15` × random in `handleShoot` | Deterministic resolve if via session | **4F.1** mirror CPU path in policy (`actorKind: human\|computer`) |
| 3 | Planner noise | `withAimMiss` / break-side random in `computerOpponent` | Same planner via AI adapter | **Preserve** — do not redesign |
| 4 | Timing bands | Host banding + random outside green | Banding without random | **4F.1** parity |
| 5 | English / power | `englishFromControl`, `MAX_SHOT_SPEED` | Same helpers in policy | Verify bit-for-bit with fixtures |
| 6 | BIH drag preview | Clamp kitchen/table; **no overlap reject** | N/A (presentation) | **4F.2** preview can stay permissive |
| 7 | BIH **commit** | Accepts overlapping places | Rejects `cue-overlaps-ball-*` | **4F.1** decide: keep session-strict (safer) **or** document approved shipping-lax delta |
| 8 | BIH restore after foul | Hard `(100,150)` | `placeCueBallInHand` free-spot search | **4F.1** align or approve delta |
| 9 | Fault recovery | Restart rack | Pre-shot ACK restore | **4F.1** product decision + UX copy |
| 10 | Coaching / splash | Inline in commit deps | Events exist; no React map | **4F.2** |
| 11 | Coin-flip | Parent prop `onRequestFirstBreak` | `breakerSeat` on match/game start | **4F.2** bridge |
| 12 | Play-again | `playAgain.js` + UI | Next-game / rematch commands | **4F.2** bridge |
| 13 | rAF physics | Host owns sim + settle in same loop | Headless step / run-until-rest | **4F.2–4F.3** presentation stepper only |
| 14 | Exactly-once shot settle | `shotProcessed` flags | `settledShotIds` + handoff | Prefer session semantics under cutover |
| 15 | Legacy decision fallbacks | Some handlers flip player if plan fails | Session faults | **4F.3** no legacy fallback under session mode |
| 16 | Admin skill tip | Presentation / tips only | N/A | Preserve presentation; no AI redesign |

**Separate tracks (do not conflate):**

- **Shipping-behavior regression** — feel and outcomes match today’s product.  
- **CSI compliance** — tracked in `RULES_COMPLIANCE.md`; **no silent fixes** in 4F.

---

## 4. Recommended subphase sequence (independently authorized)

```
4F.1 Shipping parity          →  approve → implement → accept
4F.2 React bridge / presentation → approve → implement → accept
4F.3 Controlled cutover switch   → approve → implement → accept
4F.4 Validation (auto + manual)  → approve → execute → accept
4F.5 Host authority cleanup      → approve → implement → Phase 4 final
```

Each subphase needs its own explicit authorization. **No automatic progression.**

---

### 4F.1 — Shipping behavior parity & session capability gaps

**Goal:** Session can reproduce shipping **feel** for strikes, placement, and agreed fault/BIH semantics — still **without** mounting production React authority.

**Work**
1. Add authority-owned policy profile (working name: `shipping-local`) that mirrors:
   - Human timing bands **including** `Math.random` terms outside sweet spot  
   - Computer fixed `0.15` jitter × random  
   - Same `englishFromControl` / `MAX_SHOT_SPEED`  
2. Keep RNG **inside** session policy (not client-supplied `vx/vy`). Phase 5 later adds seeds / reproducibility — **do not** build full Phase 5 here; optional `seedRef: null` remains OK.  
3. Document + test BIH commit policy (recommend **session-strict** overlaps; preview may still show illegal drag until release).  
4. Align or explicitly approve BIH foul restore pose.  
5. Document fault recovery product choice (recommend: session ACK = undo-to-pre-shot for settlement/sim faults; separate explicit “Restart rack” command for local play).  
6. Expand automated parity tests for policy (human bands + CPU jitter statistical shape or golden samples with injectable RNG).  
7. Inventory coin-flip / play-again command mapping (implement bridges in 4F.2).

**Out of scope:** React wiring, flag cutover, deleting host code, AI strategy changes, physics retune.

**Acceptance (4F.1)**
- [ ] `shipping-local` (or equivalent) profile selectable; `local-deterministic` retained for harnesses  
- [ ] Documented matrix: shipping vs session differences = **zero unapproved**  
- [ ] Automated tests for policy + BIH rules; full suite ≥ **288** pass (additive)  
- [ ] Production `SimplePoolGame` still sole live authority  
- [ ] Written fault-recovery decision recorded in this doc’s decision log  

---

### 4F.2 — React bridge, snapshots & presentation integration

**Goal:** A **non-default** React mount can subscribe to a session and render/coach identically, while host authority path remains the default production path.

**Architecture**
```
createLocalPlaySession / createGameSession
        │
   human + AI adapters (trusted actor)
        │
   subscribe(events) + getSnapshot()
        │
   React bridge module (new, small)  ← projections only
        │
   Canvas · Tips · Splash · Decision cards · Meter · Menus
```

**Work**
1. New bridge module(s) under `tenball/` (keep files modest): snapshot → React projection helpers; event → `buildFoulInstruction` / tip / splash.  
2. Preserve coaching: foul events must still produce the **same instructional tip + splash** copy as today.  
3. Presentation state stays local (aim, meter frames, drag preview).  
4. **Animation without duplicate authority physics:**  
   - **Recommended:** while session lifecycle is simulating, bridge calls `session.stepPhysicsFrame` (or equivalent) once per rAF and draws from snapshot — **session** owns ball mutation; React does not run a second `simulateFrame` settle path.  
   - **Alternative:** `runPhysicsUntilRest` then interpolate recorded path (measure both in 4F.4).  
5. Aim prediction / ghost trajectory: **read-only** copy of balls; never write authority.  
6. AI adapter delays interact with tip/splash gates as today (wait for clear before shoot).  
7. React lifecycle: create session on mount; dispose adapters + unsubscribe on unmount; guard against StrictMode double-mount (ref-owned session id / disposed flag); no stale subscriptions.  
8. Coin-flip: parent result → `START_MATCH` / game start with `breakerSeat`.  
9. Play-again votes → session next-game / rematch commands; UI stays `PlayAgainPrompt`.  
10. Dev-only entry: e.g. query/hash flag or admin/dev menu “Session engine (experimental)” — **default off**.

**Out of scope:** Making session the default; deleting `commitRotationPlan` live path.

**Acceptance (4F.2)**
- [ ] Bridge exists; production default still host authority  
- [ ] Event→coaching map covers foul / warn / win / push-out / illegal-break / group / OP score events used today  
- [ ] Remount/dispose tests (or harness) prove no duplicate sessions / leaked subscriptions  
- [ ] Full suite green; no dual settle on default path  

---

### 4F.3 — Controlled session-driven gameplay cutover

**Goal:** With an explicit **dev/experimental** switch, a **new** game runs **only** on `GameSession` (adapters + bridge). Host settle/`handleShoot` authority disabled for that mount.

**Work**
1. Feature flag (name TBD): `useGameSessionAuthority` — default **false**.  
2. When true at game start: construct session + adapters; **do not** register host `animateBalls` settle/`commitRotationPlan` path.  
3. Human meter commit → adapter `SUBMIT_SHOT_INTENT` + `BEGIN_SHOT`.  
4. AI → existing adapter; planner unchanged.  
5. Decisions / BIH commit / fault ACK / local restart via commands only.  
6. Refuse mid-match flag changes (ignore until remount / new match).  
7. Rollback: flag off + new game → host authority. Preserve unrelated repo work (do not revert legends CSS, etc.).

**Out of scope:** Default-on for all users; mass deletion of host code.

**Acceptance (4F.3)**
- [ ] Flag-off: bitwise production path unchanged  
- [ ] Flag-on: zero calls to host settle authority for that match (assert via guard / debug probe)  
- [ ] No dual settle possible  
- [ ] Suite green  

---

### 4F.4 — Cross-discipline validation & performance

**Goal:** Prove feel + correctness before cleanup.

**Automated**
- Preserve **288** baseline; add only additive tests  
- Shipping-behavior fixtures ≠ CSI compliance tests  

**Performance (before cutover baseline → after compare)**
- Capture pre-cutover: rAF frame time during full-rack break, idle aim, mobile if practical (`BASELINE_PERFORMANCE.md` extension or `phase4f-perf-*.json`)  
- Post flag-on: same scenarios; document deltas  
- React render overhead: count projection updates per shot  

**Manual — Phase 4F acceptance checklist (operator)**

Disciplines: 8-ball · 9-ball · 10-ball · One Pocket  

Modes: HvH · HvC · single game · multi-game race  

Physical: full-power break · soft/thin cuts · draw/follow · side spin/banks · BIH placement  

Experience: timing/difficulty · called shots · coaching/foul explanations · audio/animations · decision cards/push-outs · completion/play-again · desktop · mobile  

**Acceptance (4F.4)**
- [ ] Checklist signed (all applicable rows)  
- [ ] Perf deltas documented; no unexplained multi-frame stalls  
- [ ] Rollback drill verified  
- [ ] Explicit written approval to enter 4F.5  

---

### 4F.5 — Obsolete host authority removal & Phase 4 finalize

**Goal:** Simplify architecture after validation — not arbitrary LOC reduction.

**Candidates for removal / quarantine (after 4F.4)**
- Live `commitRotationPlan` wiring inside `animateBalls`  
- Host `handleShoot` strike authority (replace with adapter calls only)  
- Dual mirrors: `rulesStateRef` vs React copies that session snapshot replaces  
- Legacy decision fallback flip-player branches under session mode  
- Temporary migration flags once default is session  
- Dead `isRulesDriven` gates if always true  

**Keep**
- Canvas, tips, splash, meter, decision chrome, play-again UI  
- `foulPresentation`, TipManager, `computerOpponent` planner  
- Session core + adapters  

**Acceptance (4F.5) = Phase 4 complete**
- [ ] Default production path is session authority  
- [ ] No reachable dual authority  
- [ ] Host authoritative settle code removed or permanently unreachable  
- [ ] Full suite green; manual checklist still holds  
- [ ] Architecture docs updated; Phase 5 still gated  

---

## 5. Required design answers (review checklist)

### 5.1 Preserve human shot execution
- Meter remains presentation; commit sends `timingOffset` + aim/power/english/call.  
- Session `shipping-local` applies identical banding + random jitter as `handleShoot`.  
- Clients never submit authoritative `vx/vy`.

### 5.2 Preserve AI behavior
- Continue `planComputerShot` / `computerTakesTheTable`.  
- Adapter only; no difficulty redesign; admin skill remains tip/presentation unless already unused for planning.

### 5.3 Ball-in-hand
- Drag = presentation preview.  
- Pointer-up = `PLACE_CUE`.  
- Kitchen region from rules/BIH flags.  
- Illegal commit rejected with UX feedback (recommend keeping session overlap rejection).

### 5.4 Snapshot / event consumption
- `getSnapshot()` immutable; `subscribe` ordered events; subscriber errors isolated (already 4A+).  
- Bridge projects to React state minimally (avoid full deep clone into React every frame if perf requires selective fields).

### 5.5 Authoritative vs presentation
See §2.1–2.2. Aim prediction and AI hypotheticals use **copies** only.

### 5.6 Incremental animation
One physics owner: session. rAF only drives `stepPhysicsFrame` + draw.

### 5.7 Coaching preservation
Map settlement/decision events → existing `buildFoulInstruction` / `offerTableTip` / `showSplash` so foul **reason text** survives.

### 5.8 Match shell
- Init: session create + players + matchFormat.  
- Coin-flip → breakerSeat.  
- Progression: existing match lifecycle.  
- Play-again → next game / new match commands.  
- Dispose: cancel AI, unsubscribe, `close` session.

### 5.9 AI scheduling vs presentation
Delays in adapter; cancel on epoch change; wait for tip/splash clear as today before `BEGIN_SHOT`.

### 5.10 React lifecycle
Ref-stable session; dispose on unmount; ignore events after dispose; no mid-match engine swap.

### 5.11 Controlled validation mechanism
Dev flag / isolated entry in **4F.3 only**. Production default changes only in **4F.5** after **4F.4** operator acceptance.

### 5.12 Rollback
Flag off + new game. Git: `play-pool-arch-phase4e-accepted` / `phase4f1` recoverable. Do not revert unrelated working tree (e.g. legends CSS).

### 5.13 Performance
Browser baselines captured / procedurally documented in **4F.1** (`PHASE4F1_BROWSER_BASELINE.md`). Compare in **4F.4**.

### 5.14 Legacy removal list
§4F.5 candidates. Exact line deletion plan produced at 4F.5 kickoff from then-current tree.

### 5.15 Phase 5 hygiene
Policy may use `Math.random` for shipping parity; record `policyProfile` on strikes; leave `seedRef` null until Phase 5. No engine versioning redesign in 4F.

---

## 6. Risks

| Risk | Severity | Mitigation |
| --- | --- | --- |
| Feel change from missing jitter | High | 4F.1 before any player-facing session mode |
| Dual settle bug | Critical | Flag architecture; assert host path disabled when session on |
| Coaching regressions | High | Event map parity tests + manual foul checklist |
| rAF + React setState thrash | Medium | Selective projection; perf gates in 4F.4 |
| BIH stricter rejection surprises | Medium | Preview feedback; decide in 4F.1 |
| Fault recovery behavior change | Medium | Explicit product choice in 4F.1 |
| Scope creep (CSI fixes, AI buffs) | High | Hard restrictions below |
| Large PR / OOM on `SimplePoolGame` | Medium | Bridge modules; delete only in 4F.5; small diffs |

---

## 7. Restrictions (binding until implementation auth)

- No 4F.x code without **that subphase’s** authorization  
- No physics retune, intentional rules/CSI “fixes”, AI redesign, UI redesign  
- No multiplayer, networking, Supabase-in-session, Straight/Bank Pool  
- No full Phase 5 reproducibility  
- No unrelated refactoring  
- No mid-match dual authority or engine switching  

If a shipping behavior cannot be preserved inside these boundaries, **stop and obtain approval** before proceeding.

---

## 8. Decision log (approved)

| ID | Question | Decision | Date |
| --- | --- | --- | --- |
| **D1** | BIH commit overlaps | **Session-strict.** Free drag preview; invalid release does not commit or consume BIH; cannot shoot until valid committed pose; foul restore uses free-position search (not fixed 100,150). **Approved intentional improvements.** Presentation feedback in 4F.2. | 2026-11-29 |
| **D2** | Fault recovery | **Both:** ACK = complete pre-shot restore after genuine sim/settlement fault only (not undo-shot). Separate **Restart rack** when `allowHostRestart` opted in. ACK never grants restart. | 2026-11-29 |
| **D3** | Default-on timing | Host default through **4F.4**. Experimental in **4F.3**. Production default only in **4F.5** after 4F.4 acceptance. | 2026-11-29 |
| **D4** | Animation | Incremental `session.stepPhysicsFrame` on rAF; session owns physics; lightweight canvas projection; avoid per-frame full React tree updates. Bridge in 4F.2. | 2026-11-29 |
| **D5** | Injectable RNG | **Required** for shipping-local parity tests. `createShippingLocalPolicy({ random })` at trusted construction. Not Phase 5 seeding. | 2026-11-29 |

---

## 9. Documentation / checkpoint plan

| Artifact | When |
| --- | --- |
| This proposal | Architecture review (now) |
| `PHASE4F1_REPORT.md` … `PHASE4F5_REPORT.md` | Per subphase completion |
| Update `PLAY_POOL_ARCHITECTURE.md`, `STATE_OWNERSHIP.md` | Each accepted subphase |
| Git tags `play-pool-arch-phase4f1` … `phase4f5` / `-accepted` | Per gate |
| Extend `MANUAL_SMOKE_TESTS.md` with §4F.4 checklist | Before 4F.4 |

---

## 10. Updated 4F.2 proposal (next gate)

**4F.2 — React presentation bridge (isolated)**  
- Snapshot/event → tips/splash/foulPresentation; canvas lightweight projection  
- Aim/meter/BIH **preview** feedback for strict placement (no production authority change)  
- Lifecycle dispose / StrictMode safety  
- **Does not** wire Play Pool experimental switch (that is 4F.3)  
- Host remains default authority  

**Acceptance (draft):** bridge tests; coaching event map; no dual settle; suite green; production path unchanged.

---

## 11. Stop

**4F.2 complete.** Do not implement 4F.3+ without explicit authorization.  
**4F.3 prereq:** actual browser performance baseline (see `PHASE4F1_BROWSER_BASELINE.md`).  
See `PHASE4F2_REPORT.md`.
