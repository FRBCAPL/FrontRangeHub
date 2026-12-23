import json
from pathlib import Path
data=json.loads(Path('measurements.json').read_text())
r=data['B720']
labels=dict(B720='Corner 720p',B1080='Corner 1080p',B360='Corner 360p',B540='Corner 540p',Bkey='720p one area light + sky',Bflat='720p flat unlit control',Brepeat='720p repeat',BnoAA='720p MSAA off',B540noAA='540p MSAA off',Beco='540p Eco cached bed and MSAA off',D720='D studio balanced 720p',D360='D studio 360p',Dcached='D 720p shadow refresh frozen',DplantsOff='D 720p plants hidden',Drepeat='D 720p repeat')
files=[(name.rsplit('/',1)[-1],size) for name,size in data['files'] if name.endswith(('.glb','.png','.jpg','spec.js'))]
body=sum(s for n,s in files)
out=f"""# Performance · Corner 01

Edge {data['edge']} headless, {r['gpu']}. Local Windows i7-4770 machine. Benchmark after Blender exited. Each row covers 90 consecutive requestAnimationFrame intervals after 12 warm-up frames for the corner and 15 for the older studio. GPU readbacks and screenshots are outside timed intervals. Median and p95 in milliseconds. These intervals include browser scheduling and presentation backpressure. They are not GPU timer queries.

| Condition | FPS | Median | p95 | Triangles | Draw calls |
|---|---:|---:|---:|---:|---:|
"""
for key,name in labels.items():
 a=data[key]
 out+=f"| {name} | {a['fps']:.2f} | {a['median']:.1f} | {a['p95']:.1f} | {a['triangles']:,} | {a['calls']} |\n"
out+=f"""
The main pass counts are from Three.js renderer.info at the final orbit pose. Additional work in the shadow pass may be excluded. Different studies have different camera paths. Compare changes within each scene. Camera motion in the benchmark forces redraws while the demo idles on a still frame.

- Corner geometry, maps and material/camera data total **{body:,} bytes** by Resource Timing. The full local resource body sum including module dependencies is {sum(s for n,s in data['files']):,} bytes excluding the HTML. Reference PNGs are loaded only in offline or split mode.
- Unique image maps including the generated contact field occupy approximately **{r['mapBytes']/1048576:.2f} MiB** at RGBA8 plus mip chains, R8 for contact. This excludes framebuffers, AA, lookup tables, browser copies and driver allocations. Eco adds 0.25 MiB for the cached light field. There are {r['textures']} renderer texture objects reported on the first timed run.
- First B load from module start to initial render submission took **{r['init']:.0f} ms** on loopback. It excludes initial module downloads and does not wait for GPU completion. No remote cold-load inference.
- The previous D run recorded 15.71 FPS at 720p, median 60.8 ms, p95 74.9 ms. The comparison uses the same orbit script, renderer and balanced preset. D changes are temporary in-memory tests on a separate page. See [earlier run](../comparison/repeat/D.json).

## Equipment payload

| File | Bytes |
|---|---:|
"""
for n,s in files:out+=f'| {n} | {s:,} |\n'
Path('PERFORMANCE.md').write_text(out,encoding='utf-8')
