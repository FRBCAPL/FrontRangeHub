// Worker-only copies. Observe the engine's own cushion clamps and collision
// writes, including hits inside a 16-substep frame. Never resolve a hit here.
import {simulateFrame,applyStrike,getPocketCenters,FELT_LEFT,FELT_RIGHT,FELT_TOP,FELT_BOTTOM} from '/physics/engine/poolPhysics.js'
import {BALL_RADIUS as r} from '/physics/constants.js'
import {resolveLabStrokeStrike} from '/physics/strokeLab/strokeMath.js'
const pockets=getPocketCenters()
class TraceBall {
 constructor(source){
  Object.assign(this,source)
  this.path=[[this.x,this.y,'start']]
 }
 get x(){return this._x}
 set x(v){
  this._x=v
  if(this.path&&((v===FELT_LEFT+r&&this.vx<0)||(v===FELT_RIGHT-r&&this.vx>0)))this.mark('rail')
 }
 get y(){return this._y}
 set y(v){
  this._y=v
  if(this.path&&((v===FELT_TOP+r&&this.vy<0)||(v===FELT_BOTTOM-r&&this.vy>0)))this.mark('rail')
 }
 get isMoving(){return this.moving}
 set isMoving(v){
  this.moving=v
  if(v&&this.path)this.mark('hit')
 }
 mark(tag){
  const last=this.path.at(-1)
  if(tag||Math.hypot(last[0]-this.x,last[1]-this.y)>.001)this.path.push([this.x,this.y,tag])
 }
 result(stopped){
  const {x,y,visible,id,path}=this
  const dist=p=>Math.hypot(p.x-x,p.y-y)
  const pocket=visible?null:pockets.reduce((a,b)=>dist(a)<dist(b)?a:b)
  return {id,x,y,visible,path,pocket,rest:visible&&stopped}
 }
}
function* predict({balls,intent}){
 const [cue,...rest]=balls.map(b=>new TraceBall(b))
 applyStrike(cue,resolveLabStrokeStrike(intent).strike)
 cue.path.length=1 // strike sets isMoving too
 let frame={},target,firstIndex=-1,frames=0
 function snapshot(){
  return {frames,complete:!!frame.allStopped,firstIndex,cue:cue.result(frame.allStopped),target:target?.result(frame.allStopped)}
 }
 while(frames<1200){
  frame=simulateFrame(cue,rest,frame);frames++
  if(!target&&frame.firstContactDetected){
   target=rest.find(b=>b.id===frame.firstBallHit)
   firstIndex=cue.path.findIndex(p=>p[2]==='hit')
  }
  cue.mark();target?.mark()
  if(frame.allStopped)break
  if(frames===24)yield snapshot()
 }
 return snapshot()
}
export function forecast(input){
 const run=predict(input)
 let next=run.next()
 while(!next.done)next=run.next()
 return next.value
}
// Continue the same simulation once the input stabilizes. A newer job
// replaces an abandoned generator without waiting for the old rollout.
let pending
if(typeof document==='undefined')self.onmessage=({data})=>{
 if(data.balls)pending=predict(data)
 const {value,done}=pending.next()
 self.postMessage({key:data.key,result:value,done})
}
