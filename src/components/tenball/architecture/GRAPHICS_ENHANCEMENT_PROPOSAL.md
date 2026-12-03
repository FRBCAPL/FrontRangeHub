# Graphics Enhancement Proposal — Play Pool Premium Look

**Status:** G0/G1 demo accepted · **G2 Enhanced for players** (Classic = admin setting / WebGL fallback)  
**Independent of:** Phase 8 multiplayer  
**Preserve:** GameSession · physics · rules · Classic fallback path · **460** regression baseline  

---

## 0. Goal

Keep gameplay authority and controls unchanged while raising visual quality toward a premium commercial pool look:

- True 3D spheres (not spinning flat stickers)
- Numbers/stripes rolling on the surface
- World-space lighting / stable specular highlights
- Shadows and depth
- Better table / cloth / cue (later stages)
- Same orthographic overhead play perspective

---

## 1. Roadmap (operator-revised)

| Stage | Objective | Status |
| --- | --- | --- |
| **G0** | Isolated Three.js visual prototype | **Delivered** |
| **G1** | Full set of realistic rotating balls (1–15 + cue) | **Delivered** (`/play-pool-g0/`) |
| **G2** | Integrate with gameplay + aim overlays | **Done — Enhanced default** — see `G2_PROPOSAL.md` |
| **G3** | Table, pockets, cloth, cue polish | Pending |
| **G4** | Mobile performance, quality settings, Classic fallback | Pending |
| **G5** | Optional equipment customization | Pending |

**Do not** upgrade Classic Canvas until Enhanced is proven (avoid double work).

---

## 2. G0 demonstration

**URL (dev):** `http://localhost:5173/play-pool-g0/index.html`  
**Path:** `FrontEnd/public/play-pool-g0/`  

Includes:

- Cue + solid (#3) + stripe (#11)
- Orthographic overhead camera (table units 600×300, ball r=7.5)
- RoomEnvironment + directional key light + soft contact shadows
- Visual-only forward roll / draw / side spin / break + collisions
- Sample cloth, rails, pockets

**Not** wired to GameSession. Rotation approximates travel + optional spin axis (physics has no full 3D ω yet).

### Perf notes (desktop Chromium / Cursor browser)

| Metric | Observed |
| --- | --- |
| FPS | ~30–60 (tab focus dependent; idle render ~0.6–1.5 ms) |
| DPR cap | 1.75 |
| Shadow map | 1536² PCF soft |
| Mobile | Page is touch-pan/zoom ready; recommend mid/low quality presets in G4 (shadow off / DPR 1 / fewer sphere segments) |

### Isolation check

- No edits to GameSession, physics, rules, shot outcomes, or Classic Canvas
- No Phase 8 work

---

## 3. Non-goals (G0)

- No GameSession / physics / rules / shot-outcome changes  
- No Classic renderer edits  
- No Phase 8 infrastructure work  
- No production default switch to Three.js  

---

## 4. Gate

Evaluate G0 visually in the browser. Authorize G1+ only if the look is worth integrating.
