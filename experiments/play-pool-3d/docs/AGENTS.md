# Development instructions · Play Pool 3D

## Start here

Read [README.md](README.md), then [STATUS.md](STATUS.md), [ARCHITECTURE.md](ARCHITECTURE.md), [DECISIONS.md](DECISIONS.md), [ROADMAP.md](ROADMAP.md) and [HANDOFF_LOG.md](HANDOFF_LOG.md).

## Boundaries currently in force

- The 3D work is experimental.
- Preserve the practice room and its accepted aiming, stroke, ball movement, behind-the-cue shooting, camera transitions, equipment appearance and clarity behavior.
- Preserve earlier experiments under `FrontEnd/experiments/hero-table/`.
- Do not rewrite the existing 3D experiment.
- Do not modify production gameplay in `FrontEnd/src/` or `FrontEnd/services/`.
- Do not change the existing physics engine in `FrontEnd/src/components/tenball/engine/poolPhysics.js`.
- Keep Three.js.
- Do not implement full game integration until the next phase is approved.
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
