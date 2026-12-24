# Current architecture

Verified from source on 22 December 2026. Integrated production renderer notes were added on 23 December 2026.

## 3D practice room

| File | Role |
|---|---|
| `index.html`, `style.css` | Page and interface |
| `main.js` | Input, aiming, stroke delivery, cameras, render loop and fixed-step accumulation |
| `scene.js` | Three.js renderer, room, table, cue, balls, materials and shadows |
| `studio.js` | Training-room geometry |
| `print.js` | Numbered-ball prints and rack orientation |
| `quality.js` | Quality presets and drawing-buffer resolution |
| `practice.js` | Mutable practice balls, strike, simulation steps, scratch placement and synthesized sound |
| `guides.js`, `forecast.js`, `path.js` | Guide display and worker prediction |
| `server.py` | Loopback static server on port 8362 |

### Renderer

`scene.js` creates `THREE.WebGLRenderer` with `antialias: true`. Three.js is 0.170.0 from `FrontEnd/node_modules/three`.

`/table.glb` is served from `FrontEnd/experiments/hero-table/comparison/D.glb`. Studio maps, ball textures and the cue-ball resin print come from the hero-table experiments. Production builds copy only that runtime allowlist. Experiment pages, docs and `node_modules/three` stay in the development workspace.

The canvas fills the viewport. `quality.js` sets the drawing-buffer size independently of the CSS size. Balanced renders settled views at 150% of physical pixels, and renders active aiming and ball movement at 100%. Multisampling reported 4 samples in Edge.

The loop skips unchanged idle frames. One refinement frame applies the settled resolution 240 ms after activity stops.

### Connection to physics

`practice.js` imports:

- `applyStrike`, `simulateFrame`, `getPocketCenters` and table bounds from `/physics/engine/poolPhysics.js`
- ball radius and rack positions from `/physics/constants.js`
- `resolveLabStrokeStrike` from `/physics/strokeLab/strokeMath.js`
- `tipToEnglish` from `/physics/strokeLab/tipEnglish.js`

The server maps `/physics/` to `FrontEnd/src/components/tenball/`. It permits `constants.js`, `shotPowerDifficulty.js`, `engine/poolPhysics.js`, `strokeLab/labConfig.js`, `strokeLab/strokeMath.js` and `strokeLab/tipEnglish.js`, and the production session and rules modules used read-only by the experimental 8-ball page.

`main.js` accumulates elapsed time and calls `practice.step` at 60 Hz while balls move. `practice.step` calls `simulateFrame`. Catch-up is capped at 200 ms per frame.

The practice room owns its own ball array and game state. It has no turns, groups, fouls judged by rules, match score or winner.

### Aiming, shooting and spin

- Clicking aims toward a point. Dragging and arrow keys refine the angle.
- The spin control sets tip contact through `tipToEnglish`.
- Shoot and Space use the power slider.
- The stroke pad converts pull depth and forward speed to power with `powerFromSideCueStroke`.
- `practice.strike` calls `resolveLabStrokeStrike`, then `applyStrike`.

`resolveLabStrokeStrike` identifies its result as `stroke-lab-local` and `notForCompetitiveAuthority: true`.

### Prediction

`forecast.js` runs in a worker. It copies the balls, applies the same Stroke Lab strike and steps `simulateFrame`. [../GUIDES.md](../GUIDES.md) records exact agreement with live practice simulation for 12 shots.

Guide levels: Off, Basic, Standard, Advanced and Training.

### Cameras

Views: Overhead, Table, Cue and Orbit. Transitions interpolate camera position, target and field of view. The Cue camera stays at the strike position during motion and recenters afterward. A scratch that requires placement switches to Overhead.

Overhead fitting uses the axis-aligned footprint of the rotated table:

```javascript
const w=1.45*Math.abs(Math.cos(y))+.77*Math.abs(Math.sin(y)),h=.77*Math.abs(Math.cos(y))+1.45*Math.abs(Math.sin(y))
```

At diagonal headings this footprint grows, so the fitted table can appear smaller. This is consistent with the reported overhead sizing concern when rotated. The visual effect was not separately measured in this review.

### Coordinates

Simulation x and y map to world X and Z with scale `2.54 / (R - L)`. The table furniture width is fitted to the physics extents.

## Integrated production renderers

Production Play Pool keeps one `SimplePoolGame` and one GameSession. Classic, Enhanced and 3D are presentation modes.

- Enhanced is the player default.
- Admin play can switch Enhanced and 3D. `#/play-pool/renderers` starts in 3D.
- Classic remains a hidden fallback if Enhanced WebGL fails, and on compact Side Cue phones.
- Public play does not expose the 3D selector or lab links.
- 3D pointer hits are projected into the existing table-coordinate handlers.
- After the first 3D visit, both WebGL views can stay mounted until the match unmounts.

