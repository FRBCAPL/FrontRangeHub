/**
 * Called-shot information on session commands.
 *
 * - An omitted `call` on shot submission leaves the committed call unchanged.
 * - `call: null`, or a call whose ball and pocket are both null, clears it.
 * - Ball and pocket identifiers are validated before they reach the rules.
 */

export const CALL_POCKET_IDS = Object.freeze([
  'top-left',
  'top-center',
  'top-right',
  'bottom-left',
  'bottom-center',
  'bottom-right'
]);

const EMPTY_CALL = Object.freeze({ ballId: null, pocketId: null });

export function emptyCall() {
  return { ...EMPTY_CALL };
}

/**
 * @returns {{ ok: true, present: false }
 *   | { ok: true, present: true, call: { ballId: number|null, pocketId: string|null } }
 *   | { ok: false, errors: string[] }}
 */
export function validateCall(call, { present = true } = {}) {
  if (!present || call === undefined) return { ok: true, present: false };
  if (call === null) return { ok: true, present: true, call: emptyCall(), cleared: true };
  if (typeof call !== 'object' || Array.isArray(call)) {
    return { ok: false, errors: ['invalid-call'] };
  }
  const hasBall = Object.prototype.hasOwnProperty.call(call, 'ballId');
  const hasPocket = Object.prototype.hasOwnProperty.call(call, 'pocketId');
  // An object that names neither field is ambiguous, so it leaves the committed call unchanged.
  if (!hasBall && !hasPocket) return { ok: true, present: false };

  const errors = [];
  let ballId = null;
  if (call.ballId != null) {
    const n = typeof call.ballId === 'number'
      ? call.ballId
      : (typeof call.ballId === 'string' && /^\d+$/.test(call.ballId) ? Number(call.ballId) : NaN);
    if (!Number.isInteger(n) || n < 1 || n > 15) errors.push('invalid-call-ball');
    else ballId = n;
  }

  let pocketId = null;
  if (call.pocketId != null) {
    if (typeof call.pocketId !== 'string' || !CALL_POCKET_IDS.includes(call.pocketId)) {
      errors.push('invalid-call-pocket');
    } else {
      pocketId = call.pocketId;
    }
  }

  if (errors.length) return { ok: false, errors };
  const cleared = ballId == null && pocketId == null && hasBall && hasPocket;
  return {
    ok: true,
    present: true,
    partial: (ballId == null) !== (pocketId == null),
    cleared,
    call: { ballId, pocketId }
  };
}

const DISCIPLINE_MAX_BALL = Object.freeze({
  nineball: 9,
  'nine-ball': 9,
  tenball: 10,
  'ten-ball': 10,
  eightball: 15,
  'eight-ball': 15,
  onepocket: 15,
  'one-pocket': 15,
  straightpool: 15,
  'straight-pool': 15
});

export function disciplineMaxBall(discipline) {
  const key = String(discipline || '').toLowerCase().replace(/[\s_]/g, '');
  return DISCIPLINE_MAX_BALL[key] ?? DISCIPLINE_MAX_BALL[String(discipline || '').toLowerCase()] ?? 15;
}

/**
 * Context checks for a call that will be committed.
 * Partial calls are allowed while the player is still selecting (`allowPartial`).
 * A final shot submission rejects a partial call.
 */
export function validateCallForTable(call, {
  discipline = null,
  table = null,
  allowPartial = false
} = {}) {
  if (!call || typeof call !== 'object') return { ok: true };
  const errors = [];
  const { ballId, pocketId } = call;
  if (!allowPartial && ((ballId == null) !== (pocketId == null))) {
    errors.push('incomplete-call');
  }
  if (ballId != null) {
    if (ballId > disciplineMaxBall(discipline)) errors.push('call-ball-outside-discipline');
    const balls = Array.isArray(table?.balls) ? table.balls : null;
    if (balls) {
      const found = balls.find((b) => Number(b.id) === Number(ballId));
      if (!found || found.pocketed || found.visible === false) {
        errors.push('call-ball-unavailable');
      }
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true };
}
