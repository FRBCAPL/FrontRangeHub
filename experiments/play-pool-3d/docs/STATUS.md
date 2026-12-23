# Development status

Updated 22 December 2026.

## Playable state

The practice room at http://127.0.0.1:8362/ is the latest playable 3D prototype. The server returned HTTP 200 during this review.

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

## Not implemented in 3D

- Final choice of the 3D strike policy, pending operator approval.
- Direct selection of a called ball or pocket by clicking the table. Calls currently use panel selectors.
- Collision sounds on the session page.
- Spotting presentation has not been separately checked.
- CPU opponent.
- Multiplayer.
- Save, resume and replay.
- Tutorials and progression.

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

Phase 3 extraction was approved and implemented as an admin-only renderer lab at http://localhost:5173/#/play-pool/renderers. Classic, Enhanced and 3D share one `SimplePoolGame`. Public play does not expose 3D. See [PHASE3_INTERFACE.md](PHASE3_INTERFACE.md).

A completed 3D shot, called shot, foul, ball in hand and game completion have not been verified. Production 8-ball still has no collision audio.

## Working tree

Phase 3 changed production renderer files under `FrontEnd/src/` and the 3D documentation. Nothing was committed, pushed or deployed.
