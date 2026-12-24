# Play Pool 3D · Shared documentation

This directory is the central documentation for the experimental Play Pool 3D project. Cursor, Codex, Grok Build and other coding agents should start here. Previous conversation history is not required.

Practice room: http://127.0.0.1:8362/

Experimental GameSession-powered local 8-ball: http://127.0.0.1:8362/eightball.html

Source: `FrontEnd/experiments/play-pool-3d/`

## Contents

| Document | Purpose |
|---|---|
| [AGENTS.md](AGENTS.md) | Development instructions and boundaries |
| [OVERVIEW.md](OVERVIEW.md) | Project overview and objectives |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Current 3D architecture and production GameSession architecture |
| [STATUS.md](STATUS.md) | Development status and what is needed for complete 8-ball |
| [DESIGN.md](DESIGN.md) | Approved design direction and accepted experience |
| [DECISIONS.md](DECISIONS.md) | Approved design and technical decisions |
| [PERFORMANCE.md](PERFORMANCE.md) | Performance findings and rendering considerations |
| [KNOWN_ISSUES.md](KNOWN_ISSUES.md) | Known issues and usability concerns |
| [ROADMAP.md](ROADMAP.md) | Roadmap and recommended next phase |
| [HANDOFF_LOG.md](HANDOFF_LOG.md) | Agent handoff log |
| [PHASE2_INTEGRATION.md](PHASE2_INTEGRATION.md) | Phase 2 GameSession integration, tests and limitations |
| [PHASE3_INTERFACE.md](PHASE3_INTERFACE.md) | Phase 3 renderer extraction, admin lab and remaining checks |
| [FOUNDATION_ACCEPTANCE.md](FOUNDATION_ACCEPTANCE.md) | Foundation architecture, validation, baseline inventory and review instructions |
| [CORRECTION_REPORT.md](CORRECTION_REPORT.md) | Codex CONDITIONAL PASS corrections, verification evidence and remaining limitations |

Admin renderer lab: http://localhost:5173/#/play-pool/renderers

## Earlier records

These files remain as records of earlier work:

- [../README.md](../README.md): practice-room controls, coordinate mapping, limitations and asset rights.
- [../GUIDES.md](../GUIDES.md): aiming guides and forecast validation.
- [../clarity/REPORT.md](../clarity/REPORT.md): earlier clarity diagnosis.
- [../../hero-table/README.md](../../hero-table/README.md) and the other equipment-study documents under `FrontEnd/experiments/hero-table/`.

The files named `AGENTS.md`, `ARCHITECTURE.md`, `DESIGN.md`, `CURRENT_STATE.md`, `DECISIONS.md`, `ROADMAP.md` and `PERFORMANCE.md` in the experiment root are pointers to this directory.

Production architecture reference: `FrontEnd/src/components/tenball/architecture/PLAY_POOL_ARCHITECTURE.md`. Its header states that GameSession is the sole gameplay authority for the production game.

## Labels

- **Verified** means checked in source code or a recorded measurement.
- **User feedback** means reported by the operator.
- **Proposal** means not approved and not implemented.
