import {qualityController} from './quality.js'
import {setRackPose} from './print.js'
import * as T from 'three'
import {createGuides} from './guides.js'
import {setup,pos} from './scene.js'
import {game as g,cue,objects,balls,step,strike,place,rack,unlock,k,cx,cy,radius} from './practice.js'
import {tipToEnglish} from '/physics/strokeLab/tipEnglish.js'
import {powerFromSideCueStroke} from '/physics/strokeLab/strokeMath.js'
const $=s=>document.querySelector(s),canvas=$('canvas'),V=T.Vector3,clamp=T.MathUtils.clamp,start=performance.now()
const views=['top','high','low','orbit'],hint=$('#hint'),power=$('#power')
let view='high',zoom=1,yaw=-.25,pitch=.82,tilt=.135,drag,stroke,draw=0,delivery,guides,drill=false
let dirty=true,quality,lag=0,last=0,readyAt=0,tracking,bench=[],submissions=[],smooth=0
let env
// Optional experimental session adapter. The practice room does not install one,
// so every branch below keeps the original practice behavior when it is absent.
const control=globalThis.playPool3DControl||null
const ready=()=>!g.moving&&!delivery&&!g.follow&&!g.placing&&!g.drops.length&&(!control||control.canShoot())
function refresh(){
 dirty=true
 guides?.request(+document.getElementById('guide').value,power.value/100,ready())
}
function size(){
 quality.select($('#quality').value)
 env.camera.aspect=innerWidth/innerHeight;refresh()
}
// Heading points from the focal point toward the eye. At the pole it
// remains independent of the nearly vertical view vector.
let topYaw=0,heading=0
function cameraMode(next,resetHeading=false){
 if(next==='top'){
  topYaw=resetHeading?0:heading
 }
 if(next==='orbit'&&view!=='orbit')yaw=heading
 $('#orient').hidden=next!=='top'
 if(next==='orbit'&&view==='top')pitch=1.28
 if(next==='high'){yaw=-.25;pitch=.82}
 view=next;zoom=1;smooth=performance.now()+700
 document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('on',b.dataset.view===view))
 refresh()
}
function camera(dt,now,instant=false){
 const {camera:c,fixture}=env
 const overhead=view==='top',low=view==='low',a=g.angle
 const t=instant||now>=smooth?1:1-Math.exp(-Math.min(dt,Math.max(0,now-smooth+700))/110)
 const goal=low?Math.atan2(-Math.cos(a),-Math.sin(a)):overhead?topYaw:yaw
 heading+=Math.atan2(Math.sin(goal-heading),Math.cos(goal-heading))*t
 let at=new V(0,0,0),eye=new V(),fov=43
 if(low){
  const origin=tracking||pos(cue)
  const dir=new V(Math.cos(a),0,Math.sin(a))
  eye.copy(origin).addScaledVector(dir,-.51/zoom)
  // Stay above the highest ball or rail even at the closest zoom.
  eye.y=radius+tilt/zoom
  if(env.stick.visible){
   const shaft=new V(1,0,0).applyQuaternion(env.stick.quaternion)
   eye.y=Math.max(eye.y,env.stick.position.y+.075+.51/zoom*shaft.y/Math.max(.6,Math.hypot(shaft.x,shaft.z)))
  }
  at.copy(origin).addScaledVector(dir,.39);at.y=.073
  fov=58
 }else{
  const p=overhead?Math.PI/2:pitch,y=overhead?heading:yaw
  const aspect=c.aspect,side=innerWidth>980?.755:.72
  const w=1.45*Math.abs(Math.cos(y))+.77*Math.abs(Math.sin(y)),h=.77*Math.abs(Math.cos(y))+1.45*Math.abs(Math.sin(y))
  const vertical=overhead?clamp(1-2*125/innerHeight,.44,.73):.73
  const fit=Math.max(w/(aspect*side),h*Math.sin(p)/vertical)
  // A long lens keeps the far rail readable. Hide ceiling and intervening walls for survey views.
  const dist=(fit/Math.tan(fov*Math.PI/360)+h*Math.cos(p)*.63)/zoom
  eye.set(Math.sin(y)*Math.cos(p),Math.sin(p),Math.cos(y)*Math.cos(p)).multiplyScalar(dist)
  at.y=-.075
 }
 if(g.placing&&view!=='top'&&!g.moving)eye.y=Math.max(.15,eye.y)
 c.position.lerp(eye,t);env.target.lerp(at,t);c.fov+=(fov-c.fov)*t
 if(overhead||low&&t<1){
  // Fit the rotating footprint even during a horizontal orientation reset.
  if(overhead&&Math.hypot(c.position.x,c.position.z)<1e-6)c.position.y=eye.y
  const d=c.position.clone().sub(env.target)
  c.rotation.set(-Math.atan2(d.y,Math.hypot(d.x,d.z)),heading,0,'YXZ')
 }else {
  c.lookAt(env.target)
  heading=Math.atan2(c.position.x-env.target.x,c.position.z-env.target.z)
 }
 c.updateProjectionMatrix();c.updateMatrixWorld()
 fixture.visible=c.position.y<.82
 if(t<1)refresh()
}
function tip(x,y){
 g.tip=tipToEnglish(x,y)
 const mark=$('#spin i').style;mark.left=(50+40*g.tip.tipX)+'%';mark.top=(50-40*g.tip.tipY)+'%';refresh()
}
function cancel(){
 stroke=null;drag=null;delivery=null;draw=0;$('#stroke i').style.transform=''
 if(cue.visible&&!control)g.placing=false
 if(control)control.cancelPlacement()
 refresh()
}
function reset(single){
 if(control){control.reset();return}
 cancel();g.follow=null;tracking=null;lag=0;drill=single;rack(single);tip(0,0)
 power.value=single?23:90;power.oninput()
 cameraMode(single?'top':'high',true)
 env.models.forEach(({b},i)=>setRackPose(b,i))
 refresh()
}
function fire(p,manual=false){
 if(!ready()||stroke||!cue.visible)return
 unlock();delivery={p,start:performance.now(),duration:manual?32:285,manual};refresh()
}
function aimPoint(e){
 const ray=new T.Raycaster()
 ray.setFromCamera(new T.Vector2(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight),env.camera)
 const point=ray.ray.intersectPlane(new T.Plane(new V(0,1,0),-radius),new V())
 if(!point)return
 const x=point.x/k+cx,y=point.z/k+cy
 if(g.placing){(control?control.place:place)(x,y);refresh();return}
 if(ready()&&Math.hypot(x-cue.x,y-cue.y)>1)g.angle=Math.atan2(y-cue.y,x-cue.x)
 refresh()
}
function moveCue(){
 if(g.moving||delivery||g.follow||stroke)return
 if(control){control.togglePlacement();return}
 g.placing=!g.placing||!cue.visible
 if(g.placing)cameraMode('top')
 refresh()
}
function bind(){
 window.addEventListener('resize',size)
 document.addEventListener('pointerdown',unlock)
 document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>cameraMode(b.dataset.view))
 $('#orient').onclick=()=>cameraMode('top',true)
 $('#quality').onchange=e=>{size();e.target.blur()}
 $('#audio').onclick=e=>{g.muted=!g.muted;e.target.textContent=g.muted?'Muted':'Sound on'}
 $('#help').onclick=()=>$('dialog').showModal();$('#close').onclick=()=>$('dialog').close()
 $('#reset').onclick=()=>reset(drill);$('#rack').onclick=()=>reset(false);$('#drill').onclick=()=>reset(true)
 $('#place').onclick=moveCue
 power.oninput=()=>{$('output').textContent=power.value+'%';refresh()}
 $('#guide').onchange=e=>{e.target.blur();refresh()}
 $('#shoot').onclick=()=>fire(power.value/100)
 const spin=$('#spin')
 spin.onpointerdown=e=>{if(ready()){spin.setPointerCapture(e.pointerId);spin.onpointermove(e)}}
 spin.onpointermove=e=>{
  if(!spin.hasPointerCapture(e.pointerId)||!ready())return
  const b=spin.getBoundingClientRect();tip(((e.clientX-b.left)/b.width-.5)*2.5,(.5-(e.clientY-b.top)/b.height)*2.5)
 }
 spin.ondblclick=()=>{if(ready())tip(0,0)}
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.onpointerdown=e=>{
  if(stroke||delivery)return
  canvas.setPointerCapture(e.pointerId)
  drag={x:e.clientX,y:e.clientY,a:g.angle,yaw:view==='orbit'?yaw:heading,pitch,rotate:view==='top'&&e.button===2,orbit:!g.placing&&(e.button===2||view==='orbit'),moved:false}
 }
 canvas.onpointermove=e=>{
  if(!drag)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(!drag.moved&&Math.hypot(dx,dy)<4)return
  drag.moved=true
  if(drag.rotate){
   topYaw=drag.yaw-dx*.007;zoom=1;smooth=0
  }else if(drag.orbit){
   if(view!=='orbit')cameraMode('orbit')
   yaw=drag.yaw-dx*.007;pitch=clamp(drag.pitch+dy*.006,.22,1.55)
  }else if(ready()){
   g.angle=drag.a+dx*(e.shiftKey?.00012:view==='low'?.002:.0008)
   if(view==='low')tilt=clamp(tilt+dy*.001,.105,.39)
  }
  refresh()
 }
 canvas.onpointerup=e=>{
  if(drag&&!drag.moved&&e.button===0&&(view!=='low'||g.placing))aimPoint(e)
  drag=null
 }
 canvas.onpointercancel=()=>drag=null
 canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.7,view==='low'?1.6:2.1);refresh()}
 const pad=$('#stroke')
 pad.onpointerdown=e=>{
  if(!ready()||e.button!==0)return
  pad.setPointerCapture(e.pointerId)
  stroke={y:e.clientY,t:e.timeStamp,last:0,peak:0,speed:0,practice:e.shiftKey,id:e.pointerId};refresh()
 }
 pad.onpointermove=e=>{
  const s=stroke;if(!s||s.id!==e.pointerId)return
  const d=(e.clientY-s.y)/(pad.clientHeight*.68)
  const speed=(s.last-d)/Math.max(1,e.timeStamp-s.t)
  s.speed=speed>0?.55*speed+.45*s.speed:0
  s.last=d;s.t=e.timeStamp;draw=clamp(d,0,1);s.peak=Math.max(draw,s.peak)
  $('#stroke i').style.transform='translateY('+draw*76+'%)'
  if(d<=0&&s.peak>.09){
   const p=powerFromSideCueStroke(s.speed,s.peak,{powerScale:1,sideCueFullSpeed:.006})
   s.peak=0
   if(!s.practice&&!e.shiftKey&&p>.03){
    stroke=null;$('#stroke i').style.transform='';fire(p,true)
   }
  }
  refresh()
 }
 pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=()=>{if(stroke)cancel()}
 window.addEventListener('blur',()=>{if(stroke||delivery)cancel();drag=null})
 window.onkeydown=e=>{
  if($('dialog').open)return
  if(e.key==='Escape'){cancel();return}
  if(e.key.toLowerCase()==='g'&&!e.repeat){const s=$('#guide');s.selectedIndex=(s.selectedIndex+1)%s.length;refresh()}
  if(e.key==='d'||e.key==='D'){$('#stats').hidden=!$('#stats').hidden;refresh()}
  if(views[+e.key-1])cameraMode(views[+e.key-1])
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)fire(power.value/100)}
  if(ready()&&!stroke&&['ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();g.angle+=(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?.00018:.0016);refresh()
  }
 }
}
function ui(){
 $('#shots').textContent=String(g.shots).padStart(2,'0')
 $('#left').textContent=objects.filter(b=>b.visible).length
 $('#shoot').disabled=!ready()||!!stroke
 $('#place').classList.toggle('on',g.placing)
 hint.textContent=g.placing?'Place the cue ball on open cloth':stroke?'Stroke speed sets power · Release early to cancel':g.moving?'Shot in motion · Switch views with 1–4':!objects.some(b=>b.visible)?'Table cleared · Re-rack to play again':+$('#guide').value>=4?'White · approach   /   Gold · object   /   Mint · cue   /   Red · scratch':view==='low'?'Drag to aim and adjust eye height · Shift for fine aim':view==='orbit'?'Drag to orbit · Click a target to aim · Scroll to zoom':view==='top'?'Click to aim · Right-drag to rotate':'Click to aim · Drag to refine · Right-drag to orbit'
}
function loop(now){
 const dt=Math.max(0,Math.min(200,now-last));last=now
 requestAnimationFrame(loop)
 if(!dirty&&!g.moving&&!g.drops.length&&!delivery&&!g.follow){
  if(quality.refine(now)){env.renderer.render(env.scene,env.camera);diagnostics()}
  return
 }
 dirty=false
 if(delivery){
  const {p,start,duration,manual}=delivery,t=(now-start)/duration
  draw=manual?0:p*(t<.68?t/.68:(1-t)/.32)
  if(t>=1){
   delivery=null;tracking=pos(cue);g.follow={origin:tracking,start:now};(control?control.shoot:strike)(p);lag=0;bench=[];submissions=[]
  }
 }
 if(g.follow){
  const t=(now-g.follow.start)/230
  draw=-.35*Math.sin(Math.PI*t)
  if(t>=1){g.follow=null;draw=0}
 }
 if(control)control.beforeFrame(now,env)
 if(g.moving){
  bench.push(dt);lag+=dt
  if(!control)while(lag>=1000/60&&g.moving){step(env.roll);lag-=1000/60}
  if(!g.moving){
   tracking=null
   if(g.placing)cameraMode('top')
   else if(view==='low')smooth=now+700
  }

 }
 quality.active(now,g.moving,bench)
 env.sync(now,draw)
 guides.update(+$('#guide').value,power.value/100,ready())
 camera(dt,now);env.renderer.render(env.scene,env.camera)
 if(g.moving)submissions.push([performance.now(),canvas.width,canvas.height,env.renderer.info.render.calls,env.renderer.info.render.triangles])
 ui()
 diagnostics()
}
function diagnostics(){
 if($('#stats').hidden)return
 const info=env.renderer.info.render,s=bench.slice(-60)
 const fps=s.length?Math.round(1000*s.length/s.reduce((a,b)=>a+b))+' fps on shot':'—'
 $('#stats').textContent=canvas.width+' × '+canvas.height+' buffer · '+innerWidth+' × '+innerHeight+' CSS · DPR '+devicePixelRatio+'\n'+fps+' · '+info.triangles+' triangles · '+info.calls+' draws'

}
async function init(){
 env=await setup(canvas);env.target=new V()
 guides=createGuides(env.scene,refresh);quality=qualityController(env,canvas);bind();size();env.sync(0,0);camera(0,0,true)
 control?.attach?.({invalidate:refresh,cameraMode,env})
 env.renderer.render(env.scene,env.camera);readyAt=performance.now()
 $('#loading').hidden=true;ui();requestAnimationFrame(loop)
 window.practice={env,g,balls,guides,init:readyAt-start,get samples(){return bench},get submissions(){return submissions},get view(){return view}}
}
init().catch(e=>{$('#loading').textContent=e.message;console.error(e)})


