from playwright.sync_api import sync_playwright
from pathlib import Path
import base64,sys
host='http://127.0.0.1:8357/'
def launch(pw):
 return pw.chromium.launch(channel='msedge',headless=True,args=['--enable-gpu','--use-angle=d3d11','--disable-background-timer-throttling'])
def openpage(b,url='corner-lab/index.html?clean=1'):
 p=b.new_page(viewport={'width':1920,'height':1080})
 p.on('pageerror',lambda e:print(str(e)[:500],flush=True))
 p.on('console',lambda m:print(m.text[:800],flush=True) if m.type=='error' else None)
 p.goto(host+url)
 p.wait_for_function('!!(window.lab || window.__studioStudy)',timeout=90000)
 return p
if __name__=='__main__':
 with sync_playwright() as pw:
  b=launch(pw)
  p=openpage(b)
  print(p.evaluate('lab.gpu'),flush=True)
  for v in sys.argv[1:] or 'approach throat detail sight line'.split():
   Path('B-'+v+'.png').write_bytes(base64.b64decode(p.evaluate("""v=>{const x=window.lab;x.show(v,'live');x.renderer.setSize(1920,1080,false);x.paint();return x.renderer.domElement.toDataURL().split(',')[1]}""",v)))
  b.close()
