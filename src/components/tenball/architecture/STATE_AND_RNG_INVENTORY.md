# Play Pool — State & RNG Inventory (Phase 1)

## 1. Engine-relevant game state (must become serializable)

Held primarily in `SimplePoolGame` React state / refs:

| Field | Where | Notes |
| --- | --- | --- |
| `gameState.balls[]` | state | positions, velocities, pocketed, spins, flags |
| `gameState.cueBall` | state | same |
| `gameState.currentPlayer` | state | 1 \| 2 |
| `gameState.gamePhase` | state | `break` \| `play` |
| `gameState.ballInHand` / `scratchOccurred` | state | kitchen vs anywhere |
| `gameState.isAnimating` | state | UI/sim busy |
| Call (`calledBall`, `calledPocket`, `shotCallRef`) | state + ref | shot call snapshot at strike |
| Push-out flags | state + refs | available / offer / pending / isPushOut |
| `playerGroups` | state + ref | 8-ball |
| One Pocket scores / owed / targets / illegal hold | state + refs | |
| `consecutiveFouls` + `threeFoulWarnedRef` | state + ref | 9/10/OP |
| Foul tracking for current stroke | state + refs | firstBallHit, railContact, contactMade, break cushions |
| Match scores / format / breaker | state + refs | |
| `rackWinRecordedRef` / `gameOverRef` | refs | prevent double settle |

## 2. UI-only state (keep out of engine snapshots)

Aim angle, power, english UI, aim lock, timing meter open, tips, splash, muted seats, drag offsets, computer armed, setup modals, canvas hover, visit tracking.

## 3. Timers

| Timer | Purpose |
| --- | --- |
| `requestAnimationFrame` | Physics + render pump |
| `splashTimer` | Turn/foul/win splash chain |
| `playAgainTimer` | Post-rack prompt |
| Timing meter rAF | `ShotTimingMeter` / `performance.now` |
| Touch aim samples | `performance.now` for smoothing |

## 4. Random-number sources (authority concern)

| Location | What it randomizes | Competitive note |
| --- | --- | --- |
| `gameRules.js` `jitter()` / `shuffle()` | Rack positions & ball order | Must become authority-seeded |
| `SimplePoolGame` `handleShoot` | Human miss jitter outside green; CPU strike jitter | Policy layer; authority-seeded later |
| `computerOpponent.js` | Miss scale, push-out side, BIH spot | Policy/AI; seed later |
| Visit / UI keys | `Date.now`, `crypto.randomUUID` | OK — not gameplay authority |

**Requirement:** Clients must not choose authoritative seeds. Session/server owns RNG streams for rack, policy deviation, and AI when competitive.

## 5. Frame / nondeterminism sources

- rAF-driven step (no fixed dt accumulator yet)  
- Live sim `subSteps = 16` vs prediction `20`  
- In-place mutation + React batching during settle  
- Unseeded `Math.random` at strike and rack  

## 6. Versioning fields (not implemented — required from Phase 5 design)

Future match record should include:

`physicsEngineVersion`, `rulesetVersion`, `tableConfigVersion`, `shotPolicyVersion`, `initialState`, `authoritySeed`, `commands[]`.
