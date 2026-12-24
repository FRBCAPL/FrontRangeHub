# Approved decisions

## Established decisions

1. Candidate D is the equipment used by the practice room. Its current appearance is accepted.
2. The 3D renderer remains Three.js and WebGL.
3. Production physics is reused and remains unchanged.
4. Production gameplay remains unchanged by experimental 3D work.
5. The practice room and earlier equipment experiments are preserved.
6. The current artistic direction is accepted. Further photorealism experiments are deferred.
7. Settled Balanced views use 150% resolution. Interactive aiming and ball movement on Balanced remain at 100%.
8. Balanced movement does not reduce below 100% during slow shots.
9. Codex's earlier clarity changes remain: multisampling, generated ball prints, ball geometry detail and anisotropy by preset.

## Direction stated by the operator, pending implementation approval

- Move toward Play Pool 3D as a fully playable game.
- The next milestone is a complete local two-player game of 8-ball.
- Play Pool Classic and Play Pool 3D should share one authoritative GameSession, including physics, rules, CPU opponents, multiplayer, progression, and save and replay.
- Avoid two independent game engines.

The shared architecture matches the production Classic implementation, where GameSession is authoritative.

## Phase 2 decisions

- The operator approved the first experimental GameSession-powered 3D local 8-ball experience.
- The experimental game is a separate page, `/eightball.html`. The practice room at `/` remains available.
- The shooting controls and feel of the practice room are preserved.
- `shipping-local` is the authoritative baseline for the initial integration.
- The future 3D strike policy must not be permanently selected or redesigned without operator approval.
- GameSession remains the sole gameplay authority.

## Phase 3 decisions

- The product owner rejected the experimental interface redesign.
- The existing Play Pool interface is the design reference. The 3D experiment is the rendering reference.
- Classic and 3D should become graphics modes of the same game, sharing GameSession, rules and interface.
- The product owner later approved the renderer extraction. Classic, Enhanced and 3D are admin-lab graphics modes of one `SimplePoolGame`. See [PHASE3_INTERFACE.md](PHASE3_INTERFACE.md).
- Enhanced is the player default. Classic is no longer offered on the admin 3D switcher. Classic remains a hidden fallback if Enhanced WebGL fails, and on compact Side Cue phones.
- After the first 3D visit, Enhanced and 3D stay mounted and hidden across switches so the match can return to 3D without rebuilding WebGL.

## Foundation approval

- On 23 December 2026 the product owner approved the current integrated 3D visual and gameplay direction as a foundation for continued development.
- That approval does not authorize a public 3D release, a visual redesign, or gameplay-authority changes.
- The acceptance baseline is [FOUNDATION_ACCEPTANCE.md](FOUNDATION_ACCEPTANCE.md).
- On 24 December 2026 the Codex review returned CONDITIONAL PASS. The product owner approved keeping the architecture and correcting the identified defects. Classic stays off the default Enhanced / 3D selector. Integrated 3D multiplayer stays deferred. See [CORRECTION_REPORT.md](CORRECTION_REPORT.md).

## Decisions still needed

- Which strike policy the final 3D game should use.
- Whether called shots should later be selected by clicking a ball and pocket.
- Whether overhead sizing and guide refinements should be addressed.
