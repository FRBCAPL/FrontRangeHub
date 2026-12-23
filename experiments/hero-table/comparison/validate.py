from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True,args=['--enable-gpu','--use-angle=d3d11'])
 p=b.new_page(viewport={'width':1366,'height':768})
 root='http://127.0.0.1:8357/comparison/'
 p.goto(root+'review.html')
 p.locator('#a').select_option('B');p.locator('#b').select_option('C');p.locator('#v').select_option('side');p.locator('#f').select_option('clay')
 p.wait_for_function('Array.from(document.images).every(i=>i.naturalWidth===1920)')
 p.locator('#live').click()
 p.wait_for_function('window.__studioStudy',timeout=60000)
 assert p.locator('#camera').input_value()=='side'
 p.locator('#camera').select_option('orbit')
 p.locator('#model').select_option('D')
 p.wait_for_url('**/*model=D*',timeout=20000)
 p.wait_for_function('window.__studioStudy',timeout=60000)
 print(p.evaluate('[document.title,document.querySelector("#model").value,document.querySelector("#camera").value,window.__studioStudy.gpuName]'))
 p.keyboard.press('h');assert not p.locator('#model').is_visible()
 p.keyboard.press('h');assert p.locator('#model').is_visible()
 b.close()
