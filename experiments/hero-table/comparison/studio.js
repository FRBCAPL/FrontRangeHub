import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const FLOOR_Y = -0.762;
const BACK_X = 3.55;
const ROOM_HALF_Z = 3.15;
const CEILING_Y = FLOOR_Y + 3.05;

function material(color, roughness = 0.7, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, ...extra });
}

function box(name, size, position, mat) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), mat);
  mesh.name = name;
  mesh.position.set(position[0], position[1], position[2]);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

function textured(map, normalMap, roughnessMap, color, repeat, normalScale = 0.35) {
  const clone = (texture) => {
    if (!texture) return null;
    const copy = texture.clone();
    copy.needsUpdate = true;
    copy.wrapS = THREE.RepeatWrapping;
    copy.wrapT = THREE.RepeatWrapping;
    copy.repeat.set(repeat[0], repeat[1]);
    return copy;
  };
  return new THREE.MeshStandardMaterial({
    map: clone(map),
    normalMap: clone(normalMap),
    roughnessMap: clone(roughnessMap),
    color,
    roughness: 0.85,
    normalScale: new THREE.Vector2(normalScale, normalScale)
  });
}

/**
 * Precomputed static illumination stored in vertex colors.
 * Warm wall lights and the overhead fixture brighten nearby surfaces.
 * Movable balls and the cue are excluded.
 */
function bakeVertexLighting(object, lights) {
  object.traverse((mesh) => {
    if (!mesh.isMesh || mesh.userData.skipBake) return;
    const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    mesh.geometry = geometry;
    mesh.updateMatrixWorld(true);
    const position = geometry.attributes.position;
    const normal = geometry.attributes.normal;
    const colors = new Float32Array(position.count * 3);
    const point = new THREE.Vector3();
    const n = new THREE.Vector3();
    const toLight = new THREE.Vector3();
    for (let i = 0; i < position.count; i += 1) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      n.fromBufferAttribute(normal, i).transformDirection(mesh.matrixWorld).normalize();
      let r = 0.68;
      let g = 0.67;
      let b = 0.66;
      for (const light of lights) {
        toLight.copy(light.position).sub(point);
        const distance = Math.max(toLight.length(), 0.15);
        toLight.divideScalar(distance);
        const facing = Math.max(0, n.dot(toLight));
        const falloff = light.intensity / (1 + distance * distance * light.decay);
        const amount = facing * falloff;
        r += light.color.r * amount;
        g += light.color.g * amount;
        b += light.color.b * amount;
      }
      // Gentle darkening near the floor.
      const floorShade = THREE.MathUtils.clamp((point.y - FLOOR_Y) / 0.7, 0.72, 1);
      colors[i * 3] = Math.min(1.35, r * floorShade);
      colors[i * 3 + 1] = Math.min(1.35, g * floorShade);
      colors[i * 3 + 2] = Math.min(1.35, b * floorShade);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of list) {
      if (mat && !mat.emissive?.getHex?.()) mat.vertexColors = true;
      else if (mat) mat.vertexColors = true;
      if (mat) mat.needsUpdate = true;
    }
  });
}

function createCueRack(wood, dark) {
  const group = new THREE.Group();
  group.name = 'wall-cue-rack';
  const back = box('cue-rack-back', [0.035, 1.55, 0.72], [0, 0, 0], wood);
  group.add(back);
  const top = box('cue-rack-top', [0.09, 0.045, 0.76], [-0.045, 0.68, 0], wood);
  const bottom = box('cue-rack-bottom', [0.12, 0.06, 0.76], [-0.055, -0.7, 0], wood);
  group.add(top, bottom);

  const shaft = material(0xd8c49a, 0.32, { metalness: 0 });
  const butt = material(0x24150e, 0.35);
  for (let i = 0; i < 6; i += 1) {
    const z = -0.28 + i * 0.112;
    const cue = new THREE.Group();
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.015, 0.72, 16), butt);
    lower.position.y = -0.32;
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.013, 0.72, 16), shaft);
    upper.position.y = 0.39;
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.012, 12), material(0x315d83, 0.8));
    tip.position.y = 0.756;
    cue.add(lower, upper, tip);
    cue.position.set(-0.075, 0, z);
    cue.traverse((part) => {
      if (part.isMesh) {
        part.castShadow = true;
        part.receiveShadow = true;
      }
    });
    group.add(cue);
    const clip = box('cue-clip', [0.035, 0.025, 0.035], [-0.04, 0.66, z], dark);
    group.add(clip);
  }
  return group;
}

function createShelf(width, wood) {
  const group = new THREE.Group();
  const shelf = box('floating-shelf', [0.24, 0.045, width], [-0.12, 0, 0], wood);
  group.add(shelf);
  return group;
}

