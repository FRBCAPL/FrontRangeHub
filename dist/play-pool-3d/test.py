from playwright.sync_api import sync_playwright
from PIL import Image
import json,time
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True,args=['--enable-gpu','--use-angle=d3d11','--disable-background-timer-throttling'])
 p=b.new_page(viewport={'width':1440,'height':900})
 p.on('pageerror',lambda e:print(str(e)[:450]))
 p.on('console',lambda m: print(m.text[:500]) if m.type=='error' else None)
 p.goto('http://127.0.0.1:8362/')
 p.wait_for_function('!!window.practice',timeout=60000)
 ev=p.evaluate
 print(ev('practice.init'))
 def shot(n):
  p.wait_for_timeout(950)
  p.screenshot(path=n+'.png')
  Image.open(n+'.png').resize((720,450)).save(n+'-small.png')
 for i,n in enumerate(['overhead','table','cue','orbit']):
  p.keyboard.press(str(i+1))
  if i==3:
   p.mouse.move(640,450);p.mouse.down();p.mouse.move(770,395,steps=5);p.mouse.up()
  shot(n)
 print(ev('practice.g'))
 b.close()
