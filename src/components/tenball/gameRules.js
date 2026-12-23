import { BALL_SIZE, TABLE_WIDTH, TABLE_HEIGHT } from './constants.js';

/** Bump when rack layout, shuffle, or spot-jitter behavior changes. */
export const RACK_GENERATION_VERSION = '5.1';

export const GAME_TEN = 'tenball';
export const GAME_NINE = 'nineball';
export const GAME_EIGHT = 'eightball';
export const GAME_ONE_POCKET = 'onepocket';
export const GAME_STRAIGHT = 'straightpool';

const TEN_RULES = {
  id: GAME_TEN,
  label: '10-Ball',
  moneyBall: 10,
  ballIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  callShot: true,
  callEight: false,
  winOnBreak: false,
  pushOut: true,
  groups: false,
  onePocket: false,
  threeFoulRule: true
};

const NINE_RULES = {
  id: GAME_NINE,
  label: '9-Ball',
  moneyBall: 9,
  ballIds: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  callShot: false,
  callEight: false,
  winOnBreak: true,
  pushOut: true,
  groups: false,
  onePocket: false,
  threeFoulRule: true
};

const EIGHT_RULES = {
  id: GAME_EIGHT,
  label: '8-Ball',
  moneyBall: 8,
  ballIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  // CSI / BCA 8-Ball: call shot, groups, no push-out, no three-foul rule.
  callShot: true,
  callEight: true,
  winOnBreak: false,
  pushOut: false,
  groups: true,
  onePocket: false,
  threeFoulRule: false
};

const ONE_POCKET_RULES = {
  id: GAME_ONE_POCKET,
  label: 'One Pocket',
  moneyBall: null,
  ballIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  // CSI One Pocket §5: foot-corner scoring, no call shot, alternate break, 3-foul loss.
  callShot: false,
  callEight: false,
  winOnBreak: false,
  pushOut: false,
  groups: false,
  onePocket: true,
  threeFoulRule: true,
  raceToBalls: 8
};

const STRAIGHT_RULES = {
  id: GAME_STRAIGHT,
  label: 'Straight Pool (14.1 Continuous)',
  moneyBall: null,
  ballIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  // CSI §6: call shot, continuous points, no push-out; successive fouls ≠ game loss.
  callShot: true,
  callEight: false,
  winOnBreak: false,
  pushOut: false,
  groups: false,
  onePocket: false,
  straightPool: true,
  threeFoulRule: true,
  defaultPointsToWin: 25
};

export function getGameRules(gameType = GAME_TEN) {
  if (gameType === GAME_NINE) return NINE_RULES;
  if (gameType === GAME_EIGHT) return EIGHT_RULES;
  if (gameType === GAME_ONE_POCKET) return ONE_POCKET_RULES;
  if (gameType === GAME_STRAIGHT) return STRAIGHT_RULES;
  return TEN_RULES;
}

/** @param {(() => number)|undefined} random */
function resolveRandom(random) {
  return typeof random === 'function' ? random : Math.random;
}

function jitter(random) {
  return (resolveRandom(random)() - 0.5) * 1.5;
}

function ballAt(id, x, y, random) {
  return {
    id,
    x: x + jitter(random),
    y: y + jitter(random),
    vx: 0,
    vy: 0,
    visible: true,
    pocketed: false,
    wasPocketedBeforeShot: false,
    isMoving: false,
    rotation: 0,
    rotationSpeed: 0,
    spinX: 0,
    spinY: 0
  };
}

/** Fisher-Yates shuffle. Draw order does not depend on Array.sort. */
function shuffle(list, random) {
  const r = resolveRandom(random);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(r() * (i + 1));
    const swap = out[i];
    out[i] = out[j];
    out[j] = swap;
  }
  return out;
}

