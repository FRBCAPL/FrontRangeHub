import * as THREE from 'three';

const ROOT = new URL('../studio-study/assets/browser/', location.href);

export function textureUrl(name) {
  return new URL(name, ROOT).href;
}

export async function loadTexture(name, { color = false, repeat = [1, 1], anisotropy = 4 } = {}) {
  const texture = await new THREE.TextureLoader().loadAsync(textureUrl(name));
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat[0], repeat[1]);
  texture.anisotropy = anisotropy;
  texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return texture;
}

export async function loadProfessionalTextures(anisotropy) {
  const entries = {
    walnutColor: ['walnut-color.jpg', true],
    walnutNormal: ['walnut-normal.jpg', false],
    walnutRoughness: ['walnut-roughness.jpg', false],
    mapleColor: ['maple-color.jpg', true],
    mapleNormal: ['maple-normal.jpg', false],
    mapleRoughness: ['maple-roughness.jpg', false],
    clothColor: ['cloth-blue.jpg', true],
    clothNormal: ['fabric-normal.jpg', false],
    clothRoughness: ['fabric-roughness.jpg', false],
    concreteColor: ['concrete-wall-color.jpg', true],
    concreteNormal: ['concrete-wall-normal.jpg', false],
    concreteRoughness: ['concrete-wall-roughness.jpg', false],
    plasterColor: ['plaster-color.jpg', true],
    plasterNormal: ['plaster-normal.jpg', false],
    plasterRoughness: ['plaster-roughness.jpg', false],
    floorColor: ['floor-color.jpg', true],
    floorNormal: ['floor-normal.jpg', false],
    floorRoughness: ['floor-roughness.jpg', false],
    diagram: ['training-diagram.png', true]
  };
  const result = {};
  await Promise.all(Object.entries(entries).map(async ([key, [file, color]]) => {
    result[key] = await loadTexture(file, { color, anisotropy });
  }));
  return result;
}

/**
 * Project texture coordinates from object position so grain follows each
 * surface's length. Wood grain in the source images runs vertically.
 */
export function projectWoodUVs(object, { grainAlongLength = true, scale = 0.55 } = {}) {
  object.updateMatrixWorld(true);
  object.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry;
    const position = geometry.attributes.position;
    const normal = geometry.attributes.normal;
    if (!position) return;
    const uv = new Float32Array(position.count * 2);
    const point = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (let i = 0; i < position.count; i += 1) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      if (normal) n.fromBufferAttribute(normal, i).transformDirection(mesh.matrixWorld);
      else n.set(0, 1, 0);

      let along;
      let across;
      if (Math.abs(n.y) > 0.55) {
        // Horizontal surfaces: long rails run along X, short rails along Z.
        const onShortRail = Math.abs(point.x) > 1.27 && Math.abs(point.z) < 0.79;
        along = onShortRail ? point.z : point.x;
        across = onShortRail ? point.x : point.z;
      } else if (Math.abs(n.x) > Math.abs(n.z)) {
        along = point.z;
        across = point.y;
      } else {
        along = point.x;
        across = point.y;
      }
      if (!grainAlongLength) {
        const swap = along;
        along = across;
        across = swap;
      }
      uv[i * 2] = across * scale * 2.4;
      uv[i * 2 + 1] = along * scale;
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  });
}

export function projectCueUVs(cue) {
  cue.updateMatrixWorld(true);
  cue.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry;
    const position = geometry.attributes.position;
    const uv = new Float32Array(position.count * 2);
    const point = new THREE.Vector3();
    for (let i = 0; i < position.count; i += 1) {
      point.fromBufferAttribute(position, i);
      // Imported cue extends along local X from the tip toward the butt.
      const angle = Math.atan2(point.z, point.y);
      uv[i * 2] = angle / (Math.PI * 2);
      uv[i * 2 + 1] = point.x * 1.8;
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  });
}
