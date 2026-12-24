# Development instructions · Play Pool 3D

## Start here

Read [README.md](README.md), then [FOUNDATION_ACCEPTANCE.md](FOUNDATION_ACCEPTANCE.md), [STATUS.md](STATUS.md), [ARCHITECTURE.md](ARCHITECTURE.md), [DECISIONS.md](DECISIONS.md), [ROADMAP.md](ROADMAP.md) and [HANDOFF_LOG.md](HANDOFF_LOG.md).

## Boundaries currently in force

- The 3D work is experimental.
- Preserve the practice room and its accepted aiming, stroke, ball movement, behind-the-cue shooting, camera transitions, equipment appearance and clarity behavior.
- Preserve earlier experiments under `FrontEnd/experiments/hero-table/`.
- Do not rewrite the existing 3D experiment.
- Do not change production physics, rules, session authority, multiplayer, XP or save/replay.
- Do not change the existing physics engine in `FrontEnd/src/components/tenball/engine/poolPhysics.js`.
- Keep Three.js.
- Phase 3 renderer extraction is approved and implemented on the admin lab route. Keep one `SimplePoolGame`. Do not duplicate it.
- Keep the existing Play Pool interface. Do not continue the experimental scoreboard, ball tracker or control redesign.
- 3D remains admin-only until a later public release is approved. See `docs/PHASE3_INTERFACE.md` and `docs/FOUNDATION_ACCEPTANCE.md`.
- The product owner approved the current integrated 3D direction as a foundation. Do not treat that approval as a public release.
- The 24 December 2026 correction report is [CORRECTION_REPORT.md](CORRECTION_REPORT.md). Keep the production 3D asset allowlist. Do not copy experiment pages, docs or `node_modules/three` into production output.
- Existing shot and rack parity tests need `python server.py` on port 8362 and Playwright Edge, Firefox and WebKit. The renderer browser test starts its own Vite server.
- Do not commit, push or deploy unless explicitly requested.
- Do not discard unrelated working-tree changes. `experiments/` is untracked.
- Edit only inside `FrontEnd/`.
- Keep files modular.
- Do not pursue additional photorealism experiments at this stage.

## Running

From `FrontEnd/experiments/play-pool-3d/`, run `python server.py`. It serves http://127.0.0.1:8362/ on loopback only.

The server allows only selected production physics and Stroke Lab files under `/physics/`. GameSession, rules and adapters are not currently served by it.

## Updating documentation

After approved work, update [STATUS.md](STATUS.md) and append an entry to [HANDOFF_LOG.md](HANDOFF_LOG.md). Update other documents when their subject changes. Distinguish verified facts from proposals.
