# Pocket jaws and full ball spin — plan only

No physics change is approved by this document. The reference shots in
`pocket-jaws-spin-reference-shots.json` are the baseline to record before any
jaw or spin work.

## What players notice today

Pockets are circles around six centres. A ball drops when it is inside the
pocket margin and moving toward the pocket. There are no jaw points, so a ball
that clips the jaw either falls or misses based on that circle test. Rails are
straight cushions up to the pocket mouth.

Spin is a simplified tip model:

- `spinFollow` and `spinSide` change the cue after object-ball contact and on rails.
- `spinX` and `spinY` exist on the ball but stay 0 in normal shots.
- Sliding, rolling, and spin decay during travel are not simulated.
- A stop shot, draw shot, and follow shot do not yet behave like cloth friction plus ball rotation.

## Goal

1. Pocket jaws: a ball that hits a jaw should bounce off the jaw, rattle, or drop according to contact with the jaw, not only a circular pocket zone.
2. Full ball spin: vertical and side spin should change cue path after contact, including stop, draw, and follow, and should decay while the ball travels.

Collision order, pocketed balls, and the server's final table remain authoritative. Clients still finish every online shot on the server positions.

## Reference shots to record first

Record each shot from the JSON file with the current engine `2a.0.3` before changing jaws or spin. Keep:

- starting table
- resolved strike
- pocketed balls
- collision and rail order
- final positions
- a short note of the visible result (stopped, drew back, followed, banked, hit the jaw)

The set covers:

- stop shot: cue ball stops at the contact point
- draw shot: cue ball comes back after contact
- follow shot: cue ball continues after contact
- bank shot: object ball uses one rail into a pocket
- jaw shots: object ball and cue ball sent at the near and far jaw of a corner and a side pocket

## Proposed order, after approval

1. Freeze the reference-shot recordings from the current engine.
2. Add jaw geometry only. Re-run the reference shots and the 100-shot parity test. Pocketed balls may change on jaw shots; that must be reviewed, not hidden.
3. Add sliding/rolling spin and travel decay. Re-run stop, draw, and follow first.
4. Keep online clients ending on the server table.
5. Bump `PHYSICS_ENGINE_VERSION` when jaw or spin math lands.

## Out of scope until a later approval

- Jump shots and elevation
- Changing rack generation
- Changing rules for fouls or called pockets
- Using a third-party physics library
