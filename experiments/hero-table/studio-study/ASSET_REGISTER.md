# Professional Studio Artwork Study — asset and licensing register

Acquisition date for the external assets: 21 December 2026.

No assets were purchased. No paid subscriptions or external accounts were created.
The Poly Haven and ambientCG license pages were checked on 21 December 2026.
Both state that their assets are released under CC0.

License sources:

- Poly Haven: https://polyhaven.com/license — assets are licensed as CC0.
- ambientCG: https://docs.ambientcg.com/license/ — all assets are provided under Creative Commons CC0 1.0 Universal.

CC0 permits commercial use, modification, and redistribution, including delivery of files to a browser. Attribution is recorded here even though CC0 does not require it.

## External assets

| Asset | Creator | Source | License | Original files | Browser files | Use and modifications |
|---|---|---|---|---|---|---|
| Walnut Veneer | Jenelle van Heerden | https://polyhaven.com/a/walnut_veneer | CC0 | `assets/source/polyhaven/walnut_veneer/` | `assets/browser/walnut-color.jpg`, `walnut-normal.jpg`, `walnut-roughness.jpg` | Rail caps, legs, slats, cue rack, and shelves. Copied at 1K. Tinted toward a warmer brown on the table. UV coordinates projected so grain follows each rail. Reflection strength reduced so grazing views keep the wood color. |
| White Maple Veneer | Jenelle van Heerden | https://polyhaven.com/a/white_maple_veneer | CC0 | `assets/source/polyhaven/white_maple_veneer/` | `assets/browser/maple-color.jpg`, `maple-normal.jpg`, `maple-roughness.jpg` | Cue shaft. Copied at 1K. UV coordinates mapped around the shaft so the grain runs lengthwise. |
| Concrete Wall 009 | Charlotte Baglioni | https://polyhaven.com/a/concrete_wall_009 | CC0 | `assets/source/polyhaven/concrete_wall_009/` | `assets/browser/concrete-wall-color.jpg`, `concrete-wall-normal.jpg`, `concrete-wall-roughness.jpg` | Studio back wall. Copied at 1K, repeated, and tinted. |
| Plastered Wall 05 | Charlotte Baglioni | https://polyhaven.com/a/plastered_wall_05 | CC0 | `assets/source/polyhaven/plastered_wall_05/` | `assets/browser/plaster-color.jpg`, `plaster-normal.jpg`, `plaster-roughness.jpg` | Studio side walls and the room used by the professional-material stage. Copied at 1K, repeated, and tinted. |
| Concrete Floor | eye-candy.xyz | https://polyhaven.com/a/concrete_floor | CC0 | `assets/source/polyhaven/concrete_floor/` | `assets/browser/floor-color.jpg`, `floor-normal.jpg`, `floor-roughness.jpg` | Studio floor and the floor in the professional-material stage. Copied at 1K, repeated, and darkened. |
| Studio Small 01 | Greg Zaal | https://polyhaven.com/a/studio_small_01 | CC0 | `assets/source/polyhaven/studio_small_01/studio_small_01_1k.hdr` | `assets/browser/studio-small-01.hdr` | Reflection environment for calibrated stages. Converted to a prefiltered environment map at runtime. |
| Potted Plant 01 | Rico Cilliers | https://polyhaven.com/a/potted_plant_01 | CC0 | `assets/source/polyhaven/potted_plant_01/` | Loaded directly from the source glTF, binary, and 1K textures | Two plants in the studio, scaled and rotated. Leaf materials use alpha testing and double-sided rendering. |
| Fabric 034 | ambientCG | https://ambientcg.com/view?id=Fabric034 | CC0 1.0 | `assets/source/ambientcg/Fabric034_1K-JPG.zip` and extracted files in `assets/source/ambientcg/Fabric034/` | `assets/browser/cloth-blue.jpg`, `fabric-normal.jpg`, `fabric-roughness.jpg` | Cloth surface study. The source color was recolored to tournament blue and its contrast was compressed to 28% of the original variation. Normal and roughness maps are copied from the source. The normal influence is reduced to 0.006 and the texture is repeated at a fine scale. This is a felt approximation, not a scan of tournament worsted cloth. |

The 1K downloads are the source resolution retained for this study. Higher-resolution versions remain available from the original libraries if a later quality level needs them.

## Original project assets

| Asset | Location | License | Notes |
|---|---|---|---|
| Refined Blender table and cue | `../assets/models/hero-table-refined.glb` | Original project work | Loaded without changing the source file. Regulation playing geometry is retained. |
| Ball artwork | `../assets/textures/ball-*.png` | Original project work | Existing ball images for the cue ball and balls 3, 6, 8, and 9. |
| Instructional diagram | `assets/browser/training-diagram.png` | Original project artwork | Drawn for this study and placed in a frame on the back wall. |
| Studio architecture, fixture, cue rack, shelves, and accessories | `src/studio.js` | Original project geometry | Dimension-driven boxes, planes, and cylinders with the licensed surface materials. |
| Earlier prototype assets | `../ASSET_LICENSES.md` | See that register | Unchanged by this study. |

## Distribution note

The studio page loads the plant from `assets/source/polyhaven/potted_plant_01/`. That source model is about 5.3 MB of binary geometry plus its textures. It has not been reduced for browser delivery. CC0 allows this delivery.
