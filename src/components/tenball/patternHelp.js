/**
 * Pattern help: name the next ball and raise pace only when the cue leave can reach it.
 * Pocket pace stays the floor. Straight / One Pocket stay on pocket pace.
 */
import {
  CUSHION_BOUNCE,
  HIT_FOLLOW,
  MAX_SHOT_SPEED,
  RAIL_FRICTION
} from './constants.js';
import {
  groupForBall,
  isOnEight,
  legalObjectBallIds,
  liveGroupBalls,
  tableIsOpen
} from './eightBallLogic.js';
import {
  launchSpeedForArrival,
  speedAfterTravel
} from './shotPowerSuggestion.js';

const CUSHION_KEEP = RAIL_FRICTION * CUSHION_BOUNCE;
/** Cue speed still left when it meets the next ball. */
const LEAVE_ARRIVE_SPEED = 1.35;
/** Leave must point this close to the next ball before pace can rise. cos(~42°). */
const LEAVE_ALIGN_MIN = 0.74;
const LEAVE_POWER_CAP = 0.72;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const liveBalls = (balls) => (balls || []).filter((ball) => (
  ball && ball.visible !== false && !ball.pocketed && Number.isFinite(ball.x) && Number.isFinite(ball.y)
));

const lowestLive = (balls) => {
  const live = liveBalls(balls).filter((ball) => typeof ball.id === 'number');
  if (!live.length) return null;
  return live.reduce((best, ball) => (ball.id < best.id ? ball : best));
};

/**
 * Next ball for a teaching run.
 * Rotation: lowest remaining after the ball being shot, and only if that ball is the legal lowest.
 * 8-ball: remaining group balls, or the 8. Open table waits for a call.
 */
export function identifyPatternNext({
  balls,
  aimedId,
  rotation = false,
  eightBall = false,
  groups = null,
  currentPlayer = 1,
  calledBall = null
} = {}) {
  const live = liveBalls(balls);
  const aimed = live.find((ball) => ball.id === aimedId);
  if (!aimed) return { currentId: aimedId ?? null, next: null, candidates: [], reason: 'no-aim' };

  if (rotation) {
    const lowest = lowestLive(live);
    if (!lowest || aimed.id !== lowest.id) {
      return { currentId: aimed.id, next: null, candidates: [], reason: 'must-hit-lowest' };
    }
    const rest = live
      .filter((ball) => ball.id !== aimed.id && typeof ball.id === 'number')
      .sort((a, b) => a.id - b.id);
    return {
      currentId: aimed.id,
      next: rest[0] || null,
      candidates: rest[0] ? [rest[0]] : [],
      reason: rest[0] ? 'rotation' : 'last-ball'
    };
  }

  if (!eightBall) {
    return { currentId: aimed.id, next: null, candidates: [], reason: 'unsupported' };
  }

  if (isOnEight(balls, groups, currentPlayer)) {
    if (aimed.id !== 8) {
      return { currentId: aimed.id, next: null, candidates: [], reason: 'must-hit-eight' };
    }
    return { currentId: 8, next: null, candidates: [], reason: 'game-ball' };
  }

  const legal = legalObjectBallIds(balls, groups, currentPlayer);
  if (!legal.includes(aimed.id)) {
    return { currentId: aimed.id, next: null, candidates: [], reason: 'illegal' };
  }

  if (tableIsOpen(groups)) {
    if (calledBall == null) {
      return { currentId: aimed.id, next: null, candidates: [], reason: 'open' };
    }
    const group = groupForBall(aimed.id);
    if (!group) {
      return { currentId: aimed.id, next: null, candidates: [], reason: 'open' };
    }
    const rest = liveGroupBalls(balls, group).filter((ball) => ball.id !== aimed.id);
    if (rest.length) {
      return { currentId: aimed.id, next: null, candidates: rest, reason: 'open-called' };
    }
    const eight = live.find((ball) => ball.id === 8) || null;
    return {
      currentId: aimed.id,
      next: eight,
      candidates: eight ? [eight] : [],
      reason: eight ? 'open-called' : 'last-ball'
    };
  }

  const group = groups?.[currentPlayer];
  const rest = liveGroupBalls(balls, group).filter((ball) => ball.id !== aimed.id);
  if (rest.length) {
    return { currentId: aimed.id, next: null, candidates: rest, reason: 'group' };
  }
  const eight = live.find((ball) => ball.id === 8) || null;
  return {
    currentId: aimed.id,
    next: eight,
    candidates: eight ? [eight] : [],
    reason: eight ? 'on-eight-next' : 'last-ball'
  };
}

