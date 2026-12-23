/**
 * Straight Pool (14.1 Continuous) — pure helpers.
 * CSI Official Rules §6 (edition official_rules_of_csi__08122025.pdf).
 * See architecture/CSI_14_1_RULES_REF.md.
 */
import {
  BALL_RADIUS,
  BALL_SIZE,
  FOOT_SPOT_X,
  FOOT_SPOT_Y,
  KITCHEN_LEFT,
  KITCHEN_RIGHT,
  KITCHEN_TOP,
  KITCHEN_BOTTOM,
  TABLE_WIDTH,
  TABLE_HEIGHT
} from '../constants.js';

export const STRAIGHT_POOL_RULES_VERSION = '7.0';
export const DEFAULT_POINTS_TO_WIN = 25;
export const POINTS_TO_WIN_PRESETS = Object.freeze([25, 50, 75, 100, 150]);

/** Head spot ≈ head-string center; center spot = table center. */
export const HEAD_SPOT_X = KITCHEN_RIGHT;
export const HEAD_SPOT_Y = TABLE_HEIGHT / 2;
export const CENTER_SPOT_X = TABLE_WIDTH / 2;
export const CENTER_SPOT_Y = TABLE_HEIGHT / 2;

export const CUE_ZONE = Object.freeze({
  IN_RACK: 'in_rack',
  BLOCKING_HEAD: 'blocking_head',
  ELSEWHERE: 'elsewhere'
});

export const FIFTEENTH_ZONE = Object.freeze({
  IN_RACK: 'in_rack',
  POCKETED: 'pocketed',
  IN_KITCHEN: 'in_kitchen',
  BLOCKING_HEAD: 'blocking_head',
  ELSEWHERE: 'elsewhere'
});

export const PLACE = Object.freeze({
  STAY: 'stay',
  FOOT: 'foot',
  HEAD: 'head',
  CENTER: 'center',
  KITCHEN: 'kitchen'
});

/**
 * @param {number} value
 * @returns {number}
 */
export function normalizePointsToWin(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) return DEFAULT_POINTS_TO_WIN;
  return Math.min(n, 9999);
}

/**
 * Empty discipline bag.
 * @param {object} [partial]
 */
export function emptyStraightBag(partial = {}) {
  return {
    pointsToWin: normalizePointsToWin(partial.pointsToWin ?? DEFAULT_POINTS_TO_WIN),
    /** Balls pocketed and scored in the current physical rack (CSI 6-12 rack tally). */
    rackTally: { 1: 0, 2: 0, ...(partial.rackTally || {}) },
    /** Current inning run for the shooter (resets on inning end). */
    currentRun: Number(partial.currentRun) || 0,
    highRun: { 1: 0, 2: 0, ...(partial.highRun || {}) },
    /** Object ball ids currently pocketed awaiting subsequent rack (legal scores). */
    pocketedAwaitingRerack: [...(partial.pocketedAwaitingRerack || [])],
    /** Remaining live object count helper seed (optional). */
    ballsOnTable: partial.ballsOnTable ?? 15,
    safetyCalled: Boolean(partial.safetyCalled),
    openingBreakPending: partial.openingBreakPending !== false,
    /** After 6-18 / stalemate, next stroke must meet opening break. */
    requiresOpeningBreak: Boolean(partial.requiresOpeningBreak),
    /** Consecutive scoreless innings (both players) for stalemate heuristic. */
    scorelessInnings: Number(partial.scorelessInnings) || 0,
    stalemateAnnounced: Boolean(partial.stalemateAnnounced),
    /** Physical rack index within the continuous game (1-based). */
    physicalRackIndex: Number(partial.physicalRackIndex) || 1,
    ...partial
  };
}

export function cloneStraightBag(bag) {
  return emptyStraightBag({
    ...bag,
    rackTally: { 1: bag?.rackTally?.[1] || 0, 2: bag?.rackTally?.[2] || 0 },
    highRun: { 1: bag?.highRun?.[1] || 0, 2: bag?.highRun?.[2] || 0 },
    pocketedAwaitingRerack: [...(bag?.pocketedAwaitingRerack || [])]
  });
}

/**
 * Triangle rack spots (apex on foot spot). Same geometry as 8-ball / One Pocket.
 * @returns {{x:number,y:number}[]}
 */
