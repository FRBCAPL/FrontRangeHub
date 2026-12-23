# Play Pool 3D · Practice room

Central shared documentation: [docs/README.md](docs/README.md).

The performance table below and the profile table in [clarity/REPORT.md](clarity/REPORT.md) describe earlier builds. Current resolution behavior is in [docs/STATUS.md](docs/STATUS.md) and [docs/PERFORMANCE.md](docs/PERFORMANCE.md).

[Open locally](http://127.0.0.1:8362/). To restart, run `python server.py` in this folder. It binds only to loopback and maps selected existing source modules, Three.js and artwork read-only. No build, account, game service or database is involved.

## Playing

- Press Space or Shoot to break at the initial 90%. Click a target in Table or Overhead. Use Guides or G to cycle Off, Basic, Standard, Advanced and Training. See [guide controls and measurements](GUIDES.md).
- Drag sideways to adjust aim. Use left/right arrows for small steps and Shift for finer changes. In Cue view drag vertically to adjust eye height. Use 1–4 to change views and wheel to zoom. Overhead inherits your heading. Right-drag in Overhead to rotate in place or choose Reset view for the horizontal layout. Right-drag in other views to orbit. The low camera stays at the strike position during ball motion.
- Pick a contact on the white control. Up is follow, down is draw. Double-click to return to center. Power sets the direct shot.
- Start near the upper arrow in the Stroke pad. Pull down, then move back up past the start while still pressing. Forward speed and peak draw determine power independently of the slider. Keep Shift held for practice swings. Release before crossing or press Esc to cancel.
- Move cue ball opens overhead placement. Occupied spots and pocket zones are rejected. A scratch requires placement. Single ball sets a straight side-pocket shot. Reset restores the selected layout and Re-rack returns to fifteen balls. D toggles diagnostics.

## Design

The experiment takes the same direct engine route as Stroke Lab. [practice.js](practice.js) owns temporary mutable balls and practice state. It imports the existing poolPhysics engine, constants, Stroke Lab tip conversion and strike resolution without editing them. There is one fixed 60 Hz accumulator and the engine's default 16 substeps. A long frame is capped at 200 ms of catch-up, so a suspended tab slows the shot. No rules settlement, session history, jitter, persistence or network synchronization is needed here. A future match client should consume GameSession snapshots instead of adding a second stepper.

[scene.js](scene.js) maps x and y to horizontal world X and Z with a single 2.54 / 540.77 scale. Nose extents use x 30–570.77 and y 24.5–270.18. The ball diameter is 15 units. The furniture width is fitted to those extents and the nose height scales with the ball. The familiar D meshes have real openings and liners. The physics uses straight boundaries plus acceptance tests at the six centers. Grazing rebounds near rendered cutouts can look wrong. A curved facing cannot exactly represent the straight collision line. This is the existing game's aspect ratio and ball scale.

Quaternions combine center travel divided by radius with illustrative spin terms. The engine does not provide full angular velocity. Each accepted drop animates a separate visual into the nearest liner for 285 ms. Cue lift, practice motion and follow-through are visual. Difficult rail shots can still show shaft intersections. No jump or elevation physics. The static fixture is hidden above the shooting perspective to clear the sightline. The room uses vertex lighting, the balls and rails share one capture of the room, contact shadows track individual balls and the bed uses a procedural light gradient. The reflection is fixed and omits other moving balls. The renderer skips idle frames. Very close zoom and narrow windows can crop equipment.

The existing Stroke Lab has a synthetic tick. No reusable set of recorded pool impacts was identified. Web Audio synthesizes four short impact types with gain based on pre-frame speeds and delivery power. Overlapping hits are grouped per step. Pre-contact rail audio uses a reversal heuristic. The headless checks validate events, not speaker output.

## Files and rights

The server borrows [Candidate D](../hero-table/comparison/ASSET_REGISTER.md), [studio maps](../hero-table/studio-study/ASSET_REGISTER.md), [ball art](../hero-table/ASSET_LICENSES.md) and [Corner Lab print](../hero-table/corner-lab/README.md). studio.js adapts the existing room without the dense potted plants. These project assets and CC0 inputs remain subject to the existing registers and release review. No external AI models were imported. Three.js is from the existing installation.

## Measurements

Headless Microsoft Edge on Intel HD Graphics 4600 using ANGLE D3D11, 1440 × 900 viewport. One 90% full rack break per preset in Table view. Each recorded 353 moving-frame submissions, 52 collision events and 22 cushion events. Intervals below come from performance.now after rendering, excluding initial wind-up, idle and final stationary frame. They include browser scheduling and backpressure and do not measure GPU time directly.

| Preset | Drawing buffer | FPS | Median ms | p95 ms |
|---|---|---:|---:|---:|
| Eco | 960 × 600 | 59.93 | 16.7 | 17.4 |
| Balanced | 1366 × 854 | 60.00 | 16.7 | 17.3 |
| High | 1440 × 900 | 59.95 | 16.7 | 17.4 |

Active frames used 110–120 draws and up to 75,652 triangles. The settled scene with the guide and cue used 122 draws and 75,748 triangles. Module entry to initial render submission took 1.39 s locally. Resource Timing body sizes totaled 10,085,091 bytes excluding HTML, including 8,543,024 bytes of geometry and images. High caps at 1920 wide. Balanced and Eco lower resolution during slow shots and preserve equipment geometry. All three hit approximately display cadence in this test. This does not establish GPU headroom at 1080p or performance on mobile.

[Raw samples](performance.json) contain submission timestamp, buffer width and height, calls and triangles per moving frame. [run.py](run.py) exercises the presets, drill, placement, spin, cancel, manual stroke, camera change and moving reset. [check.py](check.py) tests scratch recovery, repeat play, orbit, zoom, diagnostics and exact parity with simulateUntilRest. [test.py](test.py) captures the four camera views. These use the existing Python Playwright, Edge and Pillow environment.

## Next review

Play several racks with both shot methods. Prioritize feedback on low-view aiming, stroke sensitivity, cue clearance near rails and jaw rebounds. Calibrate natural input before rules integration. Profile actual mobile devices separately and audition recorded equipment sounds alongside the synthesized set.


