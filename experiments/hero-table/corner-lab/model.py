"""Corner 01 • metric bench, X across mouth, Y toward cloth, Z up."""
import bpy,bmesh,math,os,sys,json,random
from math import sin,cos,pi,sqrt,tan,radians
from mathutils import Vector,Quaternion
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene
S.render.engine='CYCLES';S.cycles.device='CPU';S.cycles.samples=64;S.cycles.use_adaptive_sampling=True;S.cycles.adaptive_threshold=.028;S.cycles.adaptive_min_samples=5;S.cycles.max_bounces=7;S.cycles.use_denoising=True
S.render.resolution_x=1920;S.render.resolution_y=1080;S.render.resolution_percentage=100
S.view_settings.exposure=-.78;S.view_settings.view_transform='AgX';S.view_settings.look='AgX - Medium High Contrast'
S.render.image_settings.file_format='PNG';S.render.image_settings.color_mode='RGB'
S.unit_settings.system='METRIC';S.unit_settings.length_unit='MILLIMETERS'
S.world=bpy.data.worlds.new('Studio');S.world.color=(.055,.059,.065)
rng=random.Random(29)
inch=.0254;R=inch*1.125;mouth=2*R;N=mouth/sqrt(2);H=R*1.27;W=1.9375*inch;V=N+W;E=N+6*inch;Z=1.75*inch
mats={};meta={}
def group(n):
 global col
 col=bpy.data.collections.new(n);S.collection.children.link(col)
def move(o):
 for old in list(o.users_collection):old.objects.unlink(o)
 col.objects.link(o)
def mat(name,color,rough,metal=0,coat=0,texture=None,bump=0):
 m=bpy.data.materials.new(name);m.use_nodes=True;mats[name]=m
 t=m.node_tree;nodes=t.nodes;link=t.links.new;p=nodes.get('Principled BSDF');f=p.inputs
 f['Roughness'].default_value=rough;f['Metallic'].default_value=metal;f['Coat Weight'].default_value=coat;f['Coat Roughness'].default_value=.19
 f['Base Color'].default_value=(*color,1)
 meta[name]=dict(color=color,rough=rough,metal=metal,coat=coat,texture=texture,bump=bump)
 def node(kind,x,y):
  a=nodes.new('ShaderNode'+kind);a.location=(x,y);return a
 def img(source,data,y):
  a=node('TexImage',-870,y);a.image=bpy.data.images.load(str(Path(source).resolve()),check_existing=True)
  if data:a.image.colorspace_settings.name='Non-Color'
  return a.outputs[0]
 if texture:
  def file(n):return '../studio-study/assets/browser/'+n+'.jpg'
  source=('../assets/textures/'+texture+'.png') if texture.startswith('ball-') else file(texture)
  mix=node('MixRGB',-350,380);mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1;mix.inputs[2].default_value=(*color,1);link(img(source,False,440),mix.inputs[1]);link(mix.outputs[0],f['Base Color'])
  if bump:
   key='fabric' if texture=='cloth-blue' else texture.split('-')[0]
   normal=node('NormalMap',-300,-230);normal.inputs[0].default_value=bump;link(img(file(key+'-normal'),True,-240),normal.inputs['Color']);link(normal.outputs[0],f['Normal'])
   scale=node('MapRange',-390,70);scale.inputs[3].default_value=rough-.075;scale.inputs[4].default_value=rough+.075;link(img(file(key+'-roughness'),True,100),scale.inputs[0]);link(scale.outputs[0],f['Roughness'])
 if name in ('Leather','Rubber','Tip','Fibre','Worsted','Facing','Alloy'):
  coord=node('TexCoord',-1080,-670);noise=node('TexNoise',-835,-660);noise.inputs['Scale'].default_value={'Leather':900,'Alloy':2000,'Worsted':3200,'Facing':3100}.get(name,1550);noise.inputs['Detail'].default_value=2.5;link(coord.outputs['Object'],noise.inputs[0])
  b=node('Bump',-90,-590);b.inputs['Strength'].default_value=.33;b.inputs['Distance'].default_value=.00015 if name=='Leather' else .000043
  link(noise.outputs['Fac'],b.inputs['Height'])
  if bump:link(normal.outputs[0],b.inputs['Normal'])
  link(b.outputs[0],f['Normal'])
 if name in ('Worsted','Facing'):
  ao=node('AmbientOcclusion',-570,760);ao.samples=2;ao.inputs['Distance'].default_value=.056
  oc=node('MixRGB',-115,460);oc.blend_type='MULTIPLY';oc.inputs[0].default_value=.86;link(mix.outputs[0],oc.inputs[1]);link(ao.outputs[0],oc.inputs[2]);link(oc.outputs[0],f['Base Color'])
  grain=node('MapRange',-465,-980);grain.inputs[3].default_value=.49;grain.inputs[4].default_value=1.48;link(noise.outputs[0],grain.inputs[0])
  dye=node('MixRGB',-65,740);dye.blend_type='MULTIPLY';dye.inputs[0].default_value=1;link(oc.outputs[0],dye.inputs[1]);link(grain.outputs[0],dye.inputs[2]);link(dye.outputs[0],f['Base Color'])
  f['Sheen Weight'].default_value=.047;f['Sheen Tint'].default_value=(.16,.38,.84,1)
 if name in ('Resin','Three'):f['IOR'].default_value=1.56
 return m
