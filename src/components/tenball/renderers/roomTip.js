import { tipFromCoachEnglish } from '../coach/shotCoach.js';

/**
 * Convert the live Play Pool english control into the 3D cue-tip face.
 * Reuses the established coach/Side Cue conversion:
 * x = right english, y = follow. Physics still uses englishFromControl.
 */
export function roomTipFromEnglish(english, englishDirection) {
  const amount = Math.abs(Number(english) || 0);
  const tip = tipFromCoachEnglish(amount, englishDirection);
  return {
    tipX: tip.tipX,
    tipY: tip.tipY,
    radius: Math.hypot(tip.tipX, tip.tipY)
  };
}

/**
 * World-space cue offset used by the integrated 3D stick.
 * Matches the approved practice-room placement once tipX/tipY are correct.
 */
export function roomCueTipOffset(angle, tip, radius) {
  const x = Math.cos(angle);
  const z = Math.sin(angle);
  const scale = (Number(radius) || 0) * 0.8;
  return {
    x: -z * (Number(tip?.tipX) || 0) * scale,
    y: (Number(tip?.tipY) || 0) * scale,
    z: x * (Number(tip?.tipX) || 0) * scale
  };
}
