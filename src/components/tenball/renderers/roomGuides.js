import * as T from 'three';
import { radius, tableToWorld } from './roomModel.js';

function pointKey(points) {
  if (!points || points.length < 2) return '';
  return points.map((point) => `${Number(point.x).toFixed(3)},${Number(point.y).toFixed(3)}`).join(';');
}

function markerKey(markers) {
  if (!markers) return '';
  const rings = (markers.rings || [])
    .map((ring) => `${ring.x},${ring.y},${ring.r},${ring.color},${ring.dashed ? 1 : 0}`)
    .join('|');
  const kitchen = markers.kitchen
    ? `${markers.kitchen.left},${markers.kitchen.right},${markers.kitchen.top},${markers.kitchen.bottom}`
    : '';
  return `${kitchen}#${rings}`;
}

function writeLine(line, points) {
  const positions = new Float32Array(points.length * 3);
  points.forEach((point, index) => {
    const world = tableToWorld(point.x, point.y, radius + 0.004);
    positions[index * 3] = world.x;
    positions[index * 3 + 1] = world.y;
    positions[index * 3 + 2] = world.z;
  });
  const geometry = line.geometry;
  const current = geometry.getAttribute('position');
  if (!current || current.count !== points.length) {
    geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  } else {
    current.array.set(positions);
    current.needsUpdate = true;
  }
  geometry.setDrawRange(0, points.length);
  geometry.computeBoundingSphere();
}

export function createRoomGuides(scene) {
  const root = new T.Group();
  scene.add(root);
  const material = new T.LineBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.92 });
  const objectMaterial = new T.LineBasicMaterial({ color: 0xffc433, transparent: true, opacity: 0.9 });
  const extras = new T.Group();
  root.add(extras);
  const cueLine = new T.Line(new T.BufferGeometry(), material);
  const objectLine = new T.Line(new T.BufferGeometry(), objectMaterial);
  cueLine.visible = false;
  objectLine.visible = false;
  root.add(cueLine, objectLine);

  let lastCue = '';
  let lastObject = '';
  let lastMarkers = '';
  let rebuilds = 0;

  function setLine(line, points, previousKey) {
    const key = pointKey(points);
    if (key === previousKey) return key;
    rebuilds += 1;
    if (!points || points.length < 2) {
      line.visible = false;
      return key;
    }
    writeLine(line, points);
    line.visible = true;
    return key;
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
    const cuePoints = visible ? (trajectories?.cue?.points || trajectories?.['cue']?.points) : null;
    const objectId = visible ? trajectories?.firstObjectId : null;
    const objectPoints = objectId != null ? trajectories?.[objectId]?.points : null;
    lastCue = setLine(cueLine, cuePoints, lastCue);
    lastObject = setLine(objectLine, objectPoints, lastObject);
    const nextMarkers = markerKey(markers);
    if (nextMarkers !== lastMarkers) {
      rebuilds += 1;
      lastMarkers = nextMarkers;
      clearExtras();
      if (markers) {
        addKitchen(markers.kitchen);
        (markers.rings || []).forEach((ring) => {
          if (!ring || !Number.isFinite(ring.x) || !Number.isFinite(ring.y) || !Number.isFinite(ring.r)) return;
          addRing(ring.x, ring.y, ring.r, ring.color ?? 0x33ff66, Boolean(ring.dashed));
        });
      }
    }
  }

  function dispose() {
    lastCue = '';
    lastObject = '';
    lastMarkers = '';
    update(null, false, null);
    scene.remove(root);
    cueLine.geometry.dispose();
    objectLine.geometry.dispose();
    material.dispose();
    objectMaterial.dispose();
  }

  return {
    update,
    dispose,
    stats: () => ({ rebuilds, cueVisible: cueLine.visible, objectVisible: objectLine.visible })
  };
}
