from playwright.sync_api import sync_playwright
from pathlib import Path
import sys,json,statistics
out=Path("clarity")
out.mkdir(exist_ok=True)
tag=sys.argv[1]
def summary(rows):
 times=[b[0]-a[0] for a,b in zip(rows,rows[1:])]
 return dict(fps=round(1000/statistics.mean(times),2),median=round(statistics.median(times),2),p95=round(sorted(times)[int(.95*len(times))],2),widths=sorted(set(x[1] for x in rows)),samples=len(times))
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True,args=['--enable-gpu','--use-angle=d3d11','--disable-background-timer-throttling'])
 p=b.new_page(viewport={'width':1920,'height':1080})
 p.on('pageerror',lambda e:print(str(e)[:500]))
 p.on('console',lambda m:print(m.text[:500]) if m.type=='error' else None)
 p.goto('http://127.0.0.1:8362/')
 p.wait_for_function('!!window.practice',timeout=60000)
 ev=p.evaluate
 def probe():
  return ev("""()=>{let {renderer:r,scene:s,models}=practice.env,g=r.getContext(),tex={};
 s.traverse(o=>{let t=o.material?.map;if(t?.image){let i=t.image;tex[i.src?.split('/').pop()||t.name||'canvas']=[i.width,i.height,t.anisotropy,t.generateMipmaps,t.minFilter,t.magFilter]}})
 return {gpu:g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),css:[room.clientWidth,room.clientHeight],dpr:devicePixelRatio,buffer:[g.drawingBufferWidth,g.drawingBufferHeight],msaa:g.getParameter(g.SAMPLES),maxAniso:r.capabilities.getMaxAnisotropy(),tex}}""")
 data={'edge':b.version,'init':ev('practice.init'),'initial':probe()}
 print(data)
 for preset in sys.argv[2:] or ['Balanced']:
  p.select_option('#quality',preset)
  for i,n in [(2,'table'),(1,'overhead'),(3,'cue')]:
   p.click('#rack');p.wait_for_timeout(850)
   p.keyboard.press(str(i))
   if i==1:p.click('#orient')
   p.wait_for_timeout(1250)
   label=preset+'-'+n
   d=data[label]={'still':probe()}
   p.screenshot(path=str(out/(tag+'-'+label+'.png')))
   rows=ev("""async()=>{let r=practice.env.renderer,f=r.render,log=[];
    r.render=function(...a){f.apply(this,a);log.push([performance.now(),room.width,room.height])}
    for(let i=0;i<135;i++){await new Promise(requestAnimationFrame);practice.g.angle=.034*Math.sin(i*.054);power.dispatchEvent(new Event('input'))}
    await new Promise(requestAnimationFrame);r.render=f;practice.g.angle=0;power.dispatchEvent(new Event('input'));return log.slice(15)}""")
   d['aim']=summary(rows);d['aimRaw']=rows
   print(label,d['still']['buffer'],d['aim'])
   if preset in ['Balanced','High']:
    p.wait_for_timeout(700);p.keyboard.press('Space');p.wait_for_function('practice.g.moving')
    p.wait_for_function('!practice.g.moving',timeout=20000)
    rows=ev('practice.submissions');d['shot']=summary(rows);d['shotRaw']=rows
    p.wait_for_timeout(850);d['rest']=probe()['buffer'];print('break',d['shot'],d['rest'])
   (out/(tag+'.json')).write_text(json.dumps(data,indent=1))
 b.close()
