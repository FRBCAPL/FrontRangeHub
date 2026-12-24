# Play Pool 3D · Foundation acceptance preparation

Date: 23 December 2026. Agent: Cursor.

The product owner tested the integrated 3D experience and approved the current visual and gameplay direction as a foundation for continued development. This document records the implementation, the validation that was actually run, and the baseline for independent architectural review.

No new features, interface redesign, commit, push or deployment were made for this preparation.

The 24 December 2026 Codex review returned CONDITIONAL PASS. The correction results, remaining limitations and recommended baseline status are in [CORRECTION_REPORT.md](CORRECTION_REPORT.md).

## Approval

- Product owner approval: current integrated 3D direction is a good foundation.
- Scope of approval: continue development from this renderer integration. Public release is not approved.
- Classic, Enhanced and 3D remain graphics modes of one `SimplePoolGame`. GameSession remains the gameplay authority.

## Renderer architecture

One production game owns the match. Three renderers draw it.

| Mode | Role | Default |
|---|---|---|
| Enhanced | Player default table. Three.js Predator cloth and phenolic balls. | Yes |
| 3D | Admin room renderer. Approved table, room, lighting, balls, cue, cameras and guides. | Admin lab route only |
| Classic | Hidden 2D canvas fallback if Enhanced WebGL fails, or compact Side Cue phones. | Hidden |

`SimplePoolGame.jsx` still owns scoreboards, tracker, Side Cue, power/spin, Lock Aim, shooting, called shots, coaching, game menu, notifications and completion. The experimental match panel was not imported.

Access:

- Public / non-admin `#/play-pool`: Enhanced. No Classic / Enhanced / 3D lab selector. No Play 3D links.
- Signed-in admin `#/play-pool`: Enhanced by default, with an Enhanced / 3D switcher.
- Admin `#/play-pool/renderers`: same game, starts in 3D. Non-admins redirect to `#/play-pool`.
- Admin `#/play-pool/3d` and `#/play-pool/3d/game`: older experiment pages, not the production table.

`TenBallTutorial.jsx` sets `allowRoomRenderer={rendererLab || canAdmin}` and `startInRoom={rendererLab}`.

## Shared GameSession and interface

All three renderers read the same session projection. They do not own physics, rules, turns, fouls, scoring or shot authority.

- Local play uses `useSessionEngineHost` and the production GameSession runtime.
- Online play uses the remote session host. The 3D renderer was not play-tested online.
- Strike policy remains `shipping-local`.
- Pointer handlers, Lock Aim, Side Cue, call logic and `placeCue` stay in `SimplePoolGame`.
- Switching Enhanced and 3D changes presentation state only. It does not remount `GameSession`.

## Production components

### Modified for the renderer boundary

- `FrontEnd/src/components/tenball/SimplePoolGame.jsx`
- `FrontEnd/src/components/tenball/SimplePoolGame.module.css`
- `FrontEnd/src/components/TenBallTutorial.jsx`
- `FrontEnd/src/components/tenball/GameModeSelector.jsx`
- `FrontEnd/src/App.jsx`
- `FrontEnd/vite.config.js`
- `FrontEnd/src/components/tenball/enhanced/EnhancedTableView.jsx`
- `FrontEnd/src/components/tenball/enhanced/EnhancedTableView.module.css`

### Extracted

- `renderers/canvasTablePoint.js` — Classic and Enhanced pointer mapping
- `renderers/RendererLabControls.jsx` — Enhanced / 3D, cameras and quality
- `renderers/RoomTableView.jsx` — lazy 3D host
- `renderers/roomScene.js`, `roomModel.js`, `roomCamera.js`, `roomQuality.js`, `roomGuides.js`, `roomProjection.js`

### Reused unchanged as gameplay authority

- GameSession, rules, `shipping-local`, physics, Side Cue, coach, persistence and multiplayer command path
- Enhanced ball/table modules under `enhanced/`
- Experiment assets served by `scripts/playPool3dStaticPlugin.js`: `/table.glb`, `/maps`, `/balls`, `/resin.png`

### Not imported

- Experimental match panel, experimental scoreboard and redesigned 3D controls

## Pointer projection, aiming, calls and placement

Classic and Enhanced keep the overhead canvas mapping in `canvasTablePoint.js`. The canvas rectangle is the felt.

