// Copies authoritative session positions into the presentation objects read by
// the existing 3D scene and guides. It never advances physics.
import {game,balls,cue,objects,pockets} from '../practice.js'

const previous=balls.map(b=>({x:b.x,y:b.y,visible:b.visible}))
let initialized=false

function copyBall(target,source){
 const visible=source.visible!==false&&!source.pocketed
 Object.assign(target,{
  x:Number(source.x),y:Number(source.y),
  vx:Number(source.vx)||0,vy:Number(source.vy)||0,
  spinX:Number(source.spinX)||0,spinY:Number(source.spinY)||0,
  spinFollow:Number(source.spinFollow)||0,spinSide:Number(source.spinSide)||0,
  visible,pocketed:Boolean(source.pocketed),
  pocketedPocket:source.pocketedPocket??null
 })
}

export function applyRenderProjection(projection,now,roll){
 if(!projection)return []
 const sources=[projection.cueBall,...(projection.balls||[])]
 const changes=[]
 sources.forEach(source=>{
  if(!source)return
  const index=source===projection.cueBall||source.id==='cue'?0:Number(source.id)
  const target=balls[index]
  if(!target||!Number.isInteger(index))return
  const before=previous[index]
  const wasVisible=before.visible
  copyBall(target,source)
  if(initialized&&roll&&wasVisible&&target.visible){
   const dx=target.x-before.x,dy=target.y-before.y
   if(dx||dy)roll(index,dx,dy,before)
  }
  if(initialized&&wasVisible&&!target.visible){
   const dist=p=>Math.hypot(p.x-target.x,p.y-target.y)
   const pocket=pockets.find(p=>p.id===source.pocketedPocket)||pockets.reduce((p,q)=>dist(p)<dist(q)?p:q)
   game.drops.push({i:index,x:target.x,y:target.y,pocket,start:now})
  }
  Object.assign(before,{x:target.x,y:target.y,visible:target.visible,spinFollow:target.spinFollow,spinSide:target.spinSide})
  changes.push(index)
 })
 initialized=true
 return changes
}

export function resetPresentationTracking(){
 initialized=false
 game.drops=[]
 balls.forEach((b,i)=>Object.assign(previous[i],{x:b.x,y:b.y,visible:b.visible}))
}

export function presentationBalls(){
 return {cue,objects}
}
