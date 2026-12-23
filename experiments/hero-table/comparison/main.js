import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { DIMENSIONS, inch } from '../src/spec/dimensions.js';
import { createRoom, createFixture } from '../src/scene/environment.js';
import { createLighting, createEnvironment } from '../src/scene/lighting.js';
import { loadProfessionalTextures, projectWoodUVs, projectCueUVs, textureUrl } from './textures.js';
import { createStudio, createStudioFixture } from './studio.js';

const params = new URLSearchParams(location.search);
const stage = 'studio';
const viewport = document.getElementById('viewport');
const status = document.getElementById('status');
const errorBox = document.getElementById('error');
const started = performance.now();

if (params.get('clean') === '1') document.body.classList.add('clean');
const key=['A','B','C','D'].includes(params.get('model'))?params.get('model'):'A';
const external=['B','C'].includes(key),lite=key!=='A'&&params.get('lite')==='1',finish=params.get('finish')||'studio';
for(const id of ['model','finish','lite']){
 const el=document.getElementById(id);
 if(id==='lite'){el.checked=lite;el.disabled=key==='A'}else el.value=id==='model'?key:finish;
 el.onchange=()=>{params.set(id,id==='lite'?Number(el.checked):el.value);params.set('camera',document.getElementById('camera').value);location.search=params};
}
document.getElementById('caption').textContent=({A:'Regulation study · reference',B:'Evaluation only · original atlas · length fit',C:'Evaluation only · untextured · length fit',D:'Regulation study · reconstructed hardware'})[key];
const MODEL_URL = new URL('../assets/models/hero-table-refined.glb', location.href).href;
const BALL_ROOT = new URL('../assets/textures/', location.href);

const qualitySettings = {
  high: { pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5), shadows: 2048, anisotropy: 8 },
  balanced: { pixelRatio: 1, shadows: 1024, anisotropy: 4 },
  low: { pixelRatio: 0.75, shadows: 512, anisotropy: 2 }
};
let qualityName = qualitySettings[params.get('quality')] ? params.get('quality') : 'balanced';

function showError(error) {
  console.error(error);
  errorBox.hidden = false;
  errorBox.textContent = `The studio study could not start.\n\n${error?.stack || error}`;
}

function contactShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(64, 64, 4, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(0,0,0,0.72)');
  gradient.addColorStop(0.32, 'rgba(0,0,0,0.42)');
  gradient.addColorStop(0.7, 'rgba(0,0,0,0.10)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function placeCue(cue, tip, direction) {
  const horizontal = direction.clone().setY(0).normalize();
  const buttDirection = horizontal.clone().negate();
  cue.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), buttDirection);
  cue.position.copy(tip);
}

