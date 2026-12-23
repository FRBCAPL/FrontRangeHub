// Builds production-session reference outcomes inside the browser, so the
// comparison uses the same browser configuration as the experimental page.
import {createSessionMatchRuntime} from '/physics/session/host/createSessionMatchRuntime.js'
import {tipToEnglish} from '/physics/strokeLab/tipEnglish.js'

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
  lifecycle:s.lifecycle,shooter:s.rules?.shooter,phase:s.rules?.phase,
  groups:s.rules?.eight?.groups??null,settled:s.settledShotCount,
  ballInHand:Boolean(s.table?.cueBall?.ballInHand),
  placementCommitted:Boolean(s.table?.cueBall?.placementCommitted),
  pendingDecision:s.pendingDecision?{kind:s.pendingDecision.kind,toPlayer:s.pendingDecision.toPlayer,options:s.pendingDecision.options}:null,
  winner:s.match?.winner??null,wins:s.match?.wins??null,call:s.rules?.call??null,
  table:tableOf(s),
  strike:runtime.session.getLastResolvedStrike()?.strike??null
 }
}

export function referenceScenario(scenario){
 const runtime=createSessionMatchRuntime({
  discipline:'eightball',vsComputer:false,breakerSeat:1,
  matchSeed:'play-pool-3d-eightball',names:{1:'Player 1',2:'Player 2'},enableAutosave:false
 })
 const initial=tableOf(runtime.getSnapshot())
 const steps=[]
 for(const shot of scenario.shots){
  const snap=runtime.getSnapshot()
  if(snap.pendingDecision){steps.push({blocked:'pending decision',state:summary(runtime)});break}
  const adapter=runtime.humanForSeat(Number(snap.rules.shooter)===2?2:1)
  if(snap.table.cueBall.ballInHand&&!snap.table.cueBall.placementCommitted){
   const placed=adapter.placeCue(150,150)
   steps.push({placement:placed.ok,errors:placed.errors||null})
  }
  const tip=tipToEnglish(...(shot.tip||[0,0]))
  const result=adapter.commitAndBeginShot({angle:shot.angle,power:shot.power,english:tip.english,englishDirection:tip.englishDirection,timingOffset:0,powerOffset:0,call:null})
  if(result.ok){
   runtime.session.runPhysicsUntilRest({forceBypassAnimationOwner:true})
  }
  steps.push({shot,accepted:result.ok,reason:result.reason||null,state:summary(runtime)})
 }
 const policy=runtime.session.getReproducibilityTuple()
 runtime.dispose()
 return {name:scenario.name,initial,policy,steps}
}
