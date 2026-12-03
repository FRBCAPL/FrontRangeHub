/**
 * Ball assembly: rotating phenolic albedo + roughness
 * + world-locked specular/contact (non-rotating).
 *
 * quality: 'play' (default for G2) is lighter; 'demo' matches G0 visuals.
 */
import * as THREE from 'three';
import { makeBallTexture, makeRadialSpriteTexture } from './ballTextures.js';

let specularTex = null;
let contactTex = null;
/** Shared sphere for play quality — do not dispose per-ball. */
let sharedPlaySphere = null;

function ensureSprites(renderer) {
  if (!specularTex) {
    specularTex = makeRadialSpriteTexture(0.01, 0.42, '255,252,245', renderer);
  }
  if (!contactTex) {
    contactTex = makeRadialSpriteTexture(0.04, 0.52, '0,0,0', renderer);
  }
}

/**
 * @param {'play'|'demo'} [quality]
 * @returns {{ group: THREE.Group, mesh: THREE.Mesh, updatePresentation: Function, sharedGeometry: boolean }}
 */
export function createBall(spec, radius, renderer, quality = 'play') {
  ensureSprites(renderer);
  const isDemo = quality === 'demo';
  const isCue = spec.kind === 'cue';

  const group = new THREE.Group();

  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2.55, radius * 2.55),
    new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      opacity: 0.38,
      depthWrite: false
    })
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.06;
  contact.renderOrder = 1;
  group.add(contact);

  const { map, roughnessMap } = makeBallTexture(spec, renderer, {
    size: isDemo ? 768 : 384
  });

  const mat = isDemo
    ? new THREE.MeshPhysicalMaterial({
      map,
      roughnessMap,
      color: 0xffffff,
      roughness: isCue ? 0.06 : 0.11,
      metalness: 0,
      clearcoat: isCue ? 0.95 : 0.82,
      clearcoatRoughness: isCue ? 0.03 : 0.055,
      reflectivity: 0.5,
      envMapIntensity: isCue ? 1.45 : 1.15,
      ior: 1.5,
      specularIntensity: 0.75,
      specularColor: new THREE.Color(0xfff8f0)
    })
    : new THREE.MeshStandardMaterial({
      map,
      roughnessMap,
      color: 0xffffff,
      roughness: isCue ? 0.08 : 0.14,
      metalness: 0,
      envMapIntensity: isCue ? 1.2 : 1.0
    });

  let sharedGeometry = false;
  let geometry;
  if (isDemo) {
    geometry = new THREE.SphereGeometry(radius, 96, 72);
  } else {
    if (!sharedPlaySphere || sharedPlaySphere.parameters?.radius !== radius) {
      sharedPlaySphere?.dispose?.();
      sharedPlaySphere = new THREE.SphereGeometry(radius, 32, 24);
    }
    geometry = sharedPlaySphere;
    sharedGeometry = true;
  }

  const mesh = new THREE.Mesh(geometry, mat);
  mesh.castShadow = isDemo;
  mesh.receiveShadow = isDemo;
  mesh.position.y = radius;
  mesh.quaternion.setFromUnitVectors(
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(0, 1, 0)
  );
  group.add(mesh);

  const specMat = new THREE.MeshBasicMaterial({
    map: specularTex,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const highlight = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 0.55, radius * 0.36),
    specMat
  );
  highlight.rotation.x = -Math.PI / 2;
  highlight.position.set(radius * 0.38, radius * 1.82, -radius * 0.28);
  highlight.renderOrder = 3;
  group.add(highlight);

  if (isDemo) {
    const highlight2 = new THREE.Mesh(
      new THREE.PlaneGeometry(radius * 0.22, radius * 0.16),
      specMat.clone()
    );
    highlight2.material.opacity = 0.35;
    highlight2.rotation.x = -Math.PI / 2;
    highlight2.position.set(-radius * 0.42, radius * 1.76, radius * 0.34);
    highlight2.renderOrder = 3;
    group.add(highlight2);

    const rim = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.012, 48, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.055,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide
      })
    );
    rim.position.y = radius;
    group.add(rim);
  }

  return {
    group,
    mesh,
    sharedGeometry,
    updatePresentation(x, z, quat) {
      group.position.set(x, 0, z);
      mesh.quaternion.copy(quat);
    }
  };
}
