from pathlib import Path
import json
lines=['# Edge • single-session comparison','', 'Intel HD Graphics 4600, ANGLE D3D11, headless Edge. One extra startup load of A before collection. Every variant uses the same local server, browser, camera path, five balls, cue, balanced shadows, 1920 × 1080 initialization, then 1280 × 720 orbit. 15 warm-up intervals and 90 measured requestAnimationFrame intervals. No PNG readback in this pass. Load order A, D, B, C, C-lite, B-lite, D-lite. No mobile tests.','', '|Variant|GLB MB|Resource bodies MB|Triangles without cue|Calls|Map MiB*|Init ms|FPS|Median ms|p95 ms|','|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|']
for k in 'A B Blite C Clite D Dlite'.split():
 r=json.loads(Path('repeat',k+'.json').read_text())
 assert '4600' in r['gpuName'] and len(r['frames'])==90
 lines.append('|'+ '|'.join(map(str,[k,round(r['glbs'][-1][1]/1e6,3),round(r['totalBody']/1e6,2),r['tri'],r['calls'],round(r['mem']/1048576,1),r['initialization'],round(r['fps'],2),round(r['median'],2),round(r['p95'],2)]))+'|')
lines+=['','* Unique material texture estimate at RGBA8 with mipmaps where generated. Actual GPU memory is not exposed by this counter. Includes shared room maps and excludes framebuffer, geometry and some HDR/shadow storage. Resource bodies are the sum of recorded encodedBodySize entries, not a cold internet transfer. B/C include the 5.076 MB A file for the common cue. Last-frame draw calls vary by camera and exclude some auxiliary passes. Initialization is scene startup through first render submission. Small differences are not statistically established.','', 'See [first pass](metrics.md) for the earlier capture sessions and the repeat folder for raw traces.']
print(*lines[4:13],sep='\n')
Path('performance.md').write_text('\n'.join(lines),encoding='utf8')

