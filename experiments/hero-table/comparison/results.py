import json,hashlib
from PIL import Image,ImageDraw,ImageStat,ImageChops
from pathlib import Path
for n,row in json.loads(Path('inspection.json').read_text()).items():
 path=next(Path('../external-models').glob(n+'*.glb')) if n!='hero' else Path('../assets/models/hero-table-refined.glb')
 assert hashlib.sha256(path.read_bytes()).hexdigest()==row['sha']
lines=['|Study|Table GLB bytes|All GLBs bytes|Table triangles|Last orbit frame triangles|Calls|Maps MiB*|Init ms|FPS|Median ms|p95 ms|','|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|']
for k in 'A B Blite C Clite D Dlite'.split():
 r=json.loads(Path(k+'.json').read_text())
 assert '4600' in r['gpuName']
 lines.append('|'+ '|'.join(map(str,[k,r['glbs'][-1][1],sum(x[1] for x in r['glbs']),r['tri'],r['sceneTri'],r['calls'],round(r['mem']/1048576,1),r['initialization'],round(r['fps'],2),round(r['median'],2),round(r['p95'],2)]))+'|')
print(*lines,sep='\n')
Path('metrics.md').write_text('\n'.join(lines)+'\n\n* Estimated unique material maps at RGBA8 plus generated mip levels. This excludes framebuffers, shadow targets, program storage and scene-level HDR overhead. Not driver VRAM. Edge headless D3D11, balanced preset, initial 1920 × 1080 startup through first render then 1280 × 720 orbit. 15 warmup frames and 90 timed intervals. Calls and triangles are Three.js final orbit frame counters, not a count of all shadow passes. Local HTTP, single passes with mixed cache states. D was first in its run. B and C also fetch A to share its cue. Timing traces and GLB resource sizes are in per-variant JSON.\n')
for p in Path('shots').glob('*.png'):
 with Image.open(p) as im: assert im.size==(1920,1080);im.verify()
for k in 'BCD':
 print(k,end=' ')
 for cam in ['standing','corner','side','shooting','overhead']:
  a,b=[Image.open(f'shots/{k}{t}-{cam}.png').convert('RGB') for t in ['','lite']]
  diff=ImageChops.difference(a,b);print(cam,round(sum(ImageStat.Stat(diff).mean)/3,3),end=' ')
 print()

