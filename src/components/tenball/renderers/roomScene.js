import {ballPrint,setRackPose} from '../../../../experiments/play-pool-3d/print.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {createStudio,createStudioFixture} from '../../../../experiments/play-pool-3d/studio.js'
import {roomCueTipOffset} from './roomTip.js'

function disposeObject(root){
 if(!root)return
 root.traverse(object=>{
  object.geometry?.dispose?.()
  const materials=Array.isArray(object.material)?object.material:[object.material]
  for(const material of materials){
   if(!material)continue
   material.map?.dispose?.()
   material.dispose?.()
  }
 })
}

const V=T.Vector3,up=new V(0,1,0),X=new V(1,0,0)
function uv(mesh,fn){
 const p=mesh.geometry.attributes.position,a=[]
 for(let i=0;i<p.count;i++)a.push(...fn(p.getX(i),p.getY(i),p.getZ(i)))
 mesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(a,2))
}
function shadowTexture(){
 const c=document.createElement('canvas');c.width=c.height=128
 const ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64)
 for(const [x,a] of [[0,.94],[.25,.73],[.48,.3],[.72,.08],[1,0]])g.addColorStop(x,'rgba(0,3,12,'+a+')')
 ctx.fillStyle=g;ctx.fillRect(0,0,128,128);return new T.CanvasTexture(c)
}
export async function setup(canvas, model){
 const {balls,cue,game,r,pockets,radius,D,U}=model
 const pos=(b,h)=>new V((b.x-model.cx)*model.k,h??radius,(b.y-model.cy)*model.k)
 const half=(D-U)*model.k/2
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
 try {
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(43,1,.012,20)
 scene.background=new T.Color(0x141820)
 const loader=new T.TextureLoader()
 async function load(url){
  const t=await loader.loadAsync(url);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=2;return t
 }
 const files={concreteColor:'concrete-wall-color.jpg',plasterColor:'plaster-color.jpg',floorColor:'floor-color.jpg',walnutColor:'walnut-color.jpg',diagram:'training-diagram.png',cloth:'cloth-blue.jpg',maple:'maple-color.jpg'}
 const [gltf,maps,prints]=await Promise.all([new GLTFLoader().loadAsync('/table.glb'),Promise.all(Object.values(files).map(f=>load('/maps/'+f))),Promise.all(balls.map((_,i)=>load(i?'/balls/ball-'+i+'.png':'/resin.png')))])
 const textures=Object.fromEntries(Object.keys(files).map((n,i)=>[n,maps[i]]))
 const room=await createStudio(textures),fixture=createStudioFixture()
 room.traverse(o=>{
  if(!o.isMesh)return
  const m=o.material,lit=m.emissive?.getHex()
  o.material=new T.MeshBasicMaterial({map:m.map,color:lit?m.emissive:m.color.clone().multiplyScalar(m.map===textures.diagram?1:.70),vertexColors:!!o.geometry.attributes.color})
 })
 scene.add(room,fixture,new T.HemisphereLight(0xfff9ef,0x7895bc,1.32))
 const lamp=new T.DirectionalLight(0xfff7ec,2.04);lamp.position.set(-1,5,1.2);scene.add(lamp)
 const table=gltf.scene,stick=table.getObjectByName('playing-cue')
 scene.add(table,stick)
 // Map only the furniture width to the engine. Spheres and motion keep a single scale.
 table.scale.z=half/.635
 // Dark catch plates mask the continuous cabinet inside the six drop liners.
 for(const pocket of pockets){
  const plate=new T.Mesh(new T.CircleGeometry(.073,48),new T.MeshBasicMaterial({color:0x070709}))
  plate.rotation.x=-Math.PI/2;plate.position.copy(pos(pocket,-.018))
  plate.position.z+=Math.sign(plate.position.z)*(pocket.type==='side'?.053:.027)
  if(pocket.type==='corner')plate.position.x+=Math.sign(plate.position.x)*.031
  scene.add(plate)
 }
 const cloth=textures.cloth
 table.traverse(o=>{
  if(!o.isMesh)return
  const name=o.material.name
  if(name==='tournament-cloth'){
   const bed=o.name==='playing-bed'
   uv(o,(x,y,z)=>[x*4,(z-y)*4])
   const p=o.geometry.attributes.position,colors=[]
   for(let i=0;i<p.count;i++){
    const y=p.getY(i)
    if(!bed)p.setY(i,y*radius/.028575)
    const v=bed?1:.32+.67*Math.max(0,y/.044)
    colors.push(v,v,v)
   }
   o.geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
   o.material=new T.MeshBasicMaterial({map:cloth,color:bed?0xa6ffff:0x91efff,vertexColors:true})
   if(bed)o.material.onBeforeCompile=s=>{
    s.vertexShader='varying vec2 bedPos;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbedPos=position.xz;')
    s.fragmentShader='varying vec2 bedPos;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
     vec2 d=vec2(1.27,.635)-abs(bedPos);
     float edge=max(0.,min(d.x,d.y));
     outgoingLight*= (1.24-.20*dot(bedPos,bedPos))*(1.-.53*exp(-edge*58.));
     #include <opaque_fragment>`)
   }
  }else if(name==='rail-wood'){
   uv(o,(x,y,z)=>Math.abs(x)>1.28?[x*2-y,z*.83]:[z*2-y,x*.83])
   o.material=new T.MeshPhongMaterial({color:0xbb8564,map:textures.walnutColor,shininess:46,specular:0x382719})
  }else{
   o.material=new T.MeshPhongMaterial({color:o.material.color,shininess:36,specular:name.includes('nickel')?0xffd897:0x383733,side:T.DoubleSide})
  }
 })
 stick.traverse(o=>{
  if(!o.isMesh)return
  const m=o.material,wood=m.name==='cue-maple'||m.name==='cue-butt'
  if(wood)uv(o,(x,y,z)=>[Math.atan2(z,x)/6.283,y*1.7])
  o.material=new T.MeshPhongMaterial({color:m.name==='cue-butt'?0x622e18:m.color,map:wood?textures.maple:null,shininess:48})
 })
 const shadowMap=shadowTexture()
 // Broad warm pools on the training-room walls and a soft floor contact below each foot.
 function glow(x,y,z,rot,w,h,power){
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:power}))
  m.material.onBeforeCompile=s=>s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb=vec3(.68,.34,.105);')
  m.position.set(x,y,z);m.rotation.y=rot;scene.add(m)
 }
 for(const z of [-2.24,-1.34,0,1.34,2.24])glow(3.38,1.60,z,-Math.PI/2,1.35,2.8,.36)
 for(const sign of [-1,1])for(const x of [-2,0,2])glow(x,1.28,sign*3.13,-sign*Math.PI/2,2.35,3,.47)


 function shade(w,h,alpha){
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:shadowMap,transparent:true,opacity:alpha,depthWrite:false}))
  m.rotation.x=-Math.PI/2;scene.add(m);return m
 }
 for(const x of [-1.08,1.08])for(const z of [-.49,.49])shade(1.25,1.05,1).position.set(x,-.759,z)
 shade(5.3,3.7,1).position.y=-.76
 const probe=new T.WebGLCubeRenderTarget(128,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
 const capture=new T.CubeCamera(.02,12,probe);capture.position.y=.09;stick.visible=false;capture.update(renderer,scene)
 table.traverse(o=>{
  if(o.name==='rail-frame'){
   Object.assign(o.material,{envMap:probe.texture,combine:T.AddOperation,reflectivity:.045,needsUpdate:true})
  }
 })
 const sphere=new T.SphereGeometry(radius,56,36)
 const models=prints.map((map,i)=>{
  if(i)map=ballPrint(map,i)
  const b=new T.Mesh(sphere,new T.MeshPhongMaterial({map,shininess:135,specular:0x777777,envMap:probe.texture,combine:T.AddOperation,reflectivity:.19}))
  setRackPose(b,i)
  if(i)b.material.onBeforeCompile=shader=>{
   // Recover small printed details at distance and reduce glare over black ink.
   shader.fragmentShader=shader.fragmentShader
    .replace('#include <map_fragment>', 'diffuseColor *= texture2D(map,vMapUv,-0.48);')
    .replace('#include <specularmap_fragment>', '#include <specularmap_fragment>\nspecularStrength *= smoothstep(.01,.29,max(max(diffuseColor.r,diffuseColor.g),diffuseColor.b));')
  }
  scene.add(b);return {b,shadow:shade(radius*4.45,radius*4.2,1)}
 })
 const cueShade=shade(.91,.042,.48)
 function roll(i,x,y,a){
  const b=models[i].b,d=Math.hypot(x,y)
  if(d)b.rotateOnWorldAxis(new V(y/d,0,-x/d),d/r+(a.spinFollow||0)*.05)
  if(a.spinSide)b.rotateOnWorldAxis(up,a.spinSide*.16)
 }
 function sync(now,pull){
  game.drops=game.drops.filter(d=>now-d.start<285)
  models.forEach(({b,shadow},i)=>{
   const ball=balls[i],drop=game.drops.find(d=>d.i===i)
   b.visible=ball.visible||!!drop;shadow.visible=ball.visible
   if(!b.visible)return
   b.position.copy(pos(ball));shadow.position.set(b.position.x,.0007,b.position.z)
   if(drop){
    const t=(now-drop.start)/285,p=pos(drop.pocket)
    p.z+=Math.sign(p.z)*(drop.pocket.type==='side'?.053:.027)
    if(drop.pocket.type==='corner')p.x+=Math.sign(p.x)*.031
    b.position.lerp(p,Math.min(1,t*1.95));b.position.y-=.19*t*t
    b.rotation.x+=.12
   }
  })
  const a=game.angle,x=Math.cos(a),z=Math.sin(a),c=pos(cue),dir=new V(x,0,z)
  const ready=cue.visible&&!game.placing&&!game.moving
  stick.visible=ready||!!game.follow;cueShade.visible=stick.visible
  if(stick.visible){
   const origin=game.follow?.origin||c,t=game.tip||{tipX:0,tipY:0,radius:0}
   const gap=radius*Math.sqrt(1-.65*(t.radius||0)*(t.radius||0))+.005+pull*.25
   const tipOffset=roomCueTipOffset(a,t,radius)
   const base=origin.clone().addScaledVector(dir,-gap).add(new V(tipOffset.x,tipOffset.y,tipOffset.z))
   let lift=.035
   const rail=Math.min((1.27+Math.sign(x)*origin.x)/(Math.abs(x)||1e-6),(half+Math.sign(z)*origin.z)/(Math.abs(z)||1e-6))
   lift=Math.max(lift,(.066-base.y)/Math.max(.045,rail-gap))
   for(const b of balls.slice(1))if(b.visible){
    const diff=pos(b).sub(base),along=-diff.dot(dir)
    if(along>0&&along<1.5&&Math.abs(diff.x*z-diff.z*x)<radius+.009)lift=Math.max(lift,(.083-base.y)/along)
   }
   cueShade.position.copy(base).addScaledVector(dir,-.39)
   cueShade.position.y=.001;cueShade.rotation.order='YXZ';cueShade.rotation.y=-a
   cueShade.material.opacity=.38*Math.min(1,rail/.65)
   stick.position.copy(base);stick.quaternion.setFromUnitVectors(X,new V(-x,Math.min(lift,.8),-z).normalize())
  }

 }
 function dispose(){
  stick.visible=true
  disposeObject(scene)
  probe.dispose()
  shadowMap.dispose()
  sphere.dispose()
  renderer.forceContextLoss?.()
  renderer.dispose()
 }
 return {scene,camera,renderer,roll,sync,fixture,models,stick,dispose,probe}
 } catch (error) {
  try { renderer.forceContextLoss?.(); } catch { /* ignore */ }
  renderer.dispose()
  throw error
 }
}
