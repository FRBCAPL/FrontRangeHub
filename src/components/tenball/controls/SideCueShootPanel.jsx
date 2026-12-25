import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import SideCueRail from '../strokeLab/SideCueRail.jsx';
import TipBallControl from '../strokeLab/TipBallControl.jsx';
import useCueStrokeGesture from '../strokeLab/useCueStrokeGesture.js';
import { createDefaultLabConfig } from '../strokeLab/labConfig.js';
import { TIP_SPHERE_RATIO } from '../strokeLab/sideCueDraw.js';
import { sideCueLoadedPower } from '../strokeLab/strokeMath.js';
import {
  bleedTipFromStroke,
  clampTipToBall,
  formatTipCoachLabel,
  offlineAmount,
  playImpactTick,
  tipToEnglish
} from '../strokeLab/tipEnglish.js';
import styles from './SideCueShootPanel.module.css';

/** Same green / yellow / red steps as the classic power ladder. */
function powerReadoutColor(amount) {
  const t = Math.max(0, Math.min(1, Number(amount) || 0));
  if (t < 0.45) return '#22c55e';
  if (t < 0.72) return '#facc15';
  return '#ef4444';
}

/** Aim-path power while Side Cue is active (pull sets real shot power). */
export const SIDE_CUE_AIM_PREVIEW_POWER = 0.5;

const STORAGE_KEY = 'playPoolAdminSideCue';

/** Production Side Cue: pull sets the ceiling. A firm stroke delivers that Loaded pace. Shipping policy still owns difficulty. */
export function createAdminSideCueConfig() {
  return {
    ...createDefaultLabConfig(),
    powerScale: 1,
    maxPullPx: 120,
    accuracyTolerancePx: 100,
    lateralDeadZonePx: 16
  };
}

/** Side Cue is the default. Stored "0" keeps the classic meters for an admin who switched back. */
export function readAdminSideCuePref() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored == null) return true;
    return stored === '1';
  } catch {
    return true;
  }
}

export function writeAdminSideCuePref(on) {
  try {
    localStorage.setItem(STORAGE_KEY, on ? '1' : '0');
  } catch {
    /* ignore */
  }
}

/**
 * Side Cue delivery for Play Pool.
 * Fires the same ShotIntent fields as meters → shipping policy unchanged.
 */
