# Hero Table • local review

Start with [the art review](REVIEW.md), [the measured results](performance.md) and [the rights register](ASSET_REGISTER.md).

The local review server is intended for loopback on this PC only. With this folder as the current working directory, run `python server.py` if it is not already running. Open http://127.0.0.1:8357/comparison/review.html in Microsoft Edge, or http://127.0.0.1:8357/comparison/index.html?model=D&camera=corner for live 3D. The split gallery is also usable directly from disk for still comparisons. The live view needs the local HTTP server and WebGL 2. No Vite build or production configuration is involved.

## What is here

- index.html, main.js, textures.js and studio.js are independent study files adapted from the prior studio. They read existing shared files. The comparison is a sibling of studio-study. Do not move pieces independently.
- inspection.json contains the Blender audit. topology.json records GLB primitive counts and welded topology. profile.json and probe.log describe raised edges and cloth samples.
- build.py writes D.glb and the three reduced models. Blender 5.3.1 was used in background mode with this folder as the working directory. It imports original geometry helpers without saving to the source project. reference.py renders D. Rebuilding overwrites the local study exports only.
- capture.py accepts variant names such as A B C D Blite Clite Dlite Aclay Bclay Cclay Dclay Aorig Dorig. profile.py captures floor-hidden inspection. sheets.py and details.py create the sheets. validate.py checks navigation in Edge.
- benchmark.py collects a warmed Edge comparison using the capture harness. repeat_summary.py formats the results. results.py checks source hashes, validates PNG dimensions and formats the capture measurements.
- The PNG files are local, full-resolution browser canvas captures. Contact sheets use JPEG previews. All life-size comparison crops use the same pixel positions. See shots/ for originals. 
- The browser assumes evaluation-only material from external-models is available locally. Do not publish this folder. No account, networking to a gameplay service, live match state or shot simulation is required.

