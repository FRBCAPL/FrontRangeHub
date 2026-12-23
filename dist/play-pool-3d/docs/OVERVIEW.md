# Project overview and objectives

## Current project

Play Pool 3D is an experimental three-dimensional presentation of pool. The current playable result is a practice room using Three.js, Candidate D equipment and the production physics engine.

The practice room supports free practice, a single-ball drill, aiming guides, spin, slider shots and manual strokes. It does not run an 8-ball match.

## Objective

The next major milestone is a complete local two-player game of 8-ball using the 3D presentation and the existing authoritative game engine.

The long-term objective is to support the existing Play Pool disciplines, CPU opponents, multiplayer, tutorials, progression and replay functionality without maintaining two independent game engines.

## Proposed product architecture

The operator proposed this structure:

```text
Play Pool Classic — existing presentation
Play Pool 3D — new presentation
              │
              ▼
Shared GameSession — one authoritative game engine
  physics
  game rules
  CPU opponents
  multiplayer
  progression
  save and replay
```

This is the intended direction. The inspection in [ARCHITECTURE.md](ARCHITECTURE.md) describes what is currently implemented.

## Verified relationship today

- Production Play Pool Classic, through `SimplePoolGame.jsx`, mounts the local GameSession runtime with `useSessionEngineHost` when online remote play is inactive.
- Online production play uses a remote session host, and the multiplayer server proxies player commands into a room's GameSession.
- The 3D practice room calls `simulateFrame` and `applyStrike` from `poolPhysics.js` directly. It does not create or read a GameSession.
- The 3D practice room resolves strikes with the Stroke Lab function `resolveLabStrokeStrike`.

The shared-session architecture is therefore present for Classic, and it is not yet connected to the 3D practice room.
