/**
 * Suggested cue power (0…1) for the shot the player is aiming.
 * Pace matches the computer's potPower so the hint and the AI agree.
 */

const FELT_LEFT = 30;
const FELT_RIGHT = 570.77;
const FELT_TOP = 24.5;
const FELT_BOTTOM = 270.18;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** Firm enough to drop, soft enough to hold shape. `cut` is radians. */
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

/** Cue path to the first object ball, including up to two cushions. */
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
        rails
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

  const { ball, ghost, cueDist, rails } = trace;
  const send = Math.atan2(ball.y - ghost.y, ball.x - ghost.x);
  const pocketList = Array.isArray(pockets) ? pockets : [];
  if (!pocketList.length) return { power: hitPower(cueDist), kind: rails ? 'kick' : 'hit' };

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
    return { power: hitPower(cueDist), kind: rails > 0 ? 'kick' : 'hit' };
  }

  const toCue = Math.atan2(ball.y - cue.y, ball.x - cue.x);
  const toTarget = Math.atan2(chosen.pocket.y - ball.y, chosen.pocket.x - ball.x);
  const cut = kind === 'bank'
    ? chosen.cutOff
    : angleDiff(toCue, toTarget);

  let power = potPower(cueDist, objectTravel, cut, kind);
  if (isOnePocket && ownPocketId && chosen.pocket?.id === ownPocketId) {
    power = clamp(Math.min(power * 0.55, 0.36), 0.18, 0.36);
  }
  return { power, kind };
}

/** Short label for the make-pace hint. Pocket shots say so. */
export function formatSuggestedPowerLabel(suggestion) {
  if (!suggestion || !(Number(suggestion.power) > 0)) return '';
  const pct = Math.round(suggestion.power * 100);
  if (suggestion.kind === 'break') return `Try ${pct}% for the break`;
  if (suggestion.kind === 'leave') return `Try ${pct}% for the leave`;
  if (suggestion.kind === 'hit' || suggestion.kind === 'open') return `Try ${pct}% to reach the ball`;
  return `Try ${pct}% to pocket`;
}
