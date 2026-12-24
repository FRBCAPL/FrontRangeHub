# Play Pool 3D · Foundation correction report

Date: 24 December 2026. Agent: Cursor.

The independent Codex review returned **CONDITIONAL PASS**. This correction phase kept the shared GameSession architecture, existing physics engine, renderer separation and current 3D visual direction. It did not redesign the game, change strike policy, expand multiplayer, commit, push or deploy.

Recommended baseline status after this pass: **conditional acceptance of the corrected foundation**, still not a public release. Remaining play-verification gaps are listed below.

## Verdict on the accepted architecture

Keep:

- One `SimplePoolGame` and one GameSession as gameplay authority.
- Classic, Enhanced and 3D as graphics modes of that same game.
- Enhanced as the player default.
- Admin-only integrated 3D.
- Existing Play Pool interface, physics, rules and `shipping-local` strike policy.

Do not rebuild the game, replace the physics engine or abandon the current 3D implementation.

## Codex findings

| Finding | Disposition | Evidence |
|---|---|---|
| H1 Experimental files in production builds | Corrected | Explicit runtime allowlist. Isolated build inventory below. Session-storage flags are not treated as a security boundary. |
| H2 Incorrect 3D cue-tip English | Corrected | 3D now uses `tipFromCoachEnglish` through `roomTipFromEnglish`. Physics unchanged. |
| H3 Insufficient renderer tests | Corrected | New architecture and browser suites. Existing GameSession suites preserved. |
| M1 Classic missing from selector | Documented, not reversed | Classic left the public/admin 3D selector by product decision. Lab can still exercise Classic when `allowClassicGraphics` is on. |
| M2 Ghost-ball prediction inconsistency | Corrected | Ghost / first-contact marker comes from existing cue trajectory collision points. |
| M3 3D multiplayer not connected | Deferred | Multiplayer suite still passes. Integrated 3D is not wired into the normal online mount. |
| M4 Adaptive resolution defects | Corrected | Idle refine restored. Eco sampling continues after sustained motion. |
| M5 Guide geometry reconstruction | Corrected | Guides reuse line buffers and rebuild only when inputs change. |
| M6 Resource cleanup and recovery | Corrected | Dispose covers geometry, materials, textures, loops and WebGL. Failed load retries by remounting a new canvas. |

## H1 · Production asset isolation

`scripts/playPool3dStaticPlugin.js` now copies only:

- `/table.glb`
- `/resin.png`
- `/maps/` for the seven runtime maps
- `/balls/ball-1.png` through `/balls/ball-15.png`

Development still serves the historical experiment pages, Three.js tree and selected physics modules. Preview serves only the runtime allowlist. Production output no longer copies `play-pool-3d`, `node_modules/three`, experiment docs, screenshots, Python scripts or the physics source tree.

Historical experiments remain in `FrontEnd/experiments/`.

Client `sessionStorage` flags on the older experiment pages are not a security boundary. Those pages are a development convenience and are no longer part of the production asset set.

### Isolated production build

Command:

```text
cd FrontEnd
npx vite build --outDir .tmp-foundation-correction
```

This isolated output is verification only. It is not the committed `dist/` tree.

Isolated result on 24 December 2026:

- Build succeeded in 46.28s
- 467 files, 52,137,184 bytes, 49.72 MB
- Runtime 3D assets present: `table.glb` (5,254,176 bytes), `resin.png`, 7 maps, 15 ball prints. Those 3D runtime files total 8.15 MB.
- Absent: `play-pool-3d/`, `three/`, `physics/`, experiment Python, experiment screenshots, `eightball.html`

The remaining HTML and a few README files in that isolated tree belong to the rest of the hub application, such as arcade and dues-tracker pages. They are not the Play Pool 3D experiment.

The working `FrontEnd/dist/` directory still contains the earlier 180.74 MB output, including `play-pool-3d`, `three` and `physics` copies. That tree was not replaced in this correction phase and must not be treated as the corrected production inventory.

