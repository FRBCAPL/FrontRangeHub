import {corners} from './path.js'
import * as T from 'three'
import {LineSegments2} from 'three/addons/lines/LineSegments2.js'
import {LineSegmentsGeometry} from 'three/addons/lines/LineSegmentsGeometry.js'
import {LineMaterial} from 'three/addons/lines/LineMaterial.js'
import {game,balls,cue,radius,k,cx,cy,L,R,U,D,r} from './practice.js'

const white=0xf3fbff,aqua=0x53ffed,gold=0xffc433
const point=([x,y],h=radius)=>new T.Vector3((x-cx)*k,h,(y-cy)*k)
const keyFor=power=>[game.angle,power,game.tip.tipX,game.tip.tipY,...balls.flatMap(b=>b.visible?[b.x,b.y]:['-'])].join('|')
export function createGuides(scene,invalidate){
 const worker=new Worker('./forecast.js',{type:'module'})
 const root=new T.Group()
 scene.add(root)
 const ghost=new T.Mesh(new T.SphereGeometry(radius,32,18),new T.ShaderMaterial({
  transparent:true,depthWrite:false,depthTest:false,
  vertexShader:`varying float edge;
  void main(){vec4 p=modelViewMatrix*vec4(position,1.);
  edge=1.-abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz)));
  gl_Position=projectionMatrix*p;}`,
  fragmentShader:`varying float edge; void main(){gl_FragColor=vec4(.87,.99,1.,.12+.75*pow(edge,2.));}`
 }))
 ghost.renderOrder=4;root.add(ghost)
 // Constant-pixel strokes with world-space vertices and dash spacing.
 const geom=new LineSegmentsGeometry()
 for(const front of [false,true]){
  const m=new LineMaterial({linewidth:front?2.75:5.1,color:front?0xffffff:0x031b30,
    vertexColors:front,transparent:true,opacity:front?.95:.54,depthTest:true,depthWrite:false})
  const mesh=new LineSegments2(geom,m)
  mesh.frustumCulled=false;mesh.renderOrder=front?7:6;root.add(mesh)
 }
 // Preserve a muted gold trace where the ball or rail masks the outgoing
 // path at grazing angles. White alignment and mint exits stay depth tested.
 const occluded=new LineMaterial({linewidth:2.6,vertexColors:true,transparent:true,
  opacity:.66,depthFunc:T.GreaterDepth,depthWrite:false})
 occluded.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
   '#include <color_fragment>\nif(diffuseColor.b > 0.12)discard;')
 }
 const under=new LineSegments2(geom,occluded)
 under.frustumCulled=false;under.renderOrder=5;root.add(under)
 const capacity=2048,positions=new Float32Array(capacity*6),colors=new Float32Array(capacity*6)
 geom.setPositions(positions);geom.setColors(colors)
 let count=0
 function segment(a,b,color){
  if(count>=capacity||a.distanceToSquared(b)<1e-12)return
  const off=6*count++,c=new T.Color(color)
  a.toArray(positions,off);b.toArray(positions,off+3)
  c.toArray(colors,off);c.toArray(colors,off+3)
 }
 function circle(c,size,color){
  const p=c.clone()
  p.x+=size
  for(let i=1;i<=36;i++){
   const a=i*Math.PI/18,q=c.clone()
   q.x+=size*Math.cos(a);q.z+=size*Math.sin(a)
   segment(p,q,color);p.copy(q)
  }
 }
 function path(samples,color,dashed,level,finished){
  let rails=0
  const poly=corners(samples)
  for(let i=1;i<poly.length;i++){
   const a=point(poly[i-1]),b=point(poly[i]),delta=b.clone().sub(a),len=delta.length()
   if(len<.00001){
    if(level<5&&poly[i][2]==='hit')return false
    continue
   }
   delta.normalize()
   if(dashed){
    for(let j=0;j<len;j+=.051)segment(a.clone().addScaledVector(delta,j),a.clone().addScaledVector(delta,Math.min(j+.029,len)),color)
   }else segment(a,b,color)
   if(poly[i][2]==='rail'){
    if(level>=3)circle(b,.012,color)
    if(++rails>=(level===3?1:level===4?2:Infinity))return false
   }
   if(poly[i][2]==='hit'&&level<5&&i<poly.length-1)return false
  }
  return finished
 }
 function destination(ball,color){
  const center=point([ball.x,ball.y])
  if(ball.pocket){
   const p=point([ball.pocket.x,ball.pocket.y],.054)
   const ink=ball.id==='cue'?0xff7968:gold
   segment(center,p,ink);circle(p,radius*1.34,ink);circle(p,radius*.98,ink)
  }else if(ball.rest){
   circle(center,radius,color)
   circle(center,.006,color)
  }
 }
 // Basic is deliberately geometric. Keep this responsive fallback on
 // screen during changes, never display the last shot's forecast.
 function basic(){
  const x=Math.cos(game.angle),y=Math.sin(game.angle)
  let length=Math.min(((x>0?R-r:L+r)-cue.x)/(x||1e-12),((y>0?D-r:U+r)-cue.y)/(y||1e-12))
  if(Math.abs(y)<1e-10)length=((x>0?R-r:L+r)-cue.x)/x
  if(Math.abs(x)<1e-10)length=((y>0?D-r:U+r)-cue.y)/y
  for(const b of balls.slice(1))if(b.visible){
   const dx=b.x-cue.x,dy=b.y-cue.y,t=dx*x+dy*y,h=4*r*r-(dx*y-dy*x)**2
   if(t>0&&h>=0)length=Math.min(length,t-Math.sqrt(h))
  }
  const a=point([cue.x,cue.y]),b=point([cue.x+x*length,cue.y+y*length])
  ghost.visible=false;count=0
  segment(a,b,white);circle(b,radius,white);flush()
 }
 function build(result,level){
  count=0
  const {cue:c,target:t,firstIndex:i}=result
  const before=i<0?c.path:c.path.slice(0,i+1)
  const seen=path(before,white,false,5,true)
  ghost.visible=seen&&i>=0
  if(ghost.visible){
   ghost.position.copy(point(c.path[i]))
   circle(ghost.position,radius,white)
   const target=point(t.path[0])
   const hit=ghost.position.clone().lerp(target,.5)
   circle(hit,.007,gold)
   // The first hit transfers momentum to the stationary target. Only the
   // NEXT hit terminates its outgoing guide. Keep its original center.
   const launch=t.path.findIndex(p=>p[2]==='hit')
   const outgoing=launch<0?t.path:[t.path[0],...t.path.slice(launch+1)]
   // A tight rack may transfer momentum almost instantly. Identify the
   // contacted ball instead of extending a line through its neighbor.
   const next=outgoing.slice(1).find(p=>p[2]==='hit')
   if(next&&point(next).distanceTo(target)<radius)circle(target,radius*1.08,gold)
   const objectEnd=path(outgoing,gold,false,level,result.complete)
   if(objectEnd&&(level===5||t.pocket))destination(t,gold)
   if(level>=4){
    const cueEnd=path(c.path.slice(i),aqua,true,level,result.complete)
    if(cueEnd&&(level===5||c.pocket))destination(c,aqua)
   }
  }else if(i<0&&seen&&level>=4&&(level===5||c.pocket))destination(c,white)
  flush()
 }
 function flush(){
  geom.instanceCount=count
  geom.attributes.instanceStart.data.needsUpdate=true
  geom.attributes.instanceColorStart.data.needsUpdate=true
 }
 let timer,basicKey,wanted,busy=false,queued,current,drawn,activeLevel=0
 const cache=new Map()
 const stats={jobs:0,finished:0,latency:[],partial:0}
 function dispatch(){
  if(!queued||busy)return
  busy=true;stats.jobs++;worker.postMessage(queued);queued=null
 }
 worker.onmessage=({data:{key,result,done}})=>{
  busy=false
  if(done){
   cache.set(key,result)
   if(cache.size>24)cache.delete(cache.keys().next().value)
   if(queued?.key===key)queued=null
  }
  dispatch()
  if(key!==wanted)return
  if(!done){
   timer=setTimeout(()=>{
    if(wanted!==key||busy)return
    busy=true;worker.postMessage({key})
   },Math.max(0,32-(performance.now()-stats.request)))
  }
  current=result
  if(result.complete){
   stats.finished++;stats.latency.push(performance.now()-stats.request)
   if(stats.latency.length>500)stats.latency.shift()
  }else stats.partial++
  invalidate()
 }
 function request(level,power,visible){
  const fingerprint=visible&&level?keyFor(power):null
  const key=level>=2?fingerprint:null
  if(key!==wanted){
   clearTimeout(timer);wanted=key;current=cache.get(key);queued=null
   if(key&&!current){
    stats.request=performance.now()
    queued={key,balls:balls.map(b=>({...b})),intent:{power,angle:game.angle,...game.tip}}
    dispatch()
   }
  }
  return fingerprint
 }
 function update(level,power,visible){
  const fingerprint=request(level,power,visible)
  root.visible=!!fingerprint
  if(!root.visible)return
  if(!current){
   if(basicKey!==fingerprint||drawn){basic();basicKey=fingerprint;drawn=null}
  }else if(current!==drawn||level!==activeLevel){
   build(current,level);drawn=current;activeLevel=level
  }

 }
 return {request,update,stats,get current(){return current}}
}


