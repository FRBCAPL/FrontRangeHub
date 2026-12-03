# G2 Proposal — Play with Enhanced Graphics

**Status:** Implemented — **Enhanced for players**; Classic only via Play Pool admin “Allow Classic graphics”  
**Preserve:** GameSession · poolPhysics · rules · Classic code path (admin / WebGL fallback) · **460** baseline  

---

## Goal

Shoot real Play Pool games with the G0/G1 Three.js balls + Predator table, without changing gameplay authority.

## Approach

Enhanced is the player experience. Same GameSession + aim/power/english UI. Classic code stays for WebGL failure fallback and an optional admin toggle (`Play Pool admin → Settings → Allow Classic graphics`).

- Flight frames: existing `onFlightRender` projection → Enhanced sync (no per-frame React state).
- Aim line + cue stick: 2D overlay on transparent canvas above Three (Classic `drawCueStick` / aim path).
- Pocketed: hide meshes from `visible` / `pocketed`.

## Non-goals (G2a)

- 3D cue mesh, mobile quality presets, Classic path deletion, rules/AI/multiplayer changes.

## Verify

1. Default load: Enhanced only (no player toggle).  
2. Admin “Allow Classic graphics”: in-game Classic/Enhanced toggle returns.  
3. WebGL init failure still falls back to Classic so play continues.
