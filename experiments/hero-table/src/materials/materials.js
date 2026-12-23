import * as THREE from 'three';
import { DIMENSIONS } from '../spec/dimensions.js';
import {
  createClothTextures,
  createWoodTextures,
  createFloorTextures,
  createLeatherTexture
} from './textures.js';
import { createBallTexture } from './ballTextures.js';

export const materialState = {
  ballFinish: 'standard',
  clothVariant: 'worsted',
  woodVariant: 'walnut',
  reflectionStrength: 1,
  fixtureReflection: 1
};

function addClothResponse(material) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      {
        float grazing = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
        roughnessFactor = clamp(roughnessFactor - grazing * 0.10, 0.35, 1.0);
      }`
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      {
        float grazing = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 3.0);
        outgoingLight += diffuseColor.rgb * grazing * 0.10;
      }
      #include <opaque_fragment>`
    );
  };
  material.customProgramCacheKey = () => `cloth-${materialState.clothVariant}`;
  return material;
}

/**
 * Adds a reflection of the rectangular overhead fixture.
 * The reflected view ray intersects the fixture plane, so the highlight depends
 * on the ball's position as well as the camera.
 */
function addFixtureReflection(material, fixtureUniform) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFixtureCenter = fixtureUniform.center;
    shader.uniforms.uFixtureHalf = fixtureUniform.half;
    shader.uniforms.uFixtureStrength = fixtureUniform.strength;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHeroWorldPosition;\nvarying vec3 vHeroWorldNormal;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvHeroWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvHeroWorldNormal = normalize(mat3(modelMatrix) * objectNormal);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vHeroWorldPosition;
        varying vec3 vHeroWorldNormal;
        uniform vec3 uFixtureCenter;
        uniform vec2 uFixtureHalf;
        uniform float uFixtureStrength;`)
      .replace('#include <opaque_fragment>', `
        {
          vec3 V = normalize(cameraPosition - vHeroWorldPosition);
          vec3 N = normalize(vHeroWorldNormal);
          vec3 R = reflect(-V, N);
          if (R.y > 0.001) {
            float t = (uFixtureCenter.y - vHeroWorldPosition.y) / R.y;
            vec3 hit = vHeroWorldPosition + R * t;
            vec2 d = abs(hit.xz - uFixtureCenter.xz);
            vec2 edge = smoothstep(uFixtureHalf, uFixtureHalf - vec2(0.025), d);
            float inside = edge.x * edge.y;
            // Diffuser panels: three luminous sections separated by narrow frames.
            float panel = 0.82 + 0.18 * cos(hit.x * 7.0);
            float fresnel = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
            outgoingLight += vec3(1.0, 0.96, 0.88) * inside * panel * uFixtureStrength * (0.55 + fresnel * 1.6);
          }
        }
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `ball-fixture-${materialState.ballFinish}`;
  return material;
}

