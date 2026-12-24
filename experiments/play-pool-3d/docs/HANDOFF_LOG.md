# Agent handoff log

## 22 December 2026 · Codex

Developed the experimental 3D practice room, equipment studies, aiming guides and an earlier clarity pass. Codex reached its usage limit.

Earlier records: [../README.md](../README.md), [../GUIDES.md](../GUIDES.md), [../clarity/REPORT.md](../clarity/REPORT.md).

## 22 December 2026 · Cursor · clarity handoff

- Inspected the practice room and clarity results.
- Changed `quality.js` so settled Balanced views use 150% resolution.
- Kept interactive aiming and movement at 100% on Balanced.
- Disabled Balanced movement reduction below 100%.
- Created the initial continuity documents in the experiment root.
- Existing practice-room checks passed.
- No commit, push or deployment.

## 22 December 2026 · Cursor · architecture review

- Inspected the 3D practice room and production GameSession, rules, adapters, presentation bridge, persistence and multiplayer command path.
- Confirmed that the 3D practice room uses production physics directly and does not use GameSession.
- Confirmed that production Classic local play uses the GameSession runtime.
- Identified integration issues, including separate physics drivers and different strike-resolution policies.
- Created this central documentation directory.
- Proposed connecting one 3D shot to a local 8-ball GameSession as the next phase, awaiting approval.
- Changed documentation only. Runtime code, production gameplay and physics were unchanged.
- No commit, push or deployment.

## 22 December 2026 · Cursor · Phase 2 GameSession integration

- Implemented the experimental local two-player 8-ball page at http://127.0.0.1:8362/eightball.html.
- Connected it to the production local session runtime. GameSession is authoritative for gameplay, and its presentation bridge advances live physics.
- Used `shipping-local` as the initial strike policy.
- Compared `shipping-local` with the Stroke Lab resolver. They matched for the zero timing and power offsets submitted by the 3D controls, and differed when timing offsets were nonzero.
- Seven shot scenarios matched a production session reference in the browser, including camera changes during a shot.
- Checked illegal-break decisions, ball-in-hand placement, a called shot with group assignment, a completed match and Next game.
- Practice-room checks passed. Production regression tests: 564 passed, 0 failed.
- Production source files were unchanged.
- Full report: [PHASE2_INTEGRATION.md](PHASE2_INTEGRATION.md).
- No commit, push or deployment.

## 22 December 2026 · Cursor · Phase 3 interface inspection

- Inspected the production Play Pool interface and the 3D experiment.
- Confirmed the product direction: keep the existing Play Pool interface and use the 3D room as the playing environment.
- Found that production aiming, calls, placement and aim overlays are tied to a fixed overhead canvas in `SimplePoolGame.jsx`.
- Stopped before changing production code or duplicating the game component, as required by the Phase 3 boundary.
- Recorded the proposed renderer extraction in [PHASE3_INTERFACE.md](PHASE3_INTERFACE.md).
- Practice room, experimental 8-ball page and production Classic/Enhanced game were left in place.
- No commit, push or deployment.

## 22 December 2026 · Cursor · Phase 3 renderer lab

- Implemented the approved renderer extraction. Classic, Enhanced and 3D are interchangeable views of one `SimplePoolGame` / `GameSession`.
- Added an admin-only lab at http://localhost:5173/#/play-pool/renderers. Public `#/play-pool` does not show the 3D selector.
- Reused the existing Play Pool interface and the 3D room. The experimental match panel was not imported.
- Checked renderer switching, 3D cameras, public-route exclusion, and that the earlier 3D pages still load.
- Play Pool frontend suite: 568 passed, 0 failed. Multiplayer suite: 73 passed, 0 failed.
- Did not verify a completed 3D shot, called shot, foul, ball in hand or game completion. Production 8-ball still has no collision audio.
- Details: [PHASE3_INTERFACE.md](PHASE3_INTERFACE.md).
- No commit, push or deployment.

## 23 December 2026 · Cursor · Enhanced / 3D switching

- Kept Enhanced as the player default.
- Removed Classic from the admin switcher. Classic remains a hidden fallback if Enhanced WebGL fails, and on compact Side Cue phones.
- Kept Enhanced and 3D mounted after the first 3D visit so switching back to 3D does not rebuild WebGL.
- Tightened 3D table fill, locked-aim ghost mark and kitchen drag if the pointer leaves the felt.
- Confirmed an admin 8-ball match could switch Enhanced → 3D → Enhanced → 3D with the score unchanged.
- No commit, push or deployment.

## 23 December 2026 · Cursor · foundation acceptance preparation

- The product owner approved the current integrated 3D direction as a foundation for continued development.
- Recorded the renderer architecture, shared GameSession path, switching, projection and resource management.
- Play Pool suite: 568 passed, 0 failed. Multiplayer suite: 73 passed, 0 failed. Production build succeeded.
- Checked Enhanced default, Classic compact fallback, renderer switching, 3D cleanup, desktop and phone viewports, and 8-ball / 9-ball 3D load.
- Did not play-test called shots, other disciplines beyond 9-ball load, online 3D, save/resume or replay.
- Public play still hides the experimental 3D renderer.
- Full report: [FOUNDATION_ACCEPTANCE.md](FOUNDATION_ACCEPTANCE.md).
- No commit, push or deployment.

## 24 December 2026 · Cursor · foundation correction

- Independent Codex review returned CONDITIONAL PASS. Architecture, physics and the familiar Play Pool interface stayed in place.
- Isolated production assets to the runtime allowlist. Corrected 3D English visualization, ghost-ball markers, stationary resolution, Eco sampling, guide reuse and renderer cleanup.
- Added renderer architecture and browser tests. Play Pool suite: 595 passed, 0 failed. Multiplayer suite: 73 passed, 0 failed.
- Documented Classic selector behavior, multiplayer deferral, Firefox / WebKit / 8362 prerequisites, and the HEAD versus uncommitted inventory.
- Did not implement integrated 3D multiplayer, commit, push or deploy.
- Full report: [CORRECTION_REPORT.md](CORRECTION_REPORT.md).

## Next agent

Read [README.md](README.md), [FOUNDATION_ACCEPTANCE.md](FOUNDATION_ACCEPTANCE.md), [CORRECTION_REPORT.md](CORRECTION_REPORT.md), [PHASE3_INTERFACE.md](PHASE3_INTERFACE.md) and [ROADMAP.md](ROADMAP.md). The current 3D direction is an approved foundation, not a public release. Reproduce the correction checks before changing renderer code. Add the next handoff entry here. Do not push `main` without product-owner approval; Render deploys that branch.