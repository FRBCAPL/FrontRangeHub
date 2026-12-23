# Phase 2: Authoritative GameSession integration

Date: 22 December 2026. Agent: Cursor.

Experimental page: http://127.0.0.1:8362/eightball.html

Practice room, unchanged in behavior: http://127.0.0.1:8362/

## Implementation

The experimental page `/eightball.html` runs a local 8-ball match for two human players through the production `createSessionMatchRuntime`.

```text
3D controls and renderer
  -> shot intent and session adapter (session/eightball.js)
  -> production local session runtime
  -> GameSession: shipping-local strike policy, physics, rules and turns
  -> presentation bridge render and gameplay projections
  -> existing 3D scene, guides and match panel
```

- The page creates the runtime with `discipline: 'eightball'`, `vsComputer: false`, both seats human, and `enableAutosave: false`.
- Shots from Shoot, Space and the stroke pad become a shot intent containing the current aim angle, delivered power, tip english, `timingOffset: 0`, `powerOffset: 0` and the selected call. The human adapter for the current shooter sends it with `commitAndBeginShot`.
- Cue-ball placement sends `placeCue` through the current shooter's adapter. Placement is offered during the break and while the session reports ball in hand.
- Called ball and pocket selectors send `setCall`, and the call is included in the next shot intent.
- Pending decisions show buttons for the options supplied by the session. The decision is submitted through the adapter of `pendingDecision.toPlayer`.
- After a completed game or match, Next game calls the presentation bridge's `requestPlayAgainNextGame`.
- `session/presentationState.js` copies the session render projection into the ball objects used by the existing scene and guides. During a shot, that projection contains the session flight positions. After settlement, it contains the settled table.
- The presentation bridge's animation scheduler is the only caller that advances live physics. On this page, `main.js` skips the practice-room `step` loop.
- The match panel shows the current player, both groups, phase and lifecycle, settled shot count, ball in hand, last result, pending decision, outcome, match wins, strike policy and the settled table coordinates.

## Files

Changed experimental files:

- `main.js`: optional hooks for `globalThis.playPool3DControl`. The practice room does not install that object, so its shooting, placement, reset and simulation branches keep their previous behavior.
- `server.py`: read-only access to production `session/`, `rules/`, `gameRules.js`, `matchFormat.js`, `computerOpponent.js`, `eightBallLogic.js`, `onePocketLogic.js`, `shotPowerSuggestion.js` and `admin/playPoolAdminStore.js`.

New experimental files:

- `eightball.html`
- `session/eightball.js`
- `session/eightball.css`
- `session/matchPanel.js`
- `session/presentationState.js`
- `session/compare-policies.mjs` and `session/policy-comparison.json`
- `session/session-parity.mjs`, `session/session-reference.json`
- `session/browser-reference.js`, `session/browser-reference.json`
- `session/check-integration.py`, `session/integration-results.json`
- `session/check-play.py`, `session/play-results.json`
- `session/check-outcome.py`, `session/outcome-results.json`
- `session/check-practice.py`, `session/practice-results.json`
- `session/load-check.py`
- screenshots `session/eightball-after-called-shot.png` and `session/eightball-outcome.png`

All 303 production files recorded in the baseline hash list were unchanged. Git status showed only untracked `experiments/`.

## Architecture decisions

- GameSession is the authority on the experimental page for positions, shot execution, physics, turns, rules, fouls, ball in hand, groups, decisions and outcomes.
- The initial authoritative strike policy is production `shipping-local`. Every recorded 3D shot resolved with `policyProfile: "shipping-local"`.
- The future 3D strike policy remains undecided and requires operator approval.
- The existing aiming, stroke pad, power slider, spin control, cameras, equipment, room and adaptive resolution are reused.
- Autosave is disabled. CPU play, multiplayer, saving and replay are not connected.

## Strike policy comparison

`session/compare-policies.mjs` compared 3,024 combinations of power, angle, timing offset, power offset and tip position. The shipping-local random source was fixed at 0.25 for repeatability.

| Inputs | Result |
|---|---|
| Timing offset 0, with power offsets 0, 0.3 and -0.3 | All 432 cases identical in resolved power, angle, velocity and spin |
| Timing offset ±0.05 or 0.1 | Direction differs by at most 0.000075 radians, about 0.004 degrees. Power and spin match. |
| Timing offset outside ±0.1 | Direction and spin differ. Maximum direction difference in the sample was 0.01275 radians, about 0.73 degrees. Maximum spin component difference was about 0.153. |
| Power | Resolved power matched in every compared case. |

The current 3D controls submit timing offset 0 and power offset 0. For those inputs, the Stroke Lab resolver and `shipping-local` produced identical strikes across the sampled powers, angles and spin positions.

Resting positions after the same physics simulation:

| Shot | Maximum resting separation |
|---|---:|
| Straight, power 0.5, zero offsets | 0 |
| Power 0.7, follow spin, zero offsets | 0 |
| Power 0.7, side spin, timing offset 0.25 | 5.543 table units |
| Power 0.4, draw spin, timing offset 0.05, power offset 0.3 | 0.044 table units |

