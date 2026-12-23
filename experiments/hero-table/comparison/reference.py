import bpy,os,math
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath('D.glb'))
s=bpy.context.scene
s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.samples=16;s.cycles.max_bounces=4;s.cycles.use_denoising=True
s.render.resolution_x=1920;s.render.resolution_y=1080;s.render.resolution_percentage=100
s.world=bpy.data.worlds.new('Slate');s.world.color=(.09,.095,.115)
s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast'
def material(name,color,rough=.5,img=None):
 m=bpy.data.materials.new(name);m.use_nodes=True;t=m.node_tree;f=t.nodes['Principled BSDF'].inputs
 f['Base Color'].default_value=(*color,1);f['Roughness'].default_value=rough
 if img:
  n=t.nodes.new('ShaderNodeTexImage');n.image=bpy.data.images.load(os.path.abspath(img));t.links.new(n.outputs[0],f['Base Color'])
 return m
def box(center,dims,m):
 bpy.ops.mesh.primitive_cube_add(size=1,location=center);o=bpy.context.object;o.dimensions=dims;o.data.materials.append(m);return o
def area(loc,target,energy,size,y,col):
 bpy.ops.object.light_add(type='AREA',location=loc);a=bpy.context.object;a.data.shape='RECTANGLE';a.data.energy=energy;a.data.color=col;a.data.size=size;a.data.size_y=y;a.rotation_euler=(Vector(target)-a.location).to_track_quat('-Z','Y').to_euler()
def path(n):return '../studio-study/assets/browser/'+n
wall=material('slate',(.055,.059,.068));wood=material('slats',(.18,.075,.034),.38)
box((0,0,-.79),(9,7,.056),wall)
for side in [-1,1]:
 box((0,3.17*side,.8),(8,.05,3.2),wall);box((3.57*side,0,.8),(.05,6.4,3.2),wall)
 for i in range(9):box((3.50,side*(1.28+i*.048),.72),(.075,.027,3),wood)
 area((3.12,1.6*side,1.75),(3.5,1.6*side,.4),27,.33,.25,(1,.62,.34))
box((3.49,0,.71),(.06,1.5,.84),wood)
box((3.45,0,.71),(.035,1.46,.80),material('diagram',(.1,.1,.1),.7,path('training-diagram.png')))
area((0,0,.91),(0,0,0),64,1.98,.43,(1,.94,.86))
area((-1,2.4,1.45),(0,0,0),32,2,1,(.76,.84,1))
area((1.9,-1.6,1.3),(0,0,.1),44,1.4,.8,(1,.73,.48))
box((0,0,.963),(2.1,.56,.09),wall)
glow=material('diffuser',(1,1,1));f=glow.node_tree.nodes['Principled BSDF'].inputs;f['Emission Color'].default_value=(1,.94,.83,1);f['Emission Strength'].default_value=4
box((0,0,.917),(2,.46,.003),glow)
for o in list(s.objects):
 if o.name=='playing-cue':o.location=(-.753,-.02,.028575);o.rotation_euler=(0,0,math.pi)
 if o.type!='MESH' or not o.active_material:continue
 if o.active_material.name=='tournament-cloth':
  m=material('worsted',(.01,.09,.28),.9,path('cloth-blue.jpg'));o.data.materials[0]=m
  uv=o.data.uv_layers.active or o.data.uv_layers.new()
  for l in o.data.loops:
   v=o.matrix_world@o.data.vertices[l.vertex_index].co;uv.data[l.index].uv=(v.x*14,v.y*14)
 if o.active_material.name=='rail-wood':
  m=material('walnut',(.18,.06,.03),.31,path('walnut-color.jpg'));o.data.materials[0]=m
  t=m.node_tree;f=t.nodes['Principled BSDF'].inputs;f['Coat Weight'].default_value=.25
  mix=t.nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1;mix.inputs[2].default_value=(.28,.16,.09,1)
  t.links.new(t.nodes.get('Image Texture').outputs[0],mix.inputs[1]);t.links.new(mix.outputs[0],f['Base Color'])
for id,x,y in [('cue',-.72,-.02),('6',.02,.34),('3',.24,-.02),('8',-.06,-.4),('9',.62,-.17)]:
 bpy.ops.mesh.primitive_uv_sphere_add(segments=80,ring_count=48,radius=.028575,location=(x,y,.028575));o=bpy.context.object;bpy.ops.object.shade_smooth()
 o.data.materials.append(material('resin',(1,1,1),.12,'../assets/textures/ball-'+id+'.png'))
bpy.ops.object.camera_add();c=bpy.context.object;s.camera=c
for n,pos,target,fov in [('corner',(.62,-.24,.02),(1.25,-.62,-.015),42),('standing',(-2.15,-1.85,1.05),(.15,0,-.08),48)]:
 if n=='corner':pos=(.62,-.02,.24)
 c.location=pos;c.rotation_euler=(Vector(target)-c.location).to_track_quat('-Z','Y').to_euler();c.data.lens=36/(2*math.tan(math.radians(fov/2))*16/9)
 s.render.filepath=os.path.abspath('cycles-'+n+'.png');bpy.ops.render.render(write_still=True)