/** CSI 10-ball triangle: 1 apex, 10 center, 2 & 3 back corners, rest random. */
export function createTenBallRack(random) {
  const rackApexX = TABLE_WIDTH * 0.75;
  const rackApexY = TABLE_HEIGHT / 2;
  const s = BALL_SIZE * 0.95;
  const rackPositions = [
    { x: rackApexX, y: rackApexY },
    { x: rackApexX + s, y: rackApexY - BALL_SIZE * 0.48 },
    { x: rackApexX + s, y: rackApexY + BALL_SIZE * 0.48 },
    { x: rackApexX + 2 * s, y: rackApexY - BALL_SIZE * 0.95 },
    { x: rackApexX + 2 * s, y: rackApexY },
    { x: rackApexX + 2 * s, y: rackApexY + BALL_SIZE * 0.95 },
    { x: rackApexX + 3 * s, y: rackApexY - BALL_SIZE * 1.43 },
    { x: rackApexX + 3 * s, y: rackApexY - BALL_SIZE * 0.48 },
    { x: rackApexX + 3 * s, y: rackApexY + BALL_SIZE * 0.48 },
    { x: rackApexX + 3 * s, y: rackApexY + BALL_SIZE * 1.43 }
  ];
  const backCorners = [rackPositions[6], rackPositions[9]];
  const cornerBalls = shuffle([2, 3], random);
  const remaining = shuffle([4, 5, 6, 7, 8, 9], random);
  const remainingPositions = [
    rackPositions[1],
    rackPositions[2],
    rackPositions[3],
    rackPositions[5],
    rackPositions[7],
    rackPositions[8]
  ];

  const balls = [
    ballAt(1, rackPositions[0].x, rackPositions[0].y, random),
    ballAt(10, rackPositions[4].x, rackPositions[4].y, random),
    ballAt(cornerBalls[0], backCorners[0].x, backCorners[0].y, random),
    ballAt(cornerBalls[1], backCorners[1].x, backCorners[1].y, random)
  ];
  remaining.forEach((id, index) => {
    const position = remainingPositions[index];
    balls.push(ballAt(id, position.x, position.y, random));
  });
  return balls;
}

/** CSI 9-ball diamond: 1 apex, 9 in the middle, remaining balls random. */
export function createNineBallRack(random) {
  const rackApexX = TABLE_WIDTH * 0.75;
  const rackApexY = TABLE_HEIGHT / 2;
  const s = BALL_SIZE * 0.95;
  const spots = [
    { x: rackApexX, y: rackApexY },
    { x: rackApexX + s, y: rackApexY - BALL_SIZE * 0.48 },
    { x: rackApexX + s, y: rackApexY + BALL_SIZE * 0.48 },
    { x: rackApexX + 2 * s, y: rackApexY - BALL_SIZE * 0.95 },
    { x: rackApexX + 2 * s, y: rackApexY },
    { x: rackApexX + 2 * s, y: rackApexY + BALL_SIZE * 0.95 },
    { x: rackApexX + 3 * s, y: rackApexY - BALL_SIZE * 0.48 },
    { x: rackApexX + 3 * s, y: rackApexY + BALL_SIZE * 0.48 },
    { x: rackApexX + 4 * s, y: rackApexY }
  ];
  const remaining = shuffle([2, 3, 4, 5, 6, 7, 8], random);
  const otherSpots = [spots[1], spots[2], spots[3], spots[5], spots[6], spots[7], spots[8]];
  const balls = [
    ballAt(1, spots[0].x, spots[0].y, random),
    ballAt(9, spots[4].x, spots[4].y, random)
  ];
  remaining.forEach((id, index) => {
    const position = otherSpots[index];
    balls.push(ballAt(id, position.x, position.y, random));
  });
  return balls;
}

/**
 * CSI / BCA 8-ball triangle: 15 balls, 8 in the center of the rack,
 * one back corner solid and the other stripe, remaining balls random.
 */
