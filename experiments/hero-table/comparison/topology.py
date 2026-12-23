from pathlib import Path
import json,struct,collections,math
out={}
for p in [*Path('../external-models').glob('*.glb'),*Path('.').glob('*.glb'),Path('../assets/models/hero-table-refined.glb')]:
 b=p.read_bytes();l=struct.unpack_from('<I',b,12)[0];g=json.loads(b[20:20+l]);offset=l+28
 def rows(i):
  a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];base=offset+v.get('byteOffset',0)+a.get('byteOffset',0)
  fmt='<'+{'SCALAR':'','VEC3':'3','VEC2':'2'}[a['type']]+{5123:'H',5125:'I',5126:'f'}[a['componentType']]
  return [struct.unpack_from(fmt,b,base+j*v.get('byteStride',struct.calcsize(fmt))) for j in range(a['count'])]
 ms=[m for mesh in g['meshes'] for m in mesh['primitives']]
 report=out[p.name]=dict(bytes=len(b),glbTriangles=sum(g['accessors'][m['indices']]['count']//3 for m in ms),meshes=len(g['meshes']),materials=len(g.get('materials',[])),images=len(g.get('images',[])))
 if len(ms)!=1:continue
 m=ms[0];report['attributes']=list(m['attributes']);v=rows(m['attributes']['POSITION']);idx=[i[0] for i in rows(m['indices'])]
 lookup={};a=[lookup.setdefault(x,i) for i,x in enumerate(v)];par=list(range(len(v)))
 def root(i):
  while par[i]!=i:
   par[i]=par[par[i]];i=par[i]
  return i
 edges=collections.Counter()
 for i in range(0,len(idx),3):
  x,y,z=[a[j] for j in idx[i:i+3]]
  for u,w in [(x,y),(y,z),(z,x)]:
   edges[min(u,w),max(u,w)]+=1
   par[root(u)]=root(w)
 c=collections.Counter(root(i) for i in lookup.values())
 report.update(exactPositionComponents=len(c),largestComponentVertices=sorted(c.values(),reverse=True)[:10],boundaryEdgesAfterExactWeld=sum(i==1 for i in edges.values()),nonManifoldOverTwo=sum(i>2 for i in edges.values()))
Path('topology.json').write_text(json.dumps(out,indent=2))

