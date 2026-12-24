# Development roadmap

Phase 2, GameSession integration, is implemented on http://127.0.0.1:8362/eightball.html. See [PHASE2_INTEGRATION.md](PHASE2_INTEGRATION.md).

Phase 3 is implemented as an admin-only renderer lab. Enhanced is the player default. Classic is a hidden fallback. 3D shares the existing Play Pool interface. See [PHASE3_INTERFACE.md](PHASE3_INTERFACE.md) and [FOUNDATION_ACCEPTANCE.md](FOUNDATION_ACCEPTANCE.md).

The product owner approved the current integrated 3D direction as a foundation on 23 December 2026. Independent review on 24 December 2026 returned CONDITIONAL PASS. Correction results are in [CORRECTION_REPORT.md](CORRECTION_REPORT.md). The recommended next phase is approved play verification of calls, fouls, ball in hand, completion, other disciplines, CPU, save/resume and replay. Integrated 3D multiplayer remains a later milestone. Public release is not approved. Do not continue developing the experimental match panel as the game interface.

The following section records the phase as it was proposed.

## Milestone

A complete local two-player game of 8-ball in the 3D presentation, using the existing GameSession and 8-ball rules.

## Proposed next phase: connect one 3D shot to GameSession

Build a separate experimental 8-ball page inside `FrontEnd/experiments/play-pool-3d/`, and leave the current practice room at `/` unchanged.

Scope:

1. Make the existing GameSession, rules and local session runtime loadable by the experimental page, without editing production files.
2. Start a local 8-ball session with two human players.
3. Draw the session's ball positions with the existing 3D scene.
4. Submit one shot from the existing 3D aiming, spin and stroke controls as a GameSession shot intent.
5. Advance the shot only through the session animation scheduler.
6. Display the session's settled ball positions, current shooter, 8-ball groups, foul or ball-in-hand state, and pending decision.
7. Compare the resulting ball positions and rules outcome with Play Pool Classic for the same intent.

Acceptance checks:

- The practice room still behaves as before.
- The 3D 8-ball page has one physics driver.
- Final positions match the session result.
- Turn changes, group assignment, fouls and ball in hand follow the session.
- Production files and physics remain unchanged.
- Strike behavior differences between Stroke Lab and `shipping-local` are measured and reported before choosing the game's strike behavior.

## Recommended next phase

Operator review of shooting feel on the experimental page, followed by a decision on the future 3D strike policy. Then complete local two-player 8-ball presentation: direct called-shot selection, clearer foul and turn messages, collision sounds, a shot count for the current game, and checks of spotting and 8-ball outcomes.

## Following phases, after the connection is accepted

1. Complete local two-player 8-ball presentation and remaining interaction checks: called shots, ball-in-hand placement, illegal-break decision, spotting, game completion, rematch and match score.
2. Address overhead sizing when rotated and guide refinement, if approved.
3. Add the CPU opponent through the existing AI adapter.
4. Add other disciplines through the same session.
5. Add save, resume and replay through existing session persistence.
6. Add multiplayer through the existing remote session authority.
7. Add tutorials and progression using shared session behavior.

Each phase requires approval before implementation.
