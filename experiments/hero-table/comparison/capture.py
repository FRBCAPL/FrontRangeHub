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
  for cam in (['standing','corner','side','shooting','equipment','wide','overhead','orbit'] if len(k)==1 else ['standing','corner','side','shooting','overhead']):
   import base64
   data=page.evaluate("""cam=>{const {applyCamera,renderer,scene,camera}=window.__studioStudy;applyCamera(cam);renderer.render(scene,camera);return renderer.domElement.toDataURL('image/png').split(',')[1]}""",cam)
   Path('shots/'+k+'-'+cam+'.png').write_bytes(base64.b64decode(data))
  if finish!='studio':continue
  page.set_viewport_size({'width':1280,'height':720})
  stats=page.evaluate("""async()=>{let {renderer:r,camera:c,scene:s,applyCamera,table,gpuName,initialization}=window.__studioStudy;
  applyCamera('standing');let frames=[],t=performance.now(),maps=new Set(),tri=0;
  s.traverse(o=>{if(o.material)for(const m of Object.values(o.material))if(m?.isTexture)maps.add(m)});
  table.traverse(o=>{if(o.isMesh)tri+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3});
  let mem=[...maps].reduce((a,m)=>a+(m.image?.width||0)*(m.image?.height||0)*4*(m.generateMipmaps?4/3:1),0);
  for(let i=0;i<105;i++){await new Promise(requestAnimationFrame);let a=i*.014;c.position.set(-2.65*Math.cos(a),1.15,2.65*Math.sin(a));c.lookAt(0,0,0);r.render(s,c);let now=performance.now();if(i>=15)frames.push(now-t);t=now}
  let sorted=[...frames].sort((a,b)=>a-b);return {gpuName,initialization,tri,sceneTri:r.info.render.triangles,calls:r.info.render.calls,mem,textures:r.info.memory.textures,fps:90000/frames.reduce((x,y)=>x+y),median:sorted[45],p95:sorted[85],frames,glbs:performance.getEntriesByType('resource').filter(e=>e.name.includes('.glb')).map(e=>[e.name,e.encodedBodySize])}}""")
  Path(k+'.json').write_text(json.dumps(stats,indent=2))
 b.close()
