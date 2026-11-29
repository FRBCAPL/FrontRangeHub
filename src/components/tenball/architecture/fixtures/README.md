# Physics fixtures (Phase 1)

Full end-of-shot position hashes require a headless engine (Phase 2).  
Until then, fixtures document **representative scenarios** to implement as soon as `simulateUntilRest` / `simulateFrame` exists.

| ID | Setup | Intent |
| --- | --- | --- |
| `PF-01` | Cue center kitchen, aim straight down table, power 0.5, no english, no object contact | Half-power length run; settle near mid (tuning comment in constants) |
| `PF-02` | Cue + object frozen straight-on stun shot into corner | Object pockets or near; cue stops |
| `PF-03` | Thin cut with side english | Throw direction sanity |
| `PF-04` | Soft creep near side pocket along rail | Approach-dot should reject dribble (or document if not) |
| `PF-05` | Break-speed cue into rack apex | Multi-ball cascade; used for collision-order stability |

Each Phase 2B fixture file should store: initial state JSON, strike `{vx,vy,spin*}`, engine version, end-state hash, and event list summary.

Placeholder JSON for schema only: `pf-schema.example.json`.