mat('Worsted',(.42,.98,.89),.82,texture='cloth-blue',bump=.36)
mat('Facing',(.46,.88,.88),.87,texture='cloth-blue',bump=.18)
mat('Walnut',(.38,.24,.17),.38,coat=.33,texture='walnut-color',bump=.19)
mat('Endgrain',(.30,.19,.15),.42,coat=.24,texture='walnut-color',bump=.24)
mat('Alloy',(.085,.084,.079),.37,.84,.14)
mat('Edge',(.57,.42,.245),.24,.86)
mat('Rubber',(.009,.011,.014),.48)
mat('Leather',(.019,.014,.012),.43,coat=.055)
mat('Thread',(.135,.086,.046),.62)
mat('Black',(.003,.004,.006),.82)
mat('Pearl',(.89,.84,.674),.26,.10,.34)
mat('Fibre',(.79,.73,.58),.36,coat=.12)
mat('Tip',(.094,.04,.018),.81)
mat('Chalk',(.033,.159,.33),.92)
mat('Maple',(1.05,.94,.82),.36,coat=.12,texture='maple-color',bump=.085)
mat('Resin',(1,1,.99),.112,coat=.14,texture='ball-cue')
mat('Three',(1.17,.88,.82),.115,coat=.14,texture='ball-3')
def uv(o,fn):
 m=o.data;l=m.uv_layers.new()
 for loop in m.loops:l.data[loop.index].uv=fn(m.vertices[loop.vertex_index].co)
def make(name,verts,faces,m,bev=0,smooth=False,fn=None):
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
 bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(mesh);bm.free()
 o=bpy.data.objects.new(name,mesh);col.objects.link(o);mesh.materials.append(mats[m])
 if fn:uv(o,fn)
 if smooth or bev:
  for f in mesh.polygons:f.use_smooth=True
 if bev:
  mod=o.modifiers.new('Machined edge','BEVEL');mod.width=bev;mod.segments=5;mod.limit_method='ANGLE';mod.angle_limit=.42;mod.harden_normals=True
  mod=o.modifiers.new('Face normals','WEIGHTED_NORMAL');mod.keep_sharp=True
 return o
def solid(name,outline,lo,hi,m,bev=0,fn=None):
 n=len(outline)
 return make(name,[(x,y,z) for z in (lo,hi) for x,y in outline],[tuple(reversed(range(n))),tuple(range(n,n*2))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],m,bev,fn=fn)
