# Corner 01 · Equipment benchmark

Open [the comparison](http://127.0.0.1:8357/corner-lab/index.html?view=approach&mode=split) in Edge. If the local service has stopped, run `python ../comparison/server.py` from this directory. It binds to loopback and uses the existing Three.js install. There is no production entry point. The page requires WebGL 2. The PNGs also work offline.

## Art review

Drag across the image to move the split. The left is Blender Cycles, the right a fresh WebGL draw of the matching scene. Orbit unlocks the camera. Return to Split to restore the exact lens and pose. The [Eco view](http://127.0.0.1:8357/corner-lab/index.html?compact=1&mode=orbit) limits the drawing buffer to 960 pixels across, skips MSAA and caches the overhead lighting of the matte bed on a 256-square plane at load time. Reflections on the hard surfaces still respond to movement. The study ends outside the selected angles, so orbiting beyond the set can reveal cut edges.

| Inspect | Cycles A | WebGL B | Review question |
|---|---|---|---|
| Approach | [A](A-approach.png) | [B](B-approach.png) | Do both balls sit on the cloth and read as polished resin? |
| Pocket | [A](A-throat.png) | [B](B-throat.png) | Follow the return, stitching, facing edge, shelf and fall into shadow. |
| Cue tip | [A](A-detail.png) | [B](B-detail.png) | Inspect the chalk crown, leather layers, pad, ferrule and print edge. |
| Rail | [A](A-sight.png) | [B](B-sight.png) | Check grain direction, inlay border, bevel highlight and casting joint. |
| Cue line | [A](A-line.png) | [B](B-line.png) | Look under the cushion and along the shaft at grazing incidence. |

[Comparison sheet](Comparison.jpg) · [Eco screenshot](Eco.png) · [Measurements](PERFORMANCE.md) · [Raw samples](measurements.json)

## Editable assets

Open **Corner01.blend** in Blender 5.3.1. The model, packed texture inputs, materials, four area sources, five named cameras and modifier stacks are editable. Six collections separate the assemblies. All five final images use 1920 × 1080 CPU Cycles, adaptive sampling from 5 to 64 samples, threshold 0.028, denoising, seven bounces and AgX Medium High Contrast. These are practical high-quality reference settings. They leave room for cleaner sampling and further art work.

The original design uses the [WPA equipment specification](https://wpapool.com/wp-content/uploads/2024/01/RECOMMENDED-EQUIPMENT-SPECIFICATIONS.pdf) for nominal dimensions. It uses a 114.3 mm corner mouth between noses, 142° plan cut, 13° facing draft, 44.45 mm shelf, 36.29 mm nose height, 317.5 mm sight pitch, 57.15 mm balls and a roughly 12.7 mm tip. The cloth plane is at zero. It is a regulation-inspired corner study with an original casting and leather return. No manufacturer's cross section, full playing area, collision behavior or certification is implied.

**Corner01-Macro.blend** is the revised master for tip inspection. Its cue-ball print is the same pattern regenerated analytically at 2048 × 1024 with filtered edges by print_mask.py. The updated detail render and all five live WebGL captures use this print. The other four Cycles images and the Eco screenshot predate the print revision. Compare [original detail](detail-original.png) with [revised detail](A-detail.png). Render the revised detail last with macro.py when reproducing the set. The 13 KB print still costs about 10.7 MiB after decoding and mipmapping. A procedural shader would remove that cost.

**equipment.glb** contains the browser geometry and material slots. Load it with **spec.js** and **lab.js** to restore the materials. The model uses meter units, three-segment export bevels where applicable, joined groups of details and shared maps. The Blender source retains the separate detail objects. Both cameras use a horizontal 36 mm gate. WebGL converts Blender XYZ to X,Z,−Y and computes vertical FOV from lens and aspect. No offline render is sampled by the 3D renderer.

**model.py** is the original build recipe. Running it overwrites the local Blender master and GLB. Keep a copy of artist edits before regenerating. Run Blender in background with `--python render.py -- approach throat detail sight line` in this folder for new references. If rebuilding geometry, synchronize bench.json with the exported default object in spec.js. Run capture.py, sheet.py and measure.py with the existing Python Playwright, Edge and Pillow environment. verify.py checks the slider, orbit and access to the older test. The older study is only read in memory.

## Rights and provenance

- Original Blender geometry, staging and custom shader work for this study. No downloaded AI models, Candidate D parts or brand artwork are incorporated.
- Existing local maps from the studio study include Jenelle van Heerden's [Walnut Veneer](https://polyhaven.com/a/walnut_veneer) and [White Maple Veneer](https://polyhaven.com/a/white_maple_veneer), under [Poly Haven CC0](https://polyhaven.com/license). Color, roughness and normal maps are shared.
- [ambientCG Fabric 034](https://ambientcg.com/view?id=Fabric034) under [CC0](https://docs.ambientcg.com/license/) provides the recolored blue and normal detail. It approximates tournament cloth. See [studio register](../studio-study/ASSET_REGISTER.md).
- Original project ball artwork from [the existing texture register](../ASSET_LICENSES.md). The existing Three.js distribution is MIT licensed. Retain its copyright and license if redistributing the library.
- The concept images informed art direction only. No manufacturer images, photos or generated studio backgrounds are embedded.

 
## Art direction verdict

The pocket return, stitch relief, metal reveal, separate facing and engraved sight border read better at grazing angles than a single texture on a rail. The near-black casting remains too uniform, the corners of the facings look thin and the wood highlight needs a real finish reference. The blue is legible, but the static weave still reads like generic fabric in close shots. The perfect leather contour and repeated stitch spacing make the construction look newly machined. This is a useful benchmark, short of a photograph.

Cycles gives the underside of the shaft a soft blue return, models contact and interreflection and carries a broad reflection across the walnut. WebGL approximates bounce using surface orientation and shades the bed with a distance-based contact field fixed to the staged ball and cue positions. The darker band below the nose is too continuous and the inner leather can disappear into shadow. It has no dynamic occlusion for moving equipment. A physical game must regenerate moving contacts and separate them from any baked rail occlusion. Tonal differences remain between the two AgX implementations and exposure treatments.

For the next pass, photograph the same corner square on, at bed level, above the mouth, and at grazing incidence along the rail. Include a ruler and neutral card in one frame and lock the exposure and white balance. Capture the lamp reflected in a clean ball. Get one cross-polarized and one unpolarized wood sample if feasible. The difference helps separate grain from finish. First match the cushion return, facing thickness, liner fit and real shelf silhouette. Then match the luster of the finish, stitched leather and cloth weave. Only then judge a full table. The economical lighting pass deserves testing at full table scale before any graphics architecture commitment.
