import json
from pathlib import Path
folder=Path(__file__).resolve().parent
doc="""# Visual clarity · Play Pool 3D

[Play locally](http://127.0.0.1:8362/) · [Compare matching captures](http://127.0.0.1:8362/clarity/index.html)

## Diagnosis

At a 1920 × 1080 CSS viewport, DPR 1, the original Balanced game submitted 1366 × 768 pixels, just 50.6% of the displayed pixel count. Edge reported zero MSAA samples. Eco, Balanced and High used fixed width ceilings of 960, 1366 and 1920 respectively, including on higher-density displays. Eco and Balanced could shrink as low as 72% of those widths during motion and retain the reduced scale afterward. This last issue follows from the code. The measured before runs stayed at 1366. The old renderer already skipped unchanged frames.

The original material maps for cloth, walnut, maple, plaster, floor and concrete were 1024² with generated mipmaps, linear magnification, trilinear minification and 2× anisotropy. The ball prints were 512² with hard-threshold numerals, and the cue-ball map was 2048 × 1024. The local cube reflection and contact gradient were each 128 pixels across. The surface maps were adequately sized. Anisotropy matters for receding surfaces. Upscaling and absent edge sampling dominated the aliasing on rails, pockets, guides and balls. Some number patches faced away even before the first stroke.

Corner Lab's standard renderer requests MSAA, allows 1920 pixels of width, and uses up to 4× anisotropy. Close-ups devote far more screen pixels to the same object. Its area lights, physically based shading and AgX treatment differ from the playable renderer. The offline Cycles images are a separate reference.

## Changes

Edge supplied four MSAA samples with antialiasing enabled. The browser chooses the actual count. Guide widths follow buffer scale. Spheres use 56 × 36 segments instead of 36 × 24. Numbered balls use generated 1024 × 512 prints with antialiased bold digits, the original palette, opposed medallions and stripe proportions. A slight mip bias and localized glare reduction keep the ink visible. The number patches start inclined toward the overhead and table views and then roll normally. No labels follow the camera. Distant, occluded and rotated-away numbers can still be unreadable. Equipment dimensions, camera motion, controls and physics are unchanged.

| Profile | Active scale | Still scale | Anisotropy requested |
|---|---|---|---|
| Eco | 75% | 100% | 2× |
| Balanced | 100% | 100% | 4× |
| High | 100% | 150% | 8× |
| Ultra | 150% | 200% | 16× |

Scale is per axis relative to physical display pixels except Eco, which starts from at most DPR 1 and 1920 pixels wide. WebGL hardware limits also apply. During slow shots only, Eco and Balanced can scale down further to 75% and 84% of their moving targets respectively. Neither adjustment occurred in the new Balanced measurements. High and Ultra use no adaptive reduction. When motion stops, adaptive reductions clear. One additional frame after 240 ms of inactivity refines Eco, High or Ultra. High at 1440 × 900 was verified to return to 2160 × 1350 after the low-view camera settled and to submit zero draws in a subsequent 600 ms idle sample. The cue camera takes about 700 ms to recenter, so sampling at 850 ms after a shot can precede refinement.

## Measurements

Headless Edge 159 on Intel HD Graphics 4600 via ANGLE D3D11. Each view used the same 1920 × 1080 viewport, DPR 1, Standard guides and a fresh rack. Continuous aim changed angle each animation frame. Each row summarizes 119 submission intervals after warmup. Breaks used 90% power. FPS, median and 95th-percentile milliseconds are based on performance.now after rendering. This includes browser scheduling and backpressure. It is not GPU timing or a measurement of display latency. Single runs exclude transition and first-resize hitches. No mobile tests. Initial module-to-render submission was 1.39 s before and 1.83 s after on loopback.

| Preset | View | Still buffer | Aim FPS | Median ms | p95 ms | Break FPS | Median ms | p95 ms |
|---|---|---|---:|---:|---:|---:|---:|---:|
"""
for tag in ['before','after']:
 data=json.loads((folder/(tag+'.json')).read_text())
 for key,d in data.items():
  if '-' not in key:continue
  q,v=key.split('-')
  def metrics(t):
   return ' | '.join(str(t[k]) for k in ('fps','median','p95')) if t else '— | — | —'
  doc+=f"| {tag} {q} | [{v}]({tag}-{key}.png) | {' × '.join(map(str,d['still']['buffer']))} | {metrics(d['aim'])} | {metrics(d.get('shot'))} |\n"
doc+="""
[Baseline samples](before.json) · [Updated samples](after.json) · [DPR 2 verification](dpr2.json)

The original captures and results are archived. To retest the running build without overwriting them, run `python clarity.py repeat Balanced High Eco Ultra` from the prototype directory. The extra DPR test emulates two device pixels per CSS pixel, not an additional hardware device.
"""
(folder/'REPORT.md').write_text(doc,encoding='utf8')
