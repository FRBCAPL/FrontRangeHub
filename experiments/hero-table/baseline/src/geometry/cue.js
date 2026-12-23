import * as THREE from 'three';
import { DIMENSIONS, inch, mm } from '../spec/dimensions.js';

/**
 * Original maple-shaft playing cue.
 * Local axis runs along +Y from the tip at y = 0 to the bumper at y = length.
 */
export function createCue(materials) {
  const cue = DIMENSIONS.cue;
  const group = new THREE.Group();
  group.name = 'playing-cue';

  const tipR = cue.tipDiameter / 2;
  const jointR = cue.shaftDiameterAtJoint / 2;
  const buttR = cue.buttDiameterAtBumper / 2;
  const length = cue.length;

  const lathe = (profile, material, name, segments = 48) => {
    const points = profile.map(([radius, y]) => new THREE.Vector2(Math.max(radius, 0.00001), y));
    const mesh = new THREE.Mesh(new THREE.LatheGeometry(points, segments), material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // Crowned leather tip.
  const crown = cue.tipCrown;
  const tipProfile = [[0, 0]];
  for (let i = 1; i <= 8; i += 1) {
    const t = i / 8;
    const radius = tipR * Math.sin(t * Math.PI * 0.5);
    const y = crown * (1 - Math.cos(t * Math.PI * 0.5));
    tipProfile.push([radius, y]);
  }
  tipProfile.push([tipR, cue.tipThickness]);
  tipProfile.push([0, cue.tipThickness]);
  lathe(tipProfile, materials.tip, 'cue-tip');

  const ferruleStart = cue.tipThickness;
  const ferruleEnd = ferruleStart + cue.ferruleLength;
  lathe([
    [0, ferruleStart],
    [tipR, ferruleStart],
    [tipR * 1.01, ferruleEnd],
    [0, ferruleEnd]
  ], materials.ferrule, 'cue-ferrule');

  const shaftEnd = cue.shaftLength;
  const shaftProfile = [[0, ferruleEnd], [tipR * 1.01, ferruleEnd]];
  const steps = 24;
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const y = ferruleEnd + (shaftEnd - ferruleEnd) * t;
    // Pro taper: nearly constant near the tip, then widening toward the joint.
    const shaped = Math.pow(t, 1.65);
    const radius = tipR * 1.01 + (jointR - tipR * 1.01) * shaped;
    shaftProfile.push([radius, y]);
  }
  shaftProfile.push([0, shaftEnd]);
  lathe(shaftProfile, materials.cueMaple, 'cue-shaft');

  const collarLength = inch(0.35);
  lathe([
    [0, shaftEnd],
    [cue.jointCollarDiameter / 2, shaftEnd],
    [cue.jointCollarDiameter / 2, shaftEnd + collarLength],
    [0, shaftEnd + collarLength]
  ], materials.joint, 'cue-joint-collar');

  const buttStart = shaftEnd + collarLength;
  const bumperStart = length - cue.bumperLength;
  const buttProfile = [[0, buttStart], [cue.jointCollarDiameter / 2, buttStart]];
  for (let i = 1; i <= 20; i += 1) {
    const t = i / 20;
    const y = buttStart + (bumperStart - buttStart) * t;
    const radius = cue.jointCollarDiameter / 2 + (buttR - cue.jointCollarDiameter / 2) * Math.pow(t, 0.8);
    buttProfile.push([radius, y]);
  }
  buttProfile.push([0, bumperStart]);
  lathe(buttProfile, materials.cueButt, 'cue-butt');

  // Wrap over the grip portion of the butt.
  const wrapEnd = bumperStart - inch(3.2);
  const wrapStart = wrapEnd - cue.wrapLength;
  const radiusAt = (y) => {
    const t = (y - buttStart) / (bumperStart - buttStart);
    return cue.jointCollarDiameter / 2 + (buttR - cue.jointCollarDiameter / 2) * Math.pow(Math.max(0, Math.min(1, t)), 0.8);
  };
  const wrapProfile = [[0, wrapStart]];
  for (let i = 0; i <= 12; i += 1) {
    const y = wrapStart + ((wrapEnd - wrapStart) * i) / 12;
    wrapProfile.push([radiusAt(y) + mm(0.35), y]);
  }
  wrapProfile.push([0, wrapEnd]);
  lathe(wrapProfile, materials.wrap, 'cue-wrap');

  // Restrained light rings beside the wrap.
  for (const y of [wrapStart - inch(0.18), wrapEnd + inch(0.12)]) {
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(radiusAt(y) + mm(0.45), radiusAt(y) + mm(0.45), inch(0.12), 48),
      materials.inlay
    );
    ring.position.y = y;
    ring.name = 'cue-inlay-ring';
    group.add(ring);
  }

  // Four slim veneer points on the forearm, lying along the butt surface.
  for (let i = 0; i < 4; i += 1) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const y = buttStart + inch(5.2);
    const pointLength = inch(4.2);
    const shape = new THREE.Shape();
    shape.moveTo(0, pointLength / 2);
    shape.lineTo(inch(0.075), -pointLength * 0.15);
    shape.lineTo(0, -pointLength / 2);
    shape.lineTo(-inch(0.075), -pointLength * 0.15);
    shape.closePath();
    const geometry = new THREE.ShapeGeometry(shape);
    const point = new THREE.Mesh(geometry, materials.inlay);
    const r = radiusAt(y) + mm(0.15);
    point.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
    point.rotation.y = Math.atan2(Math.cos(angle), Math.sin(angle));
    point.name = 'cue-butt-point';
    group.add(point);
  }

  lathe([
    [0, bumperStart],
    [buttR, bumperStart],
    [buttR * 0.96, length - inch(0.08)],
    [buttR * 0.7, length],
    [0, length]
  ], materials.bumper, 'cue-bumper');

  group.userData.length = length;
  return group;
}

/** Orient cue so its tip points along a direction, with the tip at `tipPosition`. */
export function placeCue(cue, tipPosition, direction, elevationRad = 0) {
  const dir = direction.clone().normalize();
  // Lift the butt by elevation.
  const horizontal = new THREE.Vector3(dir.x, 0, dir.z).normalize();
  const axis = horizontal.multiplyScalar(Math.cos(elevationRad));
  axis.y = Math.sin(elevationRad);
  // Cue local +Y goes from tip toward butt, opposite the shot direction.
  const buttDirection = axis.clone().negate();
  cue.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), buttDirection.normalize());
  cue.position.copy(tipPosition);
}
