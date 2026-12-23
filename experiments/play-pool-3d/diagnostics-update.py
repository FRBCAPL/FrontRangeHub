from pathlib import Path
p=Path('main.js')
s=p.read_text(encoding='utf-8-sig')
a=s.index(" if(!$('#stats').hidden){")
b=s.index('\n}\nasync function init',a)
s=s[:a]+""" diagnostics()
}
function diagnostics(){
 if($('#stats').hidden)return
 const info=env.renderer.info.render,s=bench.slice(-60)
 const fps=s.length?Math.round(1000*s.length/s.reduce((a,b)=>a+b))+' fps on shot':'—'
 $('#stats').textContent=canvas.width+' × '+canvas.height+' buffer · '+innerWidth+' × '+innerHeight+' CSS · DPR '+devicePixelRatio+'\\n'+fps+' · '+info.triangles+' triangles · '+info.calls+' draws'
"""+s[b:]
s=s.replace('if(quality.refine(now))env.renderer.render(env.scene,env.camera)','if(quality.refine(now)){env.renderer.render(env.scene,env.camera);diagnostics()}')
p.write_text(s,encoding='utf-8')
p=Path('clarity-check.py')
s=p.read_text(encoding='utf-8-sig').replace(" p.click('#rack');wait()\n p.keyboard.press('Space')"," p.click('#rack');wait();p.keyboard.press('3');wait()\n p.keyboard.press('Space')").replace("p.wait_for_function('!practice.g.moving');wait()","p.wait_for_function('!practice.g.moving');p.wait_for_timeout(1400)")
p.write_text(s,encoding='utf-8')
