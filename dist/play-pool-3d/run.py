from pathlib import Path
exec_setup=Path('test.py').read_text(encoding='utf-8-sig').split(' for i,n in enumerate')[0]
exec(exec_setup+"""
 results={'init':ev('practice.init'),'gpu':ev('''()=>{const gl=practice.env.renderer.getContext();return gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL)}'''),'files':ev("performance.getEntriesByType('resource').map(r=>[r.name,r.encodedBodySize])")}
 def wait():
  p.wait_for_function('practice.g.shots>0&&!practice.g.moving&&!practice.g.drops.length&&!practice.g.follow',timeout=18000)
 for q in ['Balanced','Eco','High']:
  p.click('#rack');p.select_option('#quality',q);p.wait_for_timeout(900)
  p.click('#shoot');p.wait_for_function('practice.g.moving')
  wait()
  results[q]=ev('''()=>{const {samples:s,g,env:e,balls}=practice; const stamps=practice.submissions;const sorted=stamps.slice(1).map((a,i)=>a[0]-stamps[i][0]).sort((a,b)=>a-b),n=sorted.length;
  return {fps:n*1000/sorted.reduce((a,b)=>a+b),median:sorted[n>>1],p95:sorted[Math.floor(n*.95)],events:g.events,visible:balls.filter(b=>b.visible).length,draws:e.renderer.info.render.calls,triangles:e.renderer.info.render.triangles,res:[room.width,room.height],frames:stamps}}''')
  print(q,{k:v for k,v in results[q].items() if k!='frames'})
  Path('performance.json').write_text(json.dumps(results,indent=2))
 p.click('#drill');p.wait_for_timeout(850);p.keyboard.press('Space');wait()
 print('drill',ev('practice.g'))
 assert not ev('practice.balls[3].visible')
 p.click('#reset');p.click('#place');p.wait_for_timeout(800);p.mouse.click(475,450)
 print('placed',ev('practice.balls[0]'))
 assert not ev('practice.g.placing')
 p.click('#rack');p.wait_for_timeout(820)
 p.click('#spin',position={'x':32,'y':15})
 print('spin',ev('practice.g.tip'))
 box=p.locator('#stroke').bounding_box();x=box['x']+25;y=box['y']+38
 p.mouse.move(x,y);p.mouse.down();p.mouse.move(x,y+130,steps=5);p.keyboard.press('Escape');p.mouse.up()
 assert ev('practice.g.shots')==0
 p.mouse.move(x,y);p.mouse.down();p.mouse.move(x,y+170,steps=5);p.mouse.move(x,y-15,steps=6);p.mouse.up()
 p.wait_for_function('practice.g.moving',timeout=3000)
 p.keyboard.press('1');p.wait_for_timeout(810);assert ev('practice.view')=='top'
 p.click('#reset');assert ev('practice.balls.every(b=>b.visible)&&!practice.g.moving')
 print('controls passed');b.close()
""")
