import {
  CUSHION_BOUNCE,
  feltDrag,
  MAX_SHOT_SPEED,
  RAIL_FRICTION
} from './constants.js';

/**
 * Suggested cue power (0…1) for the shot the player is aiming.
 * The hint is a pocket pace from the two legs of the shot.
 * Computer pots still use potPower, so AI pace stays where it was tuned.
 */

const FELT_LEFT = 30;
const FELT_RIGHT = 570.77;
const FELT_TOP = 24.5;
const FELT_BOTTOM = 270.18;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** Same substeps as the live shot, so drag over each leg matches the table. */
const PACE_SUBSTEPS = 16;
/** Object-ball speed left at the pocket: enough to drop, short of a punch. */
const POCKET_ARRIVE_SPEED = 2.1;
const CUSHION_KEEP = RAIL_FRICTION * CUSHION_BOUNCE;

/** Firm enough to drop, soft enough to hold shape. `cut` is radians. Computer pots use this. */
export function potPower(cueDist, objectTravel, cut, kind) {
  const travel = cueDist + objectTravel;
  let power = 0.26 + travel / 2100 + cut * 0.07;
  if (kind === 'bank') power += 0.06;
  if (kind === 'combo') power += 0.08;
  if (kind === 'kick') power += 0.1;
  if (travel < 100 && cut < 0.28) power = Math.min(power, 0.34);
  else if (travel < 170 && cut < 0.45) power = Math.min(power, 0.42);
  else if (travel > 280) power = Math.max(power, 0.4);
  return clamp(power, 0.24, kind === 'direct' ? 0.62 : 0.66);
}

const angleDiff = (a, b) => {
  let diff = Math.abs(a - b);
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  return diff;
};

const firstBallOnRay = (origin, dirX, dirY, balls, radius) => {
  const reach = radius * 2;
  let best = null;
  let bestT = Infinity;
  balls.forEach((ball) => {
    if (!ball || ball.visible === false || ball.pocketed) return;
    const along = (ball.x - origin.x) * dirX + (ball.y - origin.y) * dirY;
    if (along <= radius) return;
    const miss = Math.hypot(
      ball.x - (origin.x + dirX * along),
      ball.y - (origin.y + dirY * along)
    );
    if (miss > reach) return;
    const hitT = along - Math.sqrt((reach * reach) - (miss * miss));
    if (hitT > radius && hitT < bestT) {
      bestT = hitT;
      best = ball;
    }
  });
  return best ? { ball: best, hitT: bestT } : null;
};

/** Cue path to the first object ball, including up to two cushions. Contact direction is the last leg. */

const nearestWall = (x, y, dx, dy, radius) => {
  const minX = FELT_LEFT + radius;
  const maxX = FELT_RIGHT - radius;
  const minY = FELT_TOP + radius;
  const maxY = FELT_BOTTOM - radius;
  let bestT = Infinity;
  let side = null;
  const consider = (t, wall) => {
    if (!(t > 1)) return;
    const px = x + dx * t;
    const py = y + dy * t;
    if (px < minX - 2 || px > maxX + 2 || py < minY - 2 || py > maxY + 2) return;
    if (t < bestT) {
      bestT = t;
      side = wall;
    }
  };
  if (dx < -1e-6) consider((minX - x) / dx, 'left');
  else if (dx > 1e-6) consider((maxX - x) / dx, 'right');
  if (dy < -1e-6) consider((minY - y) / dy, 'top');
  else if (dy > 1e-6) consider((maxY - y) / dy, 'bottom');
  return side ? { t: bestT, side } : null;
};

const traceCueToBall = (cue, aimAngle, balls, radius) => {
  let x = cue.x;
  let y = cue.y;
  let dx = Math.cos(aimAngle);
  let dy = Math.sin(aimAngle);
  let traveled = 0;
  let rails = 0;
  for (let bounce = 0; bounce < 2; bounce += 1) {
    const hit = firstBallOnRay({ x, y }, dx, dy, balls, radius);
    const wall = nearestWall(x, y, dx, dy, radius);
    if (hit && (!wall || hit.hitT + 0.5 < wall.t)) {
      return {
        ball: hit.ball,
        cueDist: traveled + hit.hitT,
        ghost: { x: x + dx * hit.hitT, y: y + dy * hit.hitT },
        rails,
        contactAngle: Math.atan2(dy, dx)
      };
    }
    if (!wall) return null;
    traveled += wall.t;
    x += dx * wall.t;
    y += dy * wall.t;
    if (wall.side === 'left' || wall.side === 'right') dx = -dx;
    else dy = -dy;
    x += dx * 0.75;
    y += dy * 0.75;
    traveled += 0.75;
    rails += 1;
  }
  return null;
};