def sweep(name,rings,m,bev=0,smooth=True,closed=True):
 n=len(rings[0]);p=len(rings);faces=[]
 for i in range(p-1):
  for j in range(n if closed else n-1):
   a=i*n+j;b=i*n+(j+1)%n;faces.append((a,b,b+n,a+n))
 if closed:faces.extend([list(range(n))[::-1],list(range(n*(p-1),n*p))])
 return make(name,[v for row in rings for v in row],faces,m,bev,smooth)
def point(q,v,sign):return (sign*(q+v)/sqrt(2),(q-v)/sqrt(2))
def arc(r,center,a,b,n=64):return [(r*cos(t),center+r*sin(t)) for t in [a+(b-a)*i/n for i in range(n+1)]]
def cylinder(name,loc,r,d,m,bev=.00015,n=36):
 bpy.ops.mesh.primitive_cylinder_add(vertices=n,radius=r,depth=d,location=loc)
 o=bpy.context.object;move(o);o.name=name;o.data.materials.append(mats[m])
 if bev:
  b=o.modifiers.new('Roundover','BEVEL');b.width=bev;b.segments=3;b.harden_normals=True
 return o
group('01 / Slate and cloth')
shelf=.04445;hole=.0575;cy=-shelf-hole;L=1.47
# Front semicircle cuts into the slate. The bed continues under the cushion rubber.
bed=[point(L,V-.001,-1),point(L+.005,.001,-1),(0,L*sqrt(2)),point(L+.005,.001,1),point(L,V-.001,1),(.084,-.041),(.062,cy)]+arc(hole,cy,0,pi)+[(-.062,cy),(-.084,-.041)]
base=solid('Cloth bed • 44.45 mm shelf',bed,-.0254,0,'Worsted',.00125,lambda v:(v.x*6.5,v.y*6.5))
group('02 / Six-layer rubber and facings')
for side in (-1,1):
 # Cloth-covered profile swept to a 142 degree cut with 13 degree back draft.
 def rail(u,z,q=None):
  if q is None:q=N-u/tan(radians(38))+(H-z)*tan(radians(13))/sin(radians(38))
  return (*point(q,N+u,side),z)
 profile=[(.0489,.0002),(.022,.00025),(.014,.006),(.009,.017),(.004,.029),(.0011,.0336),(.00025,.035),(.0000,H),(.00023,.0376),(.001,.03875),(.0027,.0399),(.005,.0407),(.011,.04155),(.024,.04285),(.038,.04385),(.046,.044),(.048,.0434),(.049,.0418),(.049,.003)]
 def section(advance):
  return [rail(u,z, L if advance==9 else N-u/tan(radians(38))+(H-z)*tan(radians(13))/sin(radians(38))+advance+max(0,u-.033)*.75) for u,z in profile]
 for label,a,b,m,rad in [('Wrapped facing',0,.0046,'Facing',.0006),('Wrapped cushion',.00459,9,'Worsted',.0008)]:
  o=sweep(label,[section(a),section(b)],m,rad,True)
  uv(o,lambda v:((v.x*side+v.y)*4.6,((v.x*side-v.y)*.707-v.z)*6.5))