export function straightPoolRackSpots() {
  const rackApexX = FOOT_SPOT_X;
  const rackApexY = FOOT_SPOT_Y;
  const s = BALL_SIZE * 0.95;
  const spots = [];
  for (let row = 0; row < 5; row += 1) {
    for (let col = 0; col <= row; col += 1) {
      spots.push({
        x: rackApexX + row * s,
        y: rackApexY - row * BALL_SIZE * 0.48 + col * BALL_SIZE * 0.95
      });
    }
  }
  return spots;
}

/** Approximate triangle footprint for interference tests. */
export function rackInterferenceRadius() {
  return BALL_SIZE * 0.95 * 4 + BALL_RADIUS * 2.2;
}

export function pointInKitchen(x, y) {
  return x >= KITCHEN_LEFT - 0.5
    && x <= KITCHEN_RIGHT + 0.5
    && y >= KITCHEN_TOP - 0.5
    && y <= KITCHEN_BOTTOM + 0.5;
}

export function pointNearSpot(x, y, sx, sy, tol = BALL_RADIUS * 2.2) {
  return Math.hypot(x - sx, y - sy) <= tol;
}

export function pointInRackArea(x, y) {
  const spots = straightPoolRackSpots();
  // Bounding pad around triangle hull.
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const s of spots) {
    minX = Math.min(minX, s.x);
    maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y);
    maxY = Math.max(maxY, s.y);
  }
  const pad = BALL_RADIUS * 1.35;
  return x >= minX - pad && x <= maxX + pad && y >= minY - pad && y <= maxY + pad;
}

/**
 * CSI 6-3 opening break: called pocket OR cue cushion after contact + ≥2 object cushions.
 * @param {object} args
 */
export function meetsOpeningBreakRequirement({
  contactMade,
  cueRailAfterContact,
  objectCushionIds,
  calledBallPocketed
}) {
  if (calledBallPocketed) return true;
  const objCount = Array.isArray(objectCushionIds)
    ? new Set(objectCushionIds.filter((id) => typeof id === 'number')).size
    : 0;
  return Boolean(contactMade) && Boolean(cueRailAfterContact) && objCount >= 2;
}

/**
 * @param {object} args
 * @returns {boolean}
 */
export function calledBallLegallyPocketed({ call, pocketed }) {
  const ballId = call?.ballId;
  const pocketId = call?.pocketId;
  if (ballId == null || !pocketId) return false;
  return (pocketed || []).some(
    (p) => p.id === ballId && (p.pocketId == null || p.pocketId === pocketId)
  );
}

/**
 * Classify cue location for Figure 6-2.
 */
export function classifyCueZone(cue, fifteenthBlocksHead = false) {
  if (!cue || cue.visible === false) return CUE_ZONE.IN_RACK; // treated with pocketed paths separately
  if (pointInRackArea(cue.x, cue.y)) return CUE_ZONE.IN_RACK;
  if (pointNearSpot(cue.x, cue.y, HEAD_SPOT_X, HEAD_SPOT_Y) || fifteenthBlocksHead) {
    // Blocking head spot: cue itself on/near head spot.
    if (pointNearSpot(cue.x, cue.y, HEAD_SPOT_X, HEAD_SPOT_Y)) return CUE_ZONE.BLOCKING_HEAD;
  }
  return CUE_ZONE.ELSEWHERE;
}

/**
 * Classify 15th ball for Figure 6-2.
 */
export function classifyFifteenthZone(ball) {
  if (!ball || ball.pocketed || ball.visible === false) return FIFTEENTH_ZONE.POCKETED;
  if (pointInRackArea(ball.x, ball.y)) return FIFTEENTH_ZONE.IN_RACK;
  if (pointNearSpot(ball.x, ball.y, HEAD_SPOT_X, HEAD_SPOT_Y)) return FIFTEENTH_ZONE.BLOCKING_HEAD;
  if (pointInKitchen(ball.x, ball.y)) return FIFTEENTH_ZONE.IN_KITCHEN;
  return FIFTEENTH_ZONE.ELSEWHERE;
}

/**
 * CSI Figure 6-2 placement resolution.
 * @returns {{ cue: string, fifteenth: string, fullFifteenRack: boolean }}
 */