async function start() {
  const quality = qualitySettings[qualityName];
  const renderer = new THREE.WebGLRenderer({
    antialias: params.get('aa') !== '0',
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(quality.pixelRatio);
  renderer.setSize(viewport.clientWidth, viewport.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = stage === 'baseline' ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping;
  renderer.toneMappingExposure = stage === 'baseline' ? 1 : 1.08;
  viewport.appendChild(renderer.domElement);

  const context = renderer.getContext();
  const debugInfo = context.getExtension('WEBGL_debug_renderer_info');
  const gpuName = debugInfo
    ? context.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)
    : context.getParameter(context.RENDERER);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(stage === 'studio' ? 0x242527 : 0x17181a);

  status.textContent = 'Loading table…';
  const gltf = await new GLTFLoader().loadAsync(key==="D"?(lite?"D-lite.glb":"D.glb"):MODEL_URL);
  let table = gltf.scene;
  // Keep the same cue and ball set for every donor. Fit only the long axis.
  const original=new Map();
  if(external){
    const source=lite?key+'-lite.glb':({B:'../external-models/3dvalley-table.glb',C:'../external-models/hunyuan-table.glb',D:'D.glb'})[key];
    const other=(await new GLTFLoader().loadAsync(source)).scene;
    {
      const shared=table.getObjectByName('playing-cue');
      
      
      const f=key==='B'?2.931655:1.551976;
      const offset=key==='B'?[0,.29542*.500812,0]:[-.01960,.280315,-.02205];
      const holder=new THREE.Group();
      if(shared){holder.add(shared)}
      other.scale.setScalar(f);other.position.set(...offset).multiplyScalar(-f);holder.add(other);table=holder;
    }
  }
  table.traverse(o=>{if(o.isMesh)original.set(o,o.material.clone())});
  table.name = 'blender-hero-table';
  let cue = null;
  table.traverse((object) => {
    if (object.name === 'playing-cue') cue = object;
  });
  if (cue) cue.parent?.remove(cue);
  scene.add(table);
  if (cue) scene.add(cue);

  const anisotropy = Math.min(quality.anisotropy, renderer.capabilities.getMaxAnisotropy());
  const professional = stage === 'materials' || stage === 'studio';
  const calibrated = stage !== 'baseline';
  const textures = professional ? await loadProfessionalTextures(anisotropy) : null;

  const importedMaterials = new Map();
  table.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
    const list = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of list) {
      if (!material) continue;
      importedMaterials.set(material.name, material);
      for (const key of ['map', 'normalMap', 'roughnessMap']) {
        if (material[key]) {
          material[key].anisotropy = anisotropy;
          if (key === 'map') material[key].colorSpace = THREE.SRGBColorSpace;
        }
      }
      if (/pocket|liner|facing/.test(object.name)) material.side = THREE.DoubleSide;

      if (stage === 'baseline') {
        if (material.name === 'tournament-cloth' && 'sheen' in material) {
          material.sheen = 0.08;
          material.sheenRoughness = 0.7;
          if (material.sheenColor) material.sheenColor.setRGB(0.35, 0.48, 0.7);
        }
        if (material.name === 'rail-wood') {
          material.roughness = Math.max(material.roughness, 0.72);
          if ('specularIntensity' in material) material.specularIntensity = 0.25;
          if ('clearcoat' in material) material.clearcoat = 0.03;
          material.envMapIntensity = 0.35;
        }
      } else if (material.name === 'rail-wood') {
        // Calibration keeps the imported roughness and restores a finished response.
        if ('clearcoat' in material) {
          material.clearcoat = 0.28;
          material.clearcoatRoughness = 0.22;
        }
        if ('specularIntensity' in material) material.specularIntensity = 0.65;
        material.envMapIntensity = 0.9;
      }
      if (calibrated && material.name === 'tournament-cloth') {
        if ('sheen' in material) {
          material.sheen = 0.18;
          material.sheenRoughness = 0.75;
          if (material.sheenColor) material.sheenColor.setRGB(0.25, 0.38, 0.72);
        }
        material.roughness = 0.88;
      }
      if (calibrated && /cabinet/.test(material.name)) {
        material.color.set(stage === 'studio' ? 0x1c1e22 : 0x303338);
        material.roughness = stage === 'studio' ? 0.72 : 0.5;
        material.envMapIntensity = stage === 'studio' ? 0.25 : 1;
      }
      if (/pocket-leather/.test(material.name)) {
        material.color.set(calibrated ? 0x171311 : 0x121110);
        material.roughness = 0.62;
      }
    }
  });

  if (professional) {
    const woodObjects = [];
    table.traverse((object) => {
      if (!object.isMesh) return;
      const list = Array.isArray(object.material) ? object.material : [object.material];
      if (list.some((material) => material?.name === 'rail-wood')) woodObjects.push(object);
      for (const material of list) {
        if (!material) continue;
        if (material.name === 'tournament-cloth') {
          material.map = textures.clothColor;
          material.normalMap = textures.clothNormal;
          material.normalScale = new THREE.Vector2(0.006, 0.006);
          material.roughnessMap = textures.clothRoughness;
          material.roughness = 0.92;
          material.color.set(0xffffff);
          material.needsUpdate = true;
        }
        if (material.name === 'rail-wood') {
          material.map = textures.walnutColor;
          material.normalMap = textures.walnutNormal;
          material.normalScale = new THREE.Vector2(0.22, 0.22);
          material.roughnessMap = textures.walnutRoughness;
          material.color.set(0x76503a);
          material.roughness = 0.42;
          material.envMapIntensity = 0.4;
          if ('clearcoat' in material) {
            material.clearcoat = 0.18;
            material.clearcoatRoughness = 0.28;
          }
          material.needsUpdate = true;
        }
      }
    });
    for (const object of woodObjects) {
      const holder = new THREE.Group();
      holder.add(object.clone());
      projectWoodUVs(holder, { scale: 0.7 });
      object.geometry = holder.children[0].geometry;
    }
    // Cloth uses physical scale across the playing surface.
    table.traverse((object) => {
      if (!object.isMesh) return;
      const list = Array.isArray(object.material) ? object.material : [object.material];
      if (!list.some((material) => material?.name === 'tournament-cloth')) return;
      const geometry = object.geometry;
      const position = geometry.attributes.position;
      const uv = new Float32Array(position.count * 2);
      for (let i = 0; i < position.count; i += 1) {
        // Fine physical scale keeps the weave from reading as carpet.
        uv[i * 2] = position.getX(i) * 14;
        uv[i * 2 + 1] = position.getZ(i) * 14;
      }
      geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    });

    if (cue) {
      projectCueUVs(cue);
      cue.traverse((object) => {
        if (!object.isMesh) return;
        const list = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of list) {
          if (material?.name === 'cue-maple') {
            material.map = textures.mapleColor;
            material.normalMap = textures.mapleNormal;
            material.normalScale = new THREE.Vector2(0.12, 0.12);
            material.roughnessMap = textures.mapleRoughness;
            material.color.set(0xf0dfbd);
            material.roughness = 0.3;
            if ('clearcoat' in material) {
              material.clearcoat = 0.4;
              material.clearcoatRoughness = 0.16;
            }
            material.needsUpdate = true;
          }
        }
      });
    }
  }

  // Balls use the existing original artwork.
  const textureLoader = new THREE.TextureLoader();
  const ballGroup = new THREE.Group();
  ballGroup.name = 'balls';
  scene.add(ballGroup);
  const ballGeometry = new THREE.SphereGeometry(DIMENSIONS.ball.radius, 64, 48);
  const shadowTexture = contactShadowTexture();
  const balls = [];
  const ballLayout = [
    ['cue', -0.72, 0.02, [0.3, 0.2, 0.1]],
    ['6', 0.02, -0.34, [0.4, 1.2, 0.3]],
    ['3', 0.24, 0.02, [0.2, 0.7, 1.0]],
    ['8', -0.06, 0.40, [0.1, 0.4, 0.2]],
    ['9', 0.62, 0.17, [0.6, 0.3, 0.8]]
  ];
  await Promise.all(ballLayout.map(async ([id, x, z, rotation]) => {
    const map = await textureLoader.loadAsync(new URL(`ball-${id}.png`, BALL_ROOT).href);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = anisotropy;
    const material = new THREE.MeshPhysicalMaterial({
      map,
      roughness: calibrated ? 0.12 : 0.14,
      metalness: 0,
      clearcoat: calibrated ? 0.65 : 0,
      clearcoatRoughness: 0.045,
      ior: 1.52,
      envMapIntensity: calibrated ? 1.15 : 1
    });
    const mesh = new THREE.Mesh(ballGeometry, material);
    mesh.name = `ball-${id}`;
    mesh.position.set(x, DIMENSIONS.ball.radius, z);
    mesh.rotation.set(...rotation);
    mesh.castShadow = !calibrated;
    mesh.receiveShadow = true;
    ballGroup.add(mesh);

    if (calibrated) {
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(DIMENSIONS.ball.diameter * 1.65, DIMENSIONS.ball.diameter * 1.65),
        new THREE.MeshBasicMaterial({
          map: shadowTexture,
          transparent: true,
          depthWrite: false,
          opacity: 0.85,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2
        })
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(x + 0.004, 0.0007, z + 0.003);
      shadow.name = `contact-shadow-${id}`;
      shadow.renderOrder = 2;
      ballGroup.add(shadow);
    }
    balls.push(mesh);
  }));

  if (cue) {
    const direction = new THREE.Vector3(1, 0, 0);
    const tip = new THREE.Vector3(
      -0.72 - DIMENSIONS.ball.radius - inch(0.18),
      DIMENSIONS.ball.radius,
      0.02
    );
    placeCue(cue, tip, direction);
    cue.visible = true;
    cue.traverse((object) => {
      if (object.isMesh) {
        object.castShadow = !calibrated;
        object.receiveShadow = true;
      }
    });
  }

  // Rooms and lighting.
  let fixtureVisible = null;
  if (stage === 'studio') {
    status.textContent = 'Building training studio…';
    const studio = await createStudio(textures);
    scene.add(studio);
    const fixture = createStudioFixture();
    scene.add(fixture);
    fixtureVisible = fixture;
  } else {
    const roomMaterials = {
      floor: new THREE.MeshStandardMaterial({ color: 0x242426, roughness: 0.82 }),
      wall: new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.9 }),
      fixtureHousing: new THREE.MeshStandardMaterial({ color: 0x1c1d1f, roughness: 0.4, metalness: 0.45 }),
      fixtureDiffuser: new THREE.MeshStandardMaterial({
        color: 0xfff4df,
        emissive: 0xfff0d6,
        emissiveIntensity: 2.4,
        roughness: 0.6
      }),
      metal: new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.36, metalness: 0.75 })
    };
    if (professional) {
      roomMaterials.floor.map = textures.floorColor;
      roomMaterials.floor.color.set(0x66686a);
      roomMaterials.wall.map = textures.plasterColor;
      roomMaterials.wall.color.set(0x777777);
    }
    scene.add(createRoom(roomMaterials));
    const fixture = createFixture(roomMaterials);
    scene.add(fixture.group);
    fixtureVisible = fixture.visible;
  }

  RectAreaLightUniformsLib.init();
  if (stage === 'baseline') {
    createLighting(scene, { shadowMapSize: quality.shadows });
    const environment = createEnvironment(renderer, scene);
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.65;
  } else {
    const area = new THREE.RectAreaLight(0xfff3e4, 4.6, 1.98, 0.43);
    area.position.set(0, 0.91, 0);
    area.lookAt(0, 0, 0);
    scene.add(area);

    const shadow = new THREE.DirectionalLight(0xfff4e8, stage === 'studio' ? 0.55 : 0.7);
    shadow.position.set(0.15, 3.2, 0.25);
    shadow.target.position.set(0, 0, 0);
    shadow.castShadow = true;
    shadow.shadow.mapSize.set(quality.shadows, quality.shadows);
    shadow.shadow.camera.left = -2.2;
    shadow.shadow.camera.right = 2.2;
    shadow.shadow.camera.top = 1.6;
    shadow.shadow.camera.bottom = -1.6;
    shadow.shadow.camera.near = 0.5;
    shadow.shadow.camera.far = 7;
    shadow.shadow.bias = -0.0002;
    shadow.shadow.normalBias = 0.004;
    shadow.shadow.radius = 8;
    scene.add(shadow, shadow.target);

    const hemisphere = new THREE.HemisphereLight(0xb8c2ce, 0x3a3028, stage === 'studio' ? 0.85 : 0.42);
    scene.add(hemisphere);

    if (stage === 'studio') {
      for (const z of [2.25, -2.25]) {
        const accent = new THREE.PointLight(0xffad62, 2.2, 3.2, 2);
        accent.position.set(3.25, 1.95, z);
        scene.add(accent);
      }
      const wallFill = new THREE.PointLight(0xffd2a0, 1.1, 4, 2);
      wallFill.position.set(2.7, 1.5, 0);
      scene.add(wallFill);
    }

    try {
      const hdr = await new RGBELoader().loadAsync(textureUrl('studio-small-01.hdr'));
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      const pmrem = new THREE.PMREMGenerator(renderer);
      const target = pmrem.fromEquirectangular(hdr);
      scene.environment = target.texture;
      scene.environmentIntensity = stage === 'studio' ? 0.55 : 0.7;
      if (professional) {
        // A material-specific environment map lets the walnut keep its color at
        // grazing angles. The scene environment remains available to the balls.
        table.traverse((object) => {
          if (!object.isMesh) return;
          const list = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of list) {
            if (material?.name !== 'rail-wood') continue;
            material.envMap = target.texture;
            material.envMapIntensity = 0.02;
            material.roughness = 0.55;
            if ('clearcoat' in material) material.clearcoat = 0.12;
            material.needsUpdate = true;
          }
        });
      }
      hdr.dispose();
      pmrem.dispose();
    } catch (error) {
      console.warn('Studio environment map unavailable.', error);
    }
  }

  if(finish==='clay'||finish==='original'){
   const clay=new THREE.MeshStandardMaterial({color:0xa4a49f,roughness:.58,side:THREE.DoubleSide});
   table.traverse(o=>{if(o.isMesh){if(finish==='clay'&&!o.geometry.attributes.normal)o.geometry.computeVertexNormals();o.material=finish==='clay'?clay:original.get(o)}});
  }
  // Cameras.
  const camera = new THREE.PerspectiveCamera(45, viewport.clientWidth / viewport.clientHeight, 0.01, 40);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  let mode = params.get('camera') || 'shooting';

  function applyCamera(nextMode) {
    mode = nextMode;
    controls.enabled = nextMode === 'orbit' || nextMode === 'standing' || nextMode === 'wide';
    camera.up.set(0, 1, 0);
    const aspect = viewport.clientWidth / Math.max(1, viewport.clientHeight);
    camera.aspect = aspect;

    // Every stage uses the same camera for each named view so comparisons stay controlled.
    // OrbitControls.update() aims the camera at its target, so each view sets that target.
    let target;
    const floor=scene.getObjectByName('studio-floor');
    if(floor)floor.visible=nextMode!=='profile';
    if(nextMode==='profile'){
      camera.fov=32;camera.position.set(-1.4,-.20,3.35);target=[0,-.43,0];
    } else if (nextMode === 'shooting') {
      // Closer, lower view with the cue ball as the foreground subject.
      camera.fov = 58;
      camera.position.set(-1.10, 0.125, 0.02);
      target = [0.35, 0.30, 0.02];
    } else if (nextMode === 'standing') {
      camera.fov = 48;
      camera.position.set(-2.15, 1.05, 1.85);
      target = [0.15, -0.08, 0];
    } else if (nextMode === 'corner') {
      camera.fov = 42;
      camera.position.set(0.62, 0.24, 0.02);
      target = [1.25, -0.015, 0.62];
    } else if (nextMode === 'side') {
      camera.fov = 40;
      camera.position.set(-0.38, 0.22, -0.12);
      target = [0, -0.02, 0.66];
    } else if (nextMode === 'overhead') {
      camera.fov = 48;
      camera.position.set(0, 3.65, 0.001);
      camera.up.set(0, 0, -1);
      target = [0, 0, 0];
    } else if(nextMode==='equipment'){
      camera.fov=36;camera.position.set(-.97,.135,.30);target=[-.75,.027,.02];
    } else if (nextMode === 'wide') {
      camera.fov = 58;
      camera.position.set(-3.25, 1.75, 1.15);
      target = [0.85, 0.25, 0];
    } else {
      camera.fov = 45;
      camera.position.set(-2.3, 1.25, 2.1);
      target = [0.2, 0.05, 0];
    }
    controls.target.set(...target);
    camera.lookAt(controls.target);
    camera.updateProjectionMatrix();
    controls.update();

    const overhead = nextMode === 'overhead';
    if (fixtureVisible) fixtureVisible.visible = !overhead;
    const ceiling = scene.getObjectByName('studio-ceiling');
    if (ceiling) ceiling.visible = !overhead;
    requestRender();
  }

  let needsRender = true;
  function requestRender() {
    needsRender = true;
  }
  controls.addEventListener('change', requestRender);

  const cameraSelect = document.getElementById('camera');
  cameraSelect.value = [...cameraSelect.options].some((option) => option.value === mode) ? mode : 'shooting';
  cameraSelect.addEventListener('change', () => applyCamera(cameraSelect.value));

  const qualitySelect = document.getElementById('quality');
  qualitySelect.value = qualityName;
  qualitySelect.addEventListener('change', () => {
    const url = new URL(location.href);
    url.searchParams.set('quality', qualitySelect.value);
    location.href = url.toString();
  });

  document.getElementById('hide-ui').addEventListener('click', () => {
    document.body.classList.add('clean');
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'h' || event.key === 'H') document.body.classList.toggle('clean');
  });

  viewport.addEventListener('dblclick',()=>document.body.classList.remove('clean'));
  function resources() {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    return [
      `Study ${key} · ${finish} · ${lite?'reduced':'full'}`,
      `GPU: ${gpuName}`,
      `Drawing buffer: ${size.x} × ${size.y}`,
      `Quality: ${qualityName}`,
      `Draw calls: ${renderer.info.render.calls}`,
      `Triangles: ${renderer.info.render.triangles}`,
      `Geometries: ${renderer.info.memory.geometries}`,
      `Textures: ${renderer.info.memory.textures}`,
      `Initialization: ${Math.round(performance.now() - started)} ms`,
      `Tone mapping: ${stage === 'baseline' ? 'ACES Filmic' : 'Neutral'}`
    ].join('\n');
  }

  const performanceBox = document.getElementById('performance');
  document.getElementById('measure').addEventListener('click', async () => {
    performanceBox.hidden = false;
    performanceBox.textContent = 'Measuring…';
    const samples = [];
    let previous = performance.now();
    const end = previous + 5000;
    let angle = 0;
    const origin = camera.position.clone();
    await new Promise((resolve) => {
      const tick = (now) => {
        samples.push(now - previous);
        previous = now;
        angle += 0.008;
        if (mode === 'orbit') {
          camera.position.set(0.2 + Math.cos(angle) * 3.0, 1.25, Math.sin(angle) * 3.0);
          camera.lookAt(0.2, 0.05, 0);
        }
        renderer.render(scene, camera);
        if (now < end) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    if (mode === 'orbit') camera.position.copy(origin);
    samples.shift();
    const sorted = [...samples].sort((a, b) => a - b);
    const average = samples.reduce((sum, value) => sum + value, 0) / samples.length;
    performanceBox.textContent = [
      `Frames: ${samples.length}`,
      `Average frame time: ${average.toFixed(2)} ms (${(1000 / average).toFixed(1)} FPS)`,
      `Median: ${sorted[Math.floor(sorted.length / 2)].toFixed(2)} ms`,
      `95th percentile: ${sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))].toFixed(2)} ms`,
      `Frames slower than 33.4 ms: ${samples.filter((value) => value > 33.4).length}`,
      '',
      resources(),
      `Camera: ${mode}`
    ].join('\n');
    window.__studioMeasurement = performanceBox.textContent;
    requestRender();
  });

  window.addEventListener('resize', () => {
    renderer.setSize(viewport.clientWidth, viewport.clientHeight);
    camera.aspect = viewport.clientWidth / Math.max(1, viewport.clientHeight);
    camera.updateProjectionMatrix();
    requestRender();
  });

  function render() {
    if (controls.enabled) controls.update();
    if (needsRender) {
      renderer.render(scene, camera);
      needsRender = false;
    }
    requestAnimationFrame(render);
  }

  applyCamera(cameraSelect.value);
  renderer.render(scene, camera);
  const initialization = Math.round(performance.now() - started);
  status.textContent = `${stage} · initialization ${initialization} ms · H toggles controls · double-click restores`;

  window.__studioStudy = {
    stage,table,gpuName,
    renderer,
    scene,
    camera,
    controls,
    applyCamera,
    initialization,
    resources,
    balls
  };
  render();
}

start().catch(showError);
