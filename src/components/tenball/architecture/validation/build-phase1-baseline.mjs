/**
 * Builds a Node-runnable snapshot of Phase 1 embedded physics from the
 * play-pool-arch-phase1-accepted worktree. Validation-only — does not touch production.
 *
 * Usage (from FrontEnd/):
 *   node src/components/tenball/architecture/validation/build-phase1-baseline.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontEnd = path.resolve(__dirname, '../../../../../');
const worktreeSpg = path.resolve(frontEnd, '../FrontEnd-phase1-physics/src/components/tenball/SimplePoolGame.jsx');
const outFile = path.join(__dirname, 'phase1EmbeddedPhysics.generated.js');

if (!fs.existsSync(worktreeSpg)) {
  console.error('Missing worktree file:', worktreeSpg);
  console.error('Create with: git worktree add ../FrontEnd-phase1-physics play-pool-arch-phase1-accepted');
  process.exit(1);
}

const src = fs.readFileSync(worktreeSpg, 'utf8');

function extractFunction(name) {
  const start = src.indexOf(`function ${name}`);
  if (start < 0) throw new Error(`function ${name} not found`);
  let i = src.indexOf('{', start);
  let depth = 0;
  for (; i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        return src.slice(start, i + 1);
      }
    }
  }
  throw new Error(`unterminated ${name}`);
}

// Pull resolveEqualBallHit from Phase 1 SimplePoolGame.
const resolveFn = extractFunction('resolveEqualBallHit');

const header = `/**
 * AUTO-GENERATED from FrontEnd-phase1-physics SimplePoolGame.jsx
 * (tag play-pool-arch-phase1-accepted). Do not edit by hand — regenerate.
 * Validation-only baseline for Phase 2B parity. Not used by production.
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
  feltDrag,
  RAIL_FRICTION,
  CUSHION_BOUNCE,
  applyRailEnglish,
  applyHitEnglish,
  SPIN_DECAY,
  MAX_SPIN
} from '../../constants.js';

export const PHASE1_BASELINE_SOURCE = 'play-pool-arch-phase1-accepted';
export const LIVE_SUBSTEPS = 16;

export const FELT_LEFT = 30.0;
export const FELT_RIGHT = 570.77;
export const FELT_TOP = 24.5;
export const FELT_BOTTOM = 270.18;

export function getPocketId(x, y) {
  const midX = (FELT_LEFT + FELT_RIGHT) / 2;
  const pockets = [
    { x: FELT_LEFT, y: FELT_TOP, id: 'top-left' },
    { x: FELT_RIGHT, y: FELT_TOP, id: 'top-right' },
    { x: FELT_LEFT, y: FELT_BOTTOM, id: 'bottom-left' },
    { x: FELT_RIGHT, y: FELT_BOTTOM, id: 'bottom-right' },
    { x: midX, y: FELT_TOP, id: 'top-center' },
    { x: midX, y: FELT_BOTTOM, id: 'bottom-center' }
  ];
  let closestPocket = null;
  let minDistance = Infinity;
  pockets.forEach((pocket) => {
    const distance = Math.hypot(x - pocket.x, y - pocket.y);
    if (distance < minDistance) {
      minDistance = distance;
      closestPocket = pocket;
    }
  });
  return closestPocket ? closestPocket.id : null;
}

export function isInPocket(ball) {
  const midX = (FELT_LEFT + FELT_RIGHT) / 2;
  const pockets = [
    { x: FELT_LEFT, y: FELT_TOP, margin: BALL_SIZE * CORNER_MARGIN_FACTOR, type: 'corner' },
    { x: FELT_RIGHT, y: FELT_TOP, margin: BALL_SIZE * CORNER_MARGIN_FACTOR, type: 'corner' },
    { x: FELT_LEFT, y: FELT_BOTTOM, margin: BALL_SIZE * CORNER_MARGIN_FACTOR, type: 'corner' },
    { x: FELT_RIGHT, y: FELT_BOTTOM, margin: BALL_SIZE * CORNER_MARGIN_FACTOR, type: 'corner' },
    { x: midX, y: FELT_TOP, margin: BALL_SIZE * SIDE_MARGIN_FACTOR, type: 'side' },
    { x: midX, y: FELT_BOTTOM, margin: BALL_SIZE * SIDE_MARGIN_FACTOR, type: 'side' }
  ];
  const cx = ball.x;
  const cy = ball.y;
  const vx = ball.vx ?? 0;
  const vy = ball.vy ?? 0;
  const speed = Math.hypot(vx, vy);
  return pockets.some((pocket) => {
    const dx = pocket.x - cx;
    const dy = pocket.y - cy;
    const dist = Math.hypot(dx, dy);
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

${resolveFn}

/**
 * Faithful port of Phase 1 live animation frame loop (subSteps=16),
 * without React setters — sensors collected on a plain object.
 */
