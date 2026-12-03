/**
 * Shared foul classification — pure, mirrors SimplePoolGame.detectFouls shipping behavior.
 *
 * Push-out strokes: detectFouls returns null (scratch is handled on a separate host path).
 * Use classifyPushOutFoul() for that special case.
 *
 * Does not mutate inputs. Does not apply penalties or UI.
 */
import { FOUL_CODES, structuredCloneSafe } from '../contracts.js';

/**
 * @typedef {object} FoulClassifyInput
 * @property {boolean} isPushOut
 * @property {boolean} cueVisible
 * @property {'break'|'play'} phase
 * @property {number|null} firstBallHitId
 * @property {boolean} contactMade
 * @property {boolean} railAfterContact
 * @property {number} objectCushionCount
 * @property {boolean} cueCushionBeforeContact
 * @property {Array<{id:number, pocketed?:boolean, wasPocketedBeforeShot?:boolean, pocketedPocket?:string|null}>} balls
 * @property {number|null} [lowestBallId]
 * @property {number[]|null} [legalObjectIds]
 * @property {'rotation'|'eightball'|'onepocket'|'straightpool'} disciplineFamily
 * @property {string|null} [shooterTargetPocket]
 */

/**
 * @param {FoulClassifyInput} input
 * @returns {string|null} foul code or null
 */
export function classifyFoul(input) {
  // Snapshot so callers cannot observe mutation even if they pass live objects.
  const snap = {
    isPushOut: Boolean(input.isPushOut),
    cueVisible: input.cueVisible !== false,
    phase: input.phase,
    firstBallHitId: input.firstBallHitId ?? null,
    contactMade: Boolean(input.contactMade),
    railAfterContact: Boolean(input.railAfterContact),
    objectCushionCount: Number(input.objectCushionCount) || 0,
    cueCushionBeforeContact: Boolean(input.cueCushionBeforeContact),
    balls: structuredCloneSafe(input.balls || []),
    lowestBallId: input.lowestBallId ?? null,
    legalObjectIds: Array.isArray(input.legalObjectIds) ? [...input.legalObjectIds] : null,
    disciplineFamily: input.disciplineFamily,
    shooterTargetPocket: input.shooterTargetPocket ?? null
  };

  if (snap.isPushOut) {
    // Shipping: detectFouls returns null during push out.
    return null;
  }

  let foulDetected = null;

  if (!snap.cueVisible) {
    foulDetected = FOUL_CODES.SCRATCH;
  }

  const isStraight = snap.disciplineFamily === 'straightpool';

  if (snap.phase === 'break' && !foulDetected) {
    const ballsPocketedThisShot = snap.balls.filter(
      (ball) => ball.pocketed && !ball.wasPocketedBeforeShot
    );
    const cushionsHit = snap.objectCushionCount;
    const myPocket = snap.shooterTargetPocket;
    const isOnePocket = snap.disciplineFamily === 'onepocket';
    const isEight = snap.disciplineFamily === 'eightball';
    const scoredOwnOnBreak = isOnePocket
      && myPocket
      && ballsPocketedThisShot.some((ball) => ball.pocketedPocket === myPocket);

    if (isStraight) {
      // CSI 6-3 opening break is adjudicated in straightPool.js — not rotation 4-cushion.
    } else if (isOnePocket) {
      if (!snap.firstBallHitId && !snap.contactMade) {
        foulDetected = FOUL_CODES.NO_CONTACT;
      } else if (!scoredOwnOnBreak && !snap.railAfterContact && cushionsHit < 1) {
        foulDetected = FOUL_CODES.BREAK_INSUFFICIENT_CUSHIONS;
      }
    } else if (snap.cueCushionBeforeContact) {
      foulDetected = FOUL_CODES.BREAK_CUSHION_FIRST;
    } else if (!isEight && snap.firstBallHitId && snap.firstBallHitId !== 1) {
      foulDetected = FOUL_CODES.BREAK_WRONG_BALL_FIRST;
    } else if (isEight && !snap.firstBallHitId && !snap.contactMade) {
      foulDetected = FOUL_CODES.NO_CONTACT;
    } else if (ballsPocketedThisShot.length === 0 && cushionsHit < 4) {
      foulDetected = FOUL_CODES.BREAK_INSUFFICIENT_CUSHIONS;
    }
  }

  const isOnePocket = snap.disciplineFamily === 'onepocket';
  const isEight = snap.disciplineFamily === 'eightball';

  if (!foulDetected && snap.firstBallHitId && snap.phase !== 'break' && !isOnePocket && !isStraight) {
    if (isEight) {
      if (!Array.isArray(snap.legalObjectIds) || !snap.legalObjectIds.includes(snap.firstBallHitId)) {
        foulDetected = FOUL_CODES.WRONG_BALL_FIRST;
      }
    } else if (snap.lowestBallId != null && snap.firstBallHitId !== snap.lowestBallId) {
      foulDetected = FOUL_CODES.WRONG_BALL_FIRST;
    }
  }

  if (!foulDetected && !snap.contactMade && !snap.isPushOut && snap.phase !== 'break') {
    foulDetected = FOUL_CODES.NO_CONTACT;
  }

  // Play strokes only. Opening break uses discipline-specific rail/pocket rules
  // (e.g. 8-ball CSI 2-3-1 four object cushions / illegal-break), not no-rail.
  if (
    !foulDetected
    && snap.phase !== 'break'
    && snap.contactMade
    && !snap.railAfterContact
  ) {
    const ballsPocketedThisShot = snap.balls.filter(
      (ball) => ball.pocketed && !ball.wasPocketedBeforeShot
    );
    if (ballsPocketedThisShot.length === 0) {
      foulDetected = FOUL_CODES.NO_RAIL_CONTACT;
    }
  }

  return foulDetected;
}

/**
 * Push-out path: only a scratch is a foul (shipping settle special-case).
 * @param {{ cueVisible: boolean, cueScratched?: boolean }} physical
 * @returns {'scratch'|null}
 */
export function classifyPushOutFoul(physical) {
  if (physical.cueScratched === true) return FOUL_CODES.SCRATCH;
  if (physical.cueVisible === false) return FOUL_CODES.SCRATCH;
  return null;
}

/**
 * Map PhysicalShotResult + ShotContext into FoulClassifyInput.
 * @param {import('../contracts.js').PhysicalShotResult} physical
 * @param {import('../contracts.js').ShotContext} ctx
 * @param {object} [tableExtras]
 */
export function foulInputFromPhysical(physical, ctx, tableExtras = {}) {
  const balls = tableExtras.balls
    || physical.table?.balls
    || [];
  return {
    isPushOut: Boolean(ctx.isPushOutStroke),
    cueVisible: !physical.cueScratched,
    phase: ctx.isBreakShot || tableExtras.phase === 'break' ? 'break' : (tableExtras.phase || 'play'),
    firstBallHitId: physical.firstBallHitId,
    contactMade: physical.contactMade,
    railAfterContact: physical.railAfterContact,
    objectCushionCount: (physical.objectCushionIds || []).length,
    cueCushionBeforeContact: physical.cueCushionBeforeContact,
    balls,
    lowestBallId: ctx.lowestIdAtStrokeStart ?? null,
    legalObjectIds: ctx.legalObjectIdsAtStrokeStart ?? null,
    disciplineFamily: ctx.disciplineFamily,
    shooterTargetPocket: ctx.shooterTargetPocket ?? null
  };
}
