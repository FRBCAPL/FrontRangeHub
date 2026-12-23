/**
 * Hero Table No. 1 — Championship Edition
 * Reusable physical dimension specification.
 *
 * Internal unit: meters.
 * Source values are kept in inches or millimeters beside the converted values.
 *
 * Regulation values follow the WPA Recommended Equipment Specifications
 * (effective November 2001):
 * https://wpapool.com/wp-content/uploads/2024/01/RECOMMENDED-EQUIPMENT-SPECIFICATIONS.pdf
 *
 * Values marked "design choice" are artistic or engineering choices for this
 * original table. This model is not a claim of formal equipment certification.
 */

export const INCH = 0.0254;
export const MM = 0.001;

export const inch = (value) => value * INCH;
export const mm = (value) => value * MM;

export const DIMENSIONS = Object.freeze({
  units: {
    internal: 'meters',
    inchToMeter: INCH,
    millimeterToMeter: MM
  },

  playingSurface: {
    lengthIn: 100,
    widthIn: 50,
    heightIn: 30,
    length: inch(100),
    width: inch(50),
    height: inch(30),
    source: 'WPA §5 playing surface, 9 foot: 100 × 50 in. WPA §2 bed height 29¼–31 in; 30 in is a design choice within that range.',
    convention: 'Playing length and width are measured between opposing cushion noses.'
  },

  ball: {
    diameterIn: 2.25,
    diameter: inch(2.25),
    radius: inch(2.25) / 2,
    source: 'WPA §16: 2¼ in ± 0.005 in, cast phenolic resin.'
  },

  cushion: {
    noseHeightIn: 1.42875,
    noseHeight: inch(1.42875),
    noseHeightFractionOfBall: 0.635,
    widthIn: 1.9375,
    width: inch(1.9375),
    source: 'WPA §7: nose height 63½% of ball diameter. Cloth-covered cushion width 1⅞–2 in from featherstrip to nose; 1.9375 in is a design choice.',
    profile: 'Design choice approximating a K-66 pool cushion: rounded nose, upper slope toward the rail, and relieved underside.'
  },

  rail: {
    widthIncludingCushionIn: 6,
    widthIncludingCushion: inch(6),
    capHeightAboveClothIn: 1.75,
    capHeightAboveCloth: inch(1.75),
    capThicknessIn: 0.85,
    capThickness: inch(0.85),
    overallLengthIn: 112,
    overallWidthIn: 62,
    overallLength: inch(112),
    overallWidth: inch(62),
    source: 'WPA §6: rail width 4–7½ in including cushions; 6 in is a design choice. Overall envelope follows from playing surface plus rail width.'
  },

  pockets: {
    cornerMouthIn: 4.5,
    sideMouthIn: 5,
    cornerMouth: inch(4.5),
    sideMouth: inch(5),
    cornerCutAngleDeg: 142,
    sideCutAngleDeg: 104,
    cornerShelfIn: 1.75,
    sideShelfIn: 0.25,
    cornerShelf: inch(1.75),
    sideShelf: inch(0.25),
    backDraftDeg: 13,
    facingThicknessIn: 0.125,
    facingThickness: inch(0.125),
    slateThicknessIn: 1,
    slateThickness: inch(1),
    slateBevelIn: 0.1875,
    slateBevel: inch(0.1875),
    source: 'WPA §9.',
    conventions: {
      mouth: 'Measured between opposing cushion-nose points where the direction changes into the pocket, from pointed lip to pointed lip.',
      cutAngle: 'Horizontal angle between the straight cushion nose and the pocket facing on each side of the entrance. Corner 142° ±1°, side 104° ±1°.',
      shelf: 'Measured from the midpoint of the mouth line, where the cushion nose changes direction, to the vertical cut of the slate pocket opening. Includes the bevel.',
      backDraft: 'Vertical pocket angle, 12°–15°. Modeled as the pocket facing leaning outward toward its lower edge.'
    }
  },

  sights: {
    count: 18,
    intervalIn: 12.5,
    interval: inch(12.5),
    setbackFromNoseIn: 3.6875,
    setbackFromNose: inch(3.6875),
    lengthIn: 1.125,
    widthIn: 0.5,
    length: inch(1.125),
    width: inch(0.5),
    source: 'WPA §6: 18 sights; 12½ in sight to sight on a 9-foot table; center 3 11/16 in from cushion nose. Diamond size within 1 × 7/16 to 1¼ × 5/8 in.',
    layout: 'Six sights on each long rail, omitting the position at the side-pocket center. Three sights on each short rail.'
  },

  cue: {
    lengthIn: 58,
    length: inch(58),
    tipDiameterMm: 12.75,
    tipDiameter: mm(12.75),
    tipThicknessMm: 7.5,
    tipThickness: mm(7.5),
    tipCrownMm: 0.7,
    tipCrown: mm(0.7),
    ferruleLengthIn: 0.85,
    ferruleLength: inch(0.85),
    shaftLengthIn: 29,
    shaftLength: inch(29),
    shaftDiameterAtJointIn: 0.84,
    shaftDiameterAtJoint: inch(0.84),
    jointCollarDiameterIn: 0.86,
    jointCollarDiameter: inch(0.86),
    buttDiameterAtBumperIn: 1.2,
    buttDiameterAtBumper: inch(1.2),
    wrapLengthIn: 11.5,
    wrapLength: inch(11.5),
    bumperLengthIn: 0.45,
    bumperLength: inch(0.45),
    source: 'Length 58 in and tip 12.75 mm are the approved prototype choices. WPA §17 requires length at least 40 in and tip no wider than 14 mm. Remaining cue construction dimensions are design choices for an original maple-shaft playing cue.'
  },

  cabinet: {
    apronHeightIn: 5.5,
    apronHeight: inch(5.5),
    legInsetIn: 5,
    legInset: inch(5),
    note: 'Cabinet, apron, and leg dimensions are design choices for the original Championship Edition.'
  },

  fixture: {
    lengthIn: 78,
    widthIn: 16,
    length: inch(78),
    width: inch(16),
    undersideAboveClothIn: 36,
    undersideAboveCloth: inch(36),
    note: 'Design choice for a broad suspended rectangular tournament fixture.'
  }
});

