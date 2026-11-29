/**
 * Pure call-shot illegal pocket detection (10-Ball / call-shot rotation).
 * Mirrors SimplePoolGame.detectIllegallyPocketedBalls shipping behavior.
 */

/**
 * @param {object} args
 * @param {boolean} args.callShot
 * @param {'break'|'play'} args.phase
 * @param {boolean} args.isPushOut
 * @param {{ ballId: number|null, pocketId: string|null }} args.call
 * @param {Array<{id:number, pocketed?:boolean, wasPocketedBeforeShot?:boolean, pocketedPocket?:string|null}>} args.balls
 * @returns {number[]} illegally pocketed ball ids
 */
export function detectIllegalCallPocketIds({
  callShot,
  phase,
  isPushOut,
  call,
  balls
}) {
  if (!callShot || phase === 'break' || isPushOut) return [];

  const pocketedThisShot = (balls || []).filter(
    (ball) => ball.pocketed && !ball.wasPocketedBeforeShot
  );
  if (pocketedThisShot.length === 0) return [];

  const illegally = [];
  pocketedThisShot.forEach((ball) => {
    if (ball.id === call?.ballId) {
      if (ball.pocketedPocket !== call.pocketId) {
        illegally.push(ball.id);
      }
    } else {
      const calledBallPocketed = pocketedThisShot.find((b) => b.id === call?.ballId);
      if (!calledBallPocketed || calledBallPocketed.pocketedPocket !== call.pocketId) {
        illegally.push(ball.id);
      }
    }
  });
  return illegally;
}

/**
 * True when the called ball fell in the called pocket this shot.
 * @param {{ ballId: number|null, pocketId: string|null }} call
 * @param {Array<{id:number, pocketed?:boolean, wasPocketedBeforeShot?:boolean, pocketedPocket?:string|null}>} balls
 */
export function calledShotMade(call, balls) {
  if (!call?.ballId || !call?.pocketId) return false;
  return (balls || []).some(
    (ball) => (
      ball.pocketed
      && !ball.wasPocketedBeforeShot
      && ball.id === call.ballId
      && ball.pocketedPocket === call.pocketId
    )
  );
}
