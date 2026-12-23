// Compares the production shipping-local strike policy with the Stroke Lab resolver.
// Run from FrontEnd: node experiments/play-pool-3d/session/compare-policies.mjs
import fs from 'node:fs'
import {createShippingLocalPolicy} from '../../../src/components/tenball/session/shippingLocalPolicy.js'
import {resolveLabStrokeStrike} from '../../../src/components/tenball/strokeLab/strokeMath.js'
import {tipToEnglish} from '../../../src/components/tenball/strokeLab/tipEnglish.js'
import {applyStrike,simulateFrame} from '../../../src/components/tenball/engine/poolPhysics.js'

const shipping=createShippingLocalPolicy({random:()=>0.25})
const tips=[[0,0],[0,.5],[0,-.5],[.5,0],[-.5,0],[.4,.4]]
const rows=[]
let maxZeroDifference=0

function balls(){
 const cue={id:'cue',x:180,y:150,vx:0,vy:0,spinX:0,spinY:0,spinFollow:0,spinSide:0,visible:true,pocketed:false}
 const objects=Array.from({length:15},(_,i)=>({id:i+1,x:380+(i%3)*30,y:110+Math.floor(i/3)*20,vx:0,vy:0,spinX:0,spinY:0,spinFollow:0,spinSide:0,visible:i===0,pocketed:i!==0}))
 return {cue,objects}
}

function settle(strike){
 const {cue,objects}=balls()
 applyStrike(cue,strike)
 let frame={}
 for(let i=0;i<1200;i++){
  frame=simulateFrame(cue,objects,frame)
  if(frame.allStopped)break
 }
 return [cue,...objects].map(b=>({id:b.id,x:+b.x.toFixed(6),y:+b.y.toFixed(6),visible:b.visible!==false}))
}

for(const power of [.1,.3,.5,.7,.9,1]){
 for(const angle of [0,.35,1.2,-2.4]){
  for(const timingOffset of [0,.05,.1,.25,-.4,.8,-1]){
   for(const powerOffset of [0,.3,-.3]){
    for(const [tx,ty] of tips){
     const tip=tipToEnglish(tx,ty)
     const intent={angle,power,english:tip.english,englishDirection:tip.englishDirection,timingOffset,powerOffset,strikeKind:'human'}
     const a=shipping.resolveStrike(intent).strike
     const b=resolveLabStrokeStrike(intent).strike
     const diff={
      power:a.resolvedPower-b.resolvedPower,
      angle:a.resolvedAngle-b.resolvedAngle,
      vx:a.vx-b.vx,vy:a.vy-b.vy,
      spinFollow:a.spinFollow-b.spinFollow,
      spinSide:a.spinSide-b.spinSide
     }
     const magnitude=Math.max(...Object.values(diff).map(Math.abs))
     if(timingOffset===0&&powerOffset===0)maxZeroDifference=Math.max(maxZeroDifference,magnitude)
     rows.push({power,angle,timingOffset,powerOffset,tip:[tx,ty],shipping:{power:a.resolvedPower,angle:a.resolvedAngle,vx:a.vx,vy:a.vy,spinFollow:a.spinFollow,spinSide:a.spinSide,randomSamplesUsed:a.randomSamplesUsed},lab:{power:b.resolvedPower,angle:b.resolvedAngle,vx:b.vx,vy:b.vy,spinFollow:b.spinFollow,spinSide:b.spinSide},diff,magnitude})
    }
   }
  }
 }
}

const groups={}
for(const row of rows){
 const key=`timing ${row.timingOffset}, power offset ${row.powerOffset}`
 const g=groups[key]??={cases:0,different:0,maxPower:0,maxAngle:0,maxSpin:0}
 g.cases++
 if(row.magnitude>1e-12)g.different++
 g.maxPower=Math.max(g.maxPower,Math.abs(row.diff.power))
 g.maxAngle=Math.max(g.maxAngle,Math.abs(row.diff.angle))
 g.maxSpin=Math.max(g.maxSpin,Math.abs(row.diff.spinFollow),Math.abs(row.diff.spinSide))
}

const movement=[]
for(const sample of [
 {angle:0,power:.5,timingOffset:0,powerOffset:0,tip:[0,0]},
 {angle:.2,power:.7,timingOffset:0,powerOffset:0,tip:[0,.5]},
 {angle:.2,power:.7,timingOffset:.25,powerOffset:0,tip:[.5,0]},
 {angle:-.1,power:.4,timingOffset:.05,powerOffset:.3,tip:[0,-.5]}
]){
 const tip=tipToEnglish(...sample.tip)
 const intent={...sample,english:tip.english,englishDirection:tip.englishDirection,strikeKind:'human'}
 const a=settle(shipping.resolveStrike(intent).strike)
 const b=settle(resolveLabStrokeStrike(intent).strike)
 const separation=Math.max(...a.map((ball,i)=>Math.hypot(ball.x-b[i].x,ball.y-b[i].y)))
 movement.push({...sample,maxRestingSeparation:separation,identical:JSON.stringify(a)===JSON.stringify(b)})
}

const report={cases:rows.length,maxDifferenceAtZeroOffsets:maxZeroDifference,groups,movement,examples:rows.filter(r=>[0,.05,.25].includes(r.timingOffset)&&r.powerOffset===0&&r.power===.7&&r.angle===.35&&r.tip[0]===.5)}
fs.writeFileSync(new URL('./policy-comparison.json',import.meta.url),JSON.stringify(report,null,2))
console.log(JSON.stringify({cases:report.cases,maxDifferenceAtZeroOffsets:maxZeroDifference,groups,movement},null,2))
