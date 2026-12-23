import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { DIMENSIONS } from '../spec/dimensions.js';

/**
 * Lighting strategy:
 * - RectAreaLight provides broad illumination and rectangular specular response.
 *   Three.js RectAreaLight does not cast shadows.
 * - A shadow-casting spot light approximates the soft shadow of the overhead fixture.
 * - Hemisphere and low fill lights keep the room and cabinet readable.
 * - Environment reflections come from a capture of the room and fixture.
 */
export function createLighting(scene, quality) {
  RectAreaLightUniformsLib.init();
  const lights = new THREE.Group();
  lights.name = 'lights';

  const fixtureY = DIMENSIONS.fixture.undersideAboveCloth;
  const area = new THREE.RectAreaLight(0xfff1dc, 5.5, DIMENSIONS.fixture.length, DIMENSIONS.fixture.width);
  area.position.set(0, fixtureY - 0.01, 0);
  area.lookAt(0, 0, 0);
  area.name = 'fixture-area-light';
  lights.add(area);

  const shadow = new THREE.SpotLight(0xfff3e2, 18, 8, Math.PI * 0.42, 0.85, 1.4);
  shadow.position.set(0, fixtureY + 0.15, 0);
  shadow.target.position.set(0, 0, 0);
  shadow.castShadow = true;
  shadow.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
  shadow.shadow.bias = -0.00015;
  shadow.shadow.normalBias = 0.002;
  shadow.shadow.radius = 6;
  shadow.shadow.camera.near = 0.2;
  shadow.shadow.camera.far = 5;
  shadow.name = 'fixture-shadow-light';
  lights.add(shadow);
  lights.add(shadow.target);

  const hemisphere = new THREE.HemisphereLight(0x8d98a8, 0x1b1714, 0.35);
  lights.add(hemisphere);

  const fill = new THREE.DirectionalLight(0xc9d3e0, 0.18);
  fill.position.set(-3, 2.5, 4);
  lights.add(fill);

  scene.add(lights);
  return {
    lights,
    area,
    shadow,
    hemisphere,
    fill,
    setShadowSize(size) {
      shadow.shadow.mapSize.set(size, size);
      if (shadow.shadow.map) {
        shadow.shadow.map.dispose();
        shadow.shadow.map = null;
      }
    }
  };
}

export function createEnvironment(renderer, sourceScene) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(sourceScene, 0.015, 0.1, 30);
  pmrem.dispose();
  return target;
}
