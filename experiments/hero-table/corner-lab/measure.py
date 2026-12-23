from capture import *
import json,subprocess
subprocess.run([sys.executable,'sheet.py'],check=True)
results={}
def report(label,r):
 results[label]=r
 Path('measurements.json').write_text(json.dumps(results,indent=2))
 print(label,*[round(r[k],2) for k in ('fps','median','p95','triangles','calls')],flush=True)
def corner(p,label,w,mode='full'):
 report(label,p.evaluate("""async ([w,mode])=>{
 const {scene,renderer:r,T,lights,bench}=lab;
 r.setSize(w,w*9/16,false);
 lights.forEach((o,i)=>o.visible=i===0||mode!=='one');
 scene.overrideMaterial=mode==='flat'?new T.MeshBasicMaterial({color:0xbbccdd}):null;
 const data=await bench(90);
 if(scene.overrideMaterial)scene.overrideMaterial.dispose();
 scene.overrideMaterial=null;
 return data
 }""",[w,mode]))
def previous(p,label,w,mode='full'):
 report(label,p.evaluate("""async ([w,mode])=>{
 const {renderer:r,scene:s,camera:c,gpuName:gpu}=window.__studioStudy;
 r.setPixelRatio(1);r.setSize(w,w*9/16,false);
 r.shadowMap.autoUpdate=mode!=='freeze';
 s.traverse(o=>{if(o.name.startsWith('potted-plant-'))o.visible=mode!=='bare'});
 const times=[];let t;
 for(let i=0;i<105;i++){
 await new Promise(requestAnimationFrame);
 const a=i*.014;c.position.set(-2.65*Math.cos(a),1.15,2.65*Math.sin(a));c.lookAt(0,0,0);
 r.render(s,c);let now=performance.now();if(i>=15)times.push(now-t);t=now
 }
 let sorted=times.slice().sort((a,b)=>a-b);
 return {gpu,width:w,height:w*9/16,fps:90000/times.reduce((a,b)=>a+b),median:sorted[45],p95:sorted[85],triangles:r.info.render.triangles,calls:r.info.render.calls,times}
 }""",[w,mode]))
with sync_playwright() as pw:
 b=launch(pw)
 results['edge']=b.version
 p=openpage(b)
 results['files']=p.evaluate("performance.getEntriesByType('resource').map(x=>[x.name,x.encodedBodySize])")
 corner(p,'B720',1280)
 corner(p,'B1080',1920)
 corner(p,'B360',640)
 corner(p,'B540',960)
 corner(p,'Bkey',1280,'one')
 corner(p,'Bflat',1280,'flat')
 corner(p,'Brepeat',1280)
 p.close()
 p=openpage(b,'corner-lab/index.html?clean=1&aa=0')
 corner(p,'BnoAA',1280)
 corner(p,'B540noAA',960)
 p.close()
 p=openpage(b,'corner-lab/index.html?clean=1&compact=1')
 corner(p,'Beco',960)
 p.close()
 p=openpage(b,'comparison/index.html?model=D&clean=1&camera=standing&quality=balanced')
 p.set_viewport_size({'width':1280,'height':720})
 previous(p,'D720',1280)
 previous(p,'D360',640)
 previous(p,'Dcached',1280,'freeze')
 previous(p,'DplantsOff',1280,'bare')
 previous(p,'Drepeat',1280)
 b.close()



