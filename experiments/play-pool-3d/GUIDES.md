# Practice guides

Use **Guides** in the shot bar or press **G**. Try Single ball, choose Training and move the aim slightly off center. Compare different powers and contact points. White shows the approach, a translucent sphere the cue at first contact, gold the first object and dashed mint the cue after impact. Small rings denote rebounds, dotted-center rings denote stops and double rings indicate pockets. Red indicates a scratch.

| Level | Coverage |
|---|---|
| Off | No guide or new predictions |
| Basic | Instant geometric alignment to a tangent ball or the cushion center limit. Ignores power, spin and pocket acceptance. |
| Standard | Default. White approach through kicks, ghost at contact and solid gold object path to its first cushion, subsequent collision, pocket or stop. An immediate transfer in a cluster highlights the contacted ball. |
| Advanced | Adds a dashed mint cue exit. Both paths extend through one rebound to the second rail or next collision, with pocket indicators within that preview. |
| Training | Full cue and first-object rollout through later impacts, banks and kicks. Rest and pocket markers. Other balls affect the calculation but their paths are hidden. |

## Calculation and presentation

The Classic multi-ball predictor is a local React callback inside SimplePoolGame.jsx. It implements its own stepping loop with shared collision, english, drag and pocket helpers. Here [forecast.js](forecast.js) calls the production engine directly using the exact practice strike resolver, selected slider power, angle and tip. It runs simulateFrame with the default 16 substeps on isolated copies of the full rack. It observes position clamps and post-separation collision writes on these copies. The ghost shows the simulated cue center after overlap correction, subject to substep precision. The midpoint contact mark uses the target's original center.

A module worker returns an early 24-frame preview. After a 32 ms input stabilization window it continues the same simulation to rest, capped at 1,200 frames. The main thread coalesces pending input, discards mismatched results, caches 24 finished configurations and reuses the prediction across cameras. The immediate fallback is Basic. During rapid changes, a short preview may stop before a distant contact becomes visible. Dragging a manual stroke previews the slider setting until delivery. Its actual forward speed and depth can produce a different shot.

[guides.js](guides.js) uses world coordinates at ball-center height with constant pixel-width outlined strokes and depth testing. The ghost has a translucent rim. A second pass traces occluded gold segments at reduced opacity. At low angles perspective still compresses markers. The final segment into a marked pocket is an annotation from the accepted position to the pocket center. Engine acceptance uses distance, direction and speed against straight boundaries, so the visible jaws remain approximate. [path.js](path.js) retains event points and neighboring samples. Individual turns within a substep and coincident rest markers can be difficult to distinguish.

## Validation

[12 shot records](validation.json) cover straight, cut, bank, kick, draw, follow, side, 5%, 45%, 95%, scratch and full break. [evaluate.py](evaluate.py) runs [validation.js](validation.js) in a separate browser page. It verifies the source balls remain unchanged, then plays the shot with the existing practice strike and step functions. The tracked cue and first object's sampled positions and final coordinates matched exactly, with matching visibility, object pocket IDs and frame counts. Largest distance from any sampled position to the simplified Training centerline was below 0.000001 simulation units. This checks consistency with live simulation, not accuracy against a real table. The kick reached a ball after a cushion and the banked object hit four cushions. [views.py](views.py) also drives an actual shot through the UI.

## Input performance before the camera and object-line corrections

Headless Edge on Intel HD 4600, Balanced, 1440 × 900 viewport, full rack. [aim-test.py](aim-test.py) varies angle, slider power and spin together every animation frame for 195 frames per level. Timings use render submissions after 15 warmups. They include browser scheduling and do not measure GPU execution or device input latency. [Raw results](aim-performance.json).

| Level | FPS | Median ms | p95 ms | Current preview frames | Final rollout after last submission |
|---|---:|---:|---:|---:|---:|
| Off | 59.93 | 16.7 | 17.5 | — | — |
| Basic | 59.95 | 16.7 | 17.3 | — | — |
| Standard | 59.93 | 16.7 | 17.3 | 193/195 | 82.7 ms |
| Advanced | 59.95 | 16.7 | 17.3 | 195/195 | 83.4 ms |
| Training | 59.94 | 16.7 | 17.5 | 195/195 | 83.2 ms |

The last column measures a single final settling interval per test, not a guaranteed latency. Display cadence limits these measurements. No mobile testing was performed.