group('03 / Matched walnut and inlays')
joint=.132
for side in (-1,1):
 def rect(q0,q1,v0,v1):return [point(q,v,side) for q,v in [(q0,v0),(q1,v0),(q1,v1),(q0,v1)]]
 def wooduv(p):return ((side*p.x-p.y)*2.3+p.z*3,(side*p.x+p.y)*1.35+side*.213)
 solid('Lacquered walnut rail',rect(joint,L,V,E),-.042,Z,'Walnut',.0025,wooduv)
 solid('Walnut skirt',rect(joint,L,V+.012,E-.006),-.179,-.042,'Endgrain',.002,wooduv)
 solid('Pinstripe',rect(joint,L,E-.005,E+.0002),-.032,-.0306,'Edge',.00032)
 solid('Featherstrip',rect(.019,L,V-.0009,V+.0015),.039,Z-.00065,'Rubber',.00038)
 for n in range(1,5):
  q=n*.3175;v=N+.0936625
  for d,m,h in [(.00072,'Rubber',.000044),(0,'Pearl',.000079)]:
   outline=[point(q+a,v+b,side) for a,b in [(-.014-d,0),(0,.006+d),(.014+d,0),(0,-.006-d)]]
   solid('Inlaid sight',outline,Z-.0003,Z+h,m,.000052)
group('04 / Formed corner and drop pocket')
# The two straight inner edges meet a tangent half-round cutout.
def inside(radius):
 y=radius-V*sqrt(2)
 return arc(radius,y,0,-pi)
def outer(e,rad):
 y0=-sqrt(2)*e+sqrt(2)*rad
 return arc(rad,y0,-pi/4,-3*pi/4,30)
def casting(e,r,j):
 return [point(j,V,1),point(j,e,1)]+outer(e,.053)+[point(j,e,-1),point(j,V,-1)]+inside(r)[::-1]
solid('Cast pocket shield',casting(E+.001,.064,joint-.0006),-.055,Z+.0007,'Alloy',.0026)
solid('Apron corner',casting(E-.005,.064,joint-.0008),-.178,-.055,'Rubber',.0025)
for side in [-1,1]:
 for q,w,m in [(joint-.002,.00085,'Edge'),(joint,.0013,'Rubber')]:
  solid('Joint gasket',[point(q+a,v,side) for a,v in [(0,V), (w,V),(w,E),(0,E)]],-.040,Z+.00013,m,.00011)
# Rolled lip and a recessed leather well, with a saddle stitch outside the ball path.
Y=-.065
def horseshoe(radius,height):
 return [(radius,Y+.011,height)]+[(x,y,height) for x,y in arc(radius,Y,0,-pi,80)]+[(-radius,Y+.011,height)]
def ringprofile(name,pr,m):
 return sweep(name,[horseshoe(r,h) for r,h in pr],m,0,True,False)
ringprofile('Hand rolled leather return',[(.049,-.086),(.052,-.04),(.053,.006),(.054,.031),(.0547,.041),(.055,.043),(.0556,.0447),(.057,.0461),(.059,.0469),(.063,.0472),(.068,.0468),(.071,.046),(.072,.045),(.073,.041)],'Leather')
ringprofile('Brushed rim',[(.0715,.044),(.072,.0454),(.0727,.0458),(.0736,.0459),(.0745,.0454),(.0747,.044)],'Edge')
for i in range(43):
 t=-pi*(i+.5)/43
 sweep('Saddle stitch',[[((.066+u)*cos(t+d),Y+(.066+u)*sin(t+d),.04718+h) for u,h in [(-.00026,0),(0,.00021),(.00026,0),(0,-.00016)]] for d in [-.022,.022]],'Thread')
# Full cup behind the slate edge with stepped throat.
sweep('Drop bucket',[[(rr*cos(2*pi*i/80),center+rr*sin(2*pi*i/80),z) for i in range(81)] for rr,center,z in [(.0578,cy,-.004),(.058,cy,-.027),(.055,-.095,-.071),(.044,-.085,-.155),(.0001,-.085,-.16)]],'Black',closed=False)
for side in [-1,1]:
 # Internally backed facing. Behind the rubber, without moving its nose line.
 solid('Facing backing',[(side*x,y) for x,y in [(.051,-.079),(.050,-.061),(.057,-.039),(.08,-.048),(.091,-.084)]],-.038,.041,'Leather',.0012)
 for q in [.098,.027]:
  x,y=point(q,E-.021,side)
  cylinder('Countersink',(x,y,Z+.00065),.0056,.00035,'Rubber')
  cylinder('Torx cap',(x,y,Z+.00089),.00455,.0005,'Alloy')
  cylinder('Hex drive',(x,y,Z+.00115),.00176,.00008,'Black',0,6)
