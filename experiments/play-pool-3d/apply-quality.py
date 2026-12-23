from pathlib import Path
def read(n):return Path(n).read_text(encoding='utf-8-sig')
def save(n,s):Path(n).write_text(s,encoding='utf8')
s=read('scene.js').replace('antialias:false','antialias:true').replace('radius,36,24','radius,56,36')
s="import {ballPrint,setRackPose} from './print.js'\n"+s.replace('  const b=new T.Mesh(sphere','  if(i)map=ballPrint(map,i)\n  const b=new T.Mesh(sphere')
s=s.replace('  b.rotation.set(-.98,Math.PI*.5,i*.12)',"""  setRackPose(b,i)
  if(i)b.material.onBeforeCompile=shader=>{
   // Recover small printed details at distance and reduce glare over black ink.
   shader.fragmentShader=shader.fragmentShader
    .replace('#include <map_fragment>', 'diffuseColor *= texture2D(map,vMapUv,-0.48);')
    .replace('#include <specularmap_fragment>', '#include <specularmap_fragment>\\nspecularStrength *= smoothstep(.01,.29,max(max(diffuseColor.r,diffuseColor.g),diffuseColor.b));')
  }""")
save('scene.js',s)
s="import {qualityController} from './quality.js'\nimport {setRackPose} from './print.js'\n"+read('main.js')
s=s.replace('dirty=true,adapt=1','dirty=true,quality')
s=s[:s.index(' const limit={Eco')]+""" quality.select($('#quality').value)
"""+s[s.index(' env.camera.aspect='):]
s=s.replace('b.rotation.set(-.98,Math.PI*.5,i*.12)','setRackPose(b,i)').replace('adapt=1;size()','size()')
a=s.index('  if(bench.length%32')
s=s[:a]+s[s.index('\n }\n env.sync',a):]
s=s.replace('&&!delivery&&!g.follow)return','''&&!delivery&&!g.follow){
  if(quality.refine(now))env.renderer.render(env.scene,env.camera)
  return
 }''').replace(' env.sync(now,draw)',' quality.active(now,g.moving,bench)\n env.sync(now,draw)').replace('bind();size();env.sync','quality=qualityController(env,canvas);bind();size();env.sync')
save('main.js',s)
save('index.html',read('index.html').replace('<option>High</option>','<option>High</option><option>Ultra</option>'))