export function simulateFrame(cueBall, balls, opts = {}) {
  const subSteps = opts.subSteps ?? LIVE_SUBSTEPS;
  let contactMade = Boolean(opts.contactMade);
  let firstContactDetected = Boolean(opts.firstContactDetected);
  let firstBallHit = opts.firstBallHit ?? null;
  let railContact = Boolean(opts.railContact);
  let cueRailBeforeContact = Boolean(opts.cueRailBeforeContact);
  const events = [];
  const pocketedIds = [];
  const breakCushionBalls = new Set(opts.breakCushionBallIds || []);

  for (let s = 0; s < subSteps; s++) {
    if (cueBall.visible) {
      let nextX = cueBall.x + cueBall.vx / subSteps;
      let nextY = cueBall.y + cueBall.vy / subSteps;

      if (nextX < FELT_LEFT + BALL_RADIUS) {
        const incoming = cueBall.vx;
        cueBall.x = FELT_LEFT + BALL_RADIUS;
        cueBall.vx = Math.abs(cueBall.vx) * RAIL_FRICTION * CUSHION_BOUNCE;
        applyRailEnglish(cueBall, 'x', incoming);
        cueBall.spinY *= SPIN_DECAY;
        if (!contactMade) cueRailBeforeContact = true;
        if (contactMade) railContact = true;
        events.push({ type: 'cushion', ballId: 'cue', axis: 'x' });
      } else if (nextX > FELT_RIGHT - BALL_RADIUS) {
        const incoming = cueBall.vx;
        cueBall.x = FELT_RIGHT - BALL_RADIUS;
        cueBall.vx = -Math.abs(cueBall.vx) * RAIL_FRICTION * CUSHION_BOUNCE;
        applyRailEnglish(cueBall, 'x', incoming);
        cueBall.spinY *= SPIN_DECAY;
        if (!contactMade) cueRailBeforeContact = true;
        if (contactMade) railContact = true;
        events.push({ type: 'cushion', ballId: 'cue', axis: 'x' });
      } else {
        cueBall.x = nextX;
      }

      if (nextY < FELT_TOP + BALL_RADIUS) {
        const incoming = cueBall.vy;
        cueBall.y = FELT_TOP + BALL_RADIUS;
        cueBall.vy = Math.abs(cueBall.vy) * RAIL_FRICTION * CUSHION_BOUNCE;
        applyRailEnglish(cueBall, 'y', incoming);
        cueBall.spinX *= SPIN_DECAY;
        if (!contactMade) cueRailBeforeContact = true;
        if (contactMade) railContact = true;
        events.push({ type: 'cushion', ballId: 'cue', axis: 'y' });
      } else if (nextY > FELT_BOTTOM - BALL_RADIUS) {
        const incoming = cueBall.vy;
        cueBall.y = FELT_BOTTOM - BALL_RADIUS;
        cueBall.vy = -Math.abs(cueBall.vy) * RAIL_FRICTION * CUSHION_BOUNCE;
        applyRailEnglish(cueBall, 'y', incoming);
        cueBall.spinX *= SPIN_DECAY;
        if (!contactMade) cueRailBeforeContact = true;
        if (contactMade) railContact = true;
        events.push({ type: 'cushion', ballId: 'cue', axis: 'y' });
      } else {
        cueBall.y = nextY;
      }

      const cueDrag = Math.pow(feltDrag(Math.hypot(cueBall.vx, cueBall.vy)), 1 / subSteps);
      cueBall.vx *= cueDrag;
      cueBall.vy *= cueDrag;
      cueBall.vx += cueBall.spinX * MAX_SPIN;
      cueBall.vy += cueBall.spinY * MAX_SPIN;
      cueBall.spinX *= Math.pow(SPIN_DECAY, 1 / subSteps);
      cueBall.spinY *= Math.pow(SPIN_DECAY, 1 / subSteps);

      const speed = Math.sqrt(cueBall.vx * cueBall.vx + cueBall.vy * cueBall.vy);
      if (speed > 0.01) {
        cueBall.rotationSpeed = speed / BALL_RADIUS;
        if (Math.abs(cueBall.vx) > Math.abs(cueBall.vy)) {
          cueBall.rotation += (cueBall.rotationSpeed / subSteps) * Math.sign(cueBall.vx);
        } else {
          cueBall.rotation += (cueBall.rotationSpeed / subSteps) * Math.sign(cueBall.vy);
        }
      } else {
        cueBall.rotationSpeed = 0;
      }

      if (isInPocket(cueBall)) {
        cueBall.isMoving = false;
        cueBall.visible = false;
        events.push({ type: 'scratch' });
      }

      if (cueBall.isMoving && Math.abs(cueBall.vx) < 0.03 && Math.abs(cueBall.vy) < 0.03) {
        cueBall.vx = 0;
        cueBall.vy = 0;
        cueBall.isMoving = false;
      }
    }

    balls.forEach((ball) => {
      if (!ball.visible) return;

      let nextX = ball.x + ball.vx / subSteps;
      let nextY = ball.y + ball.vy / subSteps;

      if (nextX < FELT_LEFT + BALL_RADIUS) {
        ball.x = FELT_LEFT + BALL_RADIUS;
        ball.vx = Math.abs(ball.vx) * RAIL_FRICTION * CUSHION_BOUNCE;
        ball.spinY *= SPIN_DECAY;
        if (contactMade) railContact = true;
        events.push({ type: 'object-cushion', ballId: ball.id });
        if (!breakCushionBalls.has(ball.id)) breakCushionBalls.add(ball.id);
      } else if (nextX > FELT_RIGHT - BALL_RADIUS) {
        ball.x = FELT_RIGHT - BALL_RADIUS;
        ball.vx = -Math.abs(ball.vx) * RAIL_FRICTION * CUSHION_BOUNCE;
        ball.spinY *= SPIN_DECAY;
        if (contactMade) railContact = true;
        events.push({ type: 'object-cushion', ballId: ball.id });
        if (!breakCushionBalls.has(ball.id)) breakCushionBalls.add(ball.id);
      } else {
        ball.x = nextX;
      }

      if (nextY < FELT_TOP + BALL_RADIUS) {
        ball.y = FELT_TOP + BALL_RADIUS;
        ball.vy = Math.abs(ball.vy) * RAIL_FRICTION * CUSHION_BOUNCE;
        ball.spinX *= SPIN_DECAY;
        if (contactMade) railContact = true;
        events.push({ type: 'object-cushion', ballId: ball.id });
        if (!breakCushionBalls.has(ball.id)) breakCushionBalls.add(ball.id);
      } else if (nextY > FELT_BOTTOM - BALL_RADIUS) {
        ball.y = FELT_BOTTOM - BALL_RADIUS;
        ball.vy = -Math.abs(ball.vy) * RAIL_FRICTION * CUSHION_BOUNCE;
        ball.spinX *= SPIN_DECAY;
        if (contactMade) railContact = true;
        events.push({ type: 'object-cushion', ballId: ball.id });
        if (!breakCushionBalls.has(ball.id)) breakCushionBalls.add(ball.id);
      } else {
        ball.y = nextY;
      }

      const ballDrag = Math.pow(feltDrag(Math.hypot(ball.vx, ball.vy)), 1 / subSteps);
      ball.vx *= ballDrag;
      ball.vy *= ballDrag;
      ball.vx += ball.spinX * MAX_SPIN;
      ball.vy += ball.spinY * MAX_SPIN;
      ball.spinX *= Math.pow(SPIN_DECAY, 1 / subSteps);
      ball.spinY *= Math.pow(SPIN_DECAY, 1 / subSteps);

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

      if (isInPocket(ball)) {
        ball.isMoving = false;
        ball.visible = false;
        ball.pocketed = true;
        ball.pocketedPocket = getPocketId(ball.x, ball.y);
        if (!pocketedIds.includes(ball.id)) pocketedIds.push(ball.id);
        events.push({ type: 'pocket', ballId: ball.id, pocketId: ball.pocketedPocket });
      }

      if (ball.isMoving && Math.abs(ball.vx) < 0.03 && Math.abs(ball.vy) < 0.03) {
        ball.vx = 0;
        ball.vy = 0;
        ball.isMoving = false;
      }
    });

    if (cueBall.visible) {
      balls.forEach((ball) => {
        if (!ball.visible) return;
        const collisionOccurred = resolveEqualBallHit(cueBall, ball);
        if (collisionOccurred) {
          contactMade = true;
          events.push({ type: 'collision', a: 'cue', b: ball.id });
          if (!firstContactDetected && cueBall.isMoving) {
            firstBallHit = ball.id;
            firstContactDetected = true;
            events.push({ type: 'first-contact', ballId: ball.id });
          }
        }
      });
    }

    balls.forEach((ball1, i) => {
      if (!ball1.visible) return;
      balls.slice(i + 1).forEach((ball2) => {
        if (!ball2.visible) return;
        if (resolveEqualBallHit(ball1, ball2)) {
          events.push({ type: 'collision', a: ball1.id, b: ball2.id });
        }
      });
    });
  }

  const allStopped = balls.every((ball) => !ball.isMoving) && !cueBall.isMoving;
  return {
    events,
    allStopped,
    pocketedIds,
    cueScratched: !cueBall.visible,
    contactMade,
    firstContactDetected,
    firstBallHit,
    railContact,
    cueRailBeforeContact,
    breakCushionBallIds: [...breakCushionBalls]
  };
}