Outside the timing sweet spot, shipping-local can also reduce and rotate tip english, and timing offsets beyond 0.1 add random directional noise. Stroke Lab does not apply that english adjustment or random noise, and it scales directional miss differently.

The aiming forecast still uses the Stroke Lab resolver. Because the 3D page submits zero timing and power offsets, its predicted strike matches the authoritative `shipping-local` strike for the submitted inputs. The forecast uses the power slider. A stroke-pad shot chooses power from stroke speed, so the guide shown before that gesture corresponds to the slider power.

## Validation

### Session parity

Seven scenarios were played through the 3D page with the Shoot button and through a separate production `createSessionMatchRuntime` in the same browser. Both used the same match seed, two human players, `shipping-local`, and the same shot intents.

| Scenario | Initial table identical | Authoritative outcome identical |
|---|---|---|
| Break | Yes | Yes |
| Soft illegal break | Yes | Yes |
| Break and follow-up, with camera changes during the shot | Yes | Yes |
| Cut shot with follow spin | Yes | Yes |
| Draw and side spin | Yes | Yes |
| Scratch toward a corner, then ball-in-hand placement and next shot | Yes | Yes |
| Four consecutive shots ending in a foul and ball in hand | Yes | Yes |

Compared fields: lifecycle, shooter, phase, groups, settled shot count, ball in hand, placement commitment, pending decision, winner, match wins, call, every ball position and visibility, and the resolved strike velocity, spin, angle, power and policy.

Displayed ball positions matched the session render projection in all seven scenarios.

During the follow-up shot, the camera changed through Overhead, Cue, Orbit and Table. The outcome still matched the reference.

Each scenario recorded one animation owner for session physics steps. The page does not call the practice simulation step.

A separate Node run of the production runtime produced a different initial rack from the browser runtime with the same seed. The parity comparison therefore used the browser reference, where the initial tables were identical. The cause of the Node and browser rack difference was not investigated.

### Gameplay checks

- The soft break produced the session decision `illegal-break-rerack` for Player 2. The panel showed “Incoming player breaks” and “Original breaker breaks again”. Choosing the first option returned the session to `rack_active`, with Player 2 breaking.
- A break aimed toward a corner produced “Break foul” and ball in hand for Player 2. The session placed the cue ball at its default position. Place cue ball entered placement mode, and placement at (180, 120) was accepted by the session.
- Selecting ball 12 and the top-left pocket submitted that call in the shot intent. After the shot, the session assigned Player 1 solids and Player 2 stripes, and the panel displayed those groups.
- An automated sequence of 27 shots reached `match_complete`, with Player 2 recorded as winner, match wins 0–1, and the panel showing “Player 2 wins”. Next game started a new break with all 15 object balls on the table.
- No page errors were recorded in the integration and outcome checks.

### Practice room

The practice room loaded without a session adapter. Its opening cue position remained (150, 150). Break, re-rack, single-ball drill, cue placement, spin selection, stroke cancellation, manual stroke and camera switching completed without page errors.

### Production regression

`npm run test:play-pool` from `FrontEnd/`: 564 tests passed, 0 failed.

### Performance

Headless Microsoft Edge on Intel HD Graphics 4600, ANGLE D3D11, viewport 1920 × 1080, Balanced quality, experimental 8-ball page.

| Activity | Frames | Average FPS | Median frame | 95th percentile frame | Drawing buffer |
|---|---:|---:|---:|---:|---|
| Aiming with arrow keys | 235 | 59.18 | 16.7 ms | 16.8 ms | settled 2880 × 1620 |
| Break shot and ball movement | 337 | 58.89 | 16.7 ms | 16.8 ms | 1920 × 1080 |

## Known limitations

- Called shots use the panel selectors. There is no direct click on a ball or pocket to call a shot.
- The session's settled-shot counter continues across Next game. After the completed test game, the next rack still displayed 27 settled shots.
- Collision, cushion and pocket sounds from the practice simulation are not played on the session page, because that page does not run the practice simulation step.
- Pocket drop animation follows the session's change in ball visibility. It is presentation only.
- Ball rotation remains illustrative.
- On one load, requests for several session and rules modules failed with connection refusal and the page stayed on its loading message. A later load succeeded, and direct requests for those modules returned HTTP 200. The cause was not established.
- Complete 8-ball presentation polish, including turn announcements as overlays, remains for a later phase.
- CPU opponents, multiplayer, XP, saving and replay are not connected.

## Recommended next phase

Ask the operator to play http://127.0.0.1:8362/eightball.html and compare its shooting feel with the practice room. Then decide whether to keep `shipping-local` for 3D play or approve another strike policy.

After that decision, complete the local two-player 8-ball experience: direct called-shot selection, clearer foul and turn presentation, sounds, game-local shot count, and checks of spotting and 8-ball outcomes. Keep GameSession authoritative.