## H2 · English visualization

Authoritative control mapping remains:

- `englishFromControl`: 0° right, 90° draw, 180° left, 270° follow
- Side Cue / coach face: `tipFromCoachEnglish`, `tipX` right, `tipY` follow

`tipFromCoachEnglish` previously treated direction `0` as missing because of `Number(0) || 90`. Direction `0` now stays right English.

Integrated 3D uses `roomTipFromEnglish` and `roomCueTipOffset`. Shot physics and spin behavior were not changed.

Live admin 8-ball Side Cue values on 24 December 2026:

| Selection | english | direction |
|---|---:|---:|
| Center | 0 | 90 |
| Right | 0.653 | 0 |
| Left | 0.653 | 180 |
| Follow | 0.653 | 270 |
| Draw | 0.653 | 90 |
| Right-follow | 0.693 | 315 |
| Left-draw | 0.693 | 135 |

Those live values were then converted with the same functions the 3D stick uses. Right English offset to shooter-right, follow above the ball and draw below it. Automated tests also check several aim headings. Cursor browser screenshots were not used.

## H3 · Renderer regression protection

New files:

- `src/components/tenball/architecture/tests/renderer.architecture.test.js`
- `src/components/tenball/architecture/tests/renderer.browser.test.js`
- `src/components/tenball/architecture/tests/renderer.browser.py`

Architecture coverage includes tip conversion, projection immutability, GameSession identity, ghost markers, six pocket selections, overhead and Table-camera ball selection, ball-in-hand felt coordinates, buffer math, Eco adaptation, guide reuse and production wiring.

The browser suite starts its own Vite server on a free port and does not depend on an already-running Play Pool process. Default engine is Microsoft Edge. It checks public gating, lab redirect, Balanced refine, guide reuse, context loss and remount recovery on a fresh canvas.

These renderer tests are integration guards. They do not replace the GameSession, physics or multiplayer suites. Shared engine compatibility is not treated as proof of every integrated 3D gameplay path.

### Cross-browser and parity-server prerequisites

Existing suites, not the new renderer browser test, still require:

1. Python Playwright: `pip install playwright` and `playwright install msedge firefox webkit`
2. Microsoft Edge, Firefox and WebKit binaries
3. The experiment parity server at `http://127.0.0.1:8362/`, serving `rack-seed.html`

`shot.crossRuntime.test.js` and `rack.seedParity.test.js` open that already-running loopback server. They fail if it is down. Start it from `FrontEnd/experiments/play-pool-3d/` with `python server.py`.

The new renderer browser test starts Vite itself. To run it:

```text
cd FrontEnd
node --test src/components/tenball/architecture/tests/renderer.architecture.test.js src/components/tenball/architecture/tests/renderer.browser.test.js
```

Firefox and WebKit launched successfully in this environment. The renderer browser test defaults to Edge. Firefox and WebKit remain available follow-up engines for that check; they are already required by the older shot and rack parity suites.

## M1 · Renderer availability

Classic was removed from the experimental Enhanced / 3D selector because the product owner asked for Enhanced as the default table and said Classic was not needed on that switcher. Classic remains:

- a hidden fallback if Enhanced WebGL fails
- the compact Side Cue phone felt
- an optional lab mode when Play Pool admin setting `allowClassicGraphics` is enabled

The public graphics selector was not redesigned. Classic is still in the live game and can be exercised against the same GameSession through that controlled admin setting.

## M2 · Ghost-ball and trajectory consistency

When aim is locked, the 3D ghost / first-contact ring uses the cue-ball collision point from the existing `predictAllBallTrajectories` output. That includes supported cushion-first shots, because the first cue collision point is the predicted contact, not a second geometric engine.

If prediction has no contact, no marker is drawn. The 3D view does not invent a ghost ball.

Limitation: the marker is shown only from locked-aim prediction. Unlocked aiming does not draw a contradictory contact mark.

