import * as T from 'three';
import { classifyObjectPath } from '../aimPathPaint.js';
import { k, radius, tableToWorld } from './roomModel.js';

const ROLE_ORDER = { quiet: 0, pocket: 1, 'primary-full': 2 };
const PATH_DASH = 7 * k;
const PATH_GAP = 5 * k;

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

function paintKey(options) {
  if (!options) return '';
  const pocket = options.ownPocket;
  return [
    options.breaking ? 1 : 0,
    options.calledBall ?? '',
    pocket?.id || '',
    (options.pockets || []).map((item) => item.id).join(',')
  ].join('|');
}

function parseColor(value, fallback = 0xffffff) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string' || value[0] !== '#') return fallback;
  const hex = value.slice(1);
  const full = hex.length === 3 ? hex.split('').map((part) => part + part).join('') : hex;
  const parsed = Number.parseInt(full, 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function roleOpacity(role) {
  if (role === 'quiet') return 0.7;
  if (role === 'pocket') return 0.8;
  return 0.92;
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

function collectObjectLayers(trajectories, options) {
  const layers = [];
  if (!trajectories) return layers;
  Object.entries(trajectories).forEach(([ballId, trajectory]) => {
    if (ballId === 'cue' || !trajectory?.points || trajectory.points.length <= 3) return;
    const role = classifyObjectPath(ballId, trajectory.points, {
      ...options,
      firstObjectId: trajectories.firstObjectId
    });
    if (role === 'hide') return;
    layers.push({ ballId, trajectory, role });
  });
  layers.sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);
  return layers;
}

function pathMarks(trajectories, layers, breaking) {
  const rings = [];
  const cuePoints = trajectories?.cue?.points || trajectories?.['cue']?.points || [];
  const hit = cuePoints.find((point, index) => index > 0 && point.collision);
  if (hit && !breaking) {
    rings.push({ x: hit.x, y: hit.y, r: 4, color: 0xffffff });
  }
  layers.forEach(({ trajectory, role }) => {
    if (role !== 'pocket' && role !== 'primary-full') return;
    const pocketed = trajectory.points.find((point) => point.pocketed);
    if (!pocketed) return;
    rings.push({ x: pocketed.x, y: pocketed.y, r: 6, color: 0x00ff00 });
  });
  return rings;
}

export function createRoomGuides(scene) {
  const root = new T.Group();
  scene.add(root);
  const cueMaterial = new T.LineBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.92 });
  const extras = new T.Group();
  root.add(extras);
  const cueLine = new T.Line(new T.BufferGeometry(), cueMaterial);
  cueLine.visible = false;
  root.add(cueLine);
  const pathLines = [];

  let lastCue = '';
  let lastPaths = '';
  let lastMarkers = '';
  let rebuilds = 0;
  let objectVisible = false;
  let pathCount = 0;

  function ensurePathLine(index) {
    while (pathLines.length <= index) {
      const material = new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
      const line = new T.Line(new T.BufferGeometry(), material);
      line.visible = false;
      root.add(line);
      pathLines.push(line);
    }
    return pathLines[index];
  }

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

  function stylePathLine(line, color, opacity, dashed) {
    const wantsDash = Boolean(dashed);
    const isDash = line.material?.isLineDashedMaterial === true;
    if (wantsDash !== isDash) {
      line.material?.dispose();
      line.material = wantsDash
        ? new T.LineDashedMaterial({
          color,
          dashSize: PATH_DASH,
          gapSize: PATH_GAP,
          transparent: true,
          opacity
        })
        : new T.LineBasicMaterial({ color, transparent: true, opacity });
    } else {
      line.material.color.setHex(color);
      line.material.opacity = opacity;
      line.material.transparent = true;
    }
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

  function hidePaths() {
    pathLines.forEach((line) => {
      line.visible = false;
    });
    objectVisible = false;
    pathCount = 0;
  }

  function update(trajectories, visible, markers, paint = null) {
    const cuePoints = visible ? (trajectories?.cue?.points || trajectories?.['cue']?.points) : null;
    lastCue = setLine(cueLine, cuePoints, lastCue);

    const layers = visible ? collectObjectLayers(trajectories, paint || {}) : [];
    const nextPaths = layers.map(({ ballId, trajectory, role }) => (
      `${ballId}:${role}:${trajectory.dashed ? 1 : 0}:${trajectory.color || ''}:${pointKey(trajectory.points)}`
    )).join('|');
    if (nextPaths !== lastPaths) {
      rebuilds += 1;
      lastPaths = nextPaths;
      layers.forEach(({ trajectory, role }, index) => {
        const line = ensurePathLine(index);
        stylePathLine(
          line,
          parseColor(trajectory.color, 0xffc433),
          roleOpacity(role),
          trajectory.dashed
        );
        writeLine(line, trajectory.points);
        if (trajectory.dashed) line.computeLineDistances();
        line.visible = true;
      });
      for (let index = layers.length; index < pathLines.length; index += 1) {
        pathLines[index].visible = false;
      }
      pathCount = layers.length;
      objectVisible = layers.length > 0;
    } else if (!visible) {
      hidePaths();
      lastPaths = '';
    }

    const marks = visible ? pathMarks(trajectories, layers, Boolean(paint?.breaking)) : [];
    const nextMarkers = `${markerKey(markers)}#${markerKey({ rings: marks })}#${paintKey(paint)}`;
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
      marks.forEach((ring) => addRing(ring.x, ring.y, ring.r, ring.color));
    }
  }

  function dispose() {
    lastCue = '';
    lastPaths = '';
    lastMarkers = '';
    update(null, false, null);
    scene.remove(root);
    cueLine.geometry.dispose();
    cueMaterial.dispose();
    pathLines.forEach((line) => {
      line.geometry.dispose();
      line.material?.dispose();
    });
  }

  return {
    update,
    dispose,
    stats: () => ({
      rebuilds,
      cueVisible: cueLine.visible,
      objectVisible,
      pathCount
    })
  };
}