export function createMaterials(renderer, { proceduralTextures = true } = {}) {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const textureRoot = new URL('../../assets/textures/', import.meta.url).href.replace(/\/?$/, '/');
  const loadImage = (file, srgb) => {
    const texture = new THREE.TextureLoader().load(`${textureRoot}${file}`);
    texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = anisotropy;
    return texture;
  };

  const clothTextures = proceduralTextures
    ? createClothTextures(1024)
    : {
      map: loadImage('cloth-color.png', true),
      roughnessMap: loadImage('cloth-roughness.png', false),
      normalMap: loadImage('cloth-normal.png', false)
    };
  for (const texture of Object.values(clothTextures)) {
    texture.anisotropy = anisotropy;
    if (!proceduralTextures) texture.repeat.set(3, 1.5);
  }

  const walnut = proceduralTextures
    ? createWoodTextures(1024, 'walnut')
    : { map: loadImage('walnut-color.png', true), roughnessMap: loadImage('walnut-roughness.png', false) };
  const maple = proceduralTextures
    ? createWoodTextures(512, 'maple')
    : { map: loadImage('maple-color.png', true), roughnessMap: loadImage('maple-roughness.png', false) };
  const buttWood = proceduralTextures
    ? createWoodTextures(512, 'butt')
    : { map: loadImage('butt-wood-color.png', true), roughnessMap: loadImage('butt-wood-roughness.png', false) };
  const floorMap = proceduralTextures ? createFloorTextures(512) : null;
  const leather = proceduralTextures ? createLeatherTexture(256) : null;

  const cloth = new THREE.MeshStandardMaterial({
    map: clothTextures.map,
    roughnessMap: clothTextures.roughnessMap,
    normalMap: clothTextures.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughness: 0.92,
    metalness: 0,
    color: 0xffffff,
    sheen: 0
  });
  cloth.name = 'tournament-cloth';
  void addClothResponse;

  const cushionCloth = cloth.clone();
  cushionCloth.name = 'cushion-cloth';

  const wood = new THREE.MeshPhysicalMaterial({
    map: walnut.map,
    roughnessMap: walnut.roughnessMap,
    roughness: 0.52,
    metalness: 0,
    clearcoat: 0.12,
    clearcoatRoughness: 0.38,
    envMapIntensity: 0.45,
    color: 0xffffff
  });
  wood.name = 'rail-wood';

  const cabinet = new THREE.MeshStandardMaterial({
    color: 0x242629,
    roughness: 0.48,
    metalness: 0.05
  });
  cabinet.name = 'cabinet-charcoal';

  const metal = new THREE.MeshStandardMaterial({
    color: 0x3a3d40,
    roughness: 0.36,
    metalness: 0.75
  });

  const sight = new THREE.MeshPhysicalMaterial({
    color: 0xeee4cc,
    roughness: 0.28,
    metalness: 0,
    clearcoat: 0.4,
    clearcoatRoughness: 0.2
  });

  const liner = new THREE.MeshStandardMaterial({
    color: 0x111214,
    roughness: 0.72,
    metalness: 0,
    side: THREE.DoubleSide
  });

  const facing = new THREE.MeshStandardMaterial({
    color: 0x1b4f86,
    roughness: 0.88,
    side: THREE.DoubleSide
  });

  const casting = new THREE.MeshStandardMaterial({
    color: 0x17191b,
    roughness: 0.42,
    metalness: 0.25
  });

  const fixtureUniform = {
    center: { value: new THREE.Vector3(0, DIMENSIONS.fixture.undersideAboveCloth, 0) },
    half: { value: new THREE.Vector2(DIMENSIONS.fixture.length / 2, DIMENSIONS.fixture.width / 2) },
    strength: { value: 0.85 }
  };

  const ballGeometry = new THREE.SphereGeometry(DIMENSIONS.ball.radius, 96, 64);
  const balls = new Map();
  const ids = ['cue', ...Array.from({ length: 15 }, (_, i) => i + 1)];
  for (const id of ids) {
    const textures = proceduralTextures
      ? createBallTexture(id, 1024)
      : { map: null, roughnessMap: null };
    if (textures.map) textures.map.anisotropy = anisotropy;
    const material = new THREE.MeshPhysicalMaterial({
      map: textures.map,
      roughnessMap: textures.roughnessMap,
      roughness: 0.16,
      metalness: 0,
      clearcoat: 0,
      ior: 1.52,
      specularIntensity: 0.9,
      envMapIntensity: 1.0
    });
    if (materialState.fixtureReflection >= 0 && window.__heroUseFixtureShader !== false) {
      addFixtureReflection(material, fixtureUniform);
    }
    material.name = `ball-${id}`;
    balls.set(String(id), material);
  }

  const cueMaple = new THREE.MeshPhysicalMaterial({
    map: maple.map,
    roughnessMap: maple.roughnessMap,
    roughness: 0.3,
    clearcoat: 0.45,
    clearcoatRoughness: 0.18
  });
  const cueButt = new THREE.MeshPhysicalMaterial({
    map: buttWood.map,
    roughnessMap: buttWood.roughnessMap,
    roughness: 0.32,
    clearcoat: 0.5,
    clearcoatRoughness: 0.16
  });
  const ferrule = new THREE.MeshPhysicalMaterial({
    color: 0xf3f0e8,
    roughness: 0.22,
    clearcoat: 0.5,
    clearcoatRoughness: 0.12
  });
  const tip = new THREE.MeshStandardMaterial({
    map: leather,
    roughness: 0.82,
    color: 0xffffff
  });
  const wrap = new THREE.MeshStandardMaterial({
    color: 0x171719,
    roughness: 0.68
  });
  const joint = new THREE.MeshStandardMaterial({
    color: 0xb8bcc0,
    roughness: 0.25,
    metalness: 0.9
  });
  const inlay = new THREE.MeshStandardMaterial({
    color: 0xe8dcc0,
    roughness: 0.3
  });
  const bumper = new THREE.MeshStandardMaterial({
    color: 0x111111,
    roughness: 0.7
  });

  const floor = new THREE.MeshStandardMaterial({
    map: floorMap,
    color: floorMap ? 0xffffff : 0x242426,
    roughness: 0.82,
    metalness: 0
  });
  const wall = new THREE.MeshStandardMaterial({
    color: 0x2b2d30,
    roughness: 0.9
  });
  const fixtureHousing = new THREE.MeshStandardMaterial({
    color: 0x1c1d1f,
    roughness: 0.4,
    metalness: 0.45
  });
  const fixtureDiffuser = new THREE.MeshStandardMaterial({
    color: 0xfff4df,
    emissive: 0xfff0d6,
    emissiveIntensity: 2.4,
    roughness: 0.6
  });

  return {
    cloth,
    cushionCloth,
    wood,
    cabinet,
    metal,
    sight,
    liner,
    facing,
    casting,
    balls,
    ballGeometry,
    cueMaple,
    cueButt,
    ferrule,
    tip,
    wrap,
    joint,
    inlay,
    bumper,
    floor,
    wall,
    fixtureHousing,
    fixtureDiffuser,
    fixtureUniform,
    setBallFinish(mode) {
      materialState.ballFinish = mode;
      for (const material of balls.values()) {
        if (mode === 'clearcoat') {
          material.clearcoat = 0.55;
          material.clearcoatRoughness = 0.06;
          material.roughness = 0.2;
        } else {
          material.clearcoat = 0;
          material.roughness = 0.16;
        }
        material.needsUpdate = true;
      }
    }
  };
}
