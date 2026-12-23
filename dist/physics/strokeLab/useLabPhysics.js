import { useCallback, useEffect, useRef, useState } from 'react';
import {
  applyStrike,
  simulateFrame,
  LIVE_SUBSTEPS,
  FELT_LEFT,
  FELT_RIGHT,
  FELT_TOP,
  FELT_BOTTOM
} from '../engine/poolPhysics.js';
import { BALL_RADIUS } from '../constants.js';
import { cloneSetupState, getSetupById } from './labSetups.js';

function clampBallToFelt(ball) {
  if (!ball || !ball.visible) return;
  const loX = FELT_LEFT + BALL_RADIUS;
  const hiX = FELT_RIGHT - BALL_RADIUS;
  const loY = FELT_TOP + BALL_RADIUS;
  const hiY = FELT_BOTTOM - BALL_RADIUS;
  if (!Number.isFinite(ball.x) || !Number.isFinite(ball.y)) {
    ball.x = (FELT_LEFT + FELT_RIGHT) / 2;
    ball.y = (FELT_TOP + FELT_BOTTOM) / 2;
    ball.vx = 0;
    ball.vy = 0;
    ball.isMoving = false;
    return;
  }
  // Soft safety only — normal cushion math should keep balls in; this catches escapes.
  if (ball.x < loX - 2) ball.x = loX;
  if (ball.x > hiX + 2) ball.x = hiX;
  if (ball.y < loY - 2) ball.y = loY;
  if (ball.y > hiY + 2) ball.y = hiY;
}

/**
 * Headless shipping physics loop for the Stroke Lab (no GameSession / match rules).
 */
export default function useLabPhysics(setupId) {
  const [setupIdState, setSetupId] = useState(setupId || 'straight');
  const [snapshot, setSnapshot] = useState(() => cloneSetupState(getSetupById(setupIdState).build()));
  const [aimAngle, setAimAngle] = useState(snapshot.aimAngle);
  /** True after pointer-up from aiming (or on setup). Release-to-lock — no Lock button. */
  const [aimLocked, setAimLocked] = useState(true);
  const [isAnimating, setIsAnimating] = useState(false);
  const [lastResult, setLastResult] = useState(null);
  const [cueScratched, setCueScratched] = useState(false);

  const cueRef = useRef(snapshot.cueBall);
  const ballsRef = useRef(snapshot.balls);
  const animRef = useRef(null);
  const animGenRef = useRef(0);
  const animatingRef = useRef(false);
  const aimAngleRef = useRef(aimAngle);
  aimAngleRef.current = aimAngle;

  const contactRef = useRef({
    contactMade: false,
    firstContactDetected: false,
    firstBallHit: null,
    railContact: false,
    cueRailBeforeContact: false
  });

  const stopAnimation = useCallback(() => {
    animGenRef.current += 1;
    if (animRef.current) {
      cancelAnimationFrame(animRef.current);
      animRef.current = null;
    }
    animatingRef.current = false;
    setIsAnimating(false);
  }, []);

  const publish = useCallback(() => {
    setSnapshot({
      cueBall: { ...cueRef.current },
      balls: ballsRef.current.map((b) => ({ ...b })),
      aimAngle: aimAngleRef.current
    });
  }, []);

  const reset = useCallback((nextSetupId = setupIdState) => {
    stopAnimation();
    const built = cloneSetupState(getSetupById(nextSetupId).build());
    cueRef.current = built.cueBall;
    ballsRef.current = built.balls;
    contactRef.current = {
      contactMade: false,
      firstContactDetected: false,
      firstBallHit: null,
      railContact: false,
      cueRailBeforeContact: false
    };
    setSetupId(nextSetupId);
    setAimAngle(built.aimAngle);
    aimAngleRef.current = built.aimAngle;
    setAimLocked(true);
    setLastResult(null);
    setCueScratched(false);
    setSnapshot(built);
  }, [setupIdState, stopAnimation]);

  const fireStrike = useCallback((strike, meta = {}) => {
    if (animatingRef.current) return false;
    if (!cueRef.current?.visible) return false;
    if (!Number.isFinite(strike?.vx) || !Number.isFinite(strike?.vy)) return false;

    applyStrike(cueRef.current, strike);
    contactRef.current = {
      contactMade: false,
      firstContactDetected: false,
      firstBallHit: null,
      railContact: false,
      cueRailBeforeContact: false
    };

    const myGen = animGenRef.current + 1;
    animGenRef.current = myGen;
    animatingRef.current = true;
    setIsAnimating(true);
    setCueScratched(false);

    const lockedAim = aimAngleRef.current;
    setLastResult({
      ...meta,
      resolvedPower: strike.resolvedPower,
      resolvedAngle: strike.resolvedAngle,
      angleDeltaDeg: ((strike.resolvedAngle - lockedAim) * 180) / Math.PI
    });

    let frames = 0;
    const tick = () => {
      if (animGenRef.current !== myGen) return;
      frames += 1;
      try {
        const frame = simulateFrame(cueRef.current, ballsRef.current, {
          subSteps: LIVE_SUBSTEPS,
          ...contactRef.current
        });
        contactRef.current = {
          contactMade: frame.contactMade,
          firstContactDetected: frame.firstContactDetected,
          firstBallHit: frame.firstBallHit,
          railContact: frame.railContact,
          cueRailBeforeContact: frame.cueRailBeforeContact
        };
        clampBallToFelt(cueRef.current);
        ballsRef.current.forEach(clampBallToFelt);
        publish();

        if (frame.cueScratched) setCueScratched(true);

        // Safety stop if physics never settles.
        if (frame.allStopped || frames > 20000) {
          animatingRef.current = false;
          setIsAnimating(false);
          animRef.current = null;
          if (!cueRef.current?.visible) setCueScratched(true);
          return;
        }
      } catch (err) {
        console.error('[stroke-lab] physics tick failed', err);
        animatingRef.current = false;
        setIsAnimating(false);
        animRef.current = null;
        return;
      }
      animRef.current = requestAnimationFrame(tick);
    };
    animRef.current = requestAnimationFrame(tick);
    return true;
  }, [publish]);

  useEffect(() => () => stopAnimation(), [stopAnimation]);

  return {
    setupId: setupIdState,
    cueBall: snapshot.cueBall,
    balls: snapshot.balls,
    aimAngle,
    setAimAngle,
    aimLocked,
    setAimLocked,
    isAnimating,
    cueScratched,
    lastResult,
    setLastResult,
    reset,
    fireStrike,
    cueRef,
    ballsRef
  };
}