3D pointer events still land on the production canvas. `roomProjection.js` converts a camera ray into table coordinates for the existing handlers:

1. Visible ball meshes, returning the ball's table center and id.
2. Nearest pocket in screen space, mapped to the production call points.
3. Felt plane at ball-radius height, then the same pocket call points if the hit is in a pocket mouth.

Aiming uses those table coordinates with the existing mouse and touch aim code. Lock Aim, fine aim and Side Cue are unchanged.

Called shots still use the existing pocket-call path. In 3D, a pocket hit is converted to the same `callX` / `callY` / `callR` points used by Classic and Enhanced. Direct called-shot play in integrated 3D was not completed in this pass.

Ball placement uses the existing break / ball-in-hand grab and `placeCue`. In 3D the cue grab accepts the cue mesh or a larger felt radius. Off-table felt hits are ignored for aiming and accepted while dragging so placement can continue if the pointer slips off the cloth. Kitchen and ball-in-hand marks are drawn as 3D guides.

## Renderer switching and gameplay state

- Regular admin play opens Enhanced.
- The lab route opens 3D.
- After the first 3D visit, `RoomTableView` stays mounted and hidden.
- Enhanced stays mounted and hidden while 3D is active.
- Hidden 3D pauses its animation loop. Hidden Enhanced keeps its WebGL context and resizes when shown again.
- Switching does not reset score, rack, cue position, aim lock or session identity.
- Leaving the match unmounts `SimplePoolGame`, which disposes both renderers.

Verified on 23 December 2026: an active 8-ball match switched Enhanced → 3D → Enhanced → 3D twice. Score stayed `0 – 0`. Cue position `146.48, 93.08` survived the later phone-viewport check. Session match id stayed `sess_1798020913188_snxxhmt_match_1`.

## Resource, listener and loop management

Classic uses the production 2D canvas and existing React listeners.

Enhanced:

- Creates one WebGL renderer.
- Renders on demand after `sync` / `resize`.
- Uses a `ResizeObserver`.
- On unmount, cancels animation, disconnects the observer, disposes geometries/materials, calls `forceContextLoss()` and `dispose()`.

3D:

- Lazy-loads `RoomTableView`.
- `setup()` loads the table, maps and ball prints, then starts a `requestAnimationFrame` loop.
- The loop pauses while the view is hidden and resumes when 3D is selected again.
- Pointer orbit and zoom listeners live on the production canvas and are removed with the existing game effects.
- On unmount, cancels the loop, disposes guides, calls `forceContextLoss()` and `dispose()`.
- A failed first load retries once, then stays in 3D with Retry 3D.

Verified cleanup: after Back to Menu, canvas count went from 5 to 0 and the session runtime hook was gone.

Keep-alive tradeoff: after the first 3D visit, Enhanced and 3D can hold two live WebGL contexts until the match unmounts.

## Temporary implementations, shortcuts and technical debt

- `SimplePoolGame.jsx` remains a very large host file.
- Production `roomScene.js` imports `experiments/play-pool-3d/print.js` and `studio.js`.
- 3D pocket call points are duplicated in `roomProjection.js` rather than imported from `SimplePoolGame`.
- Classic remains in the codebase as a hidden fallback.
- Compact Side Cue phones still give the felt to Classic and unmount Enhanced.
- 3D keeps a continuous animation loop while visible. Enhanced renders on demand.
- Keep-alive switching holds two WebGL contexts.
- React StrictMode remounts renderers in development.
- Vite file watching is disabled, so source edits need a dev-server restart and hard refresh.
- `dist/play-pool-3d/docs/` is a build copy and can lag the source docs until the next production build.
- Integrated 3D has no dedicated automated renderer tests.

## Validation recorded on 23 December 2026

Environment: local Vite `http://localhost:5173/`, signed-in admin, Cursor browser. Production build ran from `FrontEnd/`.