export function createEightBallRack(random) {
  const rackApexX = TABLE_WIDTH * 0.75;
  const rackApexY = TABLE_HEIGHT / 2;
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
  // 5-row triangle: index 4 is rack center (8-ball); 10 and 14 are back corners.
  const eightSpot = spots[4];
  const cornerSpots = [spots[10], spots[14]];
  const solids = shuffle([1, 2, 3, 4, 5, 6, 7], random);
  const stripes = shuffle([9, 10, 11, 12, 13, 14, 15], random);
  const cornerSolid = solids.pop();
  const cornerStripe = stripes.pop();
  const remaining = shuffle([...solids, ...stripes], random);
  const remainingSpots = spots.filter((_, index) => ![0, 4, 10, 14].includes(index));

  const balls = [
    ballAt(remaining.pop(), spots[0].x, spots[0].y, random),
    ballAt(8, eightSpot.x, eightSpot.y, random),
    ballAt(cornerSolid, cornerSpots[0].x, cornerSpots[0].y, random),
    ballAt(cornerStripe, cornerSpots[1].x, cornerSpots[1].y, random)
  ];
  remaining.forEach((id, index) => {
    const position = remainingSpots[index];
    balls.push(ballAt(id, position.x, position.y, random));
  });
  return balls;
}

/**
 * CSI One Pocket triangle: apex on the foot spot, all fifteen balls random.
 */
export function createOnePocketRack(random) {
  const rackApexX = TABLE_WIDTH * 0.75;
  const rackApexY = TABLE_HEIGHT / 2;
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
  const ids = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], random);
  return ids.map((id, index) => ballAt(id, spots[index].x, spots[index].y, random));
}

/**
 * CSI 6-2 opening rack: apex on foot spot; rear corners 1 (breaker's right) and 5 (left);
 * remaining balls random. Breaker faces +x → right = larger y.
 */
export function createStraightPoolRack(random) {
  const rackApexX = TABLE_WIDTH * 0.75;
  const rackApexY = TABLE_HEIGHT / 2;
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
  // Back corners: index 10 = breaker left (5), index 14 = breaker right (1).
  const leftBack = spots[10];
  const rightBack = spots[14];
  const remainingIds = shuffle([2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], random);
  const remainingSpots = spots.filter((_, index) => ![10, 14].includes(index));
  const balls = [
    ballAt(5, leftBack.x, leftBack.y, random),
    ballAt(1, rightBack.x, rightBack.y, random)
  ];
  remainingIds.forEach((id, index) => {
    const position = remainingSpots[index];
    balls.push(ballAt(id, position.x, position.y, random));
  });
  return balls;
}

/**
 * CSI 6-8 subsequent rack: 14 balls, apex (foot spot) vacant, all random.
 * @param {number[]} ids  exactly 14 object ball ids
 */
export function createStraightPoolSubsequentRack(ids, random) {
  const list = [...(ids || [])];
  if (list.length !== 14) {
    throw new Error(`subsequent-rack-expects-14-got-${list.length}`);
  }
  const rackApexX = TABLE_WIDTH * 0.75;
  const rackApexY = TABLE_HEIGHT / 2;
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
  const bodySpots = spots.slice(1); // apex vacant
  const shuffled = shuffle(list, random);
  return shuffled.map((id, index) => ballAt(id, bodySpots[index].x, bodySpots[index].y, random));
}

/**
 * @param {string} [gameType]
 * @param {{ random?: () => number }} [opts]
 */
export function createRack(gameType = GAME_TEN, opts = {}) {
  const random = opts?.random;
  if (gameType === GAME_NINE) return createNineBallRack(random);
  if (gameType === GAME_EIGHT) return createEightBallRack(random);
  if (gameType === GAME_ONE_POCKET) return createOnePocketRack(random);
  if (gameType === GAME_STRAIGHT) return createStraightPoolRack(random);
  return createTenBallRack(random);
}

export function spotMoneyBall(balls, moneyBall, x, y) {
  return (balls || []).map((ball) => (
    ball.id === moneyBall
      ? {
          ...ball,
          pocketed: false,
          visible: true,
          x,
          y,
          vx: 0,
          vy: 0,
          isMoving: false
        }
      : ball
  ));
}
