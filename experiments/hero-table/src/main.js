import * as THREE from 'three';
import { DIMENSIONS, inch } from './spec/dimensions.js';
import { dimensionReport } from './spec/dimensions.js';
import { createMaterials } from './materials/materials.js';
import { createTable } from './scene/table.js';
import { createRoom, createFixture } from './scene/environment.js';
import { createLighting, createEnvironment } from './scene/lighting.js';
import { createCue, placeCue } from './geometry/cue.js';
import { createArrangements } from './scene/arrangements.js';
import { createCameraRig, CAMERA_MODES } from './cameras/cameras.js';
import { createDimensionOverlay } from './diagnostics/dimensionOverlay.js';
import { createPocketLayout, measuredCutAngle } from './geometry/pocketLayout.js';
import { loadRefinedAssets } from './scene/refinedAssets.js';

const params = new URLSearchParams(location.search);
const viewport = document.getElementById('viewport');
const status = document.getElementById('status');
const errorBox = document.getElementById('error');

const quality = {
  pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
  shadowMapSize: 2048,
  antialias: params.get('aa') !== '0'
};

function showError(error) {
  console.error(error);
  errorBox.hidden = false;
  errorBox.textContent = `Hero Table could not start.\n\n${error?.stack || error}`;
}

function placeImportedCue(cue, tipPosition, direction, elevationRad = 0) {
  const dir = direction.clone().normalize();
  const horizontal = new THREE.Vector3(dir.x, 0, dir.z).normalize();
  const axis = horizontal.multiplyScalar(Math.cos(elevationRad));
  axis.y = Math.sin(elevationRad);
  const buttDirection = axis.clone().negate().normalize();
  cue.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), buttDirection);
  cue.position.copy(tipPosition);
}

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