# Double chamfer at the cast corner and inset dark band at the outside reveal.
for radius,z,metal in [(.052,.0434,'Edge'),(.052,.0425,'Rubber')]:
 def edgepath(e,h):
  return [(*xy,h) for xy in [point(joint-.004,e,1),*outer(e,radius),point(joint-.004,e,-1)]]
 sweep('Shoulder reveal',[edgepath(E-v,Z+.00076+h) for v,h in [(z*.27,0),(z*.27+.00045,.00013),(z*.27+.0009,0)]],metal,closed=False)
# Rolled cords and interior stitch relief catch the light inside the shadow line.
ringprofile('Interior return',[(.054,.025),(.0533,.0245),(.0532,.024),(.054,.0234)],'Leather')
ringprofile('Lower band',[(.053,.003),(.0524,.0025),(.0522,.0017),(.053,.0012)],'Leather')
for i in range(39):
 t=-pi*(i+.5)/39
 sweep('Blind stitch',[[((.05345+u)*cos(t+d),Y+(.05345+u)*sin(t+d),.019+h) for u,h in [(-.00032,0),(0,.0003),(.0003,0),(0,-.00025)]] for d in [-.026,.026]],'Thread')
group('05 / Phenolic and shaft')
for name,x,y in [('Resin',.028,.358),('Three',-.071,.166)]:
 bpy.ops.mesh.primitive_uv_sphere_add(segments=112,ring_count=72,radius=R,location=(x,y,R))
 o=bpy.context.object;move(o);o.name=name;o.data.materials.append(mats[name]);bpy.ops.object.shade_smooth()
 # Center the printed disc on the visible hemisphere, then roll slightly.
 axis=Vector((.18,.84,.52)).normalized() if name=='Three' else Vector((.48,.58,.66)).normalized()
 uvs=o.data.uv_layers.active.data
 l=min(o.data.loops,key=lambda loop:(uvs[loop.index].uv-Vector((.5,.5))).length)
 front=o.data.vertices[l.vertex_index].co.normalized()
 right=axis.cross(Vector((0,0,1))).normalized()
 up=right.cross(axis)
 from mathutils import Matrix
 src=Matrix((front.cross(Vector((0,0,1))).normalized(),front,Vector((0,0,1))))
 dst=Matrix((right,axis,up))
 o.rotation_mode='QUATERNION';o.rotation_quaternion=Quaternion(axis,.21 if name=='Three' else -.71)@(dst.transposed()@src).to_quaternion()
direction=Vector((.31,.95,.043)).normalized();origin=Vector((.028,.358,R))+direction*(R+.004)
rot=direction.to_track_quat('Z','Y')
def shaft(name,profile,m):
 rings=[]
 for h,r in profile:rings.append([origin+rot@Vector((r*cos(i*pi/36),r*sin(i*pi/36),h)) for i in range(72)])
 o=sweep(name,rings,m,0,True)
 uv(o,lambda v:((rot.inverted()@(v-origin)).z*2.25,math.atan2((rot.inverted()@(v-origin)).y,(rot.inverted()@(v-origin)).x)/pi*.085+.33))
shaft('Blue chalk crown',[(.00001,.00001),(.00017,.002),(.00055,.0037),(.00135,.0054),(.00172,.0061)],'Chalk')
shaft('Layered tip',[(.00169,.00608),(.002,.00636),(.00495,.00636),(.0051,.00625)],'Tip')
for i in range(4):shaft('Leather layer',[(.0024+i*.00064,.006377),(.00251+i*.00064,.006377)],'Leather')
shaft('Pad',[(.005,.00632),(.00542,.00636)],'Rubber')
shaft('Linen ferrule',[(.0054,.00632),(.0056,.00639),(.0184,.00646)],'Fibre')
shaft('Hard rock maple',[(.0184,.00646),(.05,.0065),(.20,.00667),(.38,.00755),(.62,.0098),(.8,.0117)],'Maple')

