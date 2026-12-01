# Phase 4F.3 — Experimental Gameplay Cutover

**Status:** **Accepted** (operator smoke 2026-11-30 → 2026-12-01) — proceed to **4F.4**  
**Date:** 2026-11-30 (impl) / 2026-12-01 (operator accept)  
**Suite:** **340 / 340** pass (`npm run test:play-pool`)  
**Default authority:** **Legacy** `SimplePoolGame` (unchanged for ordinary users)  
**Experimental authority:** `GameSession` when admin enables **Experimental session engine** and starts a **new** match

---

## 1. Pre-cutover gate confirmation

From `PHASE4F2_GATE_RESULTS.md` + suite + browser work — all required items are **satisfied**:

| Item | Status |
| --- | --- |
| Animation ownership across bridges / remount | **Satisfied** — `claimAnimationOwner` + StrictMode remount fixes |
| Gameplay projection frequency | **Satisfied** — `stateVersion` stable during physics; `PHYSICS_STEPPED` does not publish gameplay UI |
| Event deduplication | **Satisfied** — bridge `seenPresentationKeys` |
| Trusted strikeKind | **Satisfied** — derived from `players[].controller`; payload stripped |
| Browser harness + legacy rAF baseline | **Satisfied** — `fixtures/phase4f1-browser-baseline.json` (preserve raw file for 4F.4) |

Raw baseline (do not overwrite lightly): median idle **16.7 ms**, break median **16.8 ms**, break duration **~6.8 s**, environment/method documented in the JSON.

---

## 2. How to enable / disable (operator)

### Enable experimental engine

1. Sign in as an admin.
2. Open **Play Pool Admin** → **Settings**.
3. Turn on **Experimental session engine**.
4. Return to Play Pool and start a **new** match (coin flip → breaker).
5. If you are admin, the badge reads **Engine: Session (experimental)**.  
   Anyone can also check `document.querySelector('[data-engine]')` → `session`, or `window.__playPoolEngineMode`.

### Disable / rollback

1. Admin → Settings → turn **Experimental session engine** **off**.
2. **Game menu → Reset match** (or leave and start a new match).  
   Rollback always initializes a **new** legacy match — never migrates mid-rack state.

### Default

Ordinary users and unchecked admin setting → **legacy** forever until 4F.5.

---

## 3. Authority-selection architecture

```
Admin flag (localStorage frph-play-pool-admin-settings.experimentalSessionEngine)
        │  latched in TenBallTutorial.finishFlip → latchedEngineMode
        ▼
SimplePoolGame sessionEngine={true|false}   // fixed for this gameKey remount
        │
        ├── false → legacy animateBalls + commitRotationPlan + handleShoot (unchanged)
        └── true  → createSessionMatchRuntime
                      ├── GameSession (shipping-local policy)
                      ├── human (+ human2 or AI) adapters
                      ├── presentation bridge (rAF stepPhysicsFrame)
                      └── blockLegacyAuthority('animateBalls'|'commitRotationPlan')
```

- Exactly **one** authoritative engine per active match.
- No mid-match switching (admin toggle ignored until next remount).
- Dev probe: `window.__PLAY_POOL_SESSION_STRICT__ = true` throws if legacy settle is reached in session mode.

---

## 4. Files created / modified

### Created

- `session/experimentalEngine.js`
- `session/host/createSessionMatchRuntime.js`
- `session/host/useSessionEngineHost.js`
- `session/host/applyPresentationPlan.js`
- `session/host/syncHostViewFromSession.js`
- `session/host/sessionAuthorityGuards.js`
- `session/host/SessionEngineBadge.jsx`
- `session/host/index.js`
- `session/host/sessionMatchRegistry.js` (HMR / remount reattach)
- `architecture/tests/session.phase4f3.test.js`
- `architecture/PHASE4F3_REPORT.md` (this file)

### Modified (post-tag operator fixes included)

- `admin/playPoolAdminStore.js`, `PlayPoolAdminSettings.jsx`
- `TenBallTutorial.jsx` (latch + props + mount key)
- `SimplePoolGame.jsx` (session mode + shoot/BIH/decision + scoreboard + spin reset + AI telegraph host)
- `session/adapters/aiPlayerAdapter.js` (aim telegraph before stroke)
- `session/index.js`, `architecture/tests/run-phase1.mjs`
- Vite / AutoSync hardening for mid-match remount crashes (playtest stability)
- Architecture docs (`PLAY_POOL_ARCHITECTURE.md`, `STATE_OWNERSHIP.md`, `PHASE4F_CUTOVER_PROPOSAL.md`)

### Removed

- None (legacy authority preserved)

---

## 5. Evidence — zero dual authoritative execution

