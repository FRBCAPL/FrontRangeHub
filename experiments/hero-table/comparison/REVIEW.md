# Play Pool • External equipment review
22 December 2026 • Local visual study only

**Select D for the next art review.** The strongest transferable idea from both generated assets is the shape of the base. The most useful detail from 3D Valley is the continuous curve around the pocket. The full AI tables fall short from shooting distance. I would retain D's reconstructed assembly, commission or hand-refine one corner and one side jaw, then repeat the close-ups before spending on additional equipment.

## Review sequence

1. [Drag between A and D](http://127.0.0.1:8357/comparison/review.html). Start at Corner and switch to Side. Inspect the dark triangles under the facing ends. Toggle clay to judge shape.
2. Compare B against C in clay and select Cabinet to remove the floor. For the normal studio and all live views, [open the 3D scene](http://127.0.0.1:8357/comparison/index.html?model=D&camera=standing). H toggles the interface. Orbit supports drag and zoom. The comparison is local to this computer. Restart with python server.py from this folder if needed. The local server binds 127.0.0.1 only and reads the existing Three.js installation.
3. [Full-resolution view directory](shots/) contains 81 PNGs at 1920 × 1080. A/B/C/D identify the equipment. The default set covers all eight named views, with Orbit captured from the reset angle. Clay isolates shape, orig shows A and D GLB materials, and lite shows reduced copies. B is supplied with an atlas and C has no authored materials in either studio or original mode. The separate clay profile hides the floor to expose legs. [All views](comparison.jpg) · [Clay](clay.jpg) · [Cabinets](cabinet.jpg) · [Original and studio](finish.jpg) · [Reduced copies](reduction.jpg) · [Native detail](closeups.jpg) · [Reduction details](lod.jpg).
4. [Cycles corner](cycles-corner.png) and [Cycles standing](cycles-standing.png) use the final D file, CPU path tracing, 16 samples and denoising. These are look references with matching camera positions and a simplified studio, different illumination, material mapping and AgX display transform. They are not pixel-matched engine benchmarks. Smoother light falloff helps the cushion and cabinet. The abrupt jaw ends persist. Better lighting alone cannot repair them.

## What the source files contain

The [Blender inspection](inspection.json) and [raw glTF audit](topology.json) count different things. Blender discards a triangle from B during import. The raw B file contains 197,305 indexed triangles and Blender produces 197,304. UV splits create many apparent boundaries. The weld audit merges exact coordinates for diagnosis only. A second Blender test merged vertices at 0.000001 source units, a different tolerance.

| Asset | Playing equipment | Exterior and finishing | Reuse |
|---|---|---|---|
| A | Flat, specified bed and separate cushions. Two-lobed pocket backing and a visible brown under-cushion gap. | 18 discrete sights, narrow supports and separate collars and feet. Studio wood response is subdued. | Strongest editable engineering source. |
| B | Flat central sample. Broadly smooth rails but dents, rounded-over jaws, uneven lip heights and dark pocket wells. No separately authored liner or shelf. | Convincing rounded metallic-looking corners and substantial tapered feet at a distance. Distorted sight bumps and bright printed accents break the illusion up close. | Single UV atlas, 133,249 imported vertices. 11 exact-position islands, 96,289 vertices in the largest. 61 open edges and 150 edges having more than two incident triangles after exact weld. No clean cabinet/rail split. |
| C | Six depressions, faceted irregular mouths and soft transitions through the cushion and rail. Raised sight-like features lack crisp inlays. | Strong leg silhouette, indistinct corner hardware, fused panels and foot shapes. No separate metal or leather surface. | 10,002 vertices, one connected shell, no open or over-shared edges in the weld audit. Positions only. No authored UV, normals, material or texture. Clay mode computes normals. Clean connectivity does not imply clean manufactured forms. |
| D | Retains A's measured cushion tips, cue, ball scale and sight positions. Extends cloth under the cushion, replaces the bed contour, back wall, drop cup and lip with rounded sections. | Four fitted pedestals, side bridges, feet, walnut, graphite and nickel detailing. No external mesh or texture pasted in. | 38 GLB meshes, 14 materials, 9 embedded images. Hardware joined by finish. 45,856 triangles including cue, 37,408 table only. |

[3D Valley atlas preview](atlas.jpg) shows the 2048² color and metallic-roughness maps. Patchy dark green illumination and bright streaks occur in the color image itself. Their cause cannot be established from the file. They remain fixed as the viewer moves and are unsuitable for a relightable cloth or rail finish. No normal map supplied. C cannot have baked texture highlights because it contains no images. Its untextured white render is the loader fallback.

## Dimensional evidence and limits

[Profile results](profile.json) come from Blender top-down ray intersections on a 401 by 241 grid. A central height median establishes the cloth datum. The first rise above that datum by 0.012 normalized half-length approximates the rail on 99 longitudinal and 156 transverse sections away from pocket gaps. These are surface-rise estimates with roughly 7–8 mm sampling after fitting, not certified nose or shelf measurements. Flatness is peak-to-peak central height including any tilt, not a deviation from a fitted best plane. The mesh source units do not establish manufactured sizes.

| Donor | Approximate length/width | Width at 2540 mm length | Central height range | Left/right or long-rail variation |
|---|---:|---:|---:|---|
| B | 2.060 | 1233 mm | 0.032 mm | Below sample step across selected sections |
| C | 2.155 | 1179 mm | 1.98 mm | Up to one grid interval |

B and C are uniformly length-fitted, centered and aligned to cloth height. They extend about 155 and 236 mm below the 762 mm studio floor respectively. Contact and shadows can disagree with C's uneven bed. Do not independently stretch the axes to mask these errors. A and D target 2540 × 1270 mm and 57.15 mm balls. In D the centerline shelf references are 44.45 and 6.35 mm. Full facing clearances and shelf acceptance are unvalidated.

The shipping engine uses 540.77 × 245.68 effective units and 15-unit balls. Its aspect and relative ball size differ. No single scale can align this regulation study to production contacts. For a future shipping-compatible visual mesh, drive the bed, nose lines, ball diameter and pocket acceptance references from that authoritative profile, then refit the surrounding artwork. Keep regulation and playable variants explicitly separate. No gameplay or physics changes were made.

## Optimization decisions

[Capture measurements](metrics.md) count the table after detaching the common cue. B and C load the full A file for that shared cue. Extract a common cue-only resource before any shipping benchmark. The room, cue, balls and fixtures alone account for roughly 217,596 submitted triangles in the last orbit sample. C is much cheaper to shade and offers no evidence of textured performance. A and D use identical studio maps. Reducing D alone cannot resolve the frame budget.

B-lite protects the upper assembly and reduces the lower body. Inspect the legs for silhouette and shading changes. C-lite adds smooth normals as well as decimation, softening facets and blurring rail ridges. D-lite reduces rim segments, foot segments and secondary geometry. D's close-up image change is small, but the lip is more polygonal. Whole-frame mean absolute RGB deltas on a 0–255 scale at the side pocket are 0.001 for B, 0.78 for C and 0.016 for D. They include background and can conceal localized defects.

Retain the full D pocket at shooting distance. Use reduced shapes at wide angles only where a measured gain warrants a second file. Prioritize reducing room geometry, sharing plant and hardware resources, extracting the cue and benchmarking cheaper shadow settings. For texture work, author UVs per part, use tiled cloth and grain-oriented walnut, bake microdetail only onto matching simplified surfaces and compare KTX2 against source color and normal maps on device. No KTX2 savings, normal-map bake or mobile frame rates are claimed.

## Art release decision

D wins the matched comparison, but its thin metal trim, nearly cylindrical wells, visible triangular gaps under the jaws, stiff transitions into the facings, restrained grain and dark cabinet remain short of the target. The cue is shared and can intersect the rear rail in the static pose. Next, model one continuous cast surround with attached rubber facing, a real bevel and leather return, fitted against the same pocket section. Check the actual model in clay and in a lit studio at rail height. Keep additional venues, playback and gameplay out of this review.

See [asset and licensing register](ASSET_REGISTER.md) before distributing any files. The study is for local review only.

