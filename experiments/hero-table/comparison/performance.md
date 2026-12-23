# Edge • single-session comparison

Intel HD Graphics 4600, ANGLE D3D11, headless Edge. One extra startup load of A before collection. Every variant uses the same local server, browser, camera path, five balls, cue, balanced shadows, 1920 × 1080 initialization, then 1280 × 720 orbit. 15 warm-up intervals and 90 measured requestAnimationFrame intervals. No PNG readback in this pass. Load order A, D, B, C, C-lite, B-lite, D-lite. No mobile tests.

|Variant|GLB MB|Resource bodies MB|Triangles without cue|Calls|Map MiB*|Init ms|FPS|Median ms|p95 ms|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|A|5.076|26.85|35132|121|171.8|1724|19.49|50.9|67.5|
|B|7.513|34.34|197305|67|168.8|2357|16.9|56.6|70|
|Blite|5.299|32.13|92731|67|168.8|2300|18.23|53.5|61.3|
|C|0.361|27.19|20000|67|126.1|1952|24.53|39.1|49.2|
|Clite|0.26|27.09|14400|67|126.1|1376|23.77|39.8|51|
|D|5.254|27.0|37408|95|171.8|2644|15.71|60.8|74.9|
|Dlite|4.777|26.51|26024|95|171.8|1451|16.22|59|72.2|

* Unique material texture estimate at RGBA8 with mipmaps where generated. Actual GPU memory is not exposed by this counter. Includes shared room maps and excludes framebuffer, geometry and some HDR/shadow storage. Resource bodies are the sum of recorded encodedBodySize entries, not a cold internet transfer. B/C include the 5.076 MB A file for the common cue. Last-frame draw calls vary by camera and exclude some auxiliary passes. Initialization is scene startup through first render submission. Small differences are not statistically established.

See [first pass](metrics.md) for the earlier capture sessions and the repeat folder for raw traces.