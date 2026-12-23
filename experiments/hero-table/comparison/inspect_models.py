import bpy,numpy as np,glob,json,struct,hashlib,os
from mathutils import Vector
report={}
for p in sorted(glob.glob('../external-models/*.glb'))+glob.glob('../assets/models/*.glb'):
 b=open(p,'rb').read();g=json.loads(b[20:20+struct.unpack_from('<I',b,12)[0]])
 name=os.path.basename(p).split('-')[0];print(name,g['asset'],len(g['meshes']),len(g.get('materials',[])),flush=True)
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=os.path.abspath(p))
 rows=[]; pts=[]
 for o in bpy.context.scene.objects:
  if o.type!='MESH' or 'cue' in o.name.lower():continue
  m=o.data;m.calc_loop_triangles()
  v=np.array([list(o.matrix_world@x.co) for x in m.vertices]);pts.append(v)
  e=np.zeros(len(m.edges),dtype=int);m.loops.foreach_get('edge_index',e:=np.empty(len(m.loops),np.int32))
  count=np.bincount(e,minlength=len(m.edges))
  rows.append(dict(name=o.name,vertices=len(v),tri=len(m.loop_triangles),uv=len(m.uv_layers),materials=[a.name for a in m.materials if a],boundary=int(sum(count==1)),multi=int(sum(count>2)),degenerate=sum(f.area<1e-12 for f in m.polygons)))
 V=np.concatenate(pts)
 report[name]=dict(sha=hashlib.sha256(b).hexdigest(),bytes=len(b),objects=rows,images=[(i.name,list(i.size)) for i in bpy.data.images],bounds=[V.min(0).tolist(),V.max(0).tolist()])
 print(report[name]['bounds'],sum(x['tri'] for x in rows),rows[0],report[name]['images'][:5],flush=True)
 if name!='hero':
  np.savetxt(name+'.xyz',V,fmt='%.6f')
json.dump(report,open('inspection.json','w'),indent=2)
