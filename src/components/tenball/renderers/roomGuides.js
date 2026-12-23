import * as T from 'three';
import { radius, tableToWorld } from './roomModel.js';

export function createRoomGuides(scene) {
  const root = new T.Group();
  scene.add(root);
  const material = new T.LineBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.92 });
  const objectMaterial = new T.LineBasicMaterial({ color: 0xffc433, transparent: true, opacity: 0.9 });
  const extras = new T.Group();
  root.add(extras);
  let cueLine = null;
  let objectLine = null;

  function replace(current, points, lineMaterial) {
    if (current) {
      root.remove(current);
      current.geometry.dispose();
    }
    if (!points || points.length < 2) return null;
    const geometry = new T.BufferGeometry().setFromPoints(
      points.map((point) => {
        const world = tableToWorld(point.x, point.y, radius + 0.004);
        return new T.Vector3(world.x, world.y, world.z);
      })
    );
    const line = new T.Line(geometry, lineMaterial);
    root.add(line);
    return line;
  }

  function clearExtras() {
    while (extras.children.length) {
      const child = extras.children[0];
      extras.remove(child);
      child.geometry?.dispose();
      child.material?.dispose();
    }
  }

  function addRing(x, y, tableRadius, color, dashed = false) {
    const points = [];
    const steps = 48;
    for (let i = 0; i <= steps; i += 1) {
      const angle = (i / steps) * Math.PI * 2;
      const world = tableToWorld(
        x + Math.cos(angle) * tableRadius,
        y + Math.sin(angle) * tableRadius,
        radius + 0.006
      );
      points.push(new T.Vector3(world.x, world.y, world.z));
    }
    const geometry = new T.BufferGeometry().setFromPoints(points);
    const lineMaterial = dashed
      ? new T.LineDashedMaterial({ color, dashSize: 0.018, gapSize: 0.012, transparent: true, opacity: 0.92 })
      : new T.LineBasicMaterial({ color, transparent: true, opacity: 0.92 });
    const line = new T.Line(geometry, lineMaterial);
    if (dashed) line.computeLineDistances();
    extras.add(line);
  }

  function addKitchen(box) {
    if (!box) return;
    const corners = [
      [box.left, box.top],
      [box.right, box.top],
      [box.right, box.bottom],
      [box.left, box.bottom],
      [box.left, box.top]
    ].map(([x, y]) => {
      const world = tableToWorld(x, y, 0.003);
      return new T.Vector3(world.x, world.y, world.z);
    });
    const geometry = new T.BufferGeometry().setFromPoints(corners);
    const line = new T.Line(
      geometry,
      new T.LineDashedMaterial({ color: 0xff6b6b, dashSize: 0.04, gapSize: 0.02, transparent: true, opacity: 0.85 })
    );
    line.computeLineDistances();
    extras.add(line);
  }

  function update(trajectories, visible, markers) {
    if (!visible || !trajectories) {
      cueLine = replace(cueLine, null, material);
      objectLine = replace(objectLine, null, objectMaterial);
    } else {
      cueLine = replace(cueLine, trajectories.cue?.points || trajectories['cue']?.points, material);
      const objectId = trajectories.firstObjectId;
      objectLine = replace(objectLine, objectId != null ? trajectories[objectId]?.points : null, objectMaterial);
    }
    clearExtras();
    if (!markers) return;
    addKitchen(markers.kitchen);
    (markers.rings || []).forEach((ring) => {
      if (!ring || !Number.isFinite(ring.x) || !Number.isFinite(ring.y) || !Number.isFinite(ring.r)) return;
      addRing(ring.x, ring.y, ring.r, ring.color ?? 0x33ff66, Boolean(ring.dashed));
    });
  }

  function dispose() {
    update(null, false, null);
    scene.remove(root);
    material.dispose();
    objectMaterial.dispose();
  }

  return { update, dispose };
}