export async function createStudio(textures) {
  const group = new THREE.Group();
  group.name = 'professional-training-studio';

  const wallHeight = CEILING_Y - FLOOR_Y;
  const concrete = textured(
    textures.concreteColor,
    textures.concreteNormal,
    textures.concreteRoughness,
    0xa09b94,
    [3.4, 1.7],
    0.45
  );
  const plaster = textured(
    textures.plasterColor,
    textures.plasterNormal,
    textures.plasterRoughness,
    0x77736d,
    [3, 1.6],
    0.25
  );
  const floorMaterial = textured(
    textures.floorColor,
    textures.floorNormal,
    textures.floorRoughness,
    0x55585b,
    [4, 3],
    0.3
  );
  const walnut = textured(
    textures.walnutColor,
    textures.walnutNormal,
    textures.walnutRoughness,
    0x9a6845,
    [1, 1],
    0.25
  );
  walnut.roughness = 0.42;
  const darkMetal = material(0x17191b, 0.38, { metalness: 0.55 });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 8, 20, 16), floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;
  floor.name = 'studio-floor';
  floor.receiveShadow = true;
  group.add(floor);

  const back = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_HALF_Z * 2, wallHeight, 24, 12), concrete);
  back.rotation.y = -Math.PI / 2;
  back.position.set(BACK_X, FLOOR_Y + wallHeight / 2, 0);
  back.name = 'studio-back-wall';
  back.receiveShadow = true;
  group.add(back);

  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(9, wallHeight, 24, 12), plaster);
    wall.rotation.y = side > 0 ? Math.PI : 0;
    wall.position.set(-0.4, FLOOR_Y + wallHeight / 2, side * ROOM_HALF_Z);
    wall.name = side > 0 ? 'studio-left-wall' : 'studio-right-wall';
    wall.receiveShadow = true;
    group.add(wall);
  }

  const front = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_HALF_Z * 2, wallHeight), plaster);
  front.rotation.y = Math.PI / 2;
  front.position.set(-4.3, FLOOR_Y + wallHeight / 2, 0);
  front.name = 'studio-front-wall';
  group.add(front);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(9, ROOM_HALF_Z * 2),
    material(0x242526, 0.92)
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(-0.3, CEILING_Y, 0);
  ceiling.name = 'studio-ceiling';
  group.add(ceiling);

  // Walnut slat panels on both sides of the back wall.
  for (const centerZ of [2.25, -2.25]) {
    const panel = box('slat-backing', [0.025, 2.55, 0.92], [BACK_X - 0.015, FLOOR_Y + 1.48, centerZ], material(0x17120f, 0.8));
    group.add(panel);
    const count = 11;
    for (let i = 0; i < count; i += 1) {
      const z = centerZ - 0.42 + (i / (count - 1)) * 0.84;
      const slat = box('walnut-slat', [0.045, 2.5, 0.045], [BACK_X - 0.05, FLOOR_Y + 1.48, z], walnut);
      group.add(slat);
    }
  }

  const rack = createCueRack(walnut, darkMetal);
  // Positive Z is screen right from the shooting camera.
  rack.position.set(BACK_X - 0.06, FLOOR_Y + 1.42, -1.35);
  group.add(rack);

  // Framed instructional diagram.
  const frame = box('diagram-frame', [0.045, 1.08, 1.68], [BACK_X - 0.035, FLOOR_Y + 1.72, 0], material(0x302820, 0.45));
  group.add(frame);
  const diagramMaterial = new THREE.MeshStandardMaterial({
    map: textures.diagram,
    roughness: 0.65
  });
  const diagram = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.975), diagramMaterial);
  diagram.rotation.y = -Math.PI / 2;
  diagram.position.set(BACK_X - 0.061, FLOOR_Y + 1.72, 0);
  diagram.name = 'instructional-diagram';
  diagram.userData.skipBake = true;
  group.add(diagram);

  // Floating shelves and accessories on the right side of the back wall.
  for (const [height, width] of [[1.95, 1.05], [1.48, 1.05]]) {
    const shelf = createShelf(width, walnut);
    shelf.position.set(BACK_X - 0.01, FLOOR_Y + height, 1.35);
    group.add(shelf);
  }
  const chalkColors = [0x315f91, 0x315f91, 0x26282a];
  chalkColors.forEach((color, index) => {
    const chalk = box(
      'chalk',
      [0.055, 0.04, 0.055],
      [BACK_X - 0.13, FLOOR_Y + 1.995, 1.08 + index * 0.16],
      material(color, 0.8)
    );
    group.add(chalk);
  });
  const caseBox = box('equipment-case', [0.12, 0.16, 0.28], [BACK_X - 0.14, FLOOR_Y + 1.585, 1.18], material(0x242628, 0.55));
  group.add(caseBox);

  // Warm architectural accent lights.
  const warm = new THREE.MeshStandardMaterial({
    color: 0xffd7a0,
    emissive: 0xffb45c,
    emissiveIntensity: 3.2,
    roughness: 0.5
  });
  for (const z of [2.25, -2.25, -1.35]) {
    const strip = box('warm-wall-light', [0.025, 0.025, 0.55], [BACK_X - 0.085, CEILING_Y - 0.12, z], warm);
    strip.userData.skipBake = true;
    group.add(strip);
  }

  // Baseboard.
  const baseboard = box('baseboard', [0.025, 0.1, ROOM_HALF_Z * 2], [BACK_X - 0.012, FLOOR_Y + 0.05, 0], material(0x1b1c1e, 0.6));
  group.add(baseboard);

  const plantUrl = new URL('../studio-study/assets/source/polyhaven/potted_plant_01/potted_plant_01_1k.gltf', location.href).href;
  try {
    const gltf = await new GLTFLoader().loadAsync(plantUrl);
    const placements = [
      { position: [BACK_X - 0.48, FLOOR_Y, 2.42], scale: 1.05 },
      { position: [BACK_X - 0.48, FLOOR_Y, -2.42], scale: 0.95 }
    ];
    placements.forEach((placement, index) => {
      const plant = gltf.scene.clone(true);
      plant.name = `potted-plant-${index + 1}`;
      plant.position.set(...placement.position);
      plant.scale.setScalar(placement.scale);
      plant.rotation.y = index * 1.4;
      plant.traverse((object) => {
        if (!object.isMesh) return;
        object.castShadow = true;
        object.receiveShadow = true;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const mat of materials) {
          if (mat?.map && /leaves/.test(mat.name)) {
            mat.alphaTest = 0.45;
            mat.side = THREE.DoubleSide;
          }
        }
      });
      group.add(plant);
    });
  } catch (error) {
    console.warn('Potted plant could not be loaded.', error);
  }

  const lights = [
    { position: new THREE.Vector3(0, 0.92, 0), color: new THREE.Color(1, 0.96, 0.9), intensity: 0.75, decay: 0.35 },
    { position: new THREE.Vector3(BACK_X - 0.25, CEILING_Y - 0.18, 2.25), color: new THREE.Color(1, 0.68, 0.36), intensity: 0.55, decay: 1.4 },
    { position: new THREE.Vector3(BACK_X - 0.25, CEILING_Y - 0.18, -2.25), color: new THREE.Color(1, 0.68, 0.36), intensity: 0.55, decay: 1.4 },
    { position: new THREE.Vector3(BACK_X - 0.2, FLOOR_Y + 2.35, 0), color: new THREE.Color(1, 0.82, 0.62), intensity: 0.28, decay: 0.8 }
  ];
  group.updateMatrixWorld(true);
  bakeVertexLighting(group, lights);

  return group;
}

