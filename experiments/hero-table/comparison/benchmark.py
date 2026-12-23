# Warm the shared shaders with an unreported A load. Then visit every variant
# in one Edge process. Do not read pixels during the timed interval.
from pathlib import Path
src=Path('capture.py').read_text(encoding='utf-8-sig')
src=src[:src.index('  for cam in')]+src[src.index("  if finish!='studio'"):]
src=src.replace("  if finish!='studio':continue","  if k=='Awarm':continue")
src=src.replace("Path(k+'.json')","Path('repeat',k+'.json')").replace('return {gpuName,','return {totalBody:performance.getEntriesByType("resource").reduce((a,e)=>a+e.encodedBodySize,0),gpuName,')
Path('repeat').mkdir(exist_ok=True)
import sys
sys.argv=['benchmark.py','Awarm','A','D','B','C','Clite','Blite','Dlite']
exec(compile(src,'capture.py','exec'))
