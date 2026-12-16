import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import SideCueRail from '../strokeLab/SideCueRail.jsx';
import TipBallControl from '../strokeLab/TipBallControl.jsx';
import useCueStrokeGesture from '../strokeLab/useCueStrokeGesture.js';
import { createDefaultLabConfig } from '../strokeLab/labConfig.js';
import {
  bleedTipFromStroke,
  formatTipCoachLabel,
  offlineAmount,
  playImpactTick,
  tipToEnglish
} from '../strokeLab/tipEnglish.js';
import styles from './SideCueShootPanel.module.css';

/** Aim-path power while Side Cue is active (pull sets real shot power). */
export const SIDE_CUE_AIM_PREVIEW_POWER = 0.5;

const STORAGE_KEY = 'playPoolAdminSideCue';

/** Production Side Cue: full-pull = full intent power; shipping policy still owns difficulty. */
export function createAdminSideCueConfig() {
  return {
    ...createDefaultLabConfig(),
    powerScale: 1,
    maxPullPx: 120,
    accuracyTolerancePx: 100,
    lateralDeadZonePx: 16
  };
}

export function readAdminSideCuePref() {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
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
 * Admin-only Side Cue delivery UI for Play Pool.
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

  const [stroking, setStroking] = useState(false);
  const [deliveredTip, setDeliveredTip] = useState(null);
  const [impactNonce, setImpactNonce] = useState(0);
  const [coach, setCoach] = useState(null);

  const cueBallRef = useRef(cueBall);
  const aimAngleRef = useRef(aimAngle);
  cueBallRef.current = cueBall;
  aimAngleRef.current = aimAngle;

  const handleFire = useCallback((payload) => {
    const tip = tipPosRef.current;
    const delivered = bleedTipFromStroke(tip.tipX, tip.tipY, payload.lateralPx ?? 0, config);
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

  const gesture = useCueStrokeGesture({
    mode: 'natural',
    config,
    getCueBall: () => cueBallRef.current,
    getAimAngle: () => aimAngleRef.current,
    onCuePose: setCuePose,
    onLivePower: setLivePower,
    onFire: handleFire,
    getTipIntent: () => tipPosRef.current,
    onDeliveredTip: setDeliveredTip,
    onStrokeStarted: () => setStroking(true),
    onStrokeEnded: () => {
      setStroking(false);
      setDeliveredTip(null);
    }
  });

  const gestureRef = useRef(gesture);
  gestureRef.current = gesture;
  useEffect(() => {
    if (!enabled) {
      gestureRef.current?.resetGesture?.();
      setCuePose({ pull: 0, lateral: 0 });
      setLivePower(0);
      setStroking(false);
      setDeliveredTip(null);
    }
  }, [enabled]);

  // Vertical stack: larger tip + wider rail for Play Pool admin use.
  const tipSize = Math.max(96, Math.min(120, Math.round(Math.max(200, height) * 0.34)));
  const railW = 108;
  const railH = Math.max(180, Math.round(height) - tipSize - 28);

  return (
    <div
      className={`${styles.panel}${compact ? ` ${styles.panelCompact}` : ''}`}
      data-testid="admin-side-cue-panel"
    >
      <p className={styles.badge}>Admin · Side Cue</p>
      <div className={styles.stack}>
        <TipBallControl
          tipX={tipPos.tipX}
          tipY={tipPos.tipY}
          enabled={enabled && !stroking}
          size={tipSize}
          onTipChange={publishTip}
        />
        <SideCueRail
          enabled={enabled}
          height={railH}
          width={railW}
          showHints={false}
          pull={cuePose.pull}
          maxPull={config.maxPullPx}
          lateral={cuePose.lateral}
          livePower={livePower}
          powerScale={config.powerScale}
          accuracyTolerancePx={config.accuracyTolerancePx}
          tipX={tipPos.tipX}
          tipY={tipPos.tipY}
          deliveredTip={deliveredTip}
          impactNonce={impactNonce}
          gesture={gesture}
        />
      </div>
      {!enabled && (
        <p className={styles.hint}>Lock aim first, then stroke</p>
      )}
      {enabled && (
        <p className={styles.hint}>Pull down · stroke up to shoot</p>
      )}
      {coach && (
        <div className={styles.coach}>
          <span>P {Math.round((coach.power || 0) * 100)}%</span>
          <span>{coach.tipLabel}</span>
          <span>Off {Math.round((coach.offline || 0) * 100)}%</span>
        </div>
      )}
    </div>
  );
}