export function createStudioFixture() {
  const group = new THREE.Group();
  group.name = 'studio-overhead-fixture';
  const length = 1.98;
  const width = 0.43;
  const y = 0.92;
  const housing = material(0x292c30, 0.42, { metalness: 0.45 });
  const body = box('fixture-body', [length + 0.08, 0.07, width + 0.08], [0, y + 0.055, 0], housing);
  body.castShadow = false;
  group.add(body);

  const diffuser = new THREE.MeshStandardMaterial({
    color: 0xfff7e8,
    emissive: 0xfff1d8,
    emissiveIntensity: 1.7,
    roughness: 0.4
  });
  const panelCount = 3;
  const gap = 0.018;
  const panelLength = (length - gap * (panelCount - 1)) / panelCount;
  for (let i = 0; i < panelCount; i += 1) {
    const panel = box(
      'fixture-light-panel',
      [panelLength, 0.012, width],
      [-length / 2 + panelLength / 2 + i * (panelLength + gap), y + 0.008, 0],
      diffuser
    );
    panel.castShadow = false;
    panel.userData.skipBake = true;
    group.add(panel);
  }

  // Rounded outer frame suggested by beveled edge strips.
  const rimMaterial = material(0x303438, 0.28, { metalness: 0.7 });
  group.add(box('fixture-rim-long-a', [length + 0.1, 0.035, 0.035], [0, y + 0.01, width / 2 + 0.035], rimMaterial));
  group.add(box('fixture-rim-long-b', [length + 0.1, 0.035, 0.035], [0, y + 0.01, -width / 2 - 0.035], rimMaterial));
  group.add(box('fixture-rim-short-a', [0.035, 0.035, width + 0.1], [length / 2 + 0.035, y + 0.01, 0], rimMaterial));
  group.add(box('fixture-rim-short-b', [0.035, 0.035, width + 0.1], [-length / 2 - 0.035, y + 0.01, 0], rimMaterial));

  for (const x of [-0.68, 0.68]) {
    const rodHeight = CEILING_Y - (y + 0.09);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, rodHeight, 8), darkCable());
    rod.position.set(x, y + 0.09 + rodHeight / 2, 0);
    rod.name = 'fixture-suspension';
    group.add(rod);
  }
  return group;
}

function darkCable() {
  return material(0x111214, 0.5, { metalness: 0.3 });
}

export const STUDIO_LAYOUT = { FLOOR_Y, BACK_X, CEILING_Y };
