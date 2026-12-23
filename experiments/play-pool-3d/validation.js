import {corners} from './path.js'
function distance(b,p){
 let min=Infinity
 for(let i=0;i<p.length;i++){
  const [x,y]=p[i],end=p[i+1]||p[i],dx=end[0]-x,dy=end[1]-y
  const t=Math.max(0,Math.min(1,((b.x-x)*dx+(b.y-y)*dy)/(dx*dx+dy*dy||1)))
  min=Math.min(min,Math.hypot(b.x-x-t*dx,b.y-y-t*dy))
 }
 return min
}
import {forecast} from './forecast.js'
import {balls,game,rack,strike,step} from './practice.js'
import {tipToEnglish} from '/physics/strokeLab/tipEnglish.js'
export function validate(){
 const tests=[
  ['straight',0,.23],['cut',.072,.23],['bank',.072,.38],
  ['draw',0,.24,0,-.85],['follow',0,.24,0,.85],
  ['side',.066,.31,.82,0],['soft',0,.05],['medium',0,.45],['hard',0,.95],
  ['kick',0,.46],['scratch',Math.PI,.23],['break',Math.PI/2,.9]
 ]
 const rows=[]
 for(const [name,angle,power,x=0,y=0] of tests){
  rack(name!=='break')
  game.angle=angle-Math.PI/2
  if(name==='kick'){
   // Approach the upper rail from below, then meet the 3 after the rebound.
   Object.assign(balls[0],{x:115,y:147})
   Object.assign(balls[3],{x:345,y:147})
   game.angle=-Math.PI/4
  }
  game.tip=tipToEnglish(x,y)
  const input={balls,intent:{angle:game.angle,power,...game.tip}},prior=JSON.stringify(balls)
  const start=performance.now(),f=forecast(input),ms=performance.now()-start
  if(JSON.stringify(balls)!==prior)throw Error('Prediction mutated '+name)
  let polylineError=0,frames=0,err=0,traceError=0
  const tracked=[f.cue,f.target].filter(Boolean)
  const lines=tracked.map(t=>corners(t.path))
  const sets=tracked.map(t=>new Set(t.path.map(p=>p[0]+','+p[1])))
  strike(power)
  while(game.moving&&frames<1200){
   step(()=>{});frames++
   tracked.forEach((t,i)=>{
    const b=balls[t.id==='cue'?0:t.id]
    polylineError=Math.max(polylineError,distance(b,lines[i]))
    if(!sets[i].has(b.x+','+b.y)){
     const delta=Math.min(...t.path.map(([x,y])=>Math.hypot(b.x-x,b.y-y)))
     traceError=Math.max(traceError,delta)
    }
   })
  }
  for(const t of tracked){
   const b=balls[t.id==='cue'?0:t.id]
   err=Math.max(err,Math.hypot(t.x-b.x,t.y-b.y))
   if(t.visible!==b.visible||b.pocketed&&b.pocketedPocket!==t.pocket?.id)throw Error(name+' pocket mismatch')
  }
  if(!f.complete||f.frames!==frames||err>1e-7||traceError>.0011)throw Error(name+' mismatch '+err+' '+traceError)
  const rails=t=>t?.path.filter(p=>p[2]==='rail').length||0
  rows.push({name,power,ms,frames,err,traceError,polylineError,first:f.target?.id||null,preRails:f.cue.path.slice(0,f.firstIndex).filter(p=>p[2]==='rail').length,objectRails:rails(f.target),cueRails:rails(f.cue),cueEnd:[f.cue.x,f.cue.y],pockets:tracked.map(t=>t.pocket?.id||null)})
 }
 rack()
 return rows
}
