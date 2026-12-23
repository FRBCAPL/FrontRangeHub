import subprocess as sp,sys
def run(*args):sp.run(args,check=True)
run(sys.executable,'capture.py','D','Dlite','Dclay','Dorig')
run(sys.executable,'profile.py','Dclay')
run(sys.executable,'sheets.py')
run(sys.executable,'details.py')
run(sys.executable,'results.py')
run('C:/Program Files/Blender Foundation/Blender 5.3/blender.exe','-b','-t','6','-P','reference.py')
