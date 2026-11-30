# Phase 4F.3 — Experimental Gameplay Cutover

**Status:** Complete — awaiting operator review (stop; do not start 4F.4/4F.5)  
**Date:** 2026-11-30  
**Suite:** **333 / 333** pass (`npm run test:play-pool`)  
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
- `architecture/tests/session.phase4f3.test.js`
- `architecture/PHASE4F3_REPORT.md` (this file)

### Modified

- `admin/playPoolAdminStore.js`, `PlayPoolAdminSettings.jsx`
- `TenBallTutorial.jsx` (latch + props)
- `SimplePoolGame.jsx` (session mode guards + shoot/BIH/decision routing + badge)
- `session/index.js`, `architecture/tests/run-phase1.mjs`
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

Harness path `#/play-pool/bridge-harness` remains available for isolated bridge debugging.

---

## 7. Presentation / coaching mapping

| Concern | Status |
| --- | --- |
| Canvas table/balls | Synced from render projection |
| Aim / lock / meter / power / english | Existing host UI → session intent |
| TipManager / foul splash | `applyPresentationPlan` → `offerTableTip` / `showSplash` |
| Decision cards | Flags from pending decision + `resolveDecision` |
| BIH drag commit | `human.placeCue` (strict overlap) |
| AI think delay | Adapter `thinkDelayMs` + bridge presentation gate |
| Splash-chain timing | Partial — uses existing `showSplash`; full multi-step splash parity needs 4F.4 feel testing |
| Aim-assistance feel | Host aim UX preserved; verify vs legacy in 4F.4 |
| Match scores / play-again | Wired via terminal presentation + existing prompts — **operator must validate** race formats |
| Illegal-break options | Host UI still present; session resolve paths partially wired — **report for 4F.4** |
| Audio | No direct audio APIs in host (unchanged) |

---

## 8. Known limitations (honest — not silent omissions)

1. **Admin badge** only when `canAdmin`; non-admin testers use `data-engine` / `__playPoolEngineMode`.
2. **AI aim telegraph** — session AI may not mirror host aim/power UI before the stroke (adapter fires commands directly).
3. **Illegal-break / some decision option strings** may need 4F.4 alignment with exact session decision option ids.
4. **Match score parent sync** on session game-win is lighter than legacy `recordWin` path — validate races in 4F.4.
5. **Performance comparison** vs legacy baseline is explicitly deferred to **4F.4**.
6. Embedded-browser baseline caveats remain (small viewport, Electron Chromium).

---

## 9. Automated tests

- Baseline preserved and extended: **333** pass / **0** fail.
- New: engine default-off, latch session, four disciplines runtime, human session shot, dual-authority guards, presentation helpers.

---

## 10. Phase 4F.4 operator acceptance checklist

Use **same machine/browser/viewport** as baseline when possible. Compare session vs legacy.

### Setup

- [ ] Record browser, OS, refresh rate, viewport, build (`dev` vs `dist`), commit SHA
- [ ] Confirm legacy baseline JSON still present
- [ ] Admin: enable experimental engine; confirm badge (as admin)
- [ ] Admin: disable; new match; confirm `data-engine=legacy`

### Per discipline (8 / 9 / 10 / One Pocket)

- [ ] Human vs human — break + ordinary shot
- [ ] Human vs computer — AI stroke after tip/splash clear
- [ ] Legal + illegal BIH placement feedback
- [ ] Representative foul tip + splash
- [ ] Pending decisions (push-out / illegal table / illegal break / One Pocket pockets)
- [ ] Game complete + play-again / next game
- [ ] Match race clinch (if not single game)

### Authority / safety

- [ ] With session match: DevTools — no unexpected `blocked legacy authority` spam during normal play
- [ ] Flip admin flag mid-match — engine must **not** change until remount
- [ ] Reset match after disabling flag → legacy
- [ ] Remount / leave / re-enter — no stuck rAF / duplicate owners

### Performance (session vs legacy)

- [ ] Idle aiming median / p95
- [ ] Full-rack break median / p95 / duration / long frames >33 / >50
- [ ] Soft cut
- [ ] Subjective feel: aim, assistance, timing meter, spin
- [ ] No noticeable degradation vs 16.7 / 16.8 ms legacy reference

### Coaching

- [ ] TipManager tips still appear when lesson mode on
- [ ] Foul explanations readable
- [ ] Splash ordering acceptable

**Do not** enable experimental as production default. **Do not** delete legacy host in 4F.4.

---

## 11. Restrictions respected

No default-on · no legacy removal · no mid-match switch · no dual settle · no physics retune · no AI redesign · no UI redesign · no CSI “fixes” · no multiplayer/Supabase · no Straight/Bank Pool · no Phase 5 · no auto 4F.4/4F.5.
