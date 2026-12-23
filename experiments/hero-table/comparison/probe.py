import bpy,numpy as np,glob,os,bmesh,json
from mathutils import Vector
from mathutils.bvhtree import BVHTree
for p in sorted(glob.glob('../external-models/*.glb')):
 n=p.split(os.sep)[-1].split('-')[0]
 bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=os.path.abspath(p))
 o=[o for o in bpy.context.scene.objects if o.type=="MESH"][0];bm=bmesh.new();bm.from_mesh(o.data);bm.transform(o.matrix_world)
 bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=1e-6)
 print(n,len(bm.verts),sum(e.is_boundary for e in bm.edges),sum(not e.is_manifold for e in bm.edges))
 tree=BVHTree.FromBMesh(bm);s=o.dimensions.x/2
 def ray(x,y):
  v=tree.ray_cast(Vector((x*s,y*s,2)),Vector((0,0,-1)))[0];return v.z/s if v else -1
 z=np.array([[ray(x,y) for x in np.linspace(-1,1,401)] for y in np.linspace(-.6,.6,241)])
 bed=z[60:180,55:345];print('scale',s,'bed',np.percentile(bed,[0,5,50,95,100]))
 for row in z[::9,::5]:print(''.join(' ' if k<-.5 else '-' if k<np.median(bed)-.01 else '.' if k<np.median(bed)+.01 else '#' for k in row))
 print('edges',[(i,round(z[145,i],4)) for i in range(358,401,3)],[(i,round(z[i,255],4)) for i in range(200,241,3)])
 np.save(n,z)
 bm.free()
