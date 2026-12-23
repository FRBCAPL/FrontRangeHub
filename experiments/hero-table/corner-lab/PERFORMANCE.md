# Performance · Corner 01

Edge 159.0.4402.72 headless, ANGLE (Intel, Intel(R) HD Graphics 4600 (0x00000412) Direct3D11 vs_5_0 ps_5_0, D3D11). Local Windows i7-4770 machine. Benchmark after Blender exited. Each row covers 90 consecutive requestAnimationFrame intervals after 12 warm-up frames for the corner and 15 for the older studio. GPU readbacks and screenshots are outside timed intervals. Median and p95 in milliseconds. These intervals include browser scheduling and presentation backpressure. They are not GPU timer queries.

| Condition | FPS | Median | p95 | Triangles | Draw calls |
|---|---:|---:|---:|---:|---:|
| Corner 720p | 34.33 | 29.3 | 30.8 | 58,832 | 43 |
| Corner 1080p | 18.04 | 55.9 | 60.0 | 58,832 | 43 |
| Corner 360p | 59.92 | 16.7 | 17.1 | 58,832 | 43 |
| Corner 540p | 53.70 | 19.1 | 20.3 | 58,832 | 43 |
| 720p one area light + sky | 59.95 | 16.7 | 18.0 | 58,832 | 43 |
| 720p flat unlit control | 59.95 | 16.7 | 17.0 | 58,832 | 43 |
| 720p repeat | 34.79 | 28.3 | 35.3 | 58,832 | 43 |
| 720p MSAA off | 44.52 | 22.7 | 23.8 | 58,832 | 43 |
| 540p MSAA off | 59.95 | 16.7 | 17.4 | 58,832 | 43 |
| 540p Eco cached bed and MSAA off | 59.96 | 16.7 | 17.2 | 58,832 | 43 |
| D studio balanced 720p | 15.70 | 61.7 | 73.1 | 255,004 | 95 |
| D studio 360p | 38.43 | 25.7 | 30.2 | 255,004 | 95 |
| D 720p shadow refresh frozen | 15.62 | 61.7 | 74.3 | 255,004 | 95 |
| D 720p plants hidden | 18.16 | 55.0 | 58.6 | 78,778 | 91 |
| D 720p repeat | 15.47 | 63.6 | 72.2 | 255,004 | 95 |

The main pass counts are from Three.js renderer.info at the final orbit pose. Additional work in the shadow pass may be excluded. Different studies have different camera paths. Compare changes within each scene. Camera motion in the benchmark forces redraws while the demo idles on a still frame.

- Corner geometry, maps and material/camera data total **6,661,422 bytes** by Resource Timing. The full local resource body sum including module dependencies is 8,476,470 bytes excluding the HTML. Reference PNGs are loaded only in offline or split mode.
- Unique image maps including the generated contact field occupy approximately **56.00 MiB** at RGBA8 plus mip chains, R8 for contact. This excludes framebuffers, AA, lookup tables, browser copies and driver allocations. Eco adds 0.25 MiB for the cached light field. There are 13 renderer texture objects reported on the first timed run.
- First B load from module start to initial render submission took **7698 ms** on loopback. It excludes initial module downloads and does not wait for GPU completion. No remote cold-load inference.
- The previous D run recorded 15.71 FPS at 720p, median 60.8 ms, p95 74.9 ms. The comparison uses the same orbit script, renderer and balanced preset. D changes are temporary in-memory tests on a separate page. See [earlier run](../comparison/repeat/D.json).

## Equipment payload

| File | Bytes |
|---|---:|
| spec.js | 4,353 |
| equipment.glb | 1,519,260 |
| cloth-blue.jpg | 82,603 |
| walnut-color.jpg | 496,596 |
| maple-color.jpg | 443,279 |
| resin.png | 13,281 |
| ball-3.png | 8,580 |
| fabric-normal.jpg | 2,096,180 |
| walnut-normal.jpg | 442,897 |
| maple-normal.jpg | 275,968 |
| walnut-roughness.jpg | 556,628 |
| maple-roughness.jpg | 721,797 |

## Interpretation

The older studio repeats its earlier 15.7 FPS on hardware D3D11. Freezing shadow updates alone did little, though sampling existing shadows still costs time. Hiding plants removed roughly 69% of the visible triangles and recovered just 2.46 FPS. A quarter of the pixels raised throughput to 38.43 FPS. Pixel shading and bandwidth warrant attention before simplifying the corner. The earlier Chrome failures were not reproduced or diagnosed here.

In this smaller scene, removing three area lights at 720p reached the display cadence of about 60 Hz. This control loses the edge strips and fill reflections. Turning off MSAA alone improved the full lighting pass to 44.52 FPS with edge shimmer as a tradeoff. Both 540p without MSAA and Eco reach the same cadence, so the data do not establish an extra speed gain from caching the bed. Eco also loses fine bed normal response. The 1920 × 1080 viewport for the corner and 1280 × 720 viewport for D were fixed while the drawing buffer changed. No mobile measurements. Next profile a full scene with only one dynamic key, static fill captured in probes, adaptive resolution during orbit, and full resolution when stopped. Investigate first-use shader compilation and texture upload separately before attributing startup time to file size.