Details, validation and remaining gaps: [FOUNDATION_ACCEPTANCE.md](FOUNDATION_ACCEPTANCE.md).

## Production GameSession

Production files are under `FrontEnd/src/components/tenball/`.

- `session/createGameSession.js` creates the session. Supported disciplines include `eightball`, `nineball`, `tenball`, `onepocket` and `straightpool`.
- Commands include starting a match or game, submitting a shot intent, beginning a shot, placing the cue ball, setting a call, resolving a decision and restarting.
- `session/shotExecution.js` applies the resolved strike and advances physics with `simulateFrame` from `engine/poolPhysics.js`.
- `rules/eightBall.js` implements 8-ball rules, including groups, call shots, fouls, ball in hand, illegal-break decisions and the 8-ball.
- `session/adapters/humanLocalAdapter.js` converts human actions into session commands.
- `session/adapters/aiPlayerAdapter.js` uses the existing `computerOpponent.js` planner.
- `session/bridge/createPresentationBridge.js` exposes render and gameplay projections.
- `session/bridge/animationScheduler.js` is the single animation owner that calls `session.stepPhysicsFrame` on a fixed 60 Hz clock.
- `session/bridge/renderProjection.js` returns cue-ball and object-ball state for rendering.
- `session/bridge/gameplayProjection.js` returns lifecycle, shooter, phase, scores, call, 8-ball groups, pending decision, ball in hand and match result.
- `session/host/createSessionMatchRuntime.js` combines a local session, adapters, presentation bridge, autosave and replay.
- `session/persist/` contains snapshots, autosave, hydration and shot replay.
- `SimplePoolGame.jsx` uses `useSessionEngineHost` for local play and a remote online host for online play.
- `services/play-pool-mp/src/commandProxy.js` proxies online player commands into the room's GameSession.

Local match runtime creates its session with `policyProfile: 'shipping-local'`. That policy resolves the submitted intent into the physical strike and can apply timing-based deviation.

## Reuse

The table below is the practice-room relationship. Integrated production 3D reads GameSession through `SimplePoolGame`; see [FOUNDATION_ACCEPTANCE.md](FOUNDATION_ACCEPTANCE.md).

| Component | Used by 3D practice room | Production role |
|---|---|---|
| `engine/poolPhysics.js` | Yes, directly | Physics used by GameSession |
| `constants.js` | Yes | Shared constants |
| Stroke Lab strike and tip conversion | Yes | Stroke Lab behavior; marked outside competitive authority |
| GameSession | No | Authoritative gameplay |
| 8-ball rules | No | Rules settlement |
| Presentation bridge and animation scheduler | No | Production presentation of session state |
| CPU adapter | No | Computer opponent |
| Persistence and replay | No | Save and replay |
| Multiplayer server session | No | Online authority |

`FrontEnd/src/components/tenball/ThreeDPoolGame.jsx` is an older React Three Fiber component referenced by `GameSelector.jsx`. It is separate from the practice-room experiment. It was not modified.

## Experimental GameSession page

`/eightball.html` loads `session/eightball.js`, which creates the production local session runtime and installs `globalThis.playPool3DControl` before importing `main.js`. `main.js` uses that adapter for shooting, placement and frame updates when it is present. The renderer copies session projections through `session/presentationState.js`. The practice room at `/` does not install the adapter.

The experimental server serves production session and rules modules read-only. Details are in [PHASE2_INTEGRATION.md](PHASE2_INTEGRATION.md).

## Architectural problems identified before integration

The following issues were identified during the architecture review. The experimental 8-ball page addresses the simulation driver, rules presentation and module loading. The practice room retains its original behavior.

1. **Two simulation drivers.** The practice room advances `simulateFrame` itself. GameSession advances the same physics through its animation owner. A connected 3D game must use one driver.
2. **Different strike resolution.** The practice room uses the Stroke Lab resolver. Local production sessions use `shipping-local`. Connecting shots to GameSession can change strike behavior unless the intent mapping is checked against both paths.
3. **Prediction policy.** Guide forecasts use the Stroke Lab strike. If live game shots use the session policy, forecasts must use the same resolution to remain accurate.
4. **No rules presentation in 3D.** Turns, groups, called shots, fouls, ball in hand, illegal-break choices and game results have no 3D interface.
5. **Module loading.** The experiment server originally did not serve session or rules modules. It now serves those modules read-only for the experimental page.
6. **Pocket and placement differences.** Practice placement rejects occupied spots and pocket zones. Session placement follows rules, including ball-in-hand restrictions. Pocketed-ball animation is visual in the practice room.
7. **Ball rotation.** Visual rotation is illustrative because the engine does not provide full angular velocity.
8. **State identity.** Practice stores the cue ball as the first entry with id `'cue'`. Session projections expose `cueBall` separately from object `balls`.