export function resolveSubsequentRackPlacement(cueZone, fifteenthZone) {
  const fullFifteenRack = fifteenthZone === FIFTEENTH_ZONE.POCKETED;

  // Row: 15th in rack
  if (fifteenthZone === FIFTEENTH_ZONE.IN_RACK) {
    if (cueZone === CUE_ZONE.IN_RACK) {
      return { cue: PLACE.KITCHEN, fifteenth: PLACE.FOOT, fullFifteenRack: true };
    }
    if (cueZone === CUE_ZONE.BLOCKING_HEAD) {
      return { cue: PLACE.STAY, fifteenth: PLACE.CENTER, fullFifteenRack };
    }
    return { cue: PLACE.STAY, fifteenth: PLACE.HEAD, fullFifteenRack };
  }

  // Row: pocketed
  if (fifteenthZone === FIFTEENTH_ZONE.POCKETED) {
    if (cueZone === CUE_ZONE.IN_RACK) {
      return { cue: PLACE.KITCHEN, fifteenth: PLACE.FOOT, fullFifteenRack: true };
    }
    return { cue: PLACE.STAY, fifteenth: PLACE.FOOT, fullFifteenRack: true };
  }

  // Row: in kitchen (not head spot)
  if (fifteenthZone === FIFTEENTH_ZONE.IN_KITCHEN) {
    if (cueZone === CUE_ZONE.IN_RACK) {
      return { cue: PLACE.HEAD, fifteenth: PLACE.STAY, fullFifteenRack };
    }
    return { cue: PLACE.STAY, fifteenth: PLACE.STAY, fullFifteenRack };
  }

  // Row: blocking head spot
  if (fifteenthZone === FIFTEENTH_ZONE.BLOCKING_HEAD) {
    if (cueZone === CUE_ZONE.IN_RACK) {
      return { cue: PLACE.CENTER, fifteenth: PLACE.STAY, fullFifteenRack };
    }
    return { cue: PLACE.STAY, fifteenth: PLACE.STAY, fullFifteenRack };
  }

  // Row: elsewhere
  if (cueZone === CUE_ZONE.IN_RACK) {
    return { cue: PLACE.KITCHEN, fifteenth: PLACE.STAY, fullFifteenRack };
  }
  return { cue: PLACE.STAY, fifteenth: PLACE.STAY, fullFifteenRack };
}

/**
 * Live object balls still on the table.
 */
export function liveObjectBalls(balls) {
  return (balls || []).filter((b) => b && b.visible !== false && !b.pocketed);
}

/**
 * After this stroke's legal pockets, how many object balls remain on the table?
 */
export function remainingObjectsAfterStroke(balls, pocketedObjectIds) {
  const pocketed = new Set(pocketedObjectIds || []);
  return liveObjectBalls(balls).filter((b) => !pocketed.has(b.id)).length;
}

/**
 * Points scored on a legal stroke (called + extras). Safety scores 0.
 */
export function legalStrokePoints({ call, pocketed, safetyCalled }) {
  if (safetyCalled) return { points: 0, scoredIds: [] };
  const ids = (pocketed || [])
    .filter((p) => typeof p.id === 'number')
    .map((p) => p.id);
  if (!ids.length) return { points: 0, scoredIds: [] };
  const calledOk = calledBallLegallyPocketed({ call, pocketed });
  if (!calledOk) return { points: 0, scoredIds: [] };
  return { points: ids.length, scoredIds: ids };
}

export function hasReachedPointsToWin(scores, pointsToWin) {
  const need = normalizePointsToWin(pointsToWin);
  if ((scores?.[1] || 0) >= need) return 1;
  if ((scores?.[2] || 0) >= need) return 2;
  return null;
}

export function updateHighRun(highRun, shooter, currentRun) {
  const next = { 1: highRun?.[1] || 0, 2: highRun?.[2] || 0 };
  next[shooter] = Math.max(next[shooter], currentRun);
  return next;
}

export function spotCoords(place) {
  if (place === PLACE.FOOT) return { x: FOOT_SPOT_X, y: FOOT_SPOT_Y };
  if (place === PLACE.HEAD) return { x: HEAD_SPOT_X, y: HEAD_SPOT_Y };
  if (place === PLACE.CENTER) return { x: CENTER_SPOT_X, y: CENTER_SPOT_Y };
  if (place === PLACE.KITCHEN) return { x: (KITCHEN_LEFT + KITCHEN_RIGHT) / 2, y: HEAD_SPOT_Y };
  return null;
}
