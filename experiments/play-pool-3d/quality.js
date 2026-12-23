// Rendering only. A preset change never replaces the context or simulation.
// Scales are per axis relative to physical display pixels.
// aim: frames drawn while the balls are at rest and input is changing the view,
// including aim changes and camera transitions.
// still: one refinement after input and animation have stopped. Settled aiming
// uses this resolution. Interactive aiming keeps the earlier resolution so
// aim response stays close to the previous build.
// motion: frames drawn while balls are moving.
const profiles={
 Eco:      {motion:.75,aim:.75, still:1,   aniso:2, floor:.75},
 Balanced: {motion:1,  aim:1,   still:1.5, aniso:4, floor:1},
 High:     {motion:1,  aim:1,   still:1.5, aniso:8, floor:1},
 Ultra:    {motion:1.5,aim:1.5, still:2,   aniso:16,floor:1}
}
export function qualityController(env,canvas){
 const {renderer,scene}=env,gl=renderer.getContext()
 const [maxW,maxH]=gl.getParameter(gl.MAX_VIEWPORT_DIMS),max=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)
 const lines=[],maps=new Set()
 scene.traverse(o=>{
  const m=o.material
  if(m?.isLineMaterial)lines.push([m,m.linewidth])
  if(m?.map?.image?.width>=512)maps.add(m.map)
 })
 let profile,adapt=1,lastFrame=0,settled=false
 function resize(factor){
  const dpr=window.devicePixelRatio
  const px=profile===profiles.Eco?Math.min(dpr,1,1920/innerWidth):dpr
  const scale=Math.min(px*factor,
    Math.min(max,maxW)/innerWidth,Math.min(max,maxH)/innerHeight)
  const w=Math.max(1,Math.round(innerWidth*scale)),h=Math.max(1,Math.round(innerHeight*scale))
  if(canvas.width===w&&canvas.height===h)return
  renderer.setSize(w,h,false)
  for(const [line,width] of lines)line.linewidth=width*scale
 }
 function select(name){
  profile=profiles[name];adapt=1;settled=false
  const value=Math.min(profile.aniso,renderer.capabilities.getMaxAnisotropy())
  for(const map of maps)if(map.anisotropy!==value){
   map.anisotropy=value;map.needsUpdate=true
  }
  resize(profile.still)
 }
 function active(now,moving,frames){
  lastFrame=now;settled=false
  if(!moving)adapt=1
  else if(profile.floor<1&&frames.length>=48&&frames.length%48===0){
   const ms=frames.slice(-48).reduce((sum,v)=>sum+v,0)/48
   adapt=Math.min(1,Math.max(profile.floor,adapt*(ms>34?.91:ms<21?1.06:1)))
  }
  resize(moving?profile.motion*adapt:profile.aim)
 }
 // One refinement after input/animation stops. No idle render loop.
 function refine(now){
  if(settled||now-lastFrame<240||profile.still===profile.aim)return false
  settled=true;resize(profile.still);return true
 }
 return {select,active,refine}
}
