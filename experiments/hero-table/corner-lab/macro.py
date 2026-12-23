import bpy,os
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('Corner01.blend'))
new=bpy.data.images.load(os.path.abspath('resin.png'))
new.pack()
for node in bpy.data.materials['Resin'].node_tree.nodes:
 if node.type=='TEX_IMAGE':node.image=new
s=bpy.context.scene
s.camera=bpy.data.objects['detail']
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('Corner01-Macro.blend'))
s.render.filepath=os.path.abspath('A-detail.png')
bpy.ops.render.render(write_still=True)
