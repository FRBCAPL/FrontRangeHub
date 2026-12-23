import bpy,sys,os,time
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('Corner01.blend'))
s=bpy.context.scene
for n in sys.argv[sys.argv.index('--')+1:] or ['approach','throat','detail','sight','line']:
 s.camera=bpy.data.objects[n];s.render.filepath=os.path.abspath('A-'+n+'.png');t=time.time()
 bpy.ops.render.render(write_still=True)
 print(n,round(time.time()-t,2),flush=True)

