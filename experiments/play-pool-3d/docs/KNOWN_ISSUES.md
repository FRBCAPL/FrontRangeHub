# Known issues

## Usability concerns reported by the operator

- Overhead table sizing when the overhead view is rotated. The overhead camera fits the bounding rectangle of the rotated table, which grows at diagonal headings. Integrated Play Pool now opens Table and Overhead square to the rails; right-drag can still rotate Overhead.
- Aiming and ball-path guides need continued refinement. No specific guide defect was identified in this request.

## Rendering and presentation

- During active aim changes, Balanced renders at native resolution. The 150% image appears after input stops.
- Distant balls in Cue view can have unreadable numbers.
- Jaw rebounds near rendered pocket cutouts can disagree with the visible openings, because physics uses straight boundaries and pocket acceptance tests.
- The cue shaft can intersect rails on difficult shots.
- Jump and cue elevation are not simulated.
- The reflection is fixed and omits moving balls.
- Very close zoom and narrow windows can crop equipment.
- Audio is synthesized.
- Practice-room mobile performance was unmeasured in the earlier Edge review. Integrated Play Pool 3D phone timing is recorded in [PERFORMANCE.md](PERFORMANCE.md) and is the Cursor browser cadence, not a dedicated GPU benchmark.
- Eco on a device pixel ratio of 2 does not use the additional device pixels.

## Admin 3D renderer lab

- Admin Play Pool and `#/play-pool/renderers` can switch Enhanced and 3D. Classic stays a hidden fallback if Enhanced WebGL fails, and on compact Side Cue phones. Classic can also be shown on the lab selector when admin setting `allowClassicGraphics` is enabled. `#/play-pool/3d/game` is the older experiment, not the production Play Pool table.
- Severity high: integrated 3D still needs a dedicated play pass for called shots, scratch ball-in-hand, game completion, 10-ball, One Pocket, Straight Pool, online play, save/resume and replay. 9-ball was load-checked only.
- Severity medium: after the first 3D visit, Enhanced and 3D can hold two WebGL contexts until the match ends.
- Severity medium: production `roomScene.js` imports experiment `print.js` and `studio.js`.
- Severity medium: the current working `FrontEnd/dist/` still contains the earlier experimental copies. The corrected production allowlist was verified with an isolated build, not by replacing `dist/`.
- Integrated 3D online play is not wired. `OnlinePrivateLobby` mounts `SimplePoolGame` without the room renderer.
- A completed integrated 3D break can settle, including an illegal-break decision. Kitchen placement was checked. Scratch ball-in-hand was not re-run in the foundation pass.
- Production 8-ball still has no collision, cushion or pocket audio.
- Integrated 3D Balanced Table measured 30.0 fps in the Cursor browser on 23 December 2026. That browser held a 30 Hz cadence. This is not a dedicated GPU benchmark.
- On 24 December 2026, settled Balanced buffers were 630 × 435 on a 420 × 290 desktop canvas and 1146 × 789 on a 382 × 263 phone canvas.
- Cursor browser screenshots timed out during foundation checks.
- Existing shot and rack parity tests still need `http://127.0.0.1:8362/` plus Playwright Edge, Firefox and WebKit. The new renderer browser test starts its own Vite server and defaults to Edge.

Correction details: [CORRECTION_REPORT.md](CORRECTION_REPORT.md).

## Game integration gaps

- The practice room does not use GameSession or 8-ball rules. It remains a separate practice experience.
- The practice room and guide forecast use the Stroke Lab strike resolver. On the experimental 8-ball page, submitted shots use zero timing and power offsets, where Stroke Lab and `shipping-local` matched.
- The experimental 8-ball page advances live physics only through the session animation scheduler.
- The experimental server now exposes the session and rules modules read-only.
- Session-page limitations are listed in [PHASE2_INTEGRATION.md](PHASE2_INTEGRATION.md#known-limitations), including selector-based calls, absent collision sounds, the cumulative settled-shot count after Next game, and one intermittent loading failure.

Details are in [ARCHITECTURE.md](ARCHITECTURE.md).