/** Cue velocity after the object-ball hit: stun on the tangent, follow/draw on the shot line. */
export function cueLeaveAfterHit({
  power,
  cueDist,
  rails = 0,
  contactAngle,
  send,
  follow = 0
} = {}) {
  const launch = clamp(Number(power) || 0, 0, 1) * MAX_SHOT_SPEED;
  const railKeep = Math.pow(CUSHION_KEEP, Math.max(0, Math.floor(Number(rails) || 0)));
  const cueAt = speedAfterTravel(launch, Math.max(0, Number(cueDist) || 0)) * railKeep;
  const inX = Math.cos(contactAngle);
  const inY = Math.sin(contactAngle);
  const nX = Math.cos(send);
  const nY = Math.sin(send);
  const along = inX * nX + inY * nY;
  let tx = inX - along * nX;
  let ty = inY - along * nY;
  const tLen = Math.hypot(tx, ty);
  let vx = 0;
  let vy = 0;
  if (tLen > 1e-4) {
    vx += (tx / tLen) * cueAt * tLen;
    vy += (ty / tLen) * cueAt * tLen;
  }
  const spin = clamp(Number(follow) || 0, -1, 1);
  vx += inX * spin * cueAt * HIT_FOLLOW;
  vy += inY * spin * cueAt * HIT_FOLLOW;
  return { vx, vy, speed: Math.hypot(vx, vy), cueAt };
}

const firstBlocker = (origin, dirX, dirY, balls, radius, ignoreIds) => {
  const reach = radius * 2;
  let best = null;
  let bestT = Infinity;
  liveBalls(balls).forEach((ball) => {
    if (ignoreIds.has(ball.id)) return;
    const along = (ball.x - origin.x) * dirX + (ball.y - origin.y) * dirY;
    if (along <= radius) return;
    const miss = Math.hypot(
      ball.x - (origin.x + dirX * along),
      ball.y - (origin.y + dirY * along)
    );
    if (miss > reach) return;
    const hitT = along - Math.sqrt(Math.max(0, (reach * reach) - (miss * miss)));
    if (hitT > 1 && hitT < bestT) {
      bestT = hitT;
      best = ball;
    }
  });
  return best;
};

const leaveToward = (origin, next, leave) => {
  const dx = next.x - origin.x;
  const dy = next.y - origin.y;
  const dist = Math.hypot(dx, dy);
  if (!(dist > 1) || !(leave.speed > 0.05)) {
    return { align: 0, travel: Math.max(0, dist), dirX: 0, dirY: 0 };
  }
  const dirX = dx / dist;
  const dirY = dy / dist;
  const align = (leave.vx * dirX + leave.vy * dirY) / leave.speed;
  return { align, travel: dist, dirX, dirY };
};

const pickNextCandidate = (candidates, origin, leave, balls, radius, ignoreIds) => {
  let best = null;
  (candidates || []).forEach((ball) => {
    const toward = leaveToward(origin, ball, leave);
    const blocker = toward.align > 0.2
      ? firstBlocker(origin, toward.dirX, toward.dirY, balls, radius, ignoreIds)
      : null;
    const blocked = Boolean(blocker && blocker.id !== ball.id);
    const score = (blocked ? -2 : 0) + toward.align - toward.travel / 1400;
    if (!best || score > best.score) {
      best = { ball, ...toward, blocked, score };
    }
  });
  return best;
};

const powerToReachLeave = (suggestion, follow, travel) => {
  const need = launchSpeedForArrival(Math.max(0, travel - 16), LEAVE_ARRIVE_SPEED);
  let lo = clamp(Number(suggestion.power) || 0.16, 0.16, LEAVE_POWER_CAP);
  let hi = LEAVE_POWER_CAP;
  const speedAt = (power) => cueLeaveAfterHit({
    power,
    cueDist: suggestion.cueDist,
    rails: suggestion.rails,
    contactAngle: suggestion.contactAngle,
    send: suggestion.send,
    follow
  }).speed;
  if (speedAt(hi) < need) return null;
  if (speedAt(lo) >= need) return lo;
  for (let i = 0; i < 14; i += 1) {
    const mid = (lo + hi) / 2;
    if (speedAt(mid) >= need) hi = mid;
    else lo = mid;
  }
  return hi;
};

/**
 * Keep pocket pace unless the cue leave can reach the next ball, then use the higher pace.
 * @returns {object} suggestion with next-ball fields when Pattern help is on
 */
