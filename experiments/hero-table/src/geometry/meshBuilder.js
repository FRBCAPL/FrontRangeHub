import * as THREE from 'three';

/** Accumulates triangles with positions, normals, and UVs. */
export class MeshBuilder {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.uvs = [];
    this.groups = [];
  }

  vertex(p, n, uv) {
    this.positions.push(p[0], p[1], p[2]);
    this.normals.push(n[0], n[1], n[2]);
    this.uvs.push(uv[0], uv[1]);
  }

  triangle(a, b, c, na, nb, nc, ua, ub, uc) {
    this.vertex(a, na, ua);
    this.vertex(b, nb, ub);
    this.vertex(c, nc, uc);
  }

  quad(a, b, c, d, na, nb, nc, nd, ua, ub, uc, ud) {
    this.triangle(a, b, c, na, nb, nc, ua, ub, uc);
    this.triangle(a, c, d, na, nc, nd, ua, uc, ud);
  }

  beginGroup(materialIndex) {
    this.groupStart = this.positions.length / 3;
    this.groupMaterial = materialIndex;
  }

  endGroup() {
    const count = this.positions.length / 3 - this.groupStart;
    if (count > 0) this.groups.push({ start: this.groupStart, count, materialIndex: this.groupMaterial });
  }

  build({ computeNormals = false } = {}) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    for (const group of this.groups) {
      geometry.addGroup(group.start, group.count, group.materialIndex);
    }
    if (computeNormals) geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

export function sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}

export function normalize3(v) {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

export function faceNormal(a, b, c) {
  return normalize3(cross(sub(b, a), sub(c, a)));
}

/** Flat-shaded triangle with UV based on planar projection scale. */
export function addFlatTriangle(builder, a, b, c, uvScale = 1) {
  const n = faceNormal(a, b, c);
  builder.triangle(
    a, b, c,
    n, n, n,
    [a[0] * uvScale, a[2] * uvScale],
    [b[0] * uvScale, b[2] * uvScale],
    [c[0] * uvScale, c[2] * uvScale]
  );
}

/**
 * Extrude a closed 2D polygon (array of [x, z]) vertically.
 * Top at yTop, bottom at yBottom. Optional holes.
 */
export function extrudePolygon(points, yTop, yBottom, { holes = [], uvScale = 1, top = true, bottom = true, sides = true } = {}) {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
  for (const hole of holes) {
    shape.holes.push(new THREE.Path(hole.map(([x, z]) => new THREE.Vector2(x, -z))));
  }
  const depth = yTop - yBottom;
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 24
  });
  // Shape lies in XY and extrusion goes along +Z. Map to XZ plane with Y up.
  geometry.rotateX(-Math.PI / 2);
  // After rotation, extrusion runs upward from y = 0.
  geometry.translate(0, yBottom, 0);
  geometry.clearGroups();

  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i += 1) {
    uv.setXY(i, position.getX(i) * uvScale, position.getZ(i) * uvScale);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Rounded rectangle outline in XZ. */
export function roundedRect(halfX, halfZ, radius, segments = 8) {
  const points = [];
  const corners = [
    [halfX - radius, halfZ - radius, 0],
    [-halfX + radius, halfZ - radius, Math.PI / 2],
    [-halfX + radius, -halfZ + radius, Math.PI],
    [halfX - radius, -halfZ + radius, Math.PI * 1.5]
  ];
  for (const [cx, cz, start] of corners) {
    for (let i = 0; i <= segments; i += 1) {
      const a = start + (i / segments) * (Math.PI / 2);
      points.push([cx + Math.cos(a) * radius, cz + Math.sin(a) * radius]);
    }
  }
  return points;
}

export function arcPoints(cx, cz, radius, startAngle, endAngle, segments) {
  const points = [];
  for (let i = 0; i <= segments; i += 1) {
    const a = startAngle + ((endAngle - startAngle) * i) / segments;
    points.push([cx + Math.cos(a) * radius, cz + Math.sin(a) * radius]);
  }
  return points;
}
