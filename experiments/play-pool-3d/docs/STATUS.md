# Development status

Updated 24 December 2026.

## Playable state

Production Play Pool 3D is an admin-only renderer on the existing game at http://localhost:5173/#/play-pool/renderers. The practice room at http://127.0.0.1:8362/ remains the earlier playable prototype. The practice-room server returned HTTP 200 during the earlier review.

The operator is generally pleased with equipment appearance, aiming controls, stroke mechanics, ball movement, behind-the-cue shooting, camera transitions and the recent visual clarity improvements.

## Implemented in the practice room

- 3D table, cue, balls and training room.
- Overhead, Table, Cue and Orbit cameras with transitions.
- Click and drag aiming, arrow-key adjustment and spin selection.
- Slider shots and manual stroke-pad shots.
- Ball movement from the production physics engine.
- Guide levels with worker predictions.
- Cue-ball placement, including placement after a scratch.
- Single-ball drill, reset and re-rack.
- Quality presets and settled-view supersampling.
- Synthesized impact sounds.

Checks recorded after the clarity pass passed for scratch recovery, repeat play, physics parity, camera behavior, guide alignment, overhead heading, placement, spin, stroke cancellation and manual strokes. See [HANDOFF_LOG.md](HANDOFF_LOG.md).

## Experimental GameSession 8-ball

http://127.0.0.1:8362/eightball.html connects the existing 3D presentation to the production local GameSession runtime for two human players. GameSession controls ball positions, shots, physics, turns, rules, fouls, ball in hand, groups, decisions and outcomes. The initial strike policy is `shipping-local`.

Details, test results and limitations: [PHASE2_INTEGRATION.md](PHASE2_INTEGRATION.md).

## Not implemented in the experimental 3D pages

These gaps refer to the practice room and experimental session pages. Production integrated 3D status is in [FOUNDATION_ACCEPTANCE.md](FOUNDATION_ACCEPTANCE.md).

- Final choice of the experimental 3D strike policy, pending operator approval.
- Direct selection of a called ball or pocket by clicking the experimental page. Calls currently use panel selectors.
- Collision sounds on the session page.
- Spotting presentation has not been separately checked.
- CPU opponent on the experimental pages.
- Multiplayer on the experimental pages.
- Save, resume and replay on the experimental pages.
- Tutorials and progression on the experimental pages.

## Requirements for a complete local two-player 8-ball game

The production session and 8-ball rules already contain the game logic. The 3D presentation still needs to:

1. Create a local 8-ball session for two human players through the existing local session runtime.
2. Display the session's rack and ball positions.
3. Convert the existing 3D aim, power and spin into a session shot intent.
4. Let the session advance the shot and settle the rules.
5. Show whose turn it is, assigned groups and remaining balls.
6. Support calling the ball and pocket where the 8-ball rules require a call.
7. Apply ball in hand through session placement commands and show legal placement.
8. Present fouls and the illegal-break re-rack decision.
9. Show the winner and allow another game.
10. Keep the existing practice room available unchanged.

## Approval status

Phase 2, the first experimental GameSession integration, has been implemented.

Phase 3 extraction was approved and implemented as an admin-only renderer lab at http://localhost:5173/#/play-pool/renderers. Enhanced is the player default. Classic remains a hidden fallback. Public play does not expose 3D. See [PHASE3_INTERFACE.md](PHASE3_INTERFACE.md).

On 23 December 2026 the product owner approved the current integrated 3D visual and gameplay direction as a foundation for continued development. Independent review should start from [FOUNDATION_ACCEPTANCE.md](FOUNDATION_ACCEPTANCE.md).

On 24 December 2026 the independent Codex review returned CONDITIONAL PASS. The architecture stayed in place. Correction results are in [CORRECTION_REPORT.md](CORRECTION_REPORT.md).

Integrated 3D has loaded 8-ball and 9-ball, switched renderers during an active 8-ball match, locked aim and placed the cue in the kitchen. Called shots, other disciplines, online play, save/resume and replay have not been play-tested with the integrated 3D renderer. Production 8-ball still has no collision audio.

## Working tree

Phase 3 renderer files are already on `main` at `bdaf6ba99`, which matches `origin/main`. The uncommitted follow-up includes keep-alive switching, this foundation baseline and the 24 December correction. Nothing from this work was committed, pushed or deployed.
