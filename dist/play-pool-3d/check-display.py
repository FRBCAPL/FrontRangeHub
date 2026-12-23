from playwright.sync_api import sync_playwright
from pathlib import Path
import json
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True,args=['--enable-gpu','--use-angle=d3d11'])
 p=b.new_page(viewport={'width':960,'height':540},device_scale_factor=2)
 p.on('pageerror',lambda e:print(str(e)))
 p.goto('http://127.0.0.1:8362/')
 p.wait_for_function('!!window.practice')
 results={}
 for q in ['Eco','Balanced','High','Ultra']:
  p.select_option('#quality',q)
  p.wait_for_timeout(1100)
  results[q]=p.evaluate("""()=>{
    const {models,renderer}=practice.env
    const prints=models.slice(1).map(o=>o.b.material.map)
    const t=prints[0]
    return {css:[room.clientWidth,room.clientHeight],dpr:devicePixelRatio,buffer:[room.width,room.height],samples:renderer.getContext().getParameter(32937),aniso:t.anisotropy,print:[t.image.width,t.image.height],mip:t.generateMipmaps,consistent:prints.every(m=>m.anisotropy===t.anisotropy&&m.image.width===t.image.width)}
 }""")
  print(q,results[q])
 Path('clarity/dpr2.json').write_text(json.dumps(results,indent=2))
 p.goto('http://127.0.0.1:8362/clarity/index.html')
 for view in ['overhead','table','cue']:
  p.select_option('#view',view)
  for q in results:
   p.select_option('#preset',q)
   p.evaluate("Promise.all([...document.images].map(i=>i.decode()))")
   assert p.evaluate("[...document.images].every(i=>i.naturalWidth===1920&&i.naturalHeight===1080)")
 p.click('#zoom')
 assert p.locator('figure').bounding_box()['width']==1920
 print('All comparison pairs loaded')
 b.close()
