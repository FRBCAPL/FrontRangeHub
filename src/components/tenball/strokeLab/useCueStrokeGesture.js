import { useCallback, useRef } from 'react';
import { BALL_RADIUS } from '../constants.js';
import { SHOOT_MODES, clamp } from './labConfig.js';
import {
  powerFromPull,
  powerFromNaturalStroke,
  powerFromSideCueStroke,
  projectCueGesture,
  timingFromLateral
} from './strokeMath.js';
import { tipToEnglish, bleedTipFromStroke } from './tipEnglish.js';

/** Min peak backswing (0…1) before a side-cue contact cross can fire. */
const SIDE_COMMIT_PULL = 0.14;
/** Min forward rail speed (norm/ms) to count as a committed stroke. */
const SIDE_COMMIT_SPEED = 0.00028;

/**
 * Shared cue stroke state machine for table + side cue + mobile lane.
 */
export default function useCueStrokeGesture({
  mode,
  config,
  ladderPower,
  getCueBall,
  getAimAngle,
  onCuePose,
  onLivePower,
  onFire,
  onAimDrag,
  onStrokeStarted,
  onStrokeEnded,
  /** Side cue: () => ({ tipX, tipY }) english intent from tip ball. */
  getTipIntent,
  /** Live delivered tip preview while stroking (side cue). */
  onDeliveredTip
}) {
  const activeRef = useRef(false);
  const phaseRef = useRef(null); // 'aim' | 'stroke'
  const sideCueRef = useRef(false);
  const lastSampleRef = useRef(null);
  const peakPullRef = useRef(0);
  const peakPullNormRef = useRef(0);
  const peakForwardRef = useRef(0);
  const deliverySpeedsRef = useRef([]);
  const contactLateralRef = useRef(0);
  const smoothnessRef = useRef({ samples: 0, jerk: 0 });
  const firedRef = useRef(false);
  const committedRef = useRef(false);

  const emitPose = useCallback((pull, lateral, livePower) => {
    onCuePose?.({ pull, lateral });
    onLivePower?.(livePower);
  }, [onCuePose, onLivePower]);

  const finishStrokeSession = useCallback(() => {
    onDeliveredTip?.(null);
    onStrokeEnded?.();
  }, [onDeliveredTip, onStrokeEnded]);

  const resetGesture = useCallback(() => {
    activeRef.current = false;
    phaseRef.current = null;
    sideCueRef.current = false;
    lastSampleRef.current = null;
    peakPullRef.current = 0;
    peakPullNormRef.current = 0;
    peakForwardRef.current = 0;
    deliverySpeedsRef.current = [];
    contactLateralRef.current = 0;
    smoothnessRef.current = { samples: 0, jerk: 0 };
    firedRef.current = false;
    committedRef.current = false;
    emitPose(0, 0, 0);
    finishStrokeSession();
  }, [emitPose, finishStrokeSession]);

  const maxPull = () => Math.max(20, Number(config.maxPullPx) || 120);

  const gestureFromTablePoint = useCallback((tableX, tableY) => {
    const cue = getCueBall?.();
    if (!cue) return null;
    return projectCueGesture({
      pointerX: tableX,
      pointerY: tableY,
      cueX: cue.x,
      cueY: cue.y,
      aimAngle: getAimAngle?.() ?? 0,
      ballRadius: BALL_RADIUS
    });
  }, [getAimAngle, getCueBall]);

  /** Phone lane (legacy): top = pull, bottom = contact. */
  const gestureFromLane = useCallback((nx, ny) => {
    const cue = getCueBall?.();
    if (!cue) return null;
    const aimAngle = getAimAngle?.() ?? 0;
    const pull = clamp((0.85 - ny) / 0.75, 0, 1) * maxPull();
    const lateral = (nx - 0.5) * 2 * (config.accuracyTolerancePx || 90) * 0.7;
    const ux = Math.cos(aimAngle);
    const uy = Math.sin(aimAngle);
    const restX = cue.x - ux * BALL_RADIUS;
    const restY = cue.y - uy * BALL_RADIUS;
    return projectCueGesture({
      pointerX: restX - ux * pull - uy * lateral,
      pointerY: restY - uy * pull + ux * lateral,
      cueX: cue.x,
      cueY: cue.y,
      aimAngle,
      ballRadius: BALL_RADIUS
    });
  }, [config, getAimAngle, getCueBall]);

  /**
   * Side cue: Hit at top (ny=0), Pull at bottom (ny=1).
   */
  const gestureFromSideCue = useCallback((nx, ny) => {
    const cue = getCueBall?.();
    if (!cue) return null;
    const pullNorm = clamp(ny, 0, 1);
    const pull = pullNorm * maxPull();
    const lateral = (nx - 0.5) * 2 * (config.accuracyTolerancePx || 110) * 0.18;
    const aimAngle = getAimAngle?.() ?? 0;
    const ux = Math.cos(aimAngle);
    const uy = Math.sin(aimAngle);
    const restX = cue.x - ux * BALL_RADIUS;
    const restY = cue.y - uy * BALL_RADIUS;
    return {
      pull,
      pullNorm,
      sideCue: true,
      pastContact: 0,
      lateral,
      restX,
      restY,
      tipX: restX - ux * pull,
      tipY: restY - uy * pull
    };
  }, [config, getAimAngle, getCueBall]);

  const deliverySpeed = () => {
    const samples = deliverySpeedsRef.current;
    if (!samples.length) return peakForwardRef.current;
    const sorted = [...samples].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  };

  const resolveDeliverySpeed = (instant = 0) => Math.max(
    Number(instant) || 0,
    peakForwardRef.current,
    deliverySpeed()
  );

  const emitDeliveredTip = useCallback((lateralPx) => {
    if (!sideCueRef.current) return;
    const tip = getTipIntent?.() || { tipX: 0, tipY: 0 };
    const delivered = bleedTipFromStroke(tip.tipX, tip.tipY, lateralPx, config);
    onDeliveredTip?.(delivered);
  }, [config, getTipIntent, onDeliveredTip]);

  const fireShot = useCallback((g, forwardSpeed, fromCross) => {
    if (firedRef.current) return;
    firedRef.current = true;
    activeRef.current = false;

    const smooth = smoothnessRef.current;
    const smoothnessScore = smooth.samples > 2
      ? Math.max(0, 1 - smooth.jerk / (smooth.samples * 22))
      : 1;

    const lateralForAim = contactLateralRef.current;
    const side = sideCueRef.current;

    if (mode === SHOOT_MODES.PULL_RELEASE) {
      const pull = Math.max(peakPullRef.current, g?.pull || 0);
      if (pull < 8) {
        resetGesture();
        return;
      }
      const power = powerFromPull(pull, config);
      onFire?.({
        power,
        timingOffset: timingFromLateral(lateralForAim, config),
        powerOffset: 0,
        intendedPower: power,
        lateralPx: lateralForAim,
        smoothness: smoothnessScore
      });
      resetGesture();
      return;
    }

    const speed = resolveDeliverySpeed(forwardSpeed);

    if (!fromCross) {
      if (side) {
        // Side cue: release without contact = warm-up / cancel, never fire.
        resetGesture();
        return;
      }
      const pullOk = peakPullRef.current >= 8;
      const movingIn = speed >= (Number(config.fireSpeedMin) || 0.045) * 0.35;
      const nearContact = (g?.pull ?? 99) < 28;
      if (!(pullOk && movingIn && nearContact)) {
        resetGesture();
        return;
      }
    }

    if (side && fromCross) {
      const pullOk = peakPullNormRef.current >= SIDE_COMMIT_PULL && committedRef.current;
      const movingIn = speed >= SIDE_COMMIT_SPEED;
      if (!(pullOk && movingIn)) {
        // Feather / incomplete — treat as practice stroke
        resetGesture();
        return;
      }
    }

    let power = side
      ? powerFromSideCueStroke(0, peakPullNormRef.current, config)
      : powerFromNaturalStroke(
        Math.max(speed, Number(config.fireSpeedMin) || 0.04),
        peakPullRef.current,
        config
      );
    let powerOffset = 0;
    let intendedPower = power;

    if (mode === SHOOT_MODES.STROKE_LADDER) {
      intendedPower = clamp(ladderPower ?? config.ladderPower ?? 0.28, 0.05, 1);
      powerOffset = clamp((power - intendedPower) / 0.45, -1, 1);
      power = intendedPower;
    }

    let english = 0;
    let englishDirection = 90;
    if (side) {
      const tip = getTipIntent?.() || { tipX: 0, tipY: 0 };
      const delivered = bleedTipFromStroke(tip.tipX, tip.tipY, lateralForAim, config);
      const resolved = tipToEnglish(delivered.tipX, delivered.tipY);
      english = resolved.english;
      englishDirection = resolved.englishDirection;
    }

    onFire?.({
      power,
      timingOffset: timingFromLateral(lateralForAim, config),
      powerOffset,
      intendedPower,
      deliveredPreview: power,
      lateralPx: lateralForAim,
      forwardSpeed: speed,
      smoothness: smoothnessScore,
      english,
      englishDirection
    });
    resetGesture();
  }, [config, getTipIntent, ladderPower, mode, onFire, resetGesture]);

  const begin = useCallback((g, { forceStroke = false } = {}) => {
    const cue = getCueBall?.();
    if (!cue?.visible || !g) return false;

    const startStroke = forceStroke || g.pull >= 4;
    activeRef.current = true;
    firedRef.current = false;
    committedRef.current = false;
    sideCueRef.current = Boolean(g.sideCue);
    peakPullRef.current = g.pull;
    peakPullNormRef.current = g.pullNorm != null ? g.pullNorm : g.pull / maxPull();
    peakForwardRef.current = 0;
    deliverySpeedsRef.current = [];
    contactLateralRef.current = g.lateral || 0;
    lastSampleRef.current = {
      t: performance.now(),
      pull: g.pull,
      pullNorm: g.pullNorm != null ? g.pullNorm : g.pull / maxPull(),
      lateral: g.lateral,
      dPull: 0,
      forwardSpeed: 0
    };
    smoothnessRef.current = { samples: 0, jerk: 0 };

    if (startStroke) {
      phaseRef.current = 'stroke';
      onStrokeStarted?.();
      const preview = sideCueRef.current
        ? powerFromSideCueStroke(0, peakPullNormRef.current, config)
        : powerFromPull(g.pull, config) * 0.4;
      emitPose(g.pull, g.lateral, preview);
      if (sideCueRef.current) emitDeliveredTip(g.lateral || 0);
      return true;
    }

    phaseRef.current = 'aim';
    onAimDrag?.(g);
    emitPose(0, 0, 0);
    return true;
  }, [config, emitDeliveredTip, emitPose, getCueBall, onAimDrag, onStrokeStarted]);

  const move = useCallback((g) => {
    if (!activeRef.current || !g || firedRef.current) return;

    if (phaseRef.current === 'aim') {
      if (g.pull >= 8) {
        phaseRef.current = 'stroke';
        onStrokeStarted?.();
      } else {
        onAimDrag?.(g);
        return;
      }
    }

    const now = performance.now();
    const prev = lastSampleRef.current;
    const side = sideCueRef.current || Boolean(g.sideCue);
    sideCueRef.current = side;

    const pullNorm = g.pullNorm != null ? g.pullNorm : g.pull / maxPull();
    peakPullRef.current = Math.max(peakPullRef.current, g.pull);
    peakPullNormRef.current = Math.max(peakPullNormRef.current, pullNorm);
    if (side && peakPullNormRef.current >= SIDE_COMMIT_PULL) {
      committedRef.current = true;
    }

    if (side ? pullNorm < 0.28 : g.pull < 36) {
      contactLateralRef.current = g.lateral;
    }

    let forwardSpeed = 0;
    if (prev) {
      const dt = Math.max(1, now - prev.t);
      if (side) {
        const prevNorm = prev.pullNorm != null ? prev.pullNorm : prev.pull / maxPull();
        forwardSpeed = (prevNorm - pullNorm) / dt;
      } else {
        forwardSpeed = (prev.pull - g.pull) / dt;
      }
      if (forwardSpeed > (side ? 0.00015 : 0.02)) {
        peakForwardRef.current = Math.max(peakForwardRef.current, forwardSpeed);
        const list = deliverySpeedsRef.current;
        list.push(forwardSpeed);
        if (list.length > 8) list.shift();
      }
      smoothnessRef.current.samples += 1;
      smoothnessRef.current.jerk += Math.abs(g.lateral - prev.lateral)
        + Math.abs((prev.pull - g.pull) - (prev.dPull || 0));
      lastSampleRef.current = {
        t: now,
        pull: g.pull,
        pullNorm,
        lateral: g.lateral,
        dPull: prev.pull - g.pull,
        forwardSpeed
      };
    } else {
      lastSampleRef.current = {
        t: now, pull: g.pull, pullNorm, lateral: g.lateral, dPull: 0, forwardSpeed: 0
      };
    }

    let livePower;
    if (mode === SHOOT_MODES.PULL_RELEASE) {
      livePower = powerFromPull(Math.max(g.pull, peakPullRef.current), config);
    } else if (side) {
      livePower = powerFromSideCueStroke(
        0,
        Math.max(pullNorm, peakPullNormRef.current),
        config
      );
    } else {
      livePower = forwardSpeed > 0 || peakForwardRef.current > 0
        ? powerFromNaturalStroke(
          resolveDeliverySpeed(forwardSpeed),
          peakPullRef.current,
          config
        )
        : powerFromPull(g.pull, config) * 0.4;
    }
    emitPose(g.pull, g.lateral, livePower);
    if (side) emitDeliveredTip(g.lateral);

    if (mode === SHOOT_MODES.PULL_RELEASE) return;

    if (prev) {
      if (side) {
        const prevNorm = prev.pullNorm != null ? prev.pullNorm : prev.pull / maxPull();
        const crossed = prevNorm > 0.06 && pullNorm <= 0.06 && forwardSpeed >= SIDE_COMMIT_SPEED;
        if (crossed && committedRef.current && peakPullNormRef.current >= SIDE_COMMIT_PULL) {
          fireShot(g, resolveDeliverySpeed(forwardSpeed), true);
        }
      } else {
        const minFire = Math.min(0.03, Number(config.fireSpeedMin) || 0.045);
        const crossed = prev.pull > 0.8 && g.pull <= 0.8 && forwardSpeed >= minFire;
        if (crossed && peakPullRef.current >= 6) {
          fireShot(g, resolveDeliverySpeed(forwardSpeed), true);
        }
      }
    }
  }, [config, emitDeliveredTip, emitPose, fireShot, mode, onAimDrag, onStrokeStarted]);

  const end = useCallback((g) => {
    if (!activeRef.current || firedRef.current) {
      if (!firedRef.current) resetGesture();
      return;
    }

    if (phaseRef.current === 'aim') {
      resetGesture();
      return;
    }

    if (sideCueRef.current) {
      // Warm-up: let go without crossing contact — no shot.
      resetGesture();
      return;
    }

    const speed = Math.max(
      lastSampleRef.current?.forwardSpeed > 0 ? lastSampleRef.current.forwardSpeed : 0,
      deliverySpeed()
    );
    fireShot(g, speed, false);
  }, [fireShot, resetGesture]);

  return {
    begin,
    move,
    end,
    resetGesture,
    gestureFromTablePoint,
    gestureFromLane,
    gestureFromSideCue
  };
}