| Check | Result |
|---|---|
| `npm run test:play-pool` | 568 passed, 0 failed, 52 files |
| `npm test` in `FrontEnd/services/play-pool-mp` | 73 passed, 0 failed, 14 suites |
| `npm run build` | Succeeded in 53.06s. `RoomTableView` emitted as its own chunk. `dist/table.glb` present. |
| Classic fallback | Compact 390×844 phone layout unmounted Enhanced and painted the Classic 2D canvas. Score stayed `0–0`. |
| Enhanced regression | Admin 8-ball opened in Enhanced. Overlay was transparent over the Enhanced host. No Classic button. |
| Renderer switching | Active 8-ball match switched Enhanced ↔ 3D twice. 3D returned immediately. No load error. Score stayed `0 – 0`. |
| Integrated 3D load | 8-ball and 9-ball both loaded the room. 9-ball showed balls 1–9. |
| 3D play path already in this match | Lock Aim, kitchen cue drag and committed kitchen placement had been checked earlier on the same 8-ball match. |
| Performance | Balanced Table idle: 30.0 fps, 33.37 ms average, 90/90 frames over 20 ms, 0 over 40 ms, desktop and phone. JS heap about 198–205 MB. The Cursor browser held a 30 Hz cadence. |
| Resource cleanup | Leaving the match removed all canvases. |
| Desktop viewport | 1192×783. Enhanced stage 580×290. 3D stage 420×290. |
| Mobile viewport | 390×844, DPR 2. No horizontal overflow. Compact Classic fallback, then 3D host visible at buffer 764×526. |
| Public exclusion | 3D links and lab note are `canAdmin` / admin-route gated. Non-admin `#/play-pool/renderers` redirects to `#/play-pool`. |
| Screenshots | Cursor browser screenshots timed out. Checks used DOM, WebGL context state and session snapshots. |

HTTP: `/table.glb` 200. `/play-pool-3d/eightball.html` 200.

## What was actually tested with integrated 3D

Do not treat shared GameSession as proof of compatibility.

| Area | Integrated 3D status |
|---|---|
| 8-ball vs computer | Played: load, aim lock, kitchen placement, renderer switching, earlier break settle / illegal-break. Game completion not re-run in this pass. |
| 9-ball vs computer | Load only. Rack and 3D room appeared. No shot, push-out or completion. |
| 10-ball | Not tested |
| One Pocket | Not tested |
| Straight Pool | Not tested |
| Local two human players | Not tested |
| CPU opponent turn in 3D | Not re-tested in this pass |
| Online private / challenge / public tables | Server suite passed. Integrated 3D online play was not tested. |
| Tutorials | 8-ball tutorial skipped. 9-ball tutorial opened and was skipped. Tutorial content in 3D was not reviewed. |
| Progression / XP | Not tested |
| Save / resume | Lobby still showed saved matches. Resume into 3D was not tested. |
| Replay | Not tested |
| Called shots | Code path present. Integrated 3D called-shot play not completed. |
| Fouls / ball in hand after scratch | Earlier illegal-break settle recorded. Full ball-in-hand after scratch not re-run in this pass. |

## Known issues and severity

### High

- Integrated 3D has not been play-tested through called shots, scratch ball-in-hand, game completion, other disciplines, online play, save/resume or replay.
- A 3D load failure still has no automated recovery test beyond the one-shot retry.

### Medium

- Keep-alive switching holds two WebGL contexts until the match ends.
- Production 3D scene code imports experiment modules.
- Compact phones use Classic when Enhanced is unmounted, including for admin play that is not in 3D.
- Cursor browser screenshots timed out, so this pass has no image set.
- Measured 30 fps is the Cursor browser cadence, not a dedicated GPU benchmark.
- Overhead sizing when rotated, Cue-view ball numbers, jaw/physics disagreement, cue-rail intersection.

### Low

- Production 8-ball still has no collision, cushion or pocket audio.
- Aim guides still need later refinement.
- `SimplePoolGame.jsx` size and duplicated pocket-call constants.
- Dist documentation copies lag source docs until the next build.

## Changed-file inventory

Already on `main` from earlier Phase 3 work, including commit `bdaf6ba99`:

- `src/App.jsx`
- `src/components/TenBallTutorial.jsx`
- `src/components/tenball/GameModeSelector.jsx`
- `src/components/tenball/PlayPool3dAdminPage.jsx`
- `src/components/tenball/SimplePoolGame.jsx`
- `src/components/tenball/SimplePoolGame.module.css`
- `src/components/tenball/renderers/*`
- `scripts/playPool3dStaticPlugin.js`
- `vite.config.js`
- `experiments/play-pool-3d/docs/*`
- committed `dist/` 3D assets and experiment copies

