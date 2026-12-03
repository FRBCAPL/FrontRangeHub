/**
 * Visual-only rack / lineup positions for G0–G1 ball set demo.
 * Units match table coords (BALL_R = 7.5).
 */

/** Tight triangle packing: row r has r+1 balls, apex toward −X (cue side). */
export function triangleRack(apexX, apexY, ballR) {
  // Tiny air gap so the rack isn't born overlapping (avoids explode-on-break)
  const d = ballR * 2.04;
  // Row order chosen so every number is easy to spot; 8 sits in the rack center.
  const rows = [
    [1],
    [9, 12],
    [6, 8, 14],
    [11, 3, 10, 7],
    [15, 4, 13, 5, 2]
  ];
  const places = []; // { n, x, y }
  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r];
    const y0 = apexY - ((row.length - 1) * d) / 2;
    const x = apexX + r * d * Math.cos(Math.PI / 6);
    for (let i = 0; i < row.length; i += 1) {
      places.push({ n: row[i], x, y: y0 + i * d });
    }
  }
  return places;
}

/** Two inspection rows: solids+8 and stripes, numbers face-up friendly. */
export function inspectionLineup(centerX, centerY, ballR) {
  const d = ballR * 2.35;
  const places = [];
  const top = [1, 2, 3, 4, 5, 6, 7, 8];
  const bot = [9, 10, 11, 12, 13, 14, 15];
  const topY = centerY - d * 0.65;
  const botY = centerY + d * 0.65;
  const topX0 = centerX - ((top.length - 1) * d) / 2;
  const botX0 = centerX - ((bot.length - 1) * d) / 2;
  for (let i = 0; i < top.length; i += 1) {
    places.push({ n: top[i], x: topX0 + i * d, y: topY });
  }
  for (let i = 0; i < bot.length; i += 1) {
    places.push({ n: bot[i], x: botX0 + i * d, y: botY });
  }
  return places;
}
