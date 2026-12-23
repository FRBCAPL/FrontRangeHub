from pathlib import Path
exec(Path('test.py').read_text(encoding='utf-8-sig').split(' for i,n in enumerate')[0]+"""
 p.wait_for_function('practice.guides.current?.complete')
 data={}
 for level in ['0','1','3','4','5']:
  p.select_option('#guide',level)
  p.wait_for_timeout(300)
  result=ev('''async()=> {
    const {g,guides,env}=practice
    const {tipToEnglish}=await import('/physics/strokeLab/tipEnglish.js')
    const power=document.querySelector('#power')
    const samples=[],startJobs=guides.stats.jobs,prev=env.renderer.render
    let showing=0
    env.renderer.render=function(...args){
      prev.apply(this,args)
      samples.push(performance.now())
      if(guides.current)showing++
    }
    for(let i=0;i<195;i++){
      await new Promise(requestAnimationFrame)
      g.angle=.052*Math.sin(i*.051+Number(document.querySelector('#guide').value)*.001)
      g.tip=tipToEnglish(.5*Math.sin(i*.1),.6*Math.cos(i*.083))
      power.value=66+30*Math.sin(i*.07)
      power.dispatchEvent(new Event('input'))
    }
    await new Promise(requestAnimationFrame)
    env.renderer.render=prev
    const end=performance.now()
    if(+document.querySelector('#guide').value>=3){
      while(!guides.current?.complete&&performance.now()-end<3000)await new Promise(requestAnimationFrame)
    }
    const times=samples.slice(16).map((t,i)=>t-samples[i+15]).sort((a,b)=>a-b)
    return {fps:times.length*1000/times.reduce((a,b)=>a+b),median:times[times.length>>1],p95:times[Math.floor(times.length*.95)],settled:performance.now()-end,complete:!!guides.current?.complete,submitted:samples.length,showing,jobs:guides.stats.jobs-startJobs}
  }''')
  print(level,result)
  data[level]=result
  Path('aim-performance.json').write_text(json.dumps(data,indent=2))
 b.close()
""")

