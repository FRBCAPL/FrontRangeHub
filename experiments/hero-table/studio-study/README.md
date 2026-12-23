# Professional Studio Artwork Study

Phase 3 is an isolated comparison of rendering calibration, freely licensed materials, and a three-dimensional Professional Training Studio. It loads the existing refined Blender table and keeps the regulation playing geometry.

## Review

Development server, from `FrontEnd/`:

```
npx vite --host 127.0.0.1 --port 5297 --strictPort
```

Interactive study:

http://127.0.0.1:5297/experiments/hero-table/studio-study/index.html?stage=studio&camera=shooting

Comparison stages:

- Existing baseline: http://127.0.0.1:5297/experiments/hero-table/studio-study/index.html?stage=baseline
- A, rendering calibration: http://127.0.0.1:5297/experiments/hero-table/studio-study/index.html?stage=calibration
- B, professional materials: http://127.0.0.1:5297/experiments/hero-table/studio-study/index.html?stage=materials
- C, training studio: http://127.0.0.1:5297/experiments/hero-table/studio-study/index.html?stage=studio

Add `&clean=1` to hide the controls. Press H to show or hide them.

Camera choices: `shooting`, `standing`, `corner`, `side`, `overhead`, `wide`, and `orbit`.
Quality choices: `high`, `balanced`, and `low`.

Previous prototypes remain available:

- http://127.0.0.1:5297/experiments/hero-table/baseline/index.html
- http://127.0.0.1:5297/experiments/hero-table/index.html

## Pipeline

1. The baseline stage repeats the earlier imported-material overrides, ACES Filmic tone mapping, and the earlier lighting.
2. The calibration stage removes the wood roughness floor, restores wood clearcoat and reflection, uses Neutral tone mapping, adds the Poly Haven studio environment, gives the balls a clearcoat, and replaces ball shadow-map shadows with soft contact-shadow decals.
3. The professional-material stage applies walnut, maple, recolored fabric, wall, floor, and reflection assets. Wood UVs follow the length of each rail. Cloth UVs use a fine scale.
4. The studio stage adds the room, walnut slats, warm wall lights, overhead fixture, cue rack, shelves, accessories, framed diagram, plants, and floor.

Static studio surfaces receive an approximate precomputed illumination stored in vertex colors. The balls and playing cue are excluded from that calculation, so their shadows are not stored in the static surfaces.

All four stages use the same camera parameters for each named view. Captures in `review/` are 1280 × 720 with the controls hidden.

## Files

- `index.html`: stage navigation and review controls
- `src/main.js`: loading, stage materials, lighting, balls, cameras, quality, and measurement
- `src/studio.js`: training studio and fixture
- `src/textures.js`: texture loading and UV projection
- `src/study.css`: interface
- `ASSET_REGISTER.md`: sources, licenses, and modifications
- `assets/source/`: downloaded source files
- `assets/browser/`: files prepared for the browser
- `review/`: comparison captures and contact sheet

Asset sources and licenses are listed in `ASSET_REGISTER.md`.
