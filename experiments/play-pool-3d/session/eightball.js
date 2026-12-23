// Experimental local two-player 8-ball page.
// GameSession owns gameplay. This module sends commands and displays session state.
import {createSessionMatchRuntime} from '/physics/session/host/createSessionMatchRuntime.js'
import {game,balls,cue,objects,pockets} from '../practice.js'
import {setRackPose} from '../print.js'
import {applyRenderProjection,resetPresentationTracking} from './presentationState.js'
import {renderMatchPanel} from './matchPanel.js'

const names={1:'Player 1',2:'Player 2'}
const params=new URLSearchParams(location.search)
const matchSeed=params.get('seed')||'play-pool-3d-eightball'

let runtime=null
let hooks=null
let gameplay=null
let placing=false
let notice=''
let lastResult='—'
let outcome='Game in progress'
let renderDirty=true
let lastProjectionKey=''
let shotLog=[]
const physicsCalls={practiceSteps:0,sessionFrames:0}
let rollFn=null

function snapshot(){return runtime?.getSnapshot()}
function shooterSeat(){return Number(snapshot()?.rules?.shooter)===2?2:1}
function adapterFor(seat){return runtime.humanForSeat(seat)}

function lifecycle(){return runtime?.getLifecycle()}

function canShoot(){
 if(!runtime)return false
 const life=lifecycle()
 const snap=snapshot()
 if(life!=='rack_active')return false
 if(snap.pendingDecision)return false
 if(snap.table?.cueBall?.ballInHand&&!snap.table.cueBall.placementCommitted)return false
 if(snap.table?.cueBall?.visible===false)return false
 return true
}

function placementAllowed(){
 const snap=snapshot()
 if(!snap||lifecycle()!=='rack_active'||snap.pendingDecision)return false
 return Boolean(snap.table?.cueBall?.ballInHand)||snap.rules?.phase==='break'
}

function syncFromSession(now=performance.now()){
 if(!runtime)return
 const projection=runtime.getRenderProjection()
 const key=projection?`${projection.source}:${projection.shotId}:${projection.frameIndex}:${projection.cueBall?.x}:${projection.cueBall?.y}:${(projection.balls||[]).map(b=>`${b.id},${b.x},${b.y},${b.visible}`).join(';')}`:''
 if(key!==lastProjectionKey){
  applyRenderProjection(projection,now,rollFn)
  lastProjectionKey=key
 }
 const life=lifecycle()
 game.moving=life==='shot_in_flight'
 const snap=snapshot()
 const bih=Boolean(snap?.table?.cueBall?.ballInHand)
 if(!placementAllowed())placing=false
 if(bih&&!snap.table.cueBall.placementCommitted&&!placing&&life==='rack_active')placing=true
 game.placing=placing
}

function refreshPanel(){
 if(!runtime)return
 const snap=snapshot()
 gameplay=runtime.bridge.getGameplayProjection()
 renderMatchPanel({
  snap,gameplay,lastResult,outcome,notice,names,
  onDecision:resolveDecision,
  onNext:nextGame,
  onCall:setCall
 })
}

function invalidate(){
 renderDirty=true
 hooks?.invalidate()
}

function onRender(){
 syncFromSession()
 invalidate()
}

function onGameplay(){
 syncFromSession()
 refreshPanel()
 invalidate()
}

function onPresentation(plan){
 if(!plan)return
 if(plan.kind==='foul')lastResult=plan.headline||plan.foulReason||plan.tip||'Foul'
 else if(plan.kind==='info'&&plan.tip)lastResult=plan.tip
 else if(plan.kind==='game-terminal'||plan.kind==='game-complete'||plan.kind==='match-complete'){
  outcome=plan.tip||(plan.winner?`${names[plan.winner]||'Player '+plan.winner} wins`:'Game complete')
  lastResult=outcome
 }
 refreshPanel()
}

function selectedCall(){
 const ball=document.querySelector('#m-call-ball').value
 const pocket=document.querySelector('#m-call-pocket').value
 if(!ball&&!pocket)return null
 return {ballId:ball?Number(ball):null,pocketId:pocket||null}
}