async function start() {
  const started = performance.now();
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: quality.antialias,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true
    });
  } catch (error) {
    showError(error);
    return;
  }

  renderer.setPixelRatio(quality.pixelRatio);
  renderer.setSize(viewport.clientWidth, viewport.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  viewport.appendChild(renderer.domElement);

  const context = renderer.getContext();
  const debugInfo = context.getExtension('WEBGL_debug_renderer_info');
  const gpuName = debugInfo
    ? context.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)
    : context.getParameter(context.RENDERER);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x17181a);

  const useBaseline = params.get('asset') === 'baseline';
  status.textContent = 'Building materials…';
  await nextFrame();
  const materials = createMaterials(renderer, { proceduralTextures: useBaseline });

  status.textContent = useBaseline ? 'Building table…' : 'Loading Blender assets…';
  await nextFrame();
  let refined = null;
  let table;
  if (useBaseline) {
    table = createTable(materials);
  } else {
    try {
      refined = await loadRefinedAssets(renderer);
      table = refined.model;
      table.userData.sightCount = 18;
      for (const [id, texture] of refined.ballTextures) {
        const material = materials.balls.get(id);
        if (!material) continue;
        material.map = texture;
        material.roughnessMap = null;
        material.roughness = 0.14;
        material.needsUpdate = true;
      }
    } catch (error) {
      console.warn('Blender assets could not be loaded; using the procedural baseline.', error);
      table = createTable(materials);
    }
  }
  scene.add(table);
  scene.add(createRoom(materials));
  const fixture = createFixture(materials);
  scene.add(fixture.group);

  const lighting = createLighting(scene, quality);

  // Balls.
  const ballGroup = new THREE.Group();
  ballGroup.name = 'balls';
  scene.add(ballGroup);
  const ballMeshes = new Map();
  for (const id of ['cue', ...Array.from({ length: 15 }, (_, i) => String(i + 1))]) {
    const mesh = new THREE.Mesh(materials.ballGeometry, materials.balls.get(id));
    mesh.name = `ball-${id}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.visible = false;
    ballGroup.add(mesh);
    ballMeshes.set(id, mesh);
  }

  let cue = createCue(materials);
  let cueAxis = new THREE.Vector3(0, 1, 0);
  if (refined?.cue) {
    cue = refined.cue;
    // Blender cue pieces run from the tip along local +X toward the butt.
    cueAxis = new THREE.Vector3(1, 0, 0);
  }
  scene.add(cue);

  const overlay = createDimensionOverlay();
  scene.add(overlay);

  status.textContent = 'Preparing reflections…';
  await nextFrame();
  const environment = createEnvironment(renderer, scene);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.65;

  const rig = createCameraRig(renderer, viewport);
  const arrangements = createArrangements();

  let needsRender = true;
  let continuous = false;
  const requestRender = () => {
    needsRender = true;
  };
  rig.controls.addEventListener('change', requestRender);

  function applyArrangement(id) {
    const arrangement = arrangements.find((item) => item.id === id) || arrangements[0];
    for (const mesh of ballMeshes.values()) mesh.visible = false;
    for (const item of arrangement.balls) {
      const mesh = ballMeshes.get(String(item.id));
      if (!mesh) continue;
      mesh.visible = true;
      mesh.position.set(item.x, DIMENSIONS.ball.radius, item.z);
      mesh.quaternion.copy(item.quaternion);
    }
    if (arrangement.cue) {
      cue.visible = true;
      const tip = arrangement.cue.tip.clone();
      if (arrangement.cue.resting) {
        tip.y = DIMENSIONS.rail.capHeightAboveCloth + inch(0.32);
      }
      if (cueAxis.x === 1) {
        placeImportedCue(cue, tip, arrangement.cue.direction, arrangement.cue.elevation);
      } else {
        placeCue(cue, tip, arrangement.cue.direction, arrangement.cue.elevation);
      }
    } else {
      cue.visible = false;
    }
    const aim = arrangement.aim || (arrangement.cue
      ? {
        cue: { x: arrangement.cue.tip.x + arrangement.cue.direction.x * (DIMENSIONS.ball.radius + inch(0.25)), z: arrangement.cue.tip.z + arrangement.cue.direction.z * (DIMENSIONS.ball.radius + inch(0.25)) },
        direction: arrangement.cue.direction
      }
      : null);
    rig.applyMode(arrangement.camera, aim);
    document.getElementById('camera').value = arrangement.camera;
    if (arrangement.id === 'hero') {
      overlay.userData.cueLine = true;
    }
    requestRender();
    return arrangement;
  }

  // UI
  const arrangementSelect = document.getElementById('arrangement');
  for (const arrangement of arrangements) {
    const option = document.createElement('option');
    option.value = arrangement.id;
    option.textContent = arrangement.name;
    arrangementSelect.appendChild(option);
  }
  const cameraSelect = document.getElementById('camera');
  for (const mode of CAMERA_MODES) {
    const option = document.createElement('option');
    option.value = mode.id;
    option.textContent = mode.label;
    cameraSelect.appendChild(option);
  }

  arrangementSelect.addEventListener('change', () => applyArrangement(arrangementSelect.value));
  const fixtureCheckbox = document.getElementById('fixture-visible');
  let fixturePreference = params.get('fixture') !== '0';

  function updateFixtureVisibility() {
    const overhead = rig.state.mode === 'overhead-ortho' || rig.state.mode === 'overhead-perspective';
    // The fixture sits between an overhead camera and the table.
    fixture.visible.visible = fixturePreference && !overhead;
    fixtureCheckbox.checked = fixture.visible.visible;
  }

  cameraSelect.addEventListener('change', () => {
    rig.applyMode(cameraSelect.value);
    updateFixtureVisibility();
    requestRender();
  });
  document.getElementById('reset-camera').addEventListener('click', () => {
    rig.reset();
    requestRender();
  });
  fixtureCheckbox.addEventListener('change', (event) => {
    fixturePreference = event.target.checked;
    fixture.visible.visible = event.target.checked;
    requestRender();
  });

  const panel = document.getElementById('developer-panel');
  const togglePanel = () => {
    panel.hidden = !panel.hidden;
  };
  document.getElementById('toggle-developer').addEventListener('click', togglePanel);
  window.addEventListener('keydown', (event) => {
    if (event.key === 'd' || event.key === 'D') {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
      togglePanel();
    }
  });

  document.getElementById('cloth-variant').addEventListener('change', (event) => {
    const deeper = event.target.value === 'deeper';
    materials.cloth.color.set(deeper ? 0xb8cbe0 : 0xffffff);
    materials.cushionCloth.color.set(deeper ? 0xb8cbe0 : 0xffffff);
    requestRender();
  });
  document.getElementById('wood-variant').addEventListener('change', (event) => {
    materials.wood.color.set(event.target.value === 'espresso' ? 0x8a6a58 : 0xffffff);
    requestRender();
  });
  document.getElementById('ball-finish').addEventListener('change', (event) => {
    materials.setBallFinish(event.target.value);
    requestRender();
  });
  document.getElementById('fixture-reflection').addEventListener('change', (event) => {
    materials.fixtureUniform.strength.value = Number(event.target.value);
    requestRender();
  });
  document.getElementById('fixture-reflection').addEventListener('input', (event) => {
    materials.fixtureUniform.strength.value = Number(event.target.value);
    requestRender();
  });
  document.getElementById('exposure').addEventListener('input', (event) => {
    renderer.toneMappingExposure = Number(event.target.value);
    requestRender();
  });
  document.getElementById('render-scale').addEventListener('change', (event) => {
    quality.pixelRatio = Number(event.target.value);
    renderer.setPixelRatio(quality.pixelRatio);
    renderer.setSize(viewport.clientWidth, viewport.clientHeight);
    requestRender();
  });
  document.getElementById('shadow-size').value = String(quality.shadowMapSize);
  document.getElementById('shadow-size').addEventListener('change', (event) => {
    lighting.setShadowSize(Number(event.target.value));
    requestRender();
  });
  document.getElementById('shadows').addEventListener('change', (event) => {
    renderer.shadowMap.enabled = event.target.checked;
    scene.traverse((object) => {
      if (object.material) {
        const list = Array.isArray(object.material) ? object.material : [object.material];
        list.forEach((material) => { material.needsUpdate = true; });
      }
    });
    requestRender();
  });
  document.getElementById('antialias').checked = quality.antialias;
  document.getElementById('antialias').addEventListener('change', (event) => {
    const url = new URL(location.href);
    url.searchParams.set('aa', event.target.checked ? '1' : '0');
    location.href = url.toString();
  });
  document.getElementById('dimensions').addEventListener('change', (event) => {
    overlay.visible = event.target.checked;
    requestRender();
  });
  document.getElementById('continuous').addEventListener('change', (event) => {
    continuous = event.target.checked;
    requestRender();
  });
  document.getElementById('render-scale').value = String(quality.pixelRatio === 1.5 ? 1.5 : 1);

  const shootingInputs = {
    'eye-height': ['eyeHeight', (v) => inch(v)],
    behind: ['distanceBehind', (v) => inch(v)],
    lateral: ['lateralOffset', (v) => inch(v)],
    fov: ['fov', (v) => v],
    pitch: ['pitchDeg', (v) => v]
  };
  for (const [id, [key, convert]] of Object.entries(shootingInputs)) {
    document.getElementById(id).addEventListener('input', (event) => {
      rig.shooting[key] = convert(Number(event.target.value));
      if (rig.state.mode !== 'shooting') {
        rig.applyMode('shooting');
        cameraSelect.value = 'shooting';
      } else {
        rig.applyShooting();
      }
      requestRender();
    });
  }

  document.getElementById('dimension-table').textContent = dimensionReport()
    .map(([name, source]) => `${name}: ${source}`)
    .join('\n');

  // Performance measurement.
  const frameTimes = [];
  let lastFrame = performance.now();
  const performanceBox = document.getElementById('performance');

  function resourceText() {
    const info = renderer.info;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    return [
      `GPU: ${gpuName}`,
      `Browser: ${navigator.userAgent}`,
      `Drawing buffer: ${size.x} × ${size.y}`,
      `Pixel ratio: ${renderer.getPixelRatio().toFixed(2)} (device ${window.devicePixelRatio})`,
      `Draw calls: ${info.render.calls}`,
      `Triangles: ${info.render.triangles}`,
      `Geometries: ${info.memory.geometries}`,
      `Textures: ${info.memory.textures}`,
      `Programs: ${info.programs?.length ?? 'n/a'}`,
      `Initialization: ${Math.round(performance.now() - started)} ms`,
      `WebGL 2: ${renderer.capabilities.isWebGL2 ? 'yes' : 'no'}`
    ].join('\n');
  }

  function summarize(samples) {
    if (!samples.length) return 'No frames';
    const sorted = [...samples].sort((a, b) => a - b);
    const average = samples.reduce((sum, value) => sum + value, 0) / samples.length;
    const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
    const slow = samples.filter((value) => value > 33.4).length;
    return [
      `Frames: ${samples.length}`,
      `Average frame time: ${average.toFixed(2)} ms (${(1000 / average).toFixed(1)} FPS)`,
      `Median: ${sorted[Math.floor(sorted.length / 2)].toFixed(2)} ms`,
      `95th percentile: ${p95.toFixed(2)} ms`,
      `Frames slower than 33.4 ms: ${slow}`
    ].join('\n');
  }

  document.getElementById('measure').addEventListener('click', async () => {
    performanceBox.textContent = 'Measuring continuous rendering for 5 seconds…';
    const samples = [];
    const previous = continuous;
    continuous = true;
    let previousTime = performance.now();
    const end = previousTime + 5000;
    let angle = 0;
    await new Promise((resolve) => {
      const tick = (now) => {
        samples.push(now - previousTime);
        previousTime = now;
        if (rig.state.mode === 'orbit') {
          angle += 0.01;
          rig.perspective.position.set(Math.cos(angle) * 2.4, 1.15, Math.sin(angle) * 2.4);
          rig.perspective.lookAt(0, -0.1, 0);
        }
        requestRender();
        if (now < end) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    continuous = previous;
    samples.shift();
    performanceBox.textContent = `${summarize(samples)}\n\n${resourceText()}\n\nCamera: ${rig.state.mode}\nArrangement: ${arrangementSelect.value}`;
    window.__heroTableMeasurement = performanceBox.textContent;
  });

  function render() {
    const now = performance.now();
    if (rig.controls.enabled) rig.controls.update();
    if (needsRender || continuous) {
      renderer.render(scene, rig.state.active);
      frameTimes.push(now - lastFrame);
      if (frameTimes.length > 240) frameTimes.shift();
      needsRender = false;
      if (!continuous && panel.hidden === false && !performanceBox.dataset.measured) {
        performanceBox.textContent = resourceText();
      }
    }
    lastFrame = now;
    requestAnimationFrame(render);
  }

  window.addEventListener('resize', () => {
    renderer.setSize(viewport.clientWidth, viewport.clientHeight);
    rig.resize();
    requestRender();
  });

  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    showError(new Error('The WebGL context was lost.'));
  });

  const initialArrangement = params.get('arrangement') || 'rack';
  arrangementSelect.value = arrangements.some((item) => item.id === initialArrangement) ? initialArrangement : 'rack';
  applyArrangement(arrangementSelect.value);
  const initialCamera = params.get('camera');
  if (initialCamera && CAMERA_MODES.some((mode) => mode.id === initialCamera)) {
    rig.applyMode(initialCamera);
    cameraSelect.value = initialCamera;
  }
  if (params.get('inspect') === '1') panel.hidden = false;
  if (params.get('overlay') === '1') {
    overlay.visible = true;
    document.getElementById('dimensions').checked = true;
  }
  updateFixtureVisibility();
  arrangementSelect.addEventListener('change', () => {
    updateFixtureVisibility();
  });

  const pockets = createPocketLayout();
  const cutChecks = pockets.map((pocket) => {
    const toward = pocket.type === 'corner'
      ? [{ x: pocket.sx, z: 0 }, { x: 0, z: pocket.sz }]
      : [{ x: 1, z: 0 }, { x: -1, z: 0 }];
    return pocket.facings.map((facing, index) => measuredCutAngle(toward[index], facing).toFixed(2));
  });

  const box = new THREE.Box3().setFromObject(table);
  window.__heroTable = {
    renderer,
    scene,
    rig,
    table,
    applyArrangement,
    dimensions: DIMENSIONS,
    cutChecks,
    tableBounds: {
      min: box.min.toArray(),
      max: box.max.toArray(),
      size: box.getSize(new THREE.Vector3()).toArray()
    },
    sightCount: table.userData.sightCount,
    gpuName,
    measureText: () => resourceText()
  };

  status.textContent = 'Regulation 100 × 50 in · stationary visual study · press D for inspection';
  requestRender();
  render();
}

start().catch(showError);
