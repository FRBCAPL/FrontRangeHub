/**
 * G0 table — shipping Predator overhead + Front Range league logo overlay
 * (same combo Classic Canvas uses: PredatorTable.png + logo.png @ 25% opacity).
 */
import * as THREE from 'three';

/**
 * @returns {THREE.Group}
 */
export function buildTable(scene, renderer, { TABLE_W, TABLE_H }) {
  const root = new THREE.Group();
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const loader = new THREE.TextureLoader();

  // Dark room under/around the photo table
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(1400, 900),
    new THREE.MeshStandardMaterial({ color: 0x0c0e14, roughness: 0.95, metalness: 0 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(TABLE_W / 2, -18, TABLE_H / 2);
  floor.receiveShadow = true;
  root.add(floor);

  const pedestal = new THREE.Mesh(
    new THREE.BoxGeometry(TABLE_W + 10, 12, TABLE_H + 10),
    new THREE.MeshStandardMaterial({ color: 0x14110e, roughness: 0.85, metalness: 0.05 })
  );
  pedestal.position.set(TABLE_W / 2, -7, TABLE_H / 2);
  pedestal.receiveShadow = true;
  pedestal.castShadow = true;
  root.add(pedestal);

  // Predator overhead photo (rails, diamonds, pockets, cloth)
  const tableMat = new THREE.MeshBasicMaterial({
    color: 0x2a6a9a,
    toneMapped: false
  });
  const table = new THREE.Mesh(
    new THREE.PlaneGeometry(TABLE_W, TABLE_H),
    tableMat
  );
  table.rotation.x = -Math.PI / 2;
  table.position.set(TABLE_W / 2, 0.05, TABLE_H / 2);
  table.receiveShadow = true;
  root.add(table);

  loader.load(
    '/PredatorTable.png',
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = aniso;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      tableMat.map = tex;
      tableMat.color.set(0xffffff);
      tableMat.needsUpdate = true;
    },
    undefined,
    () => console.warn('[enhanced] PredatorTable.png failed to load')
  );

  // League logo — centered, same sizing/opacity as SimplePoolGame
  const logoMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
    toneMapped: false
  });
  const logoMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), logoMat);
  logoMesh.rotation.x = -Math.PI / 2;
  logoMesh.position.set(TABLE_W / 2, 0.35, TABLE_H / 2);
  logoMesh.visible = false;
  root.add(logoMesh);

  loader.load(
    '/frbcapl-table-logo.png',
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = aniso;
      tex.needsUpdate = true;
      const img = tex.image;
      const logoW = TABLE_W * 0.305;
      const logoH = logoW * (img.height / Math.max(1, img.width));
      logoMesh.geometry.dispose();
      logoMesh.geometry = new THREE.PlaneGeometry(logoW, logoH);
      logoMat.map = tex;
      logoMat.needsUpdate = true;
      logoMesh.visible = true;
    },
    undefined,
    () => console.warn('[enhanced] frbcapl-table-logo.png failed to load')
  );

  // Contact shadow discs on balls provide grounding; skip ShadowMaterial catch
  // (play path has shadow maps off — this was an extra full-table draw for nothing).

  scene.add(root);
  return root;
}