export default function SideCueShootPanel({
  enabled,
  cueBall,
  aimAngle,
  onFire,
  /** Live tip → parent aim preview (english / direction). */
  onTipPreview,
  /** Increment after each shot so tip/spin returns to center. */
  tipResetKey = 0,
  /** Coach or parent can place the tip: { key, tipX, tipY }. */
  tipSeed = null,
  /** 0…1 pace for the current aim. Shown under the cue. */
  suggestedPower = null,
  /** Ready-made line, e.g. "Try 40% to pocket". */
  suggestedLabel = '',
  suggestedTitle = '',
  /** Kept for callers; production uses a narrow vertical stack beside the table. */
  compact = false,
  height = 220
}) {
  const config = useMemo(() => createAdminSideCueConfig(), []);
  const [cuePose, setCuePose] = useState({ pull: 0, lateral: 0 });
  const [livePower, setLivePower] = useState(0);
  const [tipPos, setTipPos] = useState({ tipX: 0, tipY: 0 });
  const tipPosRef = useRef(tipPos);
  tipPosRef.current = tipPos;

  const publishTip = useCallback((tipX, tipY) => {
    setTipPos({ tipX, tipY });
    const resolved = tipToEnglish(tipX, tipY);
    onTipPreview?.({
      tipX: resolved.tipX,
      tipY: resolved.tipY,
      english: resolved.english,
      englishDirection: resolved.englishDirection
    });
  }, [onTipPreview]);

  useEffect(() => {
    const resolved = tipToEnglish(tipPos.tipX, tipPos.tipY);
    onTipPreview?.({
      tipX: resolved.tipX,
      tipY: resolved.tipY,
      english: resolved.english,
      englishDirection: resolved.englishDirection
    });
  // Publish once on mount / when parent handler identity changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onTipPreview]);

  // After a shot (or any stroke reset), clear tip back to center.
  useEffect(() => {
    if (!tipResetKey) return;
    publishTip(0, 0);
  }, [tipResetKey, publishTip]);

  useEffect(() => {
    if (!tipSeed?.key) return;
    publishTip(Number(tipSeed.tipX) || 0, Number(tipSeed.tipY) || 0);
  }, [tipSeed?.key, publishTip]);

  const [stroking, setStroking] = useState(false);
  const [deliveredTip, setDeliveredTip] = useState(null);
  const [impactNonce, setImpactNonce] = useState(0);
  const [coach, setCoach] = useState(null);
  const [powerReadout, setPowerReadout] = useState(null);
  const hitLockRef = useRef(false);
  const peakPullRef = useRef(0);

  const cueBallRef = useRef(cueBall);
  const aimAngleRef = useRef(aimAngle);
  cueBallRef.current = cueBall;
  aimAngleRef.current = aimAngle;

  const showLoaded = useCallback((pullPx) => {
    if (hitLockRef.current) return;
    const next = Math.max(0, Number(pullPx) || 0);
    peakPullRef.current = next;
    if (next <= 8) {
      setPowerReadout(null);
      return;
    }
    const loaded = sideCueLoadedPower(
      next / Math.max(20, config.maxPullPx),
      config
    );
    setPowerReadout({ phase: 'loaded', value: loaded });
  }, [config]);

  const handleFire = useCallback((payload) => {
    const tip = tipPosRef.current;
    const delivered = bleedTipFromStroke(tip.tipX, tip.tipY, payload.lateralPx ?? 0, config);
    hitLockRef.current = true;
    peakPullRef.current = 0;
    setPowerReadout({ phase: 'hit', value: Math.max(0, Math.min(1, Number(payload.power) || 0)) });
    setImpactNonce((n) => n + 1);
    playImpactTick();
    setCoach({
      power: payload.power,
      tipLabel: formatTipCoachLabel(delivered.tipX, delivered.tipY),
      offline: offlineAmount(payload.lateralPx ?? 0, config),
      smooth: payload.smoothness
    });
    onFire?.(payload);
    // Clear tip immediately; parent tipResetKey also clears on resetStrokeControls.
    publishTip(0, 0);
  }, [config, onFire, publishTip]);

  const handlePose = useCallback((pose) => {
    setCuePose(pose);
    showLoaded(pose?.loadedPull != null ? pose.loadedPull : (pose?.pull || 0));
  }, [showLoaded]);

  const handleStrokeStarted = useCallback(() => {
    hitLockRef.current = false;
    peakPullRef.current = 0;
    setPowerReadout(null);
    setStroking(true);
  }, []);

  const handleStrokeEnded = useCallback(() => {
    setStroking(false);
    setDeliveredTip(null);
    if (!hitLockRef.current) {
      peakPullRef.current = 0;
      setPowerReadout(null);
    }
  }, []);

  const gesture = useCueStrokeGesture({
    mode: 'natural',
    config,
    getCueBall: () => cueBallRef.current,
    getAimAngle: () => aimAngleRef.current,
    onCuePose: handlePose,
    onLivePower: setLivePower,
    onFire: handleFire,
    getTipIntent: () => tipPosRef.current,
    onDeliveredTip: setDeliveredTip,
    onStrokeStarted: handleStrokeStarted,
    onStrokeEnded: handleStrokeEnded
  });

  const gestureRef = useRef(gesture);
  gestureRef.current = gesture;
  useEffect(() => {
    if (!enabled) {
      hitLockRef.current = false;
      peakPullRef.current = 0;
      gestureRef.current?.resetGesture?.();
      setCuePose({ pull: 0, lateral: 0 });
      setLivePower(0);
      setPowerReadout(null);
      setStroking(false);
      setDeliveredTip(null);
    }
  }, [enabled]);

  const laneRef = useRef(null);
  const [laneW, setLaneW] = useState(compact ? 88 : 150);
  useEffect(() => {
    const el = laneRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const minW = compact ? 64 : 80;
    const apply = () => setLaneW(Math.max(minW, Math.round(el.clientWidth)));
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, [compact]);

  const portraitDock = Boolean(
    compact
    && typeof window !== 'undefined'
    && window.matchMedia?.('(max-width: 520px) and (orientation: portrait)')?.matches
  );
  // Compact uses a slightly smaller tip ball; cue tip still floats over it like desktop.
  const tipSize = portraitDock ? 64 : compact ? 56 : 88;
  const railHeight = portraitDock
    ? Math.max(168, Math.min(210, Math.round(Number(height) || 180)))
    : Math.max(compact ? 140 : 220, Math.round(Number(height) || (compact ? 180 : 280)));
  const markRadius = tipSize * TIP_SPHERE_RATIO;
  const cueShiftX = tipPos.tipX * markRadius;
  const cueShiftY = -tipPos.tipY * markRadius;
  // Same as PC: move the cue tip over the contact point on the spin ball.
  const laneShiftX = cueShiftX;
  const laneShiftY = cueShiftY;
  const aimDragRef = useRef(null);

  const aimFromDrag = (event) => {
    const origin = aimDragRef.current;
    if (!origin || markRadius < 1) return;
    const dx = (event.clientX - origin.x) / markRadius;
    const dy = -((event.clientY - origin.y) / markRadius);
    const next = clampTipToBall(origin.tipX + dx, origin.tipY + dy);
    publishTip(next.tipX, next.tipY);
  };

  const onAimDown = (event) => {
    if (!(enabled && !stroking)) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    aimDragRef.current = {
      x: event.clientX,
      y: event.clientY,
      tipX: tipPosRef.current.tipX,
      tipY: tipPosRef.current.tipY
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onAimEnd = () => {
    aimDragRef.current = null;
  };

  return (
    <div
      className={`${styles.panel} ${styles.panelWide}${compact ? ` ${styles.panelCompact}` : ''}`}
      data-testid="admin-side-cue-panel"
    >
      <div className={styles.stats} aria-live="polite">
        <p
          className={`${styles.powerReadout}${powerReadout ? '' : ` ${styles.powerReadoutIdle}`}`}
          style={powerReadout ? { color: powerReadoutColor(powerReadout.value) } : undefined}
          aria-hidden={powerReadout ? undefined : true}
        >
          {powerReadout
            ? `${powerReadout.phase === 'hit' ? 'Hit' : 'Loaded'} ${Math.round(powerReadout.value * 100)}%`
            : 'Loaded 0%'}
        </p>
        {(suggestedLabel || (Number.isFinite(suggestedPower) && suggestedPower > 0)) && (
          <p
            className={styles.suggest}
            title={suggestedTitle || 'Pace to pocket the ball you are aimed at. Pull until Loaded matches this, then stroke through. It does not plan the cue ball for the next shot.'}
          >
            {suggestedLabel || `Try ${Math.round(suggestedPower * 100)}% to pocket`}
          </p>
        )}
      </div>
      <div className={styles.playerScene}>
        <div className={styles.ballSeat}>
          <TipBallControl
            tipX={tipPos.tipX}
            tipY={tipPos.tipY}
            enabled={enabled && !stroking}
            size={tipSize}
            showHint={false}
            showMark={false}
            onTipChange={publishTip}
          />
        </div>
        <div
          className={styles.cueLane}
          ref={laneRef}
          style={{
            height: railHeight,
            transform: `translate(${laneShiftX}px, ${laneShiftY}px)`
          }}
        >
          <SideCueRail
            axis="player"
            enabled={enabled}
            height={railHeight}
            width={Math.max(compact ? 72 : 120, laneW)}
            tuck={0}
            strike={0}
            ballSize={tipSize}
            tipX={tipPos.tipX}
            tipY={tipPos.tipY}
            align={cuePose.align || 0}
            backAlign={cuePose.backAlign || 0}
            showHints={false}
            pull={cuePose.pull}
            maxPull={config.maxPullPx}
            lateral={cuePose.lateral}
            livePower={livePower}
            powerScale={config.powerScale}
            suggestedPower={suggestedPower}
            accuracyTolerancePx={config.accuracyTolerancePx}
            impactNonce={impactNonce}
            gesture={gesture}
          />
          <div
            className={styles.cueAim}
            role="button"
            aria-label="Cue tip"
            onPointerDown={onAimDown}
            onPointerMove={aimFromDrag}
            onPointerUp={onAimEnd}
            onPointerCancel={onAimEnd}
          />
        </div>
        {cuePose.pull > 8 && (
          <div
            className={styles.aimDot}
            style={{ transform: `translate(${cueShiftX}px, ${cueShiftY}px)` }}
          />
        )}
      </div>
      {!enabled && (
        <p className={styles.hint}>Lock aim first, then stroke</p>
      )}
      {enabled && (
        <p className={styles.hint}>Drag the tip to the spot · pull back, then stroke through for power</p>
      )}
      {coach && (
        <div className={styles.coach}>
          <span>{coach.tipLabel}</span>
          <span>Off {Math.round((coach.offline || 0) * 100)}%</span>
        </div>
      )}
    </div>
  );
}
