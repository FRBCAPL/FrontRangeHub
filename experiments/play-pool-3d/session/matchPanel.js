// Inspection panel for the experimental 8-ball session.

const $=id=>document.getElementById(id)

function groupName(group){
 if(group==='solids'||group==='solid')return 'Solids'
 if(group==='stripes'||group==='stripe')return 'Stripes'
 if(!group)return 'Open table'
 return String(group)
}

function ballLine(ball){
 const id=ball.id==='cue'?'cue':ball.id
 const state=ball.visible===false||ball.pocketed?'pocketed':'on table'
 return `${String(id).padStart(3)}  ${Number(ball.x).toFixed(2).padStart(7)}  ${Number(ball.y).toFixed(2).padStart(7)}  ${state}`
}

export function renderMatchPanel({snap,gameplay,lastResult,outcome,notice,names,onDecision,onNext,onCall}){
 if(!snap||!gameplay)return
 const shooter=Number(gameplay.shooter)===2?2:1
 $('m-turn').textContent=names[shooter]||`Player ${shooter}`
 const groups=gameplay.eightGroups||{}
 $('m-g1').textContent=groupName(groups[1]??groups['1'])
 $('m-g2').textContent=groupName(groups[2]??groups['2'])
 $('m-phase').textContent=`${gameplay.phase||'—'} · ${gameplay.lifecycle}`
 $('m-shots').textContent=String(snap.settledShotCount??0)
 const cue=snap.table?.cueBall||{}
 $('m-bih').textContent=gameplay.ballInHand
  ? `Yes${cue.region?` · ${cue.region}`:''}${cue.placementCommitted?' · placed':' · place the cue ball'}`
  : 'No'
 $('m-result').textContent=lastResult
 const pending=gameplay.pendingDecision
 $('m-decision').textContent=pending?`${pending.kind||'Decision'} · Player ${pending.toPlayer??'?'}`:'None'
 const finished=gameplay.lifecycle==='game_complete'||gameplay.lifecycle==='match_complete'||gameplay.match?.complete
 $('m-outcome').textContent=finished?(outcome&&outcome!=='Game in progress'?outcome:(gameplay.match?.winner?`${names[gameplay.match.winner]||'Player '+gameplay.match.winner} wins`:'Game complete')):outcome
 const wins=gameplay.match?.wins||{}
 $('m-wins').textContent=`${wins[1]||0} – ${wins[2]||0}`
 $('m-notice').textContent=notice||''

 const actions=$('m-decision-actions')
 const decisionKey=pending?`${pending.id}:${(pending.options||[]).join(',')}`:''
 if(actions.dataset.key!==decisionKey){
  actions.dataset.key=decisionKey
  actions.replaceChildren()
  for(const option of pending?.options||[]){
   const button=document.createElement('button')
   button.type='button'
   button.textContent=option==='incoming-breaks'?'Incoming player breaks':option==='original-breaks'?'Original breaker breaks again':option
   button.onclick=()=>onDecision(option)
   actions.append(button)
  }
 }
 $('m-next').hidden=!finished

 const table=snap.table||{}
 const lines=[' id        x        y  state',ballLine({...table.cueBall,id:'cue'}),...(table.balls||[]).map(ballLine)]
 $('m-table').textContent=lines.join('\n')

 const call=gameplay.call
 const ballSelect=$('m-call-ball'),pocketSelect=$('m-call-pocket')
 if(document.activeElement!==ballSelect&&document.activeElement!==pocketSelect){
  const available=new Set((table.balls||[]).filter(b=>b.visible!==false&&!b.pocketed).map(b=>String(b.id)))
  for(const option of ballSelect.options){
   if(option.value)option.disabled=!available.has(option.value)
  }
 }
 void call
 void onCall
 void onNext
}

$('m-next')?.addEventListener('click',()=>window.eightball?.nextGame())