Uncommitted source for this foundation follow-up:

- `src/components/tenball/SimplePoolGame.jsx`
- `src/components/tenball/GameModeSelector.jsx`
- `src/components/tenball/enhanced/EnhancedTableView.jsx`
- `src/components/tenball/enhanced/EnhancedTableView.module.css`
- `src/components/tenball/renderers/RendererLabControls.jsx`
- `src/components/tenball/renderers/RoomTableView.jsx`
- `src/components/tenball/renderers/RoomTableView.module.css`
- `src/components/tenball/renderers/roomCamera.js`
- `src/components/tenball/renderers/roomProjection.js`

Uncommitted documentation for this preparation:

- `experiments/play-pool-3d/docs/FOUNDATION_ACCEPTANCE.md` (new)
- `experiments/play-pool-3d/docs/AGENTS.md`
- `experiments/play-pool-3d/docs/ARCHITECTURE.md`
- `experiments/play-pool-3d/docs/DECISIONS.md`
- `experiments/play-pool-3d/docs/DESIGN.md`
- `experiments/play-pool-3d/docs/HANDOFF_LOG.md`
- `experiments/play-pool-3d/docs/KNOWN_ISSUES.md`
- `experiments/play-pool-3d/docs/OVERVIEW.md`
- `experiments/play-pool-3d/docs/PERFORMANCE.md`
- `experiments/play-pool-3d/docs/PHASE3_INTERFACE.md`
- `experiments/play-pool-3d/docs/README.md`
- `experiments/play-pool-3d/docs/ROADMAP.md`
- `experiments/play-pool-3d/docs/STATUS.md`

## Proposed commit manifest

Do not commit unless the product owner asks.

Suggested source commit, if later approved:

1. Keep-alive Enhanced ↔ 3D switching, Classic removed from the admin switcher, 3D play tightening already in the working tree.
2. Foundation acceptance documentation.

Suggested message:

```text
docs(play-pool): prepare integrated 3D foundation for acceptance review

Keep Enhanced as the default table, keep 3D admin-only, and record the renderer architecture, validation results and remaining gaps.
```

If the keep-alive source changes are committed separately:

```text
fix(play-pool): keep Enhanced and 3D mounted so admin renderer switching can return to 3D
```

## Unrelated changes that must be excluded

- Production build output under `FrontEnd/dist/`, including hashed asset churn and `dist/index.html`
- Copied `dist/play-pool-3d/docs/` files, unless a later release build is explicitly requested
- Root `_archive/`, old root `apps/` or `shared/` copies
- Dues tracker / Duezy files
- Experiment practice-room art and earlier 3D screenshots unless a later commit explicitly includes them
- Any local terminal, env or credential files

## Recommended next development phase

Independent architectural review of this foundation, then an approved play-verification phase:

1. Finish integrated 3D 8-ball play: called shots, fouls, scratch ball-in-hand, completion, rematch.
2. Repeat that play check for 9-ball, 10-ball, One Pocket and Straight Pool.
3. Check CPU turns, save/resume and replay with 3D selected.
4. Check one online match with 3D selected on the admin client only.
5. Only after those checks, consider a public 3D release proposal.

Do not start a visual redesign or public release from this document alone.

## Independent reproduction

1. Work only in `FrontEnd/`.
2. `cd FrontEnd && npm run test:play-pool`
3. `cd FrontEnd/services/play-pool-mp && npm test`
4. `cd FrontEnd && npm run build`
5. `cd FrontEnd && npm run dev`. If the server was already running, restart it. Vite watching is disabled.
6. Hard-refresh `http://localhost:5173/#/play-pool` as admin. Start 8-ball. Confirm Enhanced is selected and Classic is absent.
7. Switch to 3D, wait for the room, switch to Enhanced, switch back to 3D. Confirm the score and rack do not reset.
8. Open `http://localhost:5173/#/play-pool/renderers`. Confirm the match starts in 3D.
9. Resize or emulate a 390×844 phone. Confirm the compact Classic fallback when not in 3D, then confirm 3D still loads.
10. Leave the match and confirm the table canvases unmount.
11. Confirm a non-admin session does not see Play 3D, 3D testing, 3D experiment, or the Enhanced / 3D switcher.
12. Record any failure before changing code.

Public play must continue to hide the experimental 3D renderer.
