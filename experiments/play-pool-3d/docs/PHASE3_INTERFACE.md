# Phase 3: Existing interface integration

Date: 22 December 2026. Agent: Cursor.

## Approved direction

The product owner approved a change in direction:

**Upgrade the playing environment without replacing the established Play Pool interface.**

Classic, Enhanced and 3D are graphics modes of the same game. The production Play Pool interface is the design reference. The 3D experiment is the rendering reference.

The experimental 3D pages remain available:

- Practice room: http://127.0.0.1:8362/
- Experimental 8-ball: http://127.0.0.1:8362/eightball.html
- Admin entry from Play Pool: http://localhost:5173/#/play-pool/3d and http://localhost:5173/#/play-pool/3d/game

Admin renderer lab: http://localhost:5173/#/play-pool/renderers

## Implementation

The product owner approved the renderer extraction. One `SimplePoolGame` remains the game. Classic and Enhanced keep the previous canvas mapping. The 3D room is a third renderer used only when the admin lab route sets `allowRoomRenderer`.

Renderer modules live in `FrontEnd/src/components/tenball/renderers/`:

- `canvasTablePoint.js` — Classic and Enhanced pointer mapping
- `RoomTableView.jsx` — lazy WebGL host, sync, cameras, quality, cleanup
- `roomScene.js` — approved 3D table, room, balls and cue
- `roomCamera.js`, `roomQuality.js`, `roomGuides.js`, `roomProjection.js`, `roomModel.js`
- `RendererLabControls.jsx` — Enhanced / 3D, cameras and quality

The existing scoreboard, tracker, Side Cue, Lock Aim, coach, game menu and completion chrome stay in `SimplePoolGame`. The experimental match panel was not imported.

Pointer events still land on the production canvas. In 3D they are converted by camera raycast: ball meshes first, then the felt plane, with pocket hits mapped back to the production call points.

Switching Enhanced and 3D does not remount `GameSession`. After the first 3D visit, the room stays mounted and hidden so Enhanced can return to 3D without rebuilding WebGL. Enhanced stays the default table. Classic remains only as a hidden fallback if Enhanced WebGL fails.

Public `#/play-pool` shows Enhanced / 3D only for a signed-in admin. `#/play-pool/renderers` starts the same game in 3D and redirects non-admins to `#/play-pool`. If the 3D room fails to load, Play Pool retries once, then stays in 3D and shows the error with Retry 3D.

Physics, rules, `shipping-local`, session authority, multiplayer, XP and save/replay were not changed.

## Validation recorded on 22 December 2026

Checked in the local admin lab at `#/play-pool/renderers`:

- Enhanced remained the default table after an 8-ball match started.
- Classic, Enhanced and 3D switched on the same match. The score stayed `0 – 0`.
- 3D loaded the room, table, balls, cue, kitchen mark and production aim guides.
- Overhead, Table, Cue and Orbit controls changed the active camera. WebGL stayed alive.
- The lab controls sit above the table row, outside the Side Cue grid.
- Public `#/play-pool` opened a match with no Classic / Enhanced / 3D lab selector.
- `#/play-pool/3d` and `#/play-pool/3d/game` still opened as admin-only pages.
- Practice room `http://127.0.0.1:8362/` and Vite copies of the practice and eight-ball pages returned HTTP 200.
- `npm run test:play-pool`: 568 passed, 0 failed.
- Multiplayer `npm test` in `FrontEnd/services/play-pool-mp`: 73 passed, 0 failed.

Not verified in this pass:

- A completed 3D shot, called-shot placement, foul, ball in hand, group assignment or game completion.
- Collision audio. Production 8-ball still has no collision, cushion or pocket sounds.
- Frame-time or mobile performance.
- A full desktop and mobile screenshot set. Browser screenshots timed out or cropped during the later checks.

## Remaining limitations

- 3D is admin-lab only.
- Production 8-ball audio was not added.
- 3D call, kitchen and coaching marks are drawn in the room. Kitchen placement was later checked. Called-shot play still needs a dedicated pass.
- Right-drag orbit and unlocked wheel zoom exist only in the 3D lab view.
- Foundation validation on 23 December 2026 is recorded in [FOUNDATION_ACCEPTANCE.md](FOUNDATION_ACCEPTANCE.md).
- Foundation correction on 24 December 2026 is recorded in [CORRECTION_REPORT.md](CORRECTION_REPORT.md).

## Earlier stop

The first Phase 3 pass stopped before production edits because aiming, calls and overlays were tied to the overhead canvas. That inspection is preserved in the 22 December handoff entry. Implementation started only after the extraction was approved.
