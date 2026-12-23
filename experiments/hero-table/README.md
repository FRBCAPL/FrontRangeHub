# Hero Table No. 1 — Championship Edition

Development-only visual experiment for Play Pool. It contains a stationary
three-dimensional regulation table and does not include physics, shooting,
rules, multiplayer, or gameplay integration.

## Start

From `FrontEnd/`:

```powershell
npx vite --host 127.0.0.1 --port 5297 --strictPort
```

Open:

http://127.0.0.1:5297/experiments/hero-table/index.html

The loopback host keeps this development server on the local computer.
The existing project configuration uses `host: true`, so the normal
`npm run dev` command can also expose development files on the local network.

## Controls

- Choose one of five stationary arrangements.
- Choose overhead orthographic, overhead perspective, standing, orbit,
  behind-the-cue, pocket close-up, or equipment close-up cameras.
- Orbit, standing, pocket, and equipment views can be dragged to inspect.
- **Show fixture** hides the overhead fixture from the camera. Its lights and
  reflections remain.
- **Inspect**, or the **D** key, opens comparison and diagnostic controls.
- The dimension overlay shows cushion boundaries, pocket mouths, shelves,
  facing directions, sights, and table height.

Optional query parameters: `arrangement`, `camera`, `inspect=1`, `overlay=1`,
`fixture=0`, and `aa=0`.

## Dimensions

The specification is in `src/spec/dimensions.js`. Internal units are meters.
Source dimensions are recorded in inches or millimeters.

## Comparison

- Blender assets: http://127.0.0.1:5297/experiments/hero-table/index.html
- Procedural baseline: http://127.0.0.1:5297/experiments/hero-table/baseline/index.html

The baseline is a preserved copy of the initial procedural implementation.
The main page also accepts `?asset=baseline` to load the procedural table.

Browser screenshots for review are in `review/`.

## Blender asset generation

Blender 5.3.1 is installed at:

`C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`

From the repository root, regenerate the model, offline textures, editable
scene, and Cycles reference images:

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python "FrontEnd/experiments/hero-table/blender/build_hero_table.py"
```

Optional arguments after `--`:

- `--skip-render` exports the GLB and saves the Blender scene without rendering.
- `--samples 32` sets the Cycles sample count. The default is 64.

The scripts are:

- `blender/build_hero_table.py`: scene assembly, GLB export, lighting, and renders.
- `blender/geometry.py`: table, pockets, cabinet, legs, and cue geometry.
- `blender/materials.py`: offline cloth, wood, and ball textures.
- `blender/pocket_layout.py`: pocket dimensions shared with the layout specification.
- `blender/build_reference.py`: the earlier simplified reference script, retained for comparison.

Outputs:

- `assets/models/hero-table-refined.glb`
- `assets/textures/`
- `blender/hero-table-refined.blend`
- `blender/renders/cycles-standing.png`
- `blender/renders/cycles-behind-cue.png`
- `blender/renders/cycles-corner-pocket.png`
- `blender/renders/cycles-closeup.png`
- `blender/renders/cycles-overhead.png`

Cycles uses the CPU on this computer. The current reference images were rendered
at 1280 × 800 with 32 samples and OpenImageDenoise. The view transform is Standard.

The visual result has not reached the premium commercial simulation target.
Pocket jaws, cushion ends, side-pocket openings, and some material response
still need refinement. See the completion review for the remaining deficiencies.

## Isolation

This directory is outside `FrontEnd/public/` and is not imported by the
production application.