export function simulateUntilRest(cueBall, balls, opts = {}) {
  const maxFrames = opts.maxFrames ?? 20000;
  let contactMade = Boolean(opts.contactMade);
  let firstContactDetected = Boolean(opts.firstContactDetected);
  let firstBallHit = opts.firstBallHit ?? null;
  let railContact = Boolean(opts.railContact);
  let cueRailBeforeContact = Boolean(opts.cueRailBeforeContact);
  let breakCushionBallIds = opts.breakCushionBallIds || [];
  const allEvents = [];

  for (let f = 0; f < maxFrames; f += 1) {
    const result = simulateFrame(cueBall, balls, {
      subSteps: opts.subSteps ?? LIVE_SUBSTEPS,
      contactMade,
      firstContactDetected,
      firstBallHit,
      railContact,
      cueRailBeforeContact,
      breakCushionBallIds
    });
    contactMade = result.contactMade;
    firstContactDetected = result.firstContactDetected;
    firstBallHit = result.firstBallHit;
    railContact = result.railContact;
    cueRailBeforeContact = result.cueRailBeforeContact;
    breakCushionBallIds = result.breakCushionBallIds;
    allEvents.push(...result.events);
    if (result.allStopped) {
      return {
        frames: f + 1,
        events: allEvents,
        contactMade,
        firstContactDetected,
        firstBallHit,
        railContact,
        cueRailBeforeContact,
        breakCushionBallIds,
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
    breakCushionBallIds,
    timedOut: true,
    cueScratched: !cueBall.visible
  };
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

export function hashTableState(cueBall, balls) {
  const round4 = (n) => Math.round((Number(n) || 0) * 10000) / 10000;
  const parts = [
    cueBall.visible ? 1 : 0,
    round4(cueBall.x),
    round4(cueBall.y),
    round4(cueBall.vx),
    round4(cueBall.vy)
  ];
  [...balls].sort((a, b) => Number(a.id) - Number(b.id)).forEach((ball) => {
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

export function cloneBall(ball) {
  return { ...ball };
}
`;

fs.writeFileSync(outFile, header, 'utf8');
console.log('Wrote', outFile);
console.log('resolveEqualBallHit chars', resolveFn.length);