- Session mode: `animateBalls` / `commitRotationPlan` call `blockLegacyAuthority` and return.
- Physics stepping only via bridge → `session.stepPhysicsFrame({ ownerId })`.
- Human strokes: `commitAndBeginShot` (policy owns jitter once — host strike math skipped).
- AI: `createAiPlayerAdapter` autoplay; legacy computer arming effects disabled when `sessionMode`.
- Automated: `session.phase4f3.test.js` human shot settles via `runPhysicsUntilRest` with **zero** legacy hits.

---

## 6. Browser smoke (actual)

| Check | Result |
| --- | --- |
| Flag on + new 9-ball match | `data-engine=session`, `lifecycle=rack_active` |
| Lock → Shoot → Strike | Settled back to `rack_active` (~6.5 s) |
| Admin badge | Hidden when not `canAdmin` (by design); `data-engine` still set |
| Mid-match white-screen / home kick | Root cause: FrontRangePoolHub-AutoSync stash/pop + Vite full reload — AutoSync disabled for playtest; Vite HMR/watch hardened; session mount registry reattaches |
| Aim lines after break | Fixed — gameplay owns `isAnimating`; `setShowAimLine` on settle |
| Open-table 8-ball false fouls | Fixed — derive `legalObjectBallIds` when stroke-start ids missing |
| Computer aim lines vs planned ball | Fixed — AI adapter telegraphs plan to host aim UI before stroke |
| Scoreboard not advancing | Fixed — `onGameTerminal` → `recordWin` / parent `onGameEnd` |
| Spin carrying across shots | Fixed — session `handleShoot` clears english after intent commit |

Harness path `#/play-pool/bridge-harness` remains available for isolated bridge debugging.

---

## 7. Presentation / coaching mapping

| Concern | Status |
| --- | --- |
| Canvas table/balls | Synced from render projection |
| Aim / lock / meter / power / english | Existing host UI → session intent; english resets after stroke |
| TipManager / foul splash | `applyPresentationPlan` → `offerTableTip` / `showSplash` |
| Decision cards | Flags from pending decision + `resolveDecision` |
| BIH drag commit | `human.placeCue` (strict overlap) |
| AI think delay + aim telegraph | Adapter plans early, telegraphs aim/power/call, then commits |
| Splash-chain timing | Partial — uses existing `showSplash`; full multi-step splash parity → 4F.4 |
| Aim-assistance feel | Host aim UX preserved; compare vs legacy in 4F.4 |
| Match scores / play-again | Wired via terminal presentation + `recordWin` / parent scores |
| Illegal-break options | Host UI present; option-id alignment → 4F.4 |
| Audio | No direct audio APIs in host (unchanged) |

---

## 8. Known limitations (honest — carry into 4F.4)

1. **Admin badge** only when `canAdmin`; non-admin testers use `data-engine` / `__playPoolEngineMode`.
2. **Illegal-break / some decision option strings** may need alignment with exact session decision option ids.
3. **Performance comparison** vs legacy browser baseline is the primary **4F.4** gate.
4. **Race-format clinch / next-game** paths need deeper operator pass than single-game smoke.
5. **Splash ordering / coaching feel** vs legacy still subjective in 4F.4.
6. Embedded-browser baseline caveats remain (small viewport, Electron Chromium).

---

## 9. Automated tests

- Suite at accept: **340** pass / **0** fail (`npm run test:play-pool`).
- Includes: engine default-off, latch session, four disciplines runtime, human session shot, dual-authority guards, presentation helpers, game-terminal routing.

---

## 10. Operator acceptance (4F.3 gate)

Operator completed **one full game each** under experimental session engine:

| Discipline | Played | Notes |
| --- | --- | --- |
| 8-ball | Yes | Open-table foul false-positive fixed during smoke |
| 9-ball | Yes | Aim lines / settle OK |
| 10-ball | Yes | |
| One Pocket | Yes | |

Post-smoke fixes verified by operator before accept: **aim lines**, **spin reset**. Scoreboard + AI telegraph fixed in the same experimental window.

**4F.3 gate decision:** **Accept** — experimental cutover is live and playable. Do **not** change production default. Enter **4F.4** validation & performance (see `PHASE4F4_REPORT.md`).

---

## 11. Phase 4F.4 operator acceptance checklist

Moved to **`PHASE4F4_REPORT.md`** (authoritative for validation). Section retained historically in earlier revisions; do not use this file as the live checklist.

---

## 12. Restrictions respected

No default-on · no legacy removal · no mid-match switch · no dual settle · no physics retune · no AI redesign · no UI redesign · no CSI “fixes” · no multiplayer/Supabase · no Straight/Bank Pool · no Phase 5 · no auto 4F.5.