export function applyPatternHelp(suggestion, {
  balls,
  ballRadius = 7.5,
  rotation = false,
  eightBall = false,
  groups = null,
  currentPlayer = 1,
  calledBall = null,
  follow = 0
} = {}) {
  if (!suggestion || !(Number(suggestion.power) > 0)) return suggestion;
  if (suggestion.kind === 'break' || suggestion.kind === 'leave') return suggestion;
  if (!rotation && !eightBall) return suggestion;
  if (!Number.isFinite(suggestion.objectId) || !Number.isFinite(suggestion.contactAngle)) {
    return suggestion;
  }
  if (suggestion.kind === 'hit' || suggestion.kind === 'open') return suggestion;

  const identified = identifyPatternNext({
    balls,
    aimedId: suggestion.objectId,
    rotation,
    eightBall,
    groups,
    currentPlayer,
    calledBall
  });

  const origin = {
    x: Number(suggestion.ghostX),
    y: Number(suggestion.ghostY)
  };
  if (!Number.isFinite(origin.x) || !Number.isFinite(origin.y)) {
    return { ...suggestion, patternReason: identified.reason };
  }

  const leave = cueLeaveAfterHit({
    power: suggestion.power,
    cueDist: suggestion.cueDist,
    rails: suggestion.rails,
    contactAngle: suggestion.contactAngle,
    send: suggestion.send,
    follow
  });

  const ignoreIds = new Set([suggestion.objectId]);
  const picked = identified.next
    ? {
      ball: identified.next,
      ...leaveToward(origin, identified.next, leave),
      blocked: false
    }
    : pickNextCandidate(identified.candidates, origin, leave, balls, ballRadius, ignoreIds);

  if (picked?.ball) {
    const blocker = picked.align > 0.2
      ? firstBlocker(origin, picked.dirX, picked.dirY, balls, ballRadius, ignoreIds)
      : null;
    picked.blocked = Boolean(blocker && blocker.id !== picked.ball.id);
  }

  if (!picked?.ball) {
    return {
      ...suggestion,
      patternReason: identified.reason,
      nextBallId: null
    };
  }

  const nextId = picked.ball.id;
  const base = {
    ...suggestion,
    nextBallId: nextId,
    patternReason: identified.reason,
    leaveRaised: false
  };

  if (picked.blocked) {
    return { ...base, leaveNote: 'blocked' };
  }
  if (!(picked.align >= LEAVE_ALIGN_MIN) || !(leave.speed > 0.2)) {
    const note = leave.speed <= 0.2 ? 'short' : 'away';
    return { ...base, leaveNote: note };
  }

  const reachPower = powerToReachLeave(suggestion, follow, picked.travel);
  if (reachPower == null) {
    return { ...base, leaveNote: 'short' };
  }

  const pocketPower = Number(suggestion.power) || 0;
  if (reachPower > pocketPower + 0.015) {
    return {
      ...base,
      power: clamp(reachPower, pocketPower, LEAVE_POWER_CAP),
      leaveRaised: true,
      leaveNote: 'reach'
    };
  }
  return { ...base, leaveNote: 'reach' };
}

/** Tooltip for the Try % line. */
export function patternHelpHintTitle(suggestion, patternOn) {
  if (!patternOn) {
    return 'Pace to pocket the ball you are aimed at. Compare it with Hit. It does not plan the cue ball for the next shot.';
  }
  if (suggestion?.leaveRaised && suggestion.nextBallId != null) {
    return `Pace to pocket this ball and send the cue on toward the ${suggestion.nextBallId}. Compare it with Hit.`;
  }
  if (suggestion?.nextBallId != null && suggestion.leaveNote === 'away') {
    return `Pocket pace for this ball. The cue leave misses the ${suggestion.nextBallId}, so the hint stays on the pocket.`;
  }
  if (suggestion?.nextBallId != null && suggestion.leaveNote === 'short') {
    return `Pocket pace for this ball. The cue stops before the ${suggestion.nextBallId} on this leave.`;
  }
  if (suggestion?.nextBallId != null && suggestion.leaveNote === 'blocked') {
    return `Pocket pace for this ball. Another ball sits on the path to the ${suggestion.nextBallId}.`;
  }
  if (suggestion?.patternReason === 'open') {
    return 'Pocket pace for this ball. Call a ball to let Pattern help name the next one.';
  }
  return 'Pattern help is on. Pocket pace, plus the next ball when the cue can travel there.';
}
