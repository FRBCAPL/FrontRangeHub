/**
 * Headless Play Pool physics (Phase 2A extract).
 * Discipline-agnostic. No React, DOM, Canvas, or browser timing APIs.
 *
 * PHYSICS_ENGINE_VERSION bumps only when simulation math/order changes (not during 2A).
 */
import {
  BALL_SIZE,
  BALL_RADIUS,
  CORNER_MARGIN_FACTOR,
  SIDE_MARGIN_FACTOR,
  POCKET_DROP_FUDGE,
  SIDE_POCKET_APPROACH_DOT,
  CORNER_POCKET_APPROACH_DOT,
  MIN_RADIAL_SPEED_TO_DROP,
  feltDragPerSubstep,
  spinDecayPerSubstep,
  RAIL_FRICTION,
  CUSHION_BOUNCE,
  applyRailEnglish,
  applyHitEnglish,
  SPIN_DECAY,
  MAX_SPIN
} from '../constants.js';

export const PHYSICS_ENGINE_VERSION = '2a.0.3';

/** Same length on every engine. Math.hypot is not bit-identical across them. */
function vecLength(x, y) {
  return Math.sqrt(x * x + y * y);
}

/** Live animation frame substeps (preserve — do not “fix” to match prediction). */
export const LIVE_SUBSTEPS = 16;

/** Aim-prediction path still uses 20 inside the host; documented for Phase 5+. */
export const PREDICT_SUBSTEPS = 20;

export const FELT_LEFT = 30.0;
export const FELT_RIGHT = 570.77;
export const FELT_TOP = 24.5;
export const FELT_BOTTOM = 270.18;

const STOP_SPEED = 0.03;

export function getPocketCenters() {
  const midX = (FELT_LEFT + FELT_RIGHT) / 2;
  return [
    { x: FELT_LEFT, y: FELT_TOP, id: 'top-left', margin: BALL_SIZE * CORNER_MARGIN_FACTOR, type: 'corner' },
    { x: FELT_RIGHT, y: FELT_TOP, id: 'top-right', margin: BALL_SIZE * CORNER_MARGIN_FACTOR, type: 'corner' },
    { x: FELT_LEFT, y: FELT_BOTTOM, id: 'bottom-left', margin: BALL_SIZE * CORNER_MARGIN_FACTOR, type: 'corner' },
    { x: FELT_RIGHT, y: FELT_BOTTOM, id: 'bottom-right', margin: BALL_SIZE * CORNER_MARGIN_FACTOR, type: 'corner' },
    { x: midX, y: FELT_TOP, id: 'top-center', margin: BALL_SIZE * SIDE_MARGIN_FACTOR, type: 'side' },
    { x: midX, y: FELT_BOTTOM, id: 'bottom-center', margin: BALL_SIZE * SIDE_MARGIN_FACTOR, type: 'side' }
  ];
}

export function getPocketId(x, y) {
  let closest = null;
  let minDistance = Infinity;
  getPocketCenters().forEach((pocket) => {
    const distance = vecLength(x - pocket.x, y - pocket.y);
    if (distance < minDistance) {
      minDistance = distance;
      closest = pocket;
    }
  });
  return closest ? closest.id : null;
}

export function isInPocket(ball) {
  const pockets = getPocketCenters();
  const cx = ball.x;
  const cy = ball.y;
  const vx = ball.vx ?? 0;
  const vy = ball.vy ?? 0;
  const speed = vecLength(vx, vy);

  return pockets.some((pocket) => {
    const dx = pocket.x - cx;
    const dy = pocket.y - cy;
    const dist = vecLength(dx, dy);
    if (dist >= pocket.margin + POCKET_DROP_FUDGE) return false;

    if (speed > 0) {
      const dot = (vx * dx + vy * dy) / (speed * (dist || 1));
      const minDot = pocket.type === 'side' ? SIDE_POCKET_APPROACH_DOT : CORNER_POCKET_APPROACH_DOT;
      const radialSpeed = (vx * dx + vy * dy) / (dist || 1);
      if (dot < minDot || radialSpeed < MIN_RADIAL_SPEED_TO_DROP) return false;
    }
    return true;
  });
}