group('06 / Stage')
def light(name,pos,target,sizes,power,rgb):
 bpy.ops.object.light_add(type='AREA',location=pos)
 o=bpy.context.object;move(o);o.name=name;o.data.shape='RECTANGLE';o.data.size,o.data.size_y=sizes;o.data.energy=power;o.data.color=rgb;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
light('Tournament diffuser',(.1,.50,1.04),(0,.37,0),(1.19,.36),37,(1,.96,.91))
light('Warm edge',(-.79,-.22,.46),(.04,.04,0),(.56,.15),6,(1,.68,.42))
light('Soft strip',(.72,-.43,.55),(.02,0,0),(.86,.18),5,(.68,.82,1))
light('Front bounce',(.18,.79,.29),(.04,.12,.04),(.44,.25),1.15,(.79,.9,1))
solid('Shadow floor',[(-40,-40),(40,-40),(40,40),(-40,40)],-.535,-.52,'Black')
# Far floor receives warm, soft reflections with no distracting backdrop.
views={'detail':[(.247,.36,.135),(.043,.407,.028),69],'approach':[(.229,.839,.515),(.014,.182,.018),43],
       'throat':[(.108,.295,.423),(.001,-.039,.004),60],
       'sight':[(.038,.49,.332),(.20,.078,.024),51],
       'line':[(.18,.81,.195),(.005,.206,.026),47]}
for name,(loc,aim,lens) in views.items():
 bpy.ops.object.camera_add(location=loc);cam=bpy.context.object;move(cam);cam.name=name;cam.rotation_euler=(Vector(aim)-cam.location).to_track_quat('-Z','Y').to_euler()
 cam.data.lens=lens;cam.data.sensor_width=36;cam.data.sensor_fit='HORIZONTAL';cam.data.clip_start=.001
S.camera=bpy.data.objects['approach']
Path('bench.json').write_text(json.dumps(dict(views=views,materials=meta),indent=2))
Path('spec.js').write_text('export default '+Path('bench.json').read_text()+';')
draft='draft' in sys.argv
if not draft:
 bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('Corner01.blend'))
 # Export only the measured equipment. Resolve materials from the sidecar in Three.js.
 bpy.ops.object.select_all(action='DESELECT')
 for o in S.objects:
  if o.type=='MESH' and o.name!='Shadow floor':
   o.select_set(True)
   for mod in o.modifiers:
    if mod.type=='BEVEL':mod.segments=3
 selected=list(bpy.context.selected_objects)
 for prefix in ['Saddle stitch','Blind stitch','Hex drive','Torx cap','Countersink','Inlaid sight','Leather layer']:
  for material in mats.values():
   objects=[o for o in selected if o.name.startswith(prefix) and o.active_material==material]
   if len(objects)<2:continue
   bpy.ops.object.select_all(action='DESELECT')
   for o in objects:o.select_set(True)
   bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join()
   selected=[o for o in S.objects if o.type=='MESH' and o.name!='Shadow floor']
 for o in selected:o.select_set(True)
 for material in mats.values():
  material.node_tree.nodes.clear();material.use_nodes=False
 bpy.ops.export_scene.gltf(filepath=os.path.abspath('equipment.glb'),use_selection=True,export_format='GLB',export_materials='EXPORT',export_image_format='NONE',export_apply=True)
else:
 S.cycles.samples=5;S.render.resolution_percentage=38
 for key in ['detail','throat','sight']:
  S.camera=bpy.data.objects[key];S.render.filepath=os.path.abspath('draft-'+key+'.png');bpy.ops.render.render(write_still=True)


