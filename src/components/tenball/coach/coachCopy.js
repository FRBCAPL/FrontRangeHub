/**
 * Situational coach copy — keep short; TipManager auto-dismisses ~8s.
 * @param {{ gameLabel?: string, lowestId?: number|null, isOnePocket?: boolean, isRotation?: boolean }} ctx
 */
export function bihBreakTip(ctx) {
  return 'Ball in hand in the kitchen — place the cue ball for a clean hit into the rack (or the lowest ball after the break).';
}

/** Scratch / kitchen BIH during play (One Pocket, Straight Pool, etc.). */
export function bihKitchenPlayTip(ctx) {
  if (ctx.isOnePocket) {
    return 'Kitchen ball in hand — place the cue behind the head string, then shoot toward your pocket.';
  }
  return 'Kitchen ball in hand — place the cue behind the head string.';
}

export function bihPlayTip(ctx) {
  // Rotation-only shape line — One Pocket / 8-Ball should not mention "the 1".
  const lowest = ctx.isRotation && ctx.lowestId != null
    ? ` Aim to leave shape on the ${ctx.lowestId} (or your next ball).`
    : '';
  return `Ball in hand anywhere — place the cue for an easy angle, not just a make.${lowest}`;
}

export function pushOutTip(ctx) {
  const game = ctx.gameLabel || 'this game';
  return `Push-out is available (${game}). If the table is awkward, declare Push Out, move the cue, then your opponent chooses who shoots.`;
}

/** After Shoot Normally — table still looks like a push. */
export function pushOutRecommendedTip(ctx) {
  const ball = ctx.lowestId != null ? `the ${ctx.lowestId}` : 'the lowest ball';
  if (ctx.pushReason === 'blocked') {
    return `${ball} looks buried — no clean hit from here. Push Out is still available; use it before you foul trying to dig it out.`;
  }
  return `${ball} looks like a tough / thin leave. Push Out is still available — better than forcing a foul. Tap “Push out?” then shoot the leave.`;
}

export function safetyHardTip(ctx) {
  if (ctx.isStraightPool) {
    return 'This line looks tough — consider tapping Safety? before you shoot. Pocketed balls on a safety are spotted and your inning ends clean.';
  }
  return 'Tough shot — a safety can be smarter than forcing it. Tap Safety? if you want to leave the opponent nothing easy.';
}

export function rotationShapeTip(ctx) {
  const lowest = ctx.lowestId != null ? `the ${ctx.lowestId}` : 'the lowest ball';
  return `Plan two balls ahead: pocket ${lowest}, and leave the cue in shape for the next one.`;
}

export function eightOpenTip() {
  return 'Table is open — you may hit any ball except the 8 first. Prefer a solid or stripe you can run after the make.';
}