const mirrorPockets = (pocket) => ([
  { id: pocket.id, x: pocket.x, y: 2 * FELT_TOP - pocket.y },
  { id: pocket.id, x: pocket.x, y: 2 * FELT_BOTTOM - pocket.y },
  { id: pocket.id, x: 2 * FELT_LEFT - pocket.x, y: pocket.y },
  { id: pocket.id, x: 2 * FELT_RIGHT - pocket.x, y: pocket.y }
]);

const bestAligned = (ball, sendAngle, pockets) => {
  let best = null;
  pockets.forEach((pocket) => {
    const toPocket = Math.atan2(pocket.y - ball.y, pocket.x - ball.x);
    const cutOff = angleDiff(sendAngle, toPocket);
    const travel = Math.hypot(pocket.x - ball.x, pocket.y - ball.y);
    const score = cutOff + travel / 900;
    if (!best || score < best.score) best = { pocket, cutOff, travel, score };
  });
  return best;
};

const bestBank = (ball, sendAngle, pockets) => {
  let best = null;
  pockets.forEach((pocket) => {
    mirrorPockets(pocket).forEach((virt) => {
      if (Math.hypot(virt.x - pocket.x, virt.y - pocket.y) < 40) return;
      const toVirt = Math.atan2(virt.y - ball.y, virt.x - ball.x);
      const cutOff = angleDiff(sendAngle, toVirt);
      const travel = Math.hypot(virt.x - ball.x, virt.y - ball.y);
      if (travel > 340) return;
      const score = cutOff + travel / 900;
      if (!best || score < best.score) {
        best = { pocket, cutOff, travel, score };
      }
    });
  });
  return best;
};

const hitPower = (cueDist) => clamp(0.22 + cueDist / 1400, 0.2, 0.48);

/** Speed left after rolling `distance` table pixels. */
export function speedAfterTravel(startSpeed, distance) {
  let speed = Math.max(0, Number(startSpeed) || 0);
  let traveled = 0;
  let frames = 0;
  const goal = Math.max(0, Number(distance) || 0);
  while (speed > 0.03 && traveled < goal && frames < 8000) {
    for (let step = 0; step < PACE_SUBSTEPS; step += 1) {
      traveled += speed / PACE_SUBSTEPS;
      speed *= Math.pow(feltDrag(speed), 1 / PACE_SUBSTEPS);
      if (traveled >= goal) return speed;
    }
    frames += 1;
  }
  return traveled >= goal ? speed : 0;
}

/** Launch speed that still has `arriveSpeed` left after `distance`. */
export function launchSpeedForArrival(distance, arriveSpeed) {
  const need = Math.max(0.05, Number(arriveSpeed) || 0);
  if (!(distance > 1)) return need;
  let lo = need;
  let hi = MAX_SHOT_SPEED;
  for (let i = 0; i < 16; i += 1) {
    const mid = (lo + hi) / 2;
    if (speedAfterTravel(mid, distance) >= need) hi = mid;
    else lo = mid;
  }
  return hi;
}

/**
 * Pocket pace from the cue-to-object leg and the object-to-target leg.
 * `cut` is the cue cut: incoming line versus the contact line.
 * That angle sets how much of the cue speed the object ball receives.
 */
export function pocketPacePower(cueDist, objectTravel, cut, kind = 'direct', rails = 0) {
  const cutRad = clamp(Number(cut) || 0, 0, 1.35);
  const objectNeed = launchSpeedForArrival(Math.max(0, Number(objectTravel) || 0), POCKET_ARRIVE_SPEED);
  const transfer = Math.max(0.22, Math.cos(cutRad));
  let cueAtContact = objectNeed / transfer;
  if (kind === 'bank') cueAtContact /= CUSHION_KEEP;
  if (kind === 'combo') cueAtContact *= 1.12;
  const railKeep = Math.pow(CUSHION_KEEP, Math.max(0, Math.floor(Number(rails) || 0)));
  const cueNeedAtContact = cueAtContact / Math.max(0.35, railKeep);
  const cueLaunch = launchSpeedForArrival(Math.max(0, Number(cueDist) || 0), cueNeedAtContact);
  // A little extra so a slightly soft stroke still reaches the pocket.
  const power = (cueLaunch / MAX_SHOT_SPEED) * 1.1;
  // Long cut shots need more than a straight-in cap, or the object ball dies short.
  return clamp(power, 0.16, kind === 'direct' ? 0.78 : 0.84);
}

/**
 * @returns {{ power: number, kind: string } | null}
 */
