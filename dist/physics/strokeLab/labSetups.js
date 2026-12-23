/**
 * Repeatable Stroke Lab layouts — cue + object balls only (no match rules).
 */
import {
  TABLE_WIDTH,
  TABLE_HEIGHT,
  KITCHEN_RIGHT,
  FOOT_SPOT_X,
  FOOT_SPOT_Y,
  BALL_RADIUS
} from '../constants.js';

function ball(id, x, y, color, number = null) {
  return {
    id,
    number,
    x,
    y,
    vx: 0,
    vy: 0,
    visible: true,
    isMoving: false,
    pocketed: false,
    spinX: 0,
    spinY: 0,
    spinFollow: 0,
    spinSide: 0,
    rotation: 0,
    color
  };
}

function cueAt(x, y) {
  return ball('cue', x, y, '#f5f0e6', 0);
}

/** Aim from cue toward target (radians). */
export function aimToward(cue, target) {
  return Math.atan2(target.y - cue.y, target.x - cue.x);
}

export const LAB_SETUPS = [
  {
    id: 'straight',
    label: 'Straight',
    build() {
      const cue = cueAt(KITCHEN_RIGHT - 40, TABLE_HEIGHT / 2);
      const object = ball('ob1', FOOT_SPOT_X - 20, TABLE_HEIGHT / 2, '#f0c040', 1);
      return {
        cueBall: cue,
        balls: [object],
        aimAngle: aimToward(cue, object)
      };
    }
  },
  {
    id: 'cut',
    label: 'Cut',
    build() {
      const cue = cueAt(KITCHEN_RIGHT - 10, TABLE_HEIGHT / 2 + 36);
      const object = ball('ob1', FOOT_SPOT_X - 40, TABLE_HEIGHT / 2 - 28, '#f0c040', 1);
      return {
        cueBall: cue,
        balls: [object],
        aimAngle: aimToward(cue, object)
      };
    }
  },
  {
    id: 'position',
    label: 'Position',
    build() {
      const cue = cueAt(220, TABLE_HEIGHT / 2 + 8);
      const object = ball('ob1', 380, TABLE_HEIGHT / 2 - 6, '#f0c040', 1);
      return {
        cueBall: cue,
        balls: [object],
        aimAngle: aimToward(cue, object)
      };
    }
  },
  {
    id: 'break',
    label: 'Break',
    build() {
      const cue = cueAt(KITCHEN_RIGHT - 50, TABLE_HEIGHT / 2);
      const apexX = FOOT_SPOT_X;
      const apexY = FOOT_SPOT_Y;
      const gap = BALL_RADIUS * 2 + 0.4;
      const balls = [
        ball('ob1', apexX, apexY, '#f0c040', 1),
        ball('ob2', apexX + gap * 0.866, apexY - gap / 2, '#2b6cb0', 2),
        ball('ob3', apexX + gap * 0.866, apexY + gap / 2, '#c53030', 3),
        ball('ob4', apexX + gap * 1.732, apexY - gap, '#7b341e', 4),
        ball('ob5', apexX + gap * 1.732, apexY, '#1a365d', 5),
        ball('ob6', apexX + gap * 1.732, apexY + gap, '#276749', 6)
      ];
      return {
        cueBall: cue,
        balls,
        aimAngle: aimToward(cue, balls[0])
      };
    }
  }
];

export function getSetupById(id) {
  return LAB_SETUPS.find((s) => s.id === id) || LAB_SETUPS[0];
}

export function cloneSetupState(built) {
  return {
    cueBall: { ...built.cueBall },
    balls: built.balls.map((b) => ({ ...b })),
    aimAngle: built.aimAngle
  };
}

export { TABLE_WIDTH, TABLE_HEIGHT };
