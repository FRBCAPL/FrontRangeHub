// Shared gameplay/table constants for the ten-ball component

/** Bump when table geometry / pocket / kitchen layout constants change. */
export const TABLE_CONFIG_VERSION = '5.0';

export const TABLE_WIDTH = 600;
export const TABLE_HEIGHT = 300;

export const BALL_SIZE = 15;
export const BALL_RADIUS = BALL_SIZE / 2;

export const PLAYFIELD_OFFSET_X = 0;
export const PLAYFIELD_OFFSET_Y = 0;

// Pocket forgiveness factors (reduced for more realistic pocket size)
export const CORNER_MARGIN_FACTOR = 1.3; // slightly tight corners
export const SIDE_MARGIN_FACTOR = 0.9;   // tighter side pockets to prevent rail dribbles

// Kitchen area (behind the head string) - for break shots and ball-in-hand
export const KITCHEN_LEFT = 30;  // Start from the felt (not the rail)
export const KITCHEN_RIGHT = 160; // Head string position (middle diamond)
export const KITCHEN_TOP = 24.5;
export const KITCHEN_BOTTOM = 270.18;

// Spots
export const FOOT_SPOT_X = TABLE_WIDTH * 0.75; // Apex (front) spot where the rack's head ball sits
export const FOOT_SPOT_Y = TABLE_HEIGHT / 2;

// Pocket drop fudge factor (extra distance beyond pocket margin for a ball to be considered dropped)
// Smaller fudge = less forgiving pockets
export const POCKET_DROP_FUDGE = BALL_RADIUS * 0.1; // smaller allowance

// Approach constraints to prevent unrealistic rail-dribble drops
// Require the ball to be moving generally toward the pocket to be accepted
export const SIDE_POCKET_APPROACH_DOT = 0.7;   // cosine threshold (~45° cone)
export const CORNER_POCKET_APPROACH_DOT = 0.45; // slightly more permissive for corners
export const MIN_RADIAL_SPEED_TO_DROP = 0.05;   // minimum velocity component toward pocket

// Physics constants for ball movement and collisions.
// Tuned so a cue ball sent along the length of the table, hitting no other ball:
// half power goes end rail to end rail, back to the start rail, and dies near the middle;
// full power continues that path for one more down-and-back and also dies near the middle.
export const FRICTION = 0.984;          // Felt drag per frame
// Settle band: only true creep gets extra drag. Keep it low/soft so roll-out still drifts
// instead of hitting a hard brake and freezing in place.
export const SETTLE_SPEED = 0.15;       // Below this, blend toward settle friction
export const SETTLE_FRICTION = 0.96;    // Milder creep drag (was 0.92 — felt like an early stop)
export const SETTLE_BLEND_FLOOR = 0.04; // Full settle friction at/under this speed

export function feltDrag(speed) {
  if (!(speed < SETTLE_SPEED)) return FRICTION;
  if (!(speed > SETTLE_BLEND_FLOOR)) return SETTLE_FRICTION;
  // Smooth blend so the last few feet of roll fade out instead of slamming to a stop.
  const t = (speed - SETTLE_BLEND_FLOOR) / (SETTLE_SPEED - SETTLE_BLEND_FLOOR);
  return SETTLE_FRICTION + t * (FRICTION - SETTLE_FRICTION);
}

// Precomputed once from Node so every engine multiplies by the same bits.
// Live shots use 16 substeps; the aim-preview path uses 20.
const FRICTION_PER_SUBSTEP_16 = 0.9989924215777479;
const SETTLE_PER_SUBSTEP_16 = 0.9974518773325359;
const FRICTION_PER_SUBSTEP_20 = 0.999193856012305;
const SETTLE_PER_SUBSTEP_20 = 0.9979609819015224;
const SPIN_DECAY_PER_SUBSTEP_16 = 0.9967993022898115;
const SPIN_DECAY_PER_SUBSTEP_20 = 0.9974386212234697;

/** Per-substep felt drag. Constant speeds use a written factor; the settle blend still uses Math.pow. */
export function feltDragPerSubstep(speed, subSteps) {
  const drag = feltDrag(speed);
  if (subSteps === 16) {
    if (drag === FRICTION) return FRICTION_PER_SUBSTEP_16;
    if (drag === SETTLE_FRICTION) return SETTLE_PER_SUBSTEP_16;
  } else if (subSteps === 20) {
    if (drag === FRICTION) return FRICTION_PER_SUBSTEP_20;
    if (drag === SETTLE_FRICTION) return SETTLE_PER_SUBSTEP_20;
  }
  return Math.pow(drag, 1 / subSteps);
}

