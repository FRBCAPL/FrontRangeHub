/**
 * Ball assembly: rotating phenolic albedo + roughness
 * + world-locked specular/contact (non-rotating).
 */
import * as THREE from 'three';
import { makeBallTexture, makeRadialSpriteTexture } from './ballTextures.js';

let specularTex = null;
let contactTex = null;

function ensureSprites(renderer) {
  if (!specularTex) {
    specularTex = makeRadialSpriteTexture(0.01, 0.42, '255,252,245', renderer);
  }
  if (!contactTex) {
    contactTex = makeRadialSpriteTexture(0.04, 0.52, '0,0,0', renderer);
  }
}

/**
 * @returns {{ group: THREE.Group, mesh: THREE.Mesh, updatePresentation: Function }}
 */
export function createBall(spec, radius, renderer) {
  ensureSprites(renderer);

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

  const { map, roughnessMap } = makeBallTexture(spec, renderer);
  const isCue = spec.kind === 'cue';

  const mat = new THREE.MeshPhysicalMaterial({
    map,
    roughnessMap,
    color: 0xffffff,
    roughness: isCue ? 0.06 : 0.11,
    metalness: 0,
    // Clearcoat kept strong but not so mirror-like that black digits wash out
    clearcoat: isCue ? 0.95 : 0.82,
    clearcoatRoughness: isCue ? 0.03 : 0.055,
    reflectivity: 0.5,
    envMapIntensity: isCue ? 1.45 : 1.15,
    ior: 1.5,
    specularIntensity: 0.75,
    specularColor: new THREE.Color(0xfff8f0)
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 96, 72), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.y = radius;
  mesh.quaternion.setFromUnitVectors(
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(0, 1, 0)
  );
  group.add(mesh);

  // Tight lamp glints (world-locked)
  const specMat = new THREE.MeshBasicMaterial({
    map: specularTex,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  // Keep glints off ball center so face-up numbers stay readable
  const highlight = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 0.55, radius * 0.36),
    specMat
  );
  highlight.rotation.x = -Math.PI / 2;
  highlight.position.set(radius * 0.38, radius * 1.82, -radius * 0.28);
  highlight.renderOrder = 3;
  group.add(highlight);

  const highlight2 = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 0.22, radius * 0.16),
    specMat.clone()
  );
  highlight2.material.opacity = 0.35;
  highlight2.rotation.x = -Math.PI / 2;
  highlight2.position.set(-radius * 0.42, radius * 1.76, radius * 0.34);
  highlight2.renderOrder = 3;
  group.add(highlight2);

  // Soft limb fresnel rim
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

  return {
    group,
    mesh,
    updatePresentation(x, z, quat) {
      group.position.set(x, 0, z);
      mesh.quaternion.copy(quat);
    }
  };
}
