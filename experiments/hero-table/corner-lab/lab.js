import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RectAreaLightUniformsLib} from 'three/addons/lights/RectAreaLightUniformsLib.js';
import spec from './spec.js';
const $=q=>document.querySelector(q),params=new URLSearchParams(location.search),fig=$('figure'),photo=$('img'),slider=$('input');
const V=([x,y,z])=>new T.Vector3(x,z,-y);
const sources=[
 [[.1,.50,1.04],[0,.37,0],1.19,.36,37,[1,.96,.91]],
 [[-.79,-.22,.46],[.04,.04,0],.56,.15,6,[1,.68,.42]],
 [[.72,-.43,.55],[.02,0,0],.86,.18,5,[.68,.82,1]],
 [[.18,.79,.29],[.04,.12,.04],.44,.25,1.15,[.79,.9,1]]
];
const err=e=>$('#error').textContent=String(e.stack||e);
if(params.has('clean'))document.body.className='clean';
let view=Object.hasOwn(spec.views,params.get('view'))?params.get('view'):'approach';
let mode=['split','orbit','offline','live'].includes(params.get('mode'))?params.get('mode'):'live';
// Bake fixed occlusion into a small single channel light field using physical distances.
// It contains no pixels from the Cycles photographs.
function field(){
 const w=1024,data=new Uint8Array(w*w),sq=x=>x*x;
 const ball=(x,y)=> (1-.99*Math.exp(-(x*x+y*y)/.000265))*(1-.52*Math.exp(-(x*x+y*y)/.00113));
 for(let i=0;i<w;i++)for(let j=0;j<w;j++){
  let x=(j+.5)/w-.5,y=(i+.5)/w-.17;
  let d=(y+.05715-Math.abs(x))*.7071;
  let rail=Math.max(0,Math.min(1,(Math.abs(x)+y-.025)/.05));
  let v=1-(.33+.51*rail)*Math.exp(-Math.max(0,d-.001)/.010);
  v*=1-rail*(1-Math.exp(Math.min(0,d)*138));
  v*=ball(x-.028,y-.358)*ball(x+.071,y-.166);
  let a=(x-.028)*.31+(y-.358)*.95;
  v*=1-.52*Math.min(1,Math.max(0,(a-.009)/.024))*Math.exp(-sq((x-.028)*.95-(y-.358)*.31)/.00034);
  v*=1-.36*Math.exp(-sq(x/.085)-sq((y+.075)/.065));
  data[i*w+j]=Math.round(255*v);
 }
 let tex=new T.DataTexture(data,w,w,T.RedFormat);
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;return tex;
}
async function start(){
 const compact=params.has("compact");
 const startTime=performance.now(),renderer=new T.WebGLRenderer({antialias:!compact&&params.get('aa')!=='0',powerPreference:'high-performance'});
 fig.prepend(renderer.domElement);renderer.toneMapping=T.AgXToneMapping;renderer.toneMappingExposure=1.04;
 const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info'),gpu=gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(45,16/9,.001,40),controls=new OrbitControls(cam,renderer.domElement);
 controls.minDistance=.08;controls.maxDistance=1.4;controls.maxPolarAngle=Math.PI*.491;controls.enablePan=false;
 scene.background=new T.Color(0x101112);
 const texs=new Map(),loader=new T.TextureLoader(),asset=async (name,color=false)=>{
  if(!texs.has(name))texs.set(name,loader.loadAsync(name==='ball-cue'?'resin.png':name.startsWith('ball-')?'../assets/textures/'+name+'.png':'../studio-study/assets/browser/'+name+'.jpg').then(t=>{
   t.wrapS=t.wrapT=T.RepeatWrapping;t.flipY=false;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
   if(color)t.colorSpace=T.SRGBColorSpace;
   return t;
  }));return texs.get(name)
 };
 const geom=new GLTFLoader().loadAsync('equipment.glb'),materials={};
 await Promise.all(Object.entries(spec.materials).map(async ([name,p])=>{
   const m=materials[name]=p.coat?new T.MeshPhysicalMaterial({clearcoat:p.coat,clearcoatRoughness:.19}):new T.MeshStandardMaterial();
   m.name=name;m.color.setRGB(...p.color);m.roughness=p.rough;m.metalness=p.metal;
   if(p.texture)m.map=await asset(p.texture,true);
   if(p.bump){
     const key=p.texture==='cloth-blue'?'fabric':p.texture.split('-')[0];
     m.normalMap=await asset(key+'-normal');m.normalScale.set(p.bump,p.bump);
     if(key!=='fabric'){
       m.roughnessMap=await asset(key+'-roughness');
       m.onBeforeCompile=shader=>shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','float roughnessFactor=roughness + 0.15*(texture2D(roughnessMap,vRoughnessMapUv).g-0.5);');
     }
   }
   if(['Leather','Edge','Thread','Black'].includes(name))m.side=T.DoubleSide;
 }));
 const model=(await geom).scene;scene.add(model);
 const shade=field();let bed;
 model.traverse(o=>{
   if(!o.isMesh)return;
   o.material=materials[o.material.name];if(!o.material)throw Error(o.name);
   if(o.name.startsWith('Cloth_bed')||o.name.startsWith('Clothbed')||o.name.startsWith('Cloth')){
     bed=o;const m=o.material=o.material.clone(),p=o.geometry.attributes.position;
     const uv=new Float32Array(p.count*2);
     for(let i=0;i<p.count;i++){uv[2*i]=p.getX(i)+.5;uv[2*i+1]=-p.getZ(i)+.17}
     o.geometry.setAttribute('uv1',new T.BufferAttribute(uv,2));
     shade.channel=1;m.aoMap=shade;
     m.onBeforeCompile=shader=>shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight *= texture2D(aoMap,vAoMapUv).r;\n#include <opaque_fragment>');
   }
 });
 if(!bed)throw Error('Cloth receiver missing');
 RectAreaLightUniformsLib.init();
 const lights=sources.map(([p,t,w,h,power,c],i)=>{
   const l=new T.RectAreaLight(new T.Color(...c),power/(w*h)*.132,w,h);l.position.copy(V(p));l.lookAt(V(t));scene.add(l);return l
 });
 // Approximated cool cloth bounce under curved surfaces, fading inside the pocket.
 for(const m of [materials.Resin,materials.Three,materials.Maple,materials.Fibre,materials.Worsted,materials.Facing]){
   const orig=m.onBeforeCompile;
   m.onBeforeCompile=function(s){
     orig.call(this,s);
     s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>', `
       vec3 nW = inverseTransformDirection(normal, viewMatrix);
       outgoingLight += diffuseColor.rgb * vec3(.015,.079,.155)*pow(clamp(.55-nW.y,0.,1.),2.);
       #include <opaque_fragment>`);
   };
 }
 materials.Worsted.emissive.setRGB(.001,.005,.009);
 materials.Leather.emissive.setRGB(.006,.004,.003);
 materials.Black.emissive.setRGB(.003,.003,.003);
 materials.Walnut.color.multiplyScalar(.74);
 materials.Three.color.multiplyScalar(.83);
 const hemi=new T.HemisphereLight(0xfff7e8,0x617399,.18);scene.add(hemi);
 for(const m of new Set([...Object.values(materials),bed.material])){const fn=m.onBeforeCompile, key=m.customProgramCacheKey()+m.name;m.customProgramCacheKey=()=>key+'contrast';m.onBeforeCompile=function(s){fn.call(this,s);s.fragmentShader=s.fragmentShader.replace('#include <colorspace_fragment>', '#include <colorspace_fragment>\ngl_FragColor.rgb=clamp((gl_FragColor.rgb-.45)*1.19+.45,0.,1.);')}}
 // Cache diffuse illumination only. Keep cloth color and contact occlusion at full resolution.
 if(compact){
   const map=new T.WebGLRenderTarget(256,256,{depthBuffer:false});
   const plane=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshStandardMaterial({roughness:1,color:0xffffff}));
   plane.rotation.x=-Math.PI/2;plane.position.set(0,0,-.33);
   const camera=new T.OrthographicCamera(-.5,.5,.5,-.5,.01,3);
   camera.position.set(.002,1,-.33);camera.up.set(0,0,-1);camera.lookAt(plane.position);
   model.visible=false;scene.add(plane);renderer.setRenderTarget(map);renderer.render(scene,camera);
   renderer.setRenderTarget(null);scene.remove(plane);model.visible=true;plane.material.dispose();plane.geometry.dispose();
   const base=bed.material;
   bed.material=new T.MeshBasicMaterial({color:base.color,map:base.map,aoMap:shade});
   bed.material.onBeforeCompile=s=>{
     s.uniforms.irradiance={value:map.texture};
     s.fragmentShader='uniform sampler2D irradiance;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
       outgoingLight *= texture2D(irradiance, vAoMapUv).rgb;
       #include <opaque_fragment>`).replace('#include <colorspace_fragment>',`
       #include <colorspace_fragment>
       gl_FragColor.rgb=clamp((gl_FragColor.rgb-.45)*1.19+.45,0.,1.);`);
   };
 }
 const paint=()=>renderer.render(scene,cam);
 function resize(){let w=Math.min(compact?960:1920,Math.round(fig.clientWidth*devicePixelRatio));renderer.setSize(w,Math.round(w*9/16),false);paint()}
 function orient(v){
  const [p,t,lens]=spec.views[v];cam.fov=T.MathUtils.radToDeg(2*Math.atan(36*9/(32*lens)));cam.updateProjectionMatrix();
  cam.position.copy(V(p));controls.target.copy(V(t));cam.lookAt(controls.target);controls.update()
 }
 function show(v,m){
   view=v;mode=m;const split=m==='split';controls.enabled=m==='orbit';orient(v);
   fig.classList.toggle('split',split);slider.hidden=!split;photo.hidden=!(split||m==='offline');
   if(!photo.hidden)photo.src='A-'+v+'.png';
   $('#hint').textContent=(compact?'Eco Â· ':'')+({orbit:'Drag to inspect Ã‚Â· wheel to zoom',split:'A Ã‚Â· Cycles on the left   /   B Ã‚Â· WebGL on the right',live:'B Ã‚Â· Three.js  /  WebGL 2',offline:'A Ã‚Â· Blender Cycles  /  1920 Ãƒâ€” 1080'})[m];
   document.querySelectorAll('button[data-m]').forEach(b=>b.classList.toggle('on',b.dataset.m===m));
   document.querySelectorAll('button[data-v]').forEach(b=>b.classList.toggle('on',b.dataset.v===v));
   history.replaceState(null,'','?view='+v+'&mode='+m+ (compact?'&compact=1':'')+(params.has('clean')?'&clean=1':'')+(params.get('aa')==='0'?'&aa=0':''));paint()
 }
 document.querySelectorAll('button[data-m]').forEach(b=>b.onclick=()=>show(view,b.dataset.m));
 document.querySelectorAll('button[data-v]').forEach(b=>b.onclick=()=>show(b.dataset.v,mode));
 const slide=()=>fig.style.setProperty('--cut',slider.value+'%');slider.oninput=slide;
 const drag=e=>{slider.value=100*(e.clientX-fig.getBoundingClientRect().left)/fig.clientWidth;slide()};
 fig.onpointerdown=e=>{if(mode==='split'){fig.setPointerCapture(e.pointerId);drag(e)}};
 fig.onpointermove=e=>{if(mode==='split'&&fig.hasPointerCapture(e.pointerId))drag(e)};
 controls.addEventListener('change',paint);window.addEventListener('resize',resize);
 resize();show(view,mode);
 const init=performance.now()-startTime;
 let maps=[...await Promise.all(texs.values()),shade];
 const mapBytes=(compact?256*256*4:0)+maps.reduce((a,m)=>a+m.image.width*m.image.height*(m===shade?1:4)*4/3,0);
 const bench=async(n=75)=>{
  const times=[];let last;
  for(let i=0;i<n+12;i++){
   await new Promise(requestAnimationFrame);
   const u=i*.032;cam.position.copy(V([.26*Math.cos(u),.755+.07*Math.sin(u),.402+.08*Math.cos(u)]));
   cam.lookAt(V([0,.185,.018]));paint();
   const t=performance.now();if(i>=12)times.push(t-last);last=t;
  }
  const sorted=[...times].sort((a,b)=>a-b);
  const result={gpu,init,mapBytes,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,triangles:renderer.info.render.triangles,calls:renderer.info.render.calls,textures:renderer.info.memory.textures,fps:1000*n/times.reduce((x,y)=>x+y),median:sorted[Math.floor(n*.5)],p95:sorted[Math.floor(n*.95)],times};
  orient(view);paint();return result
 };
 $('#test').onclick=async()=>{show('approach','live');$('#test').disabled=true;const r=await bench();$('#stats').textContent=[gpu,r.width+' Ãƒâ€” '+r.height+'  Ã‚Â·  '+r.fps.toFixed(1)+' FPS  Ã‚Â·  median '+r.median.toFixed(1)+' ms  Ã‚Â·  p95 '+r.p95.toFixed(1)+' ms  Ã‚Â·  '+r.triangles+' triangles  Ã‚Â·  '+r.calls+' draws  Ã‚Â·  '+(mapBytes/1048576).toFixed(1)+' MiB estimated maps'].join('\n');$('#test').disabled=false};
 window.lab={renderer,scene,cam,model,lights,bed,show,bench,paint,materials,T,gpu};
}
start().catch(err);







