// Reference outcomes from the production local session runtime.
// The browser check compares the experimental 3D page with these results.
import fs from 'node:fs'
import {createSessionMatchRuntime} from '../../../src/components/tenball/session/host/createSessionMatchRuntime.js'
import {tipToEnglish} from '../../../src/components/tenball/strokeLab/tipEnglish.js'

if(typeof globalThis.localStorage==='undefined'){
 const store=new Map()
 globalThis.localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)}
}
if(typeof globalThis.window==='undefined')globalThis.window=globalThis
if(typeof globalThis.CustomEvent==='undefined')globalThis.CustomEvent=class{constructor(type,init){this.type=type;Object.assign(this,init)}}

export const scenarios=[
 {name:'break',shots:[{angle:0,power:.9}]},
 {name:'soft break',shots:[{angle:0,power:.12}]},
 {name:'break then straight follow-up',shots:[{angle:0,power:.9},{angle:0.4,power:.35}]},
 {name:'cut with follow',shots:[{angle:0,power:.9},{angle:-0.25,power:.45,tip:[0,.6]}]},
 {name:'draw and side spin',shots:[{angle:0,power:.75,tip:[0,-.6]},{angle:.15,power:.4,tip:[.6,.1]}]},
 {name:'scratch attempt toward corner',shots:[{angle:Math.atan2(0-150,0-100),power:.8},{angle:Math.PI,power:.7}]},
 {name:'consecutive shots',shots:[{angle:0,power:.9},{angle:1.1,power:.25},{angle:-1.4,power:.3},{angle:2.2,power:.2}]}
]

function tableOf(snap){
 const t=snap.table
 const ball=b=>({id:b.id,x:b.x,y:b.y,visible:b.visible!==false&&!b.pocketed,pocketedPocket:b.pocketedPocket??null})
 return {cue:ball({...t.cueBall,id:'cue'}),balls:t.balls.map(ball).sort((a,b)=>a.id-b.id)}
}

function summary(runtime){
 const s=runtime.getSnapshot()
 return {
  lifecycle:s.lifecycle,
  shooter:s.rules?.shooter,
  phase:s.rules?.phase,
  groups:s.rules?.eight?.groups??null,
  settled:s.settledShotCount,
  ballInHand:Boolean(s.table?.cueBall?.ballInHand),
  placementCommitted:Boolean(s.table?.cueBall?.placementCommitted),
  pendingDecision:s.pendingDecision?{kind:s.pendingDecision.kind,toPlayer:s.pendingDecision.toPlayer,options:s.pendingDecision.options}:null,
  winner:s.match?.winner??null,
  wins:s.match?.wins??null,
  call:s.rules?.call??null,
  table:tableOf(s),
  strike:runtime.session.getLastResolvedStrike()?.strike??null
 }
}

export function runScenario(scenario){
 const runtime=createSessionMatchRuntime({
  discipline:'eightball',vsComputer:false,breakerSeat:1,
  matchSeed:'play-pool-3d-eightball',names:{1:'Player 1',2:'Player 2'},enableAutosave:false
 })
 const steps=[]
 for(const shot of scenario.shots){
  let snap=runtime.getSnapshot()
  if(snap.pendingDecision)steps.push({blocked:'pending decision',state:summary(runtime)})
  if(snap.pendingDecision)break
  const seat=Number(snap.rules.shooter)===2?2:1
  const adapter=runtime.humanForSeat(seat)
  if(snap.table.cueBall.ballInHand&&!snap.table.cueBall.placementCommitted){
   const placed=adapter.placeCue(scenario.placement?.x??150,scenario.placement?.y??150)
   steps.push({placement:placed.ok,errors:placed.errors||null})
  }
  const tip=tipToEnglish(...(shot.tip||[0,0]))
  const result=adapter.commitAndBeginShot({
   angle:shot.angle,power:shot.power,
   english:tip.english,englishDirection:tip.englishDirection,
   timingOffset:0,powerOffset:0,call:null
  })
  if(result.ok){
   // The presentation bridge owns animation, including in Node where it uses timers.
   // Advance through that owner so the reference follows the same session frames.
   const ownerId=runtime.getAnimationOwnerId()
   for(let i=0;i<2400&&runtime.getLifecycle()==='shot_in_flight';i++){
    runtime.session.stepPhysicsFrame(ownerId?{ownerId}:{})
   }
  }
  steps.push({shot,accepted:result.ok,reason:result.reason||null,state:summary(runtime)})
 }
 runtime.dispose()
 return {name:scenario.name,steps}
}

if(process.argv[1]&&import.meta.url.endsWith(process.argv[1].replace(/\\/g,'/').split('/').pop())){
 const results=scenarios.map(runScenario)
 fs.writeFileSync(new URL('./session-reference.json',import.meta.url),JSON.stringify(results,null,2))
 for(const r of results){
  const last=r.steps.at(-1)?.state
  console.log(r.name,JSON.stringify(last&&{lifecycle:last.lifecycle,shooter:last.shooter,phase:last.phase,groups:last.groups,settled:last.settled,bih:last.ballInHand,decision:last.pendingDecision,accepted:r.steps.map(s=>s.accepted)}))
 }
}