/**
 * Same hit the live shot uses. The aim line calls this on every small step.
 *
 * Resting / separating overlaps are positionally separated but do NOT count as a
 * hit. The old `impulse = -relVel || 0.01` invented a cue contact whenever two
 * balls were slightly nested after settle — that falsely fouled rotation games
 * ("must hit lowest first") even when the cue clearly struck the lowest ball next.
 */
export function resolveEqualBallHit(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist === 0 || dist >= BALL_SIZE) return false;

  const overlap = BALL_SIZE - dist + 0.01;
  const nx = dx / dist;
  const ny = dy / dist;
  // Always unstick overlaps so balls cannot remain nested.
  a.x -= nx * (overlap / 2);
  a.y -= ny * (overlap / 2);
  b.x += nx * (overlap / 2);
  b.y += ny * (overlap / 2);

  const preVx = a.vx;
  const preVy = a.vy;
  // n points a→b; (va−vb)·n > 0 means a is approaching b.
  const relVel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (relVel <= 1e-8) {
    return false;
  }

  const impulse = -relVel;
  a.vx += impulse * nx;
  a.vy += impulse * ny;
  b.vx -= impulse * nx;
  b.vy -= impulse * ny;
  applyHitEnglish(a, b, preVx, preVy);
  a.isMoving = true;
  b.isMoving = true;
  return true;
}

function pushEvent(events, event) {
  events.push(event);
}

function integrateCueCushion(cue, axis, nextPos, lo, hi, events, contactMade, cueRailBeforeContact) {
  const radius = BALL_RADIUS;
  // Only flag break_cushion_first when the cue is actually moving into the rail.
  // Clamping a kitchen placement that already sits on the felt edge must not foul.
  if (axis === 'x') {
    if (nextPos < lo + radius) {
      const incoming = cue.vx;
      cue.x = lo + radius;
      cue.vx = Math.abs(cue.vx) * RAIL_FRICTION * CUSHION_BOUNCE;
      applyRailEnglish(cue, 'x', incoming);
      cue.spinY *= SPIN_DECAY;
      if (!contactMade && incoming < 0) cueRailBeforeContact.value = true;
      if (contactMade) pushEvent(events, { type: 'cushion', ballId: 'cue', axis: 'x' });
      return true;
    }
    if (nextPos > hi - radius) {
      const incoming = cue.vx;
      cue.x = hi - radius;
      cue.vx = -Math.abs(cue.vx) * RAIL_FRICTION * CUSHION_BOUNCE;
      applyRailEnglish(cue, 'x', incoming);
      cue.spinY *= SPIN_DECAY;
      if (!contactMade && incoming > 0) cueRailBeforeContact.value = true;
      if (contactMade) pushEvent(events, { type: 'cushion', ballId: 'cue', axis: 'x' });
      return true;
    }
    cue.x = nextPos;
    return false;
  }
  if (nextPos < lo + radius) {
    const incoming = cue.vy;
    cue.y = lo + radius;
    cue.vy = Math.abs(cue.vy) * RAIL_FRICTION * CUSHION_BOUNCE;
    applyRailEnglish(cue, 'y', incoming);
    cue.spinX *= SPIN_DECAY;
    if (!contactMade && incoming < 0) cueRailBeforeContact.value = true;
    if (contactMade) pushEvent(events, { type: 'cushion', ballId: 'cue', axis: 'y' });
    return true;
  }
  if (nextPos > hi - radius) {
    const incoming = cue.vy;
    cue.y = hi - radius;
    cue.vy = -Math.abs(cue.vy) * RAIL_FRICTION * CUSHION_BOUNCE;
    applyRailEnglish(cue, 'y', incoming);
    cue.spinX *= SPIN_DECAY;
    if (!contactMade && incoming > 0) cueRailBeforeContact.value = true;
    if (contactMade) pushEvent(events, { type: 'cushion', ballId: 'cue', axis: 'y' });
    return true;
  }
  cue.y = nextPos;
  return false;
}