## M3 · Multiplayer scope

Integrated 3D multiplayer was not implemented.

The existing multiplayer regression suite still passes. `OnlinePrivateLobby.jsx` mounts `SimplePoolGame` without `allowRoomRenderer`, so normal online play does not open the 3D renderer. Mixed-renderer multiplayer remains a separate milestone.

## M4 · Adaptive resolution

The integrated loop previously called `quality.active()` on every animation frame, so stationary refinement never ran. Scene activity is now a 240 ms window after aim, camera, quality or ball-motion changes. Idle frames call `quality.refine()`.

Eco adaptation now counts motion samples instead of `frames.length % 48`, which stopped working after the frame-time buffer capped at 90.

Live drawing buffers on 24 December 2026, Balanced, after settle:

| Viewport | CSS canvas | Drawing buffer | Ratio |
|---|---|---|---|
| Desktop admin 8-ball | 420 × 290 | 630 × 435 | 1.50 |
| Phone 390 × 844, DPR 2 | 382 × 263 | 1146 × 789 | 3.00 |

Phone ratio 3.00 is DPR 2 × Balanced still 1.50. During an earlier shot in this correction phase, the motion buffer matched the CSS size.

Cursor-browser FPS was not reliable in the final pass because the tab did not have focus. Earlier focused measurements remained about 30 fps / 33.5 ms, which is the Cursor browser cadence, not a GPU benchmark.

## M5 · Guide geometry efficiency

Cue and object guide lines keep persistent buffers. Unchanged point lists do not rebuild. Marker rings rebuild only when marker inputs change. Tests confirm repeated identical updates do not increase the rebuild count.

Idle 3D frames skip render after refinement unless the camera, cue, balls or input are active.

## M6 · Resource lifecycle and recovery

`roomScene.setup()` disposes a partial renderer if later loading fails. `dispose()` traverses scene geometry, materials and maps, then releases the probe, shadow target, sphere, listeners owned by the view, animation loop and WebGL context.

If the first 3D load fails, Play Pool remounts `RoomTableView` once with a new canvas, then shows Retry 3D. Recovery after `forceContextLoss()` requires a new canvas; the production remount path does that.

Keep-alive remains: after the first 3D visit, Enhanced and 3D can hold two WebGL contexts until the match ends. That is a measured tradeoff, not a claimed leak.

Measured cleanup on 24 December 2026: leaving the match dropped canvases from 5 to 0 and cleared the session runtime hook. JS heap during the live 3D match was about 241 MB. No leak is claimed from that single sample.

In-flight texture and GLTF downloads are discarded and disposed after unmount; they are not aborted at the network layer.

## Validation recorded on 24 December 2026

| Check | Result |
|---|---|
| `npm run test:play-pool` | 595 passed, 0 failed, 54 files |
| `npm test` in `FrontEnd/services/play-pool-mp` | 73 passed, 0 failed, 14 suites |
| Renderer architecture tests | Passed, including left-draw, Table-camera ball selection and quality wiring |
| Renderer browser test | Passed on Edge; own Vite server; refine, reuse, dispose and remount recovery |
| Isolated production build | Passed in 46.28s. 467 files / 49.72 MB. Runtime 3D assets present. Experiment trees absent. |
| Working `dist/` | Still 1866 files / 180.74 MB with old experimental copies; not the corrected inventory |
| Enhanced default | Admin `#/play-pool` 8-ball opened Enhanced. Selector showed Enhanced / 3D. Classic absent. |
| Renderer switching | Same match switched Enhanced → 3D → Enhanced → 3D. Session id `sess_1798107888928_3i3jhek`. Score `0 – 0`. |
| Classic compact fallback | 390 × 844 Enhanced/Classic path painted the Classic canvas and unmounted Enhanced. |
| Phone 3D | 3D remained available on the compact viewport. |
| Leave match | Canvases 0, runtime gone. |
| Public exclusion | Browser test confirmed a logged-out `#/play-pool` has no Play 3D links or lab selector. `#/play-pool/renderers` redirected. |
| Parity server | `http://127.0.0.1:8362/` returned HTTP 200. Shot and rack parity suites passed. |
| Firefox / WebKit | Playwright launch succeeded. |