export function spinDecayPerSubstep(subSteps) {
  if (subSteps === 16) return SPIN_DECAY_PER_SUBSTEP_16;
  if (subSteps === 20) return SPIN_DECAY_PER_SUBSTEP_20;
  return Math.pow(SPIN_DECAY, 1 / subSteps);
}

// The spin control is a cue-ball face. Up is follow, down is draw, right is right english.
export function englishFromControl(amount, directionDegrees) {
  const rad = (directionDegrees * Math.PI) / 180;
  return {
    follow: -Math.sin(rad) * amount,
    side: Math.cos(rad) * amount
  };
}

/**
 * Rail-first english (no mid-cloth swerve — that comes later with a stroke-accuracy meter).
 * spinSide / spinFollow must NOT bend the cue path until a cushion or object-ball contact.
 */
/** Side english kick off a cushion — full useful effect at max tip (aim + live). */
export const RAIL_ENGLISH_KICK = 0.5;
/** Follow grips the cushion; draw leaves more rebound speed (carry down-table). */
export const RAIL_FOLLOW_GRIP = 0.22;
/** Clamp rail normal-speed scale from follow/draw so rebound stays believable. */
export const RAIL_FOLLOW_GRIP_MIN = 0.72;
export const RAIL_FOLLOW_GRIP_MAX = 1.28;
/** Follow / draw transfer into cue velocity after object contact. */
export const HIT_FOLLOW = 0.36;
/** Side throw on the object ball — keep minimal (real throw is small). */
export const HIT_SIDE_THROW = 0.045;
/** Side remaining after object hit so a later rail still feels almost full english. */
export const HIT_SIDE_KEEP = 0.9;
/** Follow/draw remaining after object hit so the next cushion still feels tip spin. */
export const HIT_FOLLOW_KEEP = 0.48;

// Side english changes the rebound angle. Follow grips; draw springs a little.
export function applyRailEnglish(ball, axis, incomingSpeed) {
  const side = ball.spinSide || 0;
  const follow = ball.spinFollow || 0;
  if (!side && !follow) return;
  const kick = side * Math.abs(incomingSpeed) * RAIL_ENGLISH_KICK;
  // Positive side = right english (CCW from above): lengthens / opens consistently per rail.
  if (axis === 'x') ball.vy += Math.sign(incomingSpeed || 1) * kick;
  else ball.vx -= Math.sign(incomingSpeed || 1) * kick;
  const grip = Math.min(
    RAIL_FOLLOW_GRIP_MAX,
    Math.max(RAIL_FOLLOW_GRIP_MIN, 1 - follow * RAIL_FOLLOW_GRIP)
  );
  if (axis === 'x') ball.vx *= grip;
  else ball.vy *= grip;
  ball.spinSide *= 0.5;
  ball.spinFollow *= 0.55;
}

// After object contact only: follow/draw move the cue; side adds a light throw. Path before contact is unchanged.
export function applyHitEnglish(cue, objectBall, preVx, preVy) {
  const follow = cue.spinFollow || 0;
  const side = cue.spinSide || 0;
  if (!follow && !side) return;
  const speed = Math.sqrt(preVx * preVx + preVy * preVy);
  if (speed < 0.4) return;
  const dirX = preVx / speed;
  const dirY = preVy / speed;
  // Follow continues through; draw pulls the cue back along the shot line.
  cue.vx += dirX * follow * speed * HIT_FOLLOW;
  cue.vy += dirY * follow * speed * HIT_FOLLOW;
  // Minimal cut-induced throw from side english.
  const throwAmt = side * speed * HIT_SIDE_THROW;
  const rightX = -dirY;
  const rightY = dirX;
  objectBall.vx += rightX * throwAmt;
  objectBall.vy += rightY * throwAmt;
  cue.vx -= rightX * throwAmt * 0.3;
  cue.vy -= rightY * throwAmt * 0.3;
  // Keep most side + some follow/draw for the next rail (bottom-right still opens + carries).
  cue.spinFollow = follow * HIT_FOLLOW_KEEP;
  cue.spinSide *= HIT_SIDE_KEEP;
}
export const RAIL_FRICTION = 0.955;     // Speed kept on a cushion, before bounce
export const CUSHION_BOUNCE = 0.953;    // Combined with rail friction, cushions keep about 91% of speed
export const MAX_SHOT_SPEED = 46;       // Cue speed at full power, in table pixels per frame
// Tiny hit variance so live rolls are not pixel-perfect to the aim preview.
export const SHOT_ANGLE_JITTER = 0.02;  // ± radians (~1.1°) applied at strike only
export const SHOT_POWER_JITTER = 0.05;  // ± fraction of power applied at strike only
export const SPIN_DECAY = 0.95;         // How quickly spin decays
export const MAX_SPIN = 0.3;            // Maximum spin effect on ball movement
export const SPIN_TRANSFER = 0.8;       // How much spin transfers in collisions