function integrateObjectCushion(ball, axis, nextPos, lo, hi, events, contactMade) {
  const radius = BALL_RADIUS;
  const hit = (setPos, setVel, spinKey) => {
    setPos();
    setVel();
    ball[spinKey] *= SPIN_DECAY;
    // Break rail counts (CSI 4 object cushions) only after cue–rack contact.
    if (contactMade) {
      pushEvent(events, { type: 'object-cushion', ballId: ball.id, axis });
      pushEvent(events, { type: 'cushion', ballId: ball.id, axis });
    }
    return true;
  };

  if (axis === 'x') {
    if (nextPos < lo + radius) {
      return hit(
        () => { ball.x = lo + radius; },
        () => { ball.vx = Math.abs(ball.vx) * RAIL_FRICTION * CUSHION_BOUNCE; },
        'spinY'
      );
    }
    if (nextPos > hi - radius) {
      return hit(
        () => { ball.x = hi - radius; },
        () => { ball.vx = -Math.abs(ball.vx) * RAIL_FRICTION * CUSHION_BOUNCE; },
        'spinY'
      );
    }
    ball.x = nextPos;
    return false;
  }
  if (nextPos < lo + radius) {
    return hit(
      () => { ball.y = lo + radius; },
      () => { ball.vy = Math.abs(ball.vy) * RAIL_FRICTION * CUSHION_BOUNCE; },
      'spinX'
    );
  }
  if (nextPos > hi - radius) {
    return hit(
      () => { ball.y = hi - radius; },
      () => { ball.vy = -Math.abs(ball.vy) * RAIL_FRICTION * CUSHION_BOUNCE; },
      'spinX'
    );
  }
  ball.y = nextPos;
  return false;
}

function applyDragSpinRotation(ball, subSteps) {
  const drag = feltDragPerSubstep(vecLength(ball.vx, ball.vy), subSteps);
  ball.vx *= drag;
  ball.vy *= drag;
  // spinX/Y are unused by the tip dial today (kept 0). Reserved for future stroke-accuracy swerve.
  ball.vx += ball.spinX * MAX_SPIN;
  ball.vy += ball.spinY * MAX_SPIN;
  const spinDecay = spinDecayPerSubstep(subSteps);
  ball.spinX *= spinDecay;
  ball.spinY *= spinDecay;

  const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  if (speed > 0.01) {
    ball.rotationSpeed = speed / BALL_RADIUS;
    if (Math.abs(ball.vx) > Math.abs(ball.vy)) {
      ball.rotation += (ball.rotationSpeed / subSteps) * Math.sign(ball.vx);
    } else {
      ball.rotation += (ball.rotationSpeed / subSteps) * Math.sign(ball.vy);
    }
  } else {
    ball.rotationSpeed = 0;
  }
}

function stopIfSlow(ball) {
  if (ball.isMoving && Math.abs(ball.vx) < STOP_SPEED && Math.abs(ball.vy) < STOP_SPEED) {
    ball.vx = 0;
    ball.vy = 0;
    ball.isMoving = false;
  }
}

/**
 * One live animation frame (= LIVE_SUBSTEPS integrations), mutating cue/balls in place.
 *
 * @param {object} cueBall
 * @param {object[]} balls
 * @param {object} [opts]
 * @param {number} [opts.subSteps=16]
 * @param {boolean} [opts.contactMade] — rail-after-contact gate (host React snapshot for parity)
 * @param {boolean} [opts.firstContactDetected]
 * @returns {{ events: object[], allStopped: boolean, pocketedIds: any[], cueScratched: boolean, contactMade: boolean, firstContactDetected: boolean, firstBallHit: any, railContact: boolean, cueRailBeforeContact: boolean }}
 */