### Integrated gameplay versus engine compatibility

| Area | Status |
|---|---|
| Shared GameSession / physics / rules suites | Passed. This is engine compatibility. |
| Integrated 3D 8-ball load, switch, lock aim, English selection, idle refine | Checked live in this correction phase. |
| Integrated 3D called-shot play, scratch ball-in-hand, completion | Not re-run as a full play pass. |
| 9-ball / 10-ball / One Pocket / Straight Pool 3D play | Not play-tested in this correction phase. |
| Online 3D | Not wired and not play-tested. |
| Save / resume / replay in 3D | Not tested. |

## Changed files for this correction

Uncommitted source:

- `scripts/playPool3dStaticPlugin.js`
- `src/components/tenball/SimplePoolGame.jsx`
- `src/components/tenball/coach/shotCoach.js`
- `src/components/tenball/renderers/RendererLabControls.jsx`
- `src/components/tenball/renderers/RoomTableView.jsx`
- `src/components/tenball/renderers/RoomTableView.module.css`
- `src/components/tenball/renderers/roomCamera.js`
- `src/components/tenball/renderers/roomGuides.js`
- `src/components/tenball/renderers/roomProjection.js`
- `src/components/tenball/renderers/roomQuality.js`
- `src/components/tenball/renderers/roomScene.js`
- `src/components/tenball/renderers/roomTip.js` (new)
- `src/components/tenball/renderers/roomGhost.js` (new)
- `src/components/tenball/architecture/tests/renderer.architecture.test.js` (new)
- `src/components/tenball/architecture/tests/renderer.browser.test.js` (new)
- `src/components/tenball/architecture/tests/renderer.browser.py` (new)

Also still uncommitted from the earlier foundation follow-up:

- `src/components/tenball/GameModeSelector.jsx`
- `src/components/tenball/enhanced/EnhancedTableView.jsx`
- `src/components/tenball/enhanced/EnhancedTableView.module.css`

## Already on frontend HEAD

`main` at `bdaf6ba99` (`D`, 23 December 2026) already tracks `origin/main` and already contains the Phase 3 renderer implementation, including:

- `src/App.jsx`
- `src/components/TenBallTutorial.jsx`
- `src/components/tenball/SimplePoolGame.jsx`
- `src/components/tenball/renderers/*` as of that commit
- `scripts/playPool3dStaticPlugin.js`
- committed `dist/` 3D assets and earlier experiment copies

Because GitHub `main` deploys through Render, that earlier renderer work may already have reached production. This correction phase did not push. Do not treat a later push as a harmless backup.

## Proposed commit manifest

Do not commit unless the product owner asks.

Include only source, tests and documentation for the foundation follow-up and this correction. Exclude:

- `FrontEnd/dist/`
- `FrontEnd/.tmp-foundation-correction/`
- browser binaries
- temporary reports
- parent submodule pointer changes
- unrelated frontend or parent-workspace files

## Unresolved limitations

- Public 3D release is not approved.
- Integrated 3D still needs a dedicated play pass for called shots, scratch ball-in-hand, completion, other disciplines, save/resume and replay.
- Mixed-renderer multiplayer is deferred.
- Keep-alive switching can hold two WebGL contexts.
- Production `roomScene.js` still imports experiment `print.js` and `studio.js`.
- Working `dist/` still contains the old experimental copies until a later approved production build.
- Compact phones still use Classic when 3D is not selected.
- Cursor browser screenshots were not used.

## Recommended next step

Accept the corrected foundation for continued admin-only development. Do not push until the product owner reviews the commit manifest and decides whether `main` should move, knowing Render deploys that branch.

The next approved phase should be integrated play verification, not another architecture rewrite.