function shoot(power){
 if(!canShoot()){
  notice='The session is not ready for a shot.'
  refreshPanel()
  return
 }
 const call=selectedCall()
 if(call&&((call.ballId==null)!==(call.pocketId==null))){
  notice='Choose both a called ball and a pocket, or clear both.'
  refreshPanel()
  return
 }
 const adapter=adapterFor(shooterSeat())
 const intent={
  angle:game.angle,
  power,
  english:game.tip.english,
  englishDirection:game.tip.englishDirection,
  timingOffset:0,
  powerOffset:0,
  call
 }
 const before=snapshot().stateVersion
 const result=adapter.commitAndBeginShot(intent)
 shotLog.push({power,angle:game.angle,ok:result.ok,reason:result.reason||null,errors:result.errors||null,before})
 if(!result.ok){
  notice=`Shot rejected by GameSession: ${result.reason||'rejected'}${(result.errors||[]).length?' · '+result.errors.join(', '):''}`
 }else{
  notice=''
  game.shots++
  const resolved=runtime.session.getLastResolvedStrike()
  shotLog[shotLog.length-1].resolved=resolved?.strike||null
  document.querySelector('#m-call-ball').value=''
  document.querySelector('#m-call-pocket').value=''
 }
 syncFromSession()
 refreshPanel()
 invalidate()
}

function place(x,y){
 if(!placementAllowed()){
  notice='Cue-ball placement is available only with ball in hand or during the break.'
  refreshPanel()
  return false
 }
 const result=adapterFor(shooterSeat()).placeCue(x,y)
 if(!result.ok){
  notice=`Placement rejected: ${(result.errors||[result.reason||'rejected']).join(', ')}`
 }else{
  notice=''
  placing=false
 }
 syncFromSession()
 refreshPanel()
 invalidate()
 return result.ok
}

function togglePlacement(){
 if(!placementAllowed()){
  notice='Cue-ball placement is available only with ball in hand or during the break.'
  refreshPanel()
  return
 }
 placing=!placing
 if(placing)hooks?.cameraMode('top')
 syncFromSession()
 invalidate()
}

function setCall(){
 const call=selectedCall()
 if(call&&((call.ballId==null)!==(call.pocketId==null)))return
 if(!runtime||lifecycle()!=='rack_active')return
 const result=adapterFor(shooterSeat()).setCall(call?.ballId??null,call?.pocketId??null)
 if(!result.ok)notice=`Call rejected: ${(result.errors||[result.reason||'rejected']).join(', ')}`
 else notice=call?`Called ball ${call.ballId} into ${call.pocketId}.`:'Call cleared.'
 refreshPanel()
}

function resolveDecision(option){
 const pending=snapshot()?.pendingDecision
 if(!pending)return
 const seat=Number(pending.toPlayer)===2?2:1
 const result=adapterFor(seat).resolveDecision(option,{decisionId:pending.id})
 notice=result.ok?'Decision recorded.':`Decision rejected: ${result.reason||'rejected'}`
 syncFromSession()
 refreshPanel()
 invalidate()
}

function nextGame(){
 const result=runtime.bridge.requestPlayAgainNextGame({breakerSeat:1})
 if(result.ok){
  outcome='Game in progress'
  lastResult='—'
  notice=''
  resetPresentationTracking()
  hooks?.env?.models?.forEach(({b},i)=>setRackPose(b,i))
 }
 syncFromSession()
 refreshPanel()
 invalidate()
}

function createRuntime(){
 runtime?.dispose()
 runtime=createSessionMatchRuntime({
  discipline:'eightball',
  vsComputer:false,
  breakerSeat:1,
  matchSeed,
  names,
  enableAutosave:false,
  onGameplay,
  onRender,
  onPresentation
 })
 resetPresentationTracking()
 lastProjectionKey=''
 syncFromSession()
}

const control={
 authoritative:true,
 attach(next){
  hooks=next
  rollFn=next.env?.roll||null
  syncFromSession()
  refreshPanel()
 },
 canShoot,
 shoot,
 place,
 togglePlacement,
 cancelPlacement(){placing=false;syncFromSession()},
 reset(){},
 beforeFrame(now,env){
  if(env?.roll)rollFn=env.roll
  if(renderDirty||game.moving||game.drops.length){
   syncFromSession(now)
   renderDirty=false
  }
 }
}
globalThis.playPool3DControl=control

createRuntime()

const callBall=document.querySelector('#m-call-ball')
for(let i=1;i<=15;i++){
 const option=document.createElement('option')
 option.value=String(i)
 option.textContent=String(i)
 callBall.append(option)
}
callBall.addEventListener('change',setCall)
document.querySelector('#m-call-pocket').addEventListener('change',setCall)
refreshPanel()

await import('../main.js')

window.eightball={
 get runtime(){return runtime},
 get snapshot(){return snapshot()},
 get shotLog(){return shotLog},
 get physicsCalls(){return physicsCalls},
 shoot,
 place,
 resolveDecision,
 nextGame,
 presentation:{balls,cue,objects,pockets,game}
}