export function dimensionReport() {
  const d = DIMENSIONS;
  return [
    ['Playing surface length', `${d.playingSurface.lengthIn} in`, d.playingSurface.length],
    ['Playing surface width', `${d.playingSurface.widthIn} in`, d.playingSurface.width],
    ['Playing surface height', `${d.playingSurface.heightIn} in`, d.playingSurface.height],
    ['Ball diameter', `${d.ball.diameterIn} in`, d.ball.diameter],
    ['Cushion nose height', `${d.cushion.noseHeightIn} in`, d.cushion.noseHeight],
    ['Rail width including cushion', `${d.rail.widthIncludingCushionIn} in`, d.rail.widthIncludingCushion],
    ['Overall length', `${d.rail.overallLengthIn} in`, d.rail.overallLength],
    ['Overall width', `${d.rail.overallWidthIn} in`, d.rail.overallWidth],
    ['Corner pocket mouth', `${d.pockets.cornerMouthIn} in`, d.pockets.cornerMouth],
    ['Side pocket mouth', `${d.pockets.sideMouthIn} in`, d.pockets.sideMouth],
    ['Corner cut angle', `${d.pockets.cornerCutAngleDeg}°`, null],
    ['Side cut angle', `${d.pockets.sideCutAngleDeg}°`, null],
    ['Corner shelf', `${d.pockets.cornerShelfIn} in`, d.pockets.cornerShelf],
    ['Side shelf', `${d.pockets.sideShelfIn} in`, d.pockets.sideShelf],
    ['Pocket back draft', `${d.pockets.backDraftDeg}°`, null],
    ['Sight interval', `${d.sights.intervalIn} in`, d.sights.interval],
    ['Sight setback', `${d.sights.setbackFromNoseIn} in`, d.sights.setbackFromNose],
    ['Cue length', `${d.cue.lengthIn} in`, d.cue.length],
    ['Cue tip diameter', `${d.cue.tipDiameterMm} mm`, d.cue.tipDiameter]
  ];
}
