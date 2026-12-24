# Known issues

## Usability concerns reported by the operator

- Overhead table sizing when the overhead view is rotated. The overhead camera fits the bounding rectangle of the rotated table, which grows at diagonal headings. Integrated Play Pool now opens Table and Overhead square to the rails; right-drag can still rotate Overhead.
- Aiming and ball-path guides need continued refinement. No specific guide defect was identified in this request.

## Rendering and presentation

- During active aim changes, Balanced renders at native resolution. The 150% image appears after input stops.
- Distant balls in Cue view can have unreadable numbers.
- Jaw rebounds near rendered pocket cutouts can disagree with the visible openings, because physics uses straight boundaries and pocket acceptance tests.
- The cue shaft can intersect rails on difficult shots.
- Jump and cue elevation are not simulated.
- The reflection is fixed and omits moving balls.
- Very close zoom and narrow windows can crop equipment.
- Audio is synthesized.
- Mobile performance is unmeasured.
- Eco on a device pixel ratio of 2 does not use the additional device pixels.

## Admin 3D renderer lab

- Admin Play Pool and `#/play-pool/renderers` can switch Enhanced and 3D. Classic stays a hidden fallback if Enhanced WebGL fails. `#/play-pool/3d/game` is the older experiment, not the production Play Pool table.
- A completed integrated 3D break can settle, including an illegal-break decision. Called-shot, ball-in-hand placement and full game completion still need a dedicated pass.
- Production 8-ball still has no collision, cushion or pocket audio.
- 3D performance on this lab route has not been measured.

## Game integration gaps

- The practice room does not use GameSession or 8-ball rules. It remains a separate practice experience.
- The practice room and guide forecast use the Stroke Lab strike resolver. On the experimental 8-ball page, submitted shots use zero timing and power offsets, where Stroke Lab and `shipping-local` matched.
- The experimental 8-ball page advances live physics only through the session animation scheduler.
- The experimental server now exposes the session and rules modules read-only.
- Session-page limitations are listed in [PHASE2_INTEGRATION.md](PHASE2_INTEGRATION.md#known-limitations), including selector-based calls, absent collision sounds, the cumulative settled-shot count after Next game, and one intermittent loading failure.

Details are in [ARCHITECTURE.md](ARCHITECTURE.md).
