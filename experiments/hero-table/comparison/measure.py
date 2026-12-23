import numpy as np,glob,json,struct
from pathlib import Path
summary={}
for n in ['3dvalley','hunyuan']:
 z=np.load(n+'.npy');bed=z[60:180,55:345];mid=np.median(bed);s=.500812 if n=='3dvalley' else .980014
 def edges(a):
  idx=np.where(a>mid+.012)[0];c=len(a)//2;return [max(idx[idx<c])-c,min(idx[idx>c])-c]
 X=np.array([edges(z[j]) for j in range(71,170)])*.005
 Y=np.array([edges(z[:,j]) for j in list(range(92,170))+list(range(230,308))])*.005
 W=np.median(X,axis=0);H=np.median(Y,axis=0);f=2.54/(W[1]-W[0])
 result=dict(fit=round(float(f/s),6),origin=[s*W.mean(),s*mid,-s*H.mean()],width_m=(H[1]-H[0])*f,ratio=(W[1]-W[0])/(H[1]-H[0]),bedRangeMM=np.ptp(bed)*1000*f,sideEdgesMM=(np.ptp(Y,0)*1000*f).tolist(),endEdgesMM=(np.ptp(X,0)*1000*f).tolist())
 print(n,result);summary[n]=result
Path('profile.json').write_text(json.dumps(summary,indent=2))
for p in list(Path('.').glob('*.glb'))+list(Path('../external-models').glob('*.glb'))+list(Path('../assets/models').glob('*.glb')):
 b=p.read_bytes();g=json.loads(b[20:20+struct.unpack_from('<I',b,12)[0]])
 print(p.name,len(b),sum(g['accessors'][x['indices']]['count']//3 for mesh in g['meshes'] for x in mesh['primitives']),len(g['meshes']),len(g.get('materials',[])))
