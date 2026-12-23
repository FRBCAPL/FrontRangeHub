import {applyStrike,simulateFrame,getPocketCenters,FELT_LEFT as L,FELT_RIGHT as R,FELT_TOP as U,FELT_BOTTOM as D} from '/physics/engine/poolPhysics.js'
import {BALL_RADIUS as r, FOOT_SPOT_X,FOOT_SPOT_Y,POCKET_DROP_FUDGE} from '/physics/constants.js'
import {resolveLabStrokeStrike} from '/physics/strokeLab/strokeMath.js'
import {tipToEnglish} from '/physics/strokeLab/tipEnglish.js'
export {L,R,U,D,r}
export const pockets=getPocketCenters(),cx=(L+R)/2,cy=(U+D)/2,k=2.54/(R-L),radius=r*k
export const balls=Array.from({length:16},(_,i)=>({id:i||'cue'})),cue=balls[0],objects=balls.slice(1)
export const game={moving:false,angle:0,tip:tipToEnglish(0,0),shots:0,drops:[],events:{},placing:false}
let frame={}
function put(b,x,y){
 Object.assign(b,{x,y,vx:0,vy:0,spinX:0,spinY:0,spinSide:0,spinFollow:0,rotation:0,visible:true,isMoving:false,pocketed:false,pocketedPocket:null})
}
export function rack(drill=false){
 Object.assign(game,{moving:false,angle:0,shots:0,drops:[],events:{},placing:false,tip:tipToEnglish(0,0)})
 put(cue,150,FOOT_SPOT_Y)
 const ids=[1,10,3,6,8,13,14,5,12,7,4,11,2,9,15]
 let i=0
 for(let a=0;a<5;a++)for(let b=0;b<=a;b++)put(balls[ids[i++]],FOOT_SPOT_X+a*Math.sqrt(3)*r,FOOT_SPOT_Y+(2*b-a)*r)
 if(drill){
  objects.forEach(b=>b.visible=false)
  put(balls[3],cx,cy-56);put(cue,cx,cy+62);game.angle=-Math.PI/2
 }
}
export function place(x,y){
 if(game.moving||x<L+r||x>R-r||y<U+r||y>D-r||objects.some(b=>b.visible&&Math.hypot(x-b.x,y-b.y)<2*r)||pockets.some(p=>Math.hypot(x-p.x,y-p.y)<p.margin+POCKET_DROP_FUDGE))return false
 put(cue,x,y);game.placing=false;return true
}
export function strike(power){
 if(game.moving||!cue.visible||game.placing)return
 const result=resolveLabStrokeStrike({angle:game.angle,power,...game.tip})
 applyStrike(cue,result.strike);game.moving=true;game.shots++;frame={};sound('cue',power*32)
}
export function step(roll){
 const prior=balls.map(b=>({...b}))
 frame=simulateFrame(cue,objects,frame)
 let rail=0,hit=0
 for(const [i,b] of balls.entries()){
  const a=prior[i]
  if(!a.visible)continue
  roll(i,b.x-a.x,b.y-a.y,a)
  if(!b.visible){
   const dist=p=>Math.hypot(p.x-b.x,p.y-b.y)
   const pocket=pockets.reduce((p,q)=>dist(p)<dist(q)?p:q)
   game.drops.push({i,x:b.x,y:b.y,pocket,start:performance.now()})
   sound('drop',Math.hypot(a.vx,a.vy))
  }
  // Cue rail events before first contact are omitted by the engine.
  if((a.vx*b.vx<0&&Math.min(b.x-L,R-b.x)<r+Math.abs(a.vx))||(a.vy*b.vy<0&&Math.min(b.y-U,D-b.y)<r+Math.abs(a.vy)))rail=Math.max(rail,Math.hypot(a.vx,a.vy))
 }
 for(const e of frame.events){
  game.events[e.type]=(game.events[e.type]||0)+1
  if(e.type==='collision'){
   const a=prior[e.a==='cue'?0:e.a],b=prior[e.b]
   hit=Math.max(hit,Math.hypot(a.vx-b.vx,a.vy-b.vy))
  }
  if(e.type==='cushion'){
   const a=prior[e.ballId==='cue'?0:e.ballId];rail=Math.max(rail,Math.abs(a['v'+e.axis]))
  }
 }
 if(hit>.08)sound('hit',hit)
 if(rail>.12)sound('rail',rail)
 game.moving=!frame.allStopped
 if(!game.moving&&!cue.visible)game.placing=true
}
let ac
export function unlock(){
 if(!window.AudioContext)return
 ac??=new AudioContext()
 if(ac.state==='suspended')ac.resume()
}
const tones={cue:[510,1710,2900],hit:[1120,2260,3470],rail:[147,315,640],drop:[105,207,460]}
function sound(kind,v){
 if(!ac||game.muted)return
 const t=ac.currentTime,tail=kind==='drop'?.19:kind==='rail'?.085:.042
 tones[kind].forEach((hz,i)=>{
  const o=ac.createOscillator(),g=ac.createGain(),at=t+(kind==='drop'?i*.038:0)
  o.frequency.value=hz*(.97+Math.random()*.06)
  g.gain.setValueAtTime((.026+.16*Math.min(1,Math.sqrt(v/28)))/(i+1),at)
  g.gain.exponentialRampToValueAtTime(.0001,at+tail)
  o.connect(g).connect(ac.destination);o.start(at);o.stop(at+tail)
 })
}
rack()