export function simulateFrame(cueBall, balls, opts = {}) {
  const subSteps = opts.subSteps ?? LIVE_SUBSTEPS;
  let contactMade = Boolean(opts.contactMade);
  let firstContactDetected = Boolean(opts.firstContactDetected);
  let firstBallHit = opts.firstBallHit ?? null;
  let railContact = Boolean(opts.railContact);
  const cueRailBeforeContact = { value: Boolean(opts.cueRailBeforeContact) };
  const events = [];
  const pocketedIds = [];

  for (let s = 0; s < subSteps; s += 1) {
    if (cueBall.visible) {
      const nextX = cueBall.x + cueBall.vx / subSteps;
      const nextY = cueBall.y + cueBall.vy / subSteps;

      if (integrateCueCushion(cueBall, 'x', nextX, FELT_LEFT, FELT_RIGHT, events, contactMade, cueRailBeforeContact)) {
        if (contactMade) railContact = true;
      }
      if (integrateCueCushion(cueBall, 'y', nextY, FELT_TOP, FELT_BOTTOM, events, contactMade, cueRailBeforeContact)) {
        if (contactMade) railContact = true;
      }

      applyDragSpinRotation(cueBall, subSteps);

      if (isInPocket(cueBall)) {
        cueBall.isMoving = false;
        cueBall.visible = false;
        pushEvent(events, { type: 'scratch' });
      }
      stopIfSlow(cueBall);
    }

    balls.forEach((ball) => {
      if (!ball.visible) return;

      const nextX = ball.x + ball.vx / subSteps;
      const nextY = ball.y + ball.vy / subSteps;

      const hitX = integrateObjectCushion(ball, 'x', nextX, FELT_LEFT, FELT_RIGHT, events, contactMade);
      const hitY = integrateObjectCushion(ball, 'y', nextY, FELT_TOP, FELT_BOTTOM, events, contactMade);
      if ((hitX || hitY) && contactMade) railContact = true;

      applyDragSpinRotation(ball, subSteps);

      if (isInPocket(ball)) {
        ball.isMoving = false;
        ball.visible = false;
        ball.pocketed = true;
        ball.pocketedPocket = getPocketId(ball.x, ball.y);
        if (!pocketedIds.includes(ball.id)) pocketedIds.push(ball.id);
        pushEvent(events, { type: 'pocket', ballId: ball.id, pocketId: ball.pocketedPocket });
      }
      stopIfSlow(ball);
    });

    if (cueBall.visible) {
      // Prefer the geometrically earliest cue→object contact this substep when a
      // cluster produces multiple overlaps (array order used to invent wrong first ball).
      let bestFirstId = null;
      let bestFirstDist = Infinity;
      if (!firstContactDetected) {
        const speed = vecLength(cueBall.vx, cueBall.vy);
        for (let i = 0; i < balls.length; i += 1) {
          const ball = balls[i];
          if (!ball?.visible) continue;
          const dx = ball.x - cueBall.x;
          const dy = ball.y - cueBall.y;
          const dist = vecLength(dx, dy);
          if (dist === 0 || dist >= BALL_SIZE) continue;
          const nx = dx / dist;
          const ny = dy / dist;
          const relVel = (cueBall.vx - ball.vx) * nx + (cueBall.vy - ball.vy) * ny;
          if (relVel <= 1e-8) continue;
          // Along the cue path: smaller projection = earlier contact.
          const along = speed > 1e-8
            ? (dx * cueBall.vx + dy * cueBall.vy) / speed
            : dist;
          if (along < bestFirstDist) {
            bestFirstDist = along;
            bestFirstId = ball.id;
          }
        }
      }
      const hitIds = [];
      balls.forEach((ball) => {
        if (!ball.visible) return;
        const collisionOccurred = resolveEqualBallHit(cueBall, ball);
        if (collisionOccurred) {
          contactMade = true;
          hitIds.push(ball.id);
          pushEvent(events, { type: 'collision', a: 'cue', b: ball.id });
        }
      });
      if (!firstContactDetected && hitIds.length) {
        firstBallHit = (bestFirstId != null && hitIds.includes(bestFirstId))
          ? bestFirstId
          : hitIds[0];
        firstContactDetected = true;
        pushEvent(events, { type: 'first-contact', ballId: firstBallHit });
      }
    }

    balls.forEach((ball1, i) => {
      if (!ball1.visible) return;
      balls.slice(i + 1).forEach((ball2) => {
        if (!ball2.visible) return;
        if (resolveEqualBallHit(ball1, ball2)) {
          pushEvent(events, { type: 'collision', a: ball1.id, b: ball2.id });
        }
      });
    });
  }

  const allStopped = balls.every((ball) => !ball.isMoving) && !cueBall.isMoving;
  const cueScratched = !cueBall.visible;

  return {
    events,
    allStopped,
    pocketedIds,
    cueScratched,
    contactMade,
    firstContactDetected,
    firstBallHit,
    railContact,
    cueRailBeforeContact: cueRailBeforeContact.value
  };
}

