import sys,json,os,time
from playwright.sync_api import sync_playwright
from pathlib import Path
os.makedirs('shots',exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(channel='msedge',headless=True,args=['--enable-gpu','--use-angle=d3d11','--disable-background-timer-throttling'])
 page=b.new_page(viewport={'width':1920,'height':1080})
 page.on('pageerror',lambda x:print(x,flush=True))
 page.on('console',lambda m:print(m.text[:150],flush=True) if m.type=='error' else None)
 for k in sys.argv[1:]:
  model=k[0];finish='clay' if 'clay' in k else 'original' if 'orig' in k else 'studio'
  page.set_viewport_size({'width':1920,'height':1080})
  page.goto('http://127.0.0.1:8357/comparison/index.html?clean=1&model='+model+'&finish='+finish+'&lite='+str(int('lite' in k)))
  page.wait_for_function('window.__studioStudy || !document.querySelector("#error").hidden',timeout=90000)
  if not page.evaluate('!!window.__studioStudy'):raise Exception(page.locator('#error').inner_text())
  print(k,page.evaluate('window.__studioStudy.resources()'),flush=True)
  for cam in (['profile','standing','corner','side','shooting','overhead'] if k=='Cclay' else ['profile']):
   import base64
   data=page.evaluate("""cam=>{const {applyCamera,renderer,scene,camera}=window.__studioStudy;applyCamera(cam);renderer.render(scene,camera);return renderer.domElement.toDataURL('image/png').split(',')[1]}""",cam)
   Path('shots/'+k+'-'+cam+'.png').write_bytes(base64.b64decode(data))
 b.close()
