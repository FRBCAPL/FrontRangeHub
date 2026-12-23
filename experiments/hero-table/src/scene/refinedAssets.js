import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DIMENSIONS } from '../spec/dimensions.js';

const MODEL_URL = new URL('../../assets/models/hero-table-refined.glb', import.meta.url).href;
const TEXTURE_ROOT = new URL('../../assets/textures/', import.meta.url).href.replace(/\/?$/, '/');

/**
 * Loads the Blender-authored table, cue, and ball textures.
 * The procedural table remains available through ?asset=baseline.
 */
export async function loadRefinedAssets(renderer) {
  const started = performance.now();
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(MODEL_URL);
  const model = gltf.scene;
  model.name = 'blender-hero-table';

  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  let cue = null;
  const meshes = [];

  model.traverse((object) => {
    if (object.name === 'playing-cue') cue = object;
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
    meshes.push(object);
    const list = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of list) {
      if (!material) continue;
      for (const key of ['map', 'normalMap', 'roughnessMap']) {
        if (material[key]) {
          material[key].anisotropy = anisotropy;
          if (key === 'map') material[key].colorSpace = THREE.SRGBColorSpace;
        }
      }
      if (/pocket|liner|facing/.test(object.name)) material.side = THREE.DoubleSide;
      if (material.name === 'tournament-cloth' && 'sheen' in material) {
        // Blender exports the cloth sheen at full strength, which washes the blue out.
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
    }
  });

  if (cue) {
    cue.parent?.remove(cue);
  }

  const textureLoader = new THREE.TextureLoader();
  const ballTextures = new Map();
  const ids = ['cue', ...Array.from({ length: 15 }, (_, index) => String(index + 1))];
  await Promise.all(ids.map(async (id) => {
    const texture = await textureLoader.loadAsync(new URL(`ball-${id}.png`, TEXTURE_ROOT).href);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = anisotropy;
    ballTextures.set(id, texture);
  }));

  const ballGeometry = new THREE.SphereGeometry(DIMENSIONS.ball.radius, 96, 64);
  const box = new THREE.Box3().setFromObject(model);

  return {
    model,
    cue,
    meshes,
    ballTextures,
    ballGeometry,
    loadTime: performance.now() - started,
    bounds: {
      min: box.min.toArray(),
      max: box.max.toArray(),
      size: box.getSize(new THREE.Vector3()).toArray()
    }
  };
}