/**
 * Run frames until rest (Node fixtures / headless). Mutates state in place.
 */
export function simulateUntilRest(cueBall, balls, opts = {}) {
  const maxFrames = opts.maxFrames ?? 20000;
  const frames = [];
  let contactMade = Boolean(opts.contactMade);
  let firstContactDetected = Boolean(opts.firstContactDetected);
  let firstBallHit = opts.firstBallHit ?? null;
  let railContact = Boolean(opts.railContact);
  let cueRailBeforeContact = Boolean(opts.cueRailBeforeContact);
  const allEvents = [];

  for (let f = 0; f < maxFrames; f += 1) {
    const result = simulateFrame(cueBall, balls, {
      subSteps: opts.subSteps ?? LIVE_SUBSTEPS,
      contactMade,
      firstContactDetected,
      firstBallHit,
      railContact,
      cueRailBeforeContact
    });
    contactMade = result.contactMade;
    firstContactDetected = result.firstContactDetected;
    firstBallHit = result.firstBallHit;
    railContact = result.railContact;
    cueRailBeforeContact = result.cueRailBeforeContact;
    allEvents.push(...result.events);
    frames.push({
      pocketedIds: result.pocketedIds,
      allStopped: result.allStopped
    });
    if (result.allStopped) {
      return {
        frames: f + 1,
        events: allEvents,
        contactMade,
        firstContactDetected,
        firstBallHit,
        railContact,
        cueRailBeforeContact,
        cueScratched: result.cueScratched
      };
    }
  }
  return {
    frames: maxFrames,
    events: allEvents,
    contactMade,
    firstContactDetected,
    firstBallHit,
    railContact,
    cueRailBeforeContact,
    timedOut: true,
    cueScratched: !cueBall.visible
  };
}

/** Stable-ish hash of resting table for fixture comparison. */
export function hashTableState(cueBall, balls) {
  const parts = [
    cueBall.visible ? 1 : 0,
    round4(cueBall.x),
    round4(cueBall.y),
    round4(cueBall.vx),
    round4(cueBall.vy)
  ];
  const sorted = [...balls].sort((a, b) => Number(a.id) - Number(b.id));
  sorted.forEach((ball) => {
    parts.push(
      ball.id,
      ball.visible ? 1 : 0,
      ball.pocketed ? 1 : 0,
      ball.pocketedPocket || '',
      round4(ball.x),
      round4(ball.y),
      round4(ball.vx),
      round4(ball.vy)
    );
  });
  return parts.join('|');
}

function round4(n) {
  return Math.round((Number(n) || 0) * 10000) / 10000;
}

export function cloneBall(ball) {
  return { ...ball };
}

export function applyStrike(cueBall, { vx, vy, spinX = 0, spinY = 0, spinFollow = 0, spinSide = 0 }) {
  cueBall.vx = vx;
  cueBall.vy = vy;
  cueBall.spinX = spinX;
  cueBall.spinY = spinY;
  cueBall.spinFollow = spinFollow;
  cueBall.spinSide = spinSide;
  cueBall.isMoving = true;
  cueBall.visible = true;
}
