|Study|Table GLB bytes|All GLBs bytes|Table triangles|Last orbit frame triangles|Calls|Maps MiB*|Init ms|FPS|Median ms|p95 ms|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|A|5075964|5075964|35132|252728|121|171.8|1439|19.13|50.1|61.9|
|B|7512772|12588736|197305|414901|67|168.8|2328|16.63|58.3|68|
|Blite|5299336|10375300|92731|310327|67|168.8|1837|18.0|53.8|62.3|
|C|360912|5436876|20000|237596|67|126.1|1877|24.59|38.6|47|
|Clite|260176|5336140|14400|231996|67|126.1|1400|24.5|38.7|49.5|
|D|5254176|5254176|37408|255004|95|171.8|7309|14.99|66.6|79.9|
|Dlite|4776956|4776956|26024|243620|95|171.8|2058|16.36|58.4|72.4|

* Estimated unique material maps at RGBA8 plus generated mip levels. This excludes framebuffers, shadow targets, program storage and scene-level HDR overhead. Not driver VRAM. Edge headless D3D11, balanced preset, initial 1920 × 1080 startup through first render then 1280 × 720 orbit. 15 warmup frames and 90 timed intervals. Calls and triangles are Three.js final orbit frame counters, not a count of all shadow passes. Local HTTP, single passes with mixed cache states. D was first in its run. B and C also fetch A to share its cue. Timing traces and GLB resource sizes are in per-variant JSON.