export function suggestShotPower({
  cue,
  balls,
  aimAngle,
  pockets,
  calledPocketId = null,
  ownPocketId = null,
  ballRadius = 7.5,
  isBreak = false,
  isOnePocket = false,
  isPushOut = false,
  safety = false,
  straightPool = false
} = {}) {
  if (!cue || !Number.isFinite(cue.x) || !Number.isFinite(cue.y)) return null;
  if (!Number.isFinite(aimAngle)) return null;

  if (isPushOut || safety) {
    return { power: isPushOut ? 0.22 : 0.24, kind: 'leave' };
  }
  if (isBreak) {
    const power = isOnePocket ? 0.34 : (straightPool ? 0.42 : 0.78);
    return { power, kind: 'break' };
  }

  const live = Array.isArray(balls) ? balls : [];
  const trace = traceCueToBall(cue, aimAngle, live, ballRadius);
  if (!trace) return { power: 0.3, kind: 'open' };

  const { ball, ghost, cueDist, rails, contactAngle } = trace;
  const send = Math.atan2(ball.y - ghost.y, ball.x - ghost.x);
  const shot = {
    objectId: ball.id,
    ghostX: ghost.x,
    ghostY: ghost.y,
    contactAngle: Number.isFinite(contactAngle) ? contactAngle : aimAngle,
    send,
    cueDist,
    rails
  };
  const pocketList = Array.isArray(pockets) ? pockets : [];
  if (!pocketList.length) return { power: hitPower(cueDist), kind: rails ? 'kick' : 'hit', ...shot };

  const natural = bestAligned(ball, send, pocketList);
  let chosen = natural;
  let kind = rails > 0 ? 'kick' : 'direct';
  let objectTravel = natural?.travel ?? 0;

  const intendedId = calledPocketId || (isOnePocket ? ownPocketId : null);
  if (intendedId) {
    const intended = pocketList.find((pocket) => pocket.id === intendedId);
    if (intended) {
      const toPocket = Math.atan2(intended.y - ball.y, intended.x - ball.x);
      const off = angleDiff(send, toPocket);
      if (off < 0.85) {
        chosen = { pocket: intended, cutOff: off, travel: Math.hypot(intended.x - ball.x, intended.y - ball.y) };
        objectTravel = chosen.travel;
      }
    }
  }

  const aligned = chosen && chosen.cutOff < 0.7;
  if (!aligned && rails === 0) {
    const bank = bestBank(ball, send, pocketList);
    if (bank && bank.cutOff < 0.42 && (!chosen || bank.cutOff + 0.05 < chosen.cutOff)) {
      chosen = bank;
      objectTravel = bank.travel;
      kind = 'bank';
    }
  }

  if (!chosen || chosen.cutOff > 0.9) {
    return { power: hitPower(cueDist), kind: rails > 0 ? 'kick' : 'hit', ...shot };
  }

  const toTarget = Math.atan2(chosen.pocket.y - ball.y, chosen.pocket.x - ball.x);
  // Path cut stays the object line versus the pocket, for the make check and coach labels.
  const cut = kind === 'bank'
    ? chosen.cutOff
    : angleDiff(send, toTarget);
  // Cue cut is the incoming line versus the contact line. A cut shot keeps part of
  // the cue speed, so pocket pace has to use this angle.
  const incoming = Number.isFinite(contactAngle) ? contactAngle : aimAngle;
  const cueCut = angleDiff(incoming, send);

  let power = pocketPacePower(cueDist, objectTravel, cueCut, kind, rails);
  if (isOnePocket && ownPocketId && chosen.pocket?.id === ownPocketId) {
    power = clamp(Math.min(power * 0.55, 0.36), 0.18, 0.36);
  }
  return { power, kind, cut, pocketId: chosen.pocket?.id || null, ...shot };
}

/** Short label for the make-pace hint. Pocket shots say so. */
export function formatSuggestedPowerLabel(suggestion) {
  if (!suggestion || !(Number(suggestion.power) > 0)) return '';
  const pct = Math.round(suggestion.power * 100);
  if (suggestion.kind === 'break') return `Try ${pct}% for the break`;
  if (suggestion.kind === 'leave') return `Try ${pct}% for the leave`;
  if (suggestion.kind === 'hit' || suggestion.kind === 'open') return `Try ${pct}% to reach the ball`;
  if (suggestion.leaveRaised && suggestion.nextBallId != null) {
    return `Try ${pct}% to the ${suggestion.nextBallId}`;
  }
  if (suggestion.nextBallId != null && suggestion.leaveNote === 'away') {
    return `Try ${pct}% to pocket · cue leaves the ${suggestion.nextBallId}`;
  }
  if (suggestion.nextBallId != null && suggestion.leaveNote === 'short') {
    return `Try ${pct}% to pocket · short of the ${suggestion.nextBallId}`;
  }
  if (suggestion.nextBallId != null && suggestion.leaveNote === 'blocked') {
    return `Try ${pct}% to pocket · path to the ${suggestion.nextBallId} blocked`;
  }
  if (suggestion.nextBallId != null) {
    return `Try ${pct}% to pocket · next ${suggestion.nextBallId}`;
  }
  return `Try ${pct}% to pocket`;
}
