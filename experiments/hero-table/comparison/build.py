import bpy,os,glob,math,sys,bmesh,numpy as np,json
from math import pi,sin,cos,sqrt
from mathutils import Vector
sys.dont_write_bytecode=True
sys.path.insert(0,os.path.abspath('../blender'))
import geometry as G
from pocket_layout import pockets
def read(p):
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=os.path.abspath(p))
def save(n):
 bpy.ops.export_scene.gltf(filepath=os.path.abspath(n+'.glb'),export_format='GLB',export_apply=True,export_image_format='AUTO')
def mat(n,c,r,m=0):
 a=bpy.data.materials.new(n);a.use_nodes=True
 f=a.node_tree.nodes.get('Principled BSDF').inputs;f['Base Color'].default_value=(*c,1);f['Roughness'].default_value=r;f['Metallic'].default_value=m
 return a
def shell(n,grid,material,smooth=True):
 bm=bmesh.new();rings=[[bm.verts.new(G.to_blender(*v)) for v in row] for row in grid]
 for a,b in zip(rings,rings[1:]):
  for i in range(len(a)-1):bm.faces.new((a[i],a[i+1],b[i+1],b[i]))
 bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
 return G.new_object(n,bm,material,smooth=smooth)
def hybrid(low):
 read('../assets/models/hero-table-refined.glb')
 wood=bpy.data.materials['rail-wood'];cloth=bpy.data.materials['tournament-cloth']
 for o in list(bpy.context.scene.objects):
  if o.name in ['playing-bed','rail-frame','pocket-backs','pocket-liners']:bpy.data.objects.remove(o,do_unlink=True)
 dark=mat('Graphite leather',(.015,.012,.011),.39);steel=mat('Champagne nickel',(.44,.32,.19),.26,.82)
 outline=[];bed=[];N=24 if low else 48
 layout={p['id']:p for p in pockets()}
 for key,first in zip(['corner-head-south','side-south','corner-foot-south','corner-foot-north','side-north','corner-head-north'],[1,0,0,1,1,0]):
  p=layout[key];d=Vector(p['outward']);M=Vector(p['mouth_mid']);A=Vector(p['tips'][first]);B=Vector(p['tips'][1-first]);T=(B-A).normalized()
  corner=p['type']=='corner';r=.057 if corner else .052
  h=.04921;depth=(p['mouth']/2+sqrt(2)*h-r) if corner else h
  def pt(u,v):return tuple(M+T*u+d*v)
  def arc(radius):return [pt(-radius*cos(pi*i/N),depth+radius*sin(pi*i/N)) for i in range(N+1)]
  outline.extend(arc(r+.008))
  # Slate fall line through the specified shelf, with cloth extending underneath the facings.
  def extend(tip):
   v=Vector(tip)
   if abs(abs(v.y)-.635)<.001:v.y+=math.copysign(.032,v.y)
   else:v.x+=math.copysign(.032,v.x)
   return tuple(v)
  bed.extend([extend(A),tuple(A)]);bed.extend([pt(-r*cos(pi*i/N),p['shelf']+r*(1-sin(pi*i/N))) for i in range(N+1)]);bed.extend([tuple(B),extend(B)])
  def section(label,profile,material):
   shell(label+key,[[(*xy,z) for xy in arc(r+delta)] for delta,z in profile],material)
  section('cup-', [(-.014,-.134),(-.004,-.051),(0,.037),(.0005,.044),(.002,.046),(.005,.047),(.014,.047),(.017,.045),(.017,.041)],dark)
  section('trim-',[(.015,.0446),(.017,.046),(.020,.046),(.022,.045),(.022,.044)],steel)
  # Vertical drop liner and a recessed base.
  shell('drop-'+key,[[(*pt(-rr*cos(2*pi*i/N),p['shelf']+r+rr*sin(2*pi*i/N)),z) for i in range(N+1)] for rr,z in [(r,-.001),(r,-.037),(.042,-.125),(.001,-.127)]],dark)
  for sign in [-1,1]:
   end=Vector(pt(sign*r,depth));tip=Vector(pt(sign*p['mouth']/2,0))
   # Backing behind the cushion tip, leaving nose and opening clear.
   start=tip.lerp(end,.69)
   shell('welt-'+key,[[(*(v+T*sign*dx),z) for v in (start,end)] for dx,z in [(0,-.036),(0,.039),(.002,.044),(.012,.044),(.015,.04)]],dark)
 G.rail_inner_outline=lambda:outline
 G.bed_outline=lambda:bed
 rail=G.build_rail(wood);G.uv_project(rail);G.planar_uv(G.build_bed(cloth))
 for sx in (-1,1):
  for sy in (-1,1):
   grid=[]
   for rad,z in [(.030,-.058),(.032,-.055),(.032,.040),(.030,.044),(.027,.045),(.002,.045)]:
    grid.append([(sx*(1.3934+rad*cos(t)),sy*(.7584+rad*sin(t)),z) for t in [i*pi/32 for i in range(17)]])
   shell('Corner shoe',grid,steel)
 # Rebuild the tapered pedestal profile from measured studio datums.
 for o in list(bpy.context.scene.objects):
  if o.name.startswith(('leg-','leveling-','apron')):bpy.data.objects.remove(o,do_unlink=True)
 shellmat=mat('Satin graphite',(.041,.048,.054),.36,.26)
 def solid(name,x,y,profile,material):
  bm=bmesh.new();loops=[]
  for z,a,b in profile:
   loops.append([bm.verts.new((x+u,y+v,z)) for u,v in G.rounded_rectangle(a,b,min(.023,a*.35,b*.35),4 if low else 8)])
  for a,b in zip(loops,loops[1:]):
   for i in range(len(a)):bm.faces.new((a[i-1],a[i],b[i],b[i-1]))
  bm.faces.new(loops[0]);bm.faces.new(loops[-1]);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
  ob=G.new_object(name,bm,material,smooth=False)
  if material==wood:G.uv_project(ob)
 solid('apron',0,0,[(-.041,1.413,.777),(-.048,1.416,.780),(-.192,1.383,.747),(-.198,1.379,.743)],wood)
 solid('base-inlay',0,0,[(-.198,1.379,.743),(-.204,1.378,.742)],steel)
 solid('plinth',0,0,[(-.204,1.378,.742),(-.235,1.359,.723)],shellmat)
 for sy in [-1,1]:
  solid('bridge',0,sy*.525,[(-.234,1.064,.033),(-.478,1.064,.03),(-.485,1.064,.027)],shellmat)
  solid('fine-line',0,sy*.525,[(-.482,1.064,.031),(-.486,1.064,.031)],steel)
  for sx in [-1,1]:
   x,y=sx*1.092,sy*.545
   solid('leg-base',x,y,[(-.228,.174,.142),(-.249,.17,.14),(-.668,.10,.093),(-.68,.097,.09)],wood)
   solid('shoe',x,y,[(-.674,.102,.094),(-.704,.096,.09)],shellmat)
   for z,rad,height,ma in [(-.72,.033,.04,steel),(-.747,.094,.03,shellmat),(-.735,.089,.009,steel)]:
    bpy.ops.mesh.primitive_cylinder_add(vertices=28 if low else 64,radius=rad,depth=height,location=(x,y,z))
    bpy.context.object.data.materials.append(ma)
 for o in bpy.context.scene.objects:
  if low and o.type=='MESH' and o.name.startswith(('leg','leveling','apron','sight')):
   o.modifiers.new('reduce','DECIMATE').ratio=.6
 # Join repeated static hardware by material to reduce draw calls
 for material in [steel,dark,shellmat]:
  bpy.ops.object.select_all(action='DESELECT')
  group=[o for o in bpy.context.scene.objects if o.type=='MESH' and o.active_material==material]
  for o in group:o.select_set(True)
  bpy.context.view_layer.objects.active=group[0];bpy.ops.object.join()
 save('D-lite' if low else 'D')
for low in (False,True):hybrid(low)
if '--only-d' in sys.argv:sys.exit(0)
for k,p in zip('BC',sorted(glob.glob('../external-models/*.glb'))):
 read(p);o=next(x for x in bpy.context.scene.objects if x.type=='MESH')
 # Preserve the upper assembly and simplify the underside more aggressively
 group=o.vertex_groups.new(name='reduce');H=max((o.matrix_world@v.co).z for v in o.data.vertices);L=min((o.matrix_world@v.co).z for v in o.data.vertices)
 for v in o.data.vertices:group.add([v.index],1 if (o.matrix_world@v.co).z<L+.78*(H-L) else .12,'REPLACE')
 if k=='C':
  for poly in o.data.polygons:poly.use_smooth=True
 mod=o.modifiers.new('reduce','DECIMATE');mod.ratio=.47 if k=='B' else .72;mod.vertex_group=group.name;mod.vertex_group_factor=5
 save(k+'-lite')
