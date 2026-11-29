# Play Pool — Physics Inventory (Phase 1)

Source of truth for **current** physics before any extraction.  
**Phase 2A must preserve these values and ordering unless separately approved.**

## 1. Table geometry (`constants.js`)

| Constant | Value | Role |
| --- | --- | --- |
| `TABLE_WIDTH` / `TABLE_HEIGHT` | 600 / 300 | Canvas / sim space |
| `BALL_SIZE` / `BALL_RADIUS` | 15 / 7.5 | Collision + draw |
| Kitchen | L30 R160 T24.5 B270.18 | Break / One Pocket scratch BIH |
| `FOOT_SPOT_X/Y` | 450 / 150 | Rack apex / spotting |
| Felt bounds (hardcoded in `SimplePoolGame`) | L30 R570.77 T24.5 B270.18 | Cushion planes |

## 2. Motion / cushions / spin (`constants.js` + `step()`)

| Constant | Value | Notes |
| --- | --- | --- |
| `FRICTION` | 0.984 | Per-frame felt drag |
| `SETTLE_SPEED` | 0.35 | Creep threshold |
| `SETTLE_FRICTION` | 0.92 | Stronger drag when creeping |
| `feltDrag(speed)` | settle ? SETTLE : FRICTION | Pure helper — testable |
| `RAIL_FRICTION` | 0.955 | Speed retained into cushion |
| `CUSHION_BOUNCE` | 0.953 | Combined ~91% rebound |
| `MAX_SHOT_SPEED` | 46 | Full power cue speed (px/frame) |
| `SPIN_DECAY` | 0.95 | Spin fade |
| `MAX_SPIN` | 0.3 | Spin→velocity coupling |
| `SPIN_TRANSFER` | 0.8 | Collision spin transfer |
| `applyRailEnglish` | side kick + follow grip | Mutates ball |
| `applyHitEnglish` | follow / draw / throw | Mutates cue + object |

## 3. Pocket acceptance

| Constant | Value |
| --- | --- |
| `CORNER_MARGIN_FACTOR` | 1.3 |
| `SIDE_MARGIN_FACTOR` | 0.9 |
| `POCKET_DROP_FUDGE` | `BALL_RADIUS * 0.1` |
| `SIDE_POCKET_APPROACH_DOT` | 0.7 |
| `CORNER_POCKET_APPROACH_DOT` | 0.45 |
| `MIN_RADIAL_SPEED_TO_DROP` | 0.05 |

Logic lives in `isInPocket` inside `SimplePoolGame.jsx` (not exported).

## 4. Integration loop (`SimplePoolGame` animation)

| Item | Current |
| --- | --- |
| Driver | `requestAnimationFrame(step)` |
| Substeps (live sim) | **16** |
| Substeps (aim prediction path) | **20** (different — see risks) |
| Integration | Position += velocity / subSteps; cushions; friction^1/subSteps; spin add; collisions |
| Ball–ball | `resolveEqualBallHit` (equal mass impulse) — **local to SimplePoolGame** |
| Cue–object english | `applyHitEnglish` on first resolved hit |
| Stop condition | All balls `!isMoving` and cue stopped |
| Settle coupling | Fouls / win / push-out evaluated when `allStopped` in same `step` callback |

## 5. Strike application (NOT pure physics — policy)

Applied in `handleShoot` before velocities are set:

| Source | Behavior |
| --- | --- |
| Human timing | `timingOffset` → angle/power error bands; outside green adds `Math.random` jitter |
| CPU | Small `Math.random` angle/power jitter |
| Constants | `SHOT_ANGLE_JITTER` 0.02, `SHOT_POWER_JITTER` 0.05 — **co-located in `constants.js` with physics** |

**Target:** move jitter/timing mapping into `policy/`; physics receives final `vx, vy, spin*`.

## 6. Collision / processing order (preserve in 2A)

Per substep (approximate):

1. Integrate cue position; cushion cue; drag/spin cue  
2. Integrate each object ball; cushions; drag/spin  
3. Cue–object collision checks (first contact tracking)  
4. Object–object collision checks  
5. Pocket tests → mark pocketed / hide cue on scratch  

Exact nested loop order must be copied verbatim during extraction.

## 7. Risks for Phase 2

- Substep count 16 vs 20 between live and prediction  
- Physics mutates `gameState` objects in place while React also `setState`s mid-settle  
- No fixed wall-clock timestep — one rAF = one frame of sim  
- `resolveEqualBallHit` / `isInPocket` not importable for Node tests until extracted  
