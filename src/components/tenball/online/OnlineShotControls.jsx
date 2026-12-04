import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ShotPowerMeter from '../ShotPowerMeter.jsx';
import ShotTimingMeter from '../ShotTimingMeter.jsx';
import { getPlayPoolAdminSettings } from '../admin/playPoolAdminStore.js';
import { getOnlineBallSpriteUrl } from './onlineBallSprites.js';
import styles from './OnlineShotControls.module.css';

const POWER_BAR_COUNT = 32;
const DEFAULT_SHOT_POWER = 0.3;
const POWER_BARS = Array.from({ length: POWER_BAR_COUNT }, (_, fromBottom) => {
  const t = fromBottom / (POWER_BAR_COUNT - 1);
  const color = t < 0.45 ? '#22c55e' : t < 0.72 ? '#facc15' : '#ef4444';
  return { fromBottom, color, width: 42 + t * 58 };
});

function spinColor(direction) {
  const degrees = direction % 360;
  if (degrees >= 247.5 && degrees <= 292.5) return '#4CAF50';
  if (degrees >= 67.5 && degrees <= 112.5) return '#F44336';
  if (degrees >= 157.5 && degrees <= 202.5) return '#9C27B0';
  if (degrees >= 337.5 || degrees <= 22.5) return '#FF9800';
  if (degrees > 292.5 && degrees < 337.5) return '#00BCD4';
  if (degrees > 202.5 && degrees < 247.5) return '#CDDC39';
  if (degrees > 22.5 && degrees < 67.5) return '#E91E63';
  return '#FFC107';
}

function spinType(direction) {
  const degrees = direction % 360;
  if (degrees >= 247.5 && degrees <= 292.5) return 'Top Spin';
  if (degrees >= 67.5 && degrees <= 112.5) return 'Back Spin';
  if (degrees >= 157.5 && degrees <= 202.5) return 'Left Spin';
  if (degrees >= 337.5 || degrees <= 22.5) return 'Right Spin';
  if (degrees > 292.5 && degrees < 337.5) return 'Top-Right';
  if (degrees > 202.5 && degrees < 247.5) return 'Top-Left';
  if (degrees > 22.5 && degrees < 67.5) return 'Bottom-Right';
  return 'Bottom-Left';
}

/**
 * Local-style shot chrome for online: power bars, spin dial, fine aim, Lock/Shoot + meters.
 */
export default function OnlineShotControls({
  enabled = false,
  aimLocked = false,
  animating = false,
  power,
  onPowerChange,
  english,
  englishDirection,
  onEnglishChange,
  onNudgeAim,
  onToggleAimLock,
  onShoot,
  table = null,
  discipline = 'nineball'
}) {
  const powerMeterRef = useRef(null);
  const timingMeterRef = useRef(null);
  const pendingPowerOffsetRef = useRef(0);
  const suppressShootUntilRef = useRef(0);
  const spinBallRef = useRef(null);
  const englishRef = useRef(english);
  const englishDirectionRef = useRef(englishDirection);
  englishRef.current = english;
  englishDirectionRef.current = englishDirection;

  const [powerMeterOpen, setPowerMeterOpen] = useState(false);
  const [timingMeterOpen, setTimingMeterOpen] = useState(false);
  const [draggingEnglish, setDraggingEnglish] = useState(false);
  const fineAimRef = useRef(null);

  const meterOpen = powerMeterOpen || timingMeterOpen;
  const skillLevel = getPlayPoolAdminSettings().skillLevel ?? 1;
  const locked = !enabled || animating;

  const powerLevel = Math.max(0, Math.min(POWER_BAR_COUNT - 1, Math.round((power ?? DEFAULT_SHOT_POWER) * (POWER_BAR_COUNT - 1))));

  const applyEnglishFromPointer = useCallback((event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const relX = (event.clientX - rect.left) / rect.width;
    const relY = (event.clientY - rect.top) / rect.height;
    const distance = Math.sqrt((relX - 0.5) ** 2 + (relY - 0.5) ** 2);
    const clampedDistance = Math.min(distance, 0.4);
    const intensity = Math.min(clampedDistance / 0.4, 1);
    const angle = Math.atan2(relY - 0.5, relX - 0.5);
    const degrees = (angle * 180 / Math.PI + 360) % 360;
    onEnglishChange?.(intensity, degrees);
  }, [onEnglishChange]);

  const applyEnglishOffset = useCallback((offsetX, offsetY) => {
    const distance = Math.sqrt(offsetX * offsetX + offsetY * offsetY);
    if (distance < 0.02) {
      onEnglishChange?.(0, 0);
      return;
    }
    const intensity = Math.min(distance, 1);
    const degrees = (Math.atan2(offsetY, offsetX) * 180 / Math.PI + 360) % 360;
    onEnglishChange?.(intensity, degrees);
  }, [onEnglishChange]);

  useEffect(() => {
    const el = spinBallRef.current;
    if (!el) return undefined;
    const onWheel = (event) => {
      if (locked || meterOpen) return;
      event.preventDefault();
      event.stopPropagation();
      const amount = englishRef.current || 0;
      const degrees = englishDirectionRef.current || 0;
      const rad = degrees * Math.PI / 180;
      let x = Math.cos(rad) * amount;
      let y = Math.sin(rad) * amount;
      const scale = event.shiftKey ? 0.00035 : 0.0009;
      const rawX = Number(event.deltaX) || 0;
      const rawY = Number(event.deltaY) || 0;
      if (Math.abs(rawY) >= Math.abs(rawX)) y += rawY * scale;
      else x += rawX * scale;
      applyEnglishOffset(x, y);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [applyEnglishOffset, locked, meterOpen]);

  const startFineAim = (dir) => {
    if (locked || aimLocked) return;
    const step = () => {
      onNudgeAim?.(dir * 0.6);
      fineAimRef.current = requestAnimationFrame(step);
    };
    cancelAnimationFrame(fineAimRef.current);
    onNudgeAim?.(dir * 0.6);
    fineAimRef.current = requestAnimationFrame(step);
  };
  const stopFineAim = () => {
    if (fineAimRef.current) cancelAnimationFrame(fineAimRef.current);
    fineAimRef.current = null;
  };

  const openPowerMeter = () => {
    if (locked || !aimLocked) return;
    pendingPowerOffsetRef.current = 0;
    setPowerMeterOpen(true);
  };

  const pressShoot = () => {
    if (locked) return;
    if (performance.now() < suppressShootUntilRef.current) return;
    if (timingMeterOpen) {
      timingMeterRef.current?.commit?.();
      return;
    }
    if (powerMeterOpen) {
      powerMeterRef.current?.commit?.();
      return;
    }
    if (!aimLocked) {
      onToggleAimLock?.();
      return;
    }
    openPowerMeter();
  };

  const commitPowerMeter = (powerOffset) => {
    pendingPowerOffsetRef.current = typeof powerOffset === 'number' ? powerOffset : 0;
    setPowerMeterOpen(false);
    setTimingMeterOpen(true);
  };
  const cancelPowerMeter = () => {
    pendingPowerOffsetRef.current = 0;
    suppressShootUntilRef.current = performance.now() + 450;
    setPowerMeterOpen(false);
  };
  const commitTimingShot = (offset) => {
    setTimingMeterOpen(false);
    onShoot?.({
      power,
      timingOffset: typeof offset === 'number' ? offset : 0,
      powerOffset: pendingPowerOffsetRef.current || 0,
      english,
      englishDirection
    });
    pendingPowerOffsetRef.current = 0;
  };
  const cancelTimingShot = () => {
    setTimingMeterOpen(false);
    pendingPowerOffsetRef.current = 0;
    suppressShootUntilRef.current = performance.now() + 450;
  };

  const setPowerFromPointer = (event) => {
    if (locked || meterOpen) return;
    const track = event.currentTarget;
    const rect = track.getBoundingClientRect();
    const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    // Top of track = max power
    onPowerChange?.(1 - y);
  };

  const remainingBalls = useMemo(() => {
    const balls = Array.isArray(table?.balls) ? table.balls : [];
    const maxId = discipline === 'eightball' || discipline === 'straightpool' || discipline === 'onepocket'
      ? 15
      : discipline === 'tenball' ? 10 : 9;
    const out = [];
    for (let id = 1; id <= maxId; id += 1) {
      const ball = balls.find((b) => Number(b.id) === id);
      out.push({ id, pocketed: Boolean(ball?.pocketed) });
    }
    return out;
  }, [table, discipline]);

  const shootLabel = meterOpen
    ? 'Hit!'
    : aimLocked
      ? 'Shoot'
      : 'Lock Aim';

  return (
    <div className={styles.wrap}>
      <div className={styles.controls}>
        <div className={styles.powerControl}>
          <div className={styles.powerHeading}>Power</div>
          <div
            className={styles.powerTrack}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setPowerFromPointer(e);
            }}
            onPointerMove={(e) => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
              setPowerFromPointer(e);
            }}
          >
            {POWER_BARS.map((bar) => {
              const lit = bar.fromBottom <= powerLevel;
              return (
                <div
                  key={bar.fromBottom}
                  className={styles.powerBar}
                  style={{
                    width: bar.width,
                    background: lit ? bar.color : 'rgba(255,255,255,0.12)'
                  }}
                />
              );
            }).reverse()}
          </div>
          <div className={styles.powerValue}>{Math.round((power ?? 0) * 100)}%</div>
        </div>

        <div className={styles.englishControl}>
          <label>Spin</label>
          <div className={styles.englishBody}>
            <div
              ref={spinBallRef}
              className={styles.spinBall}
              title="Drag to set spin · scroll to fine-tune · Shift+scroll for finer"
              onPointerDown={(event) => {
                if (locked || meterOpen) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                setDraggingEnglish(true);
                applyEnglishFromPointer(event);
              }}
              onPointerMove={(event) => {
                if (!draggingEnglish) return;
                if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                applyEnglishFromPointer(event);
              }}
              onPointerUp={() => setDraggingEnglish(false)}
              onPointerCancel={() => setDraggingEnglish(false)}
            >
              <div
                className={styles.cueTip}
                style={{
                  left: `calc(50% + ${Math.cos(englishDirection * Math.PI / 180) * english * 38}%)`,
                  top: `calc(50% + ${Math.sin(englishDirection * Math.PI / 180) * english * 38}%)`
                }}
              />
            </div>
            {english === 0 ? (
              <div className={styles.spinReadout}>No Spin</div>
            ) : (
              <div className={styles.spinReadout} style={{ color: spinColor(englishDirection) }}>
                {spinType(englishDirection)}
              </div>
            )}
            <button
              type="button"
              className={styles.spinReset}
              style={{ visibility: english === 0 ? 'hidden' : 'visible' }}
              disabled={locked}
              onClick={() => onEnglishChange?.(0, 0)}
            >
              Reset
            </button>
          </div>
        </div>

        <button
          type="button"
          className={`${styles.fineAimButton} ${styles.fineAimLeft}`}
          aria-label="Aim left"
          disabled={locked || aimLocked}
          onPointerDown={(event) => {
            event.preventDefault();
            try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* ok */ }
            startFineAim(-1);
          }}
          onPointerUp={stopFineAim}
          onPointerCancel={stopFineAim}
        >
          ‹
        </button>
        <button
          type="button"
          className={`${styles.fineAimButton} ${styles.fineAimRight}`}
          aria-label="Aim right"
          disabled={locked || aimLocked}
          onPointerDown={(event) => {
            event.preventDefault();
            try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* ok */ }
            startFineAim(1);
          }}
          onPointerUp={stopFineAim}
          onPointerCancel={stopFineAim}
        >
          ›
        </button>

        <div className={styles.clusterShoot}>
          <button
            type="button"
            className={styles.shootButton}
            disabled={locked}
            onPointerDown={(event) => event.preventDefault()}
            onPointerUp={(event) => {
              if (event.button > 0) return;
              pressShoot();
            }}
          >
            {animating ? 'Moving…' : shootLabel}
          </button>
          {aimLocked && !meterOpen && !animating && (
            <button
              type="button"
              className={styles.unlockButton}
              disabled={locked}
              onClick={() => onToggleAimLock?.()}
            >
              Unlock aim
            </button>
          )}
        </div>
      </div>

      <div className={styles.ballTracker} aria-label="Balls remaining">
        {remainingBalls.map(({ id, pocketed }) => (
          <img
            key={id}
            src={getOnlineBallSpriteUrl(id)}
            alt={pocketed ? `${id}-ball pocketed` : `${id}-ball`}
            className={`${styles.trackerBall}${pocketed ? ` ${styles.trackerBallMade}` : ''}`}
            draggable={false}
          />
        ))}
      </div>

      {powerMeterOpen && (
        <ShotPowerMeter
          ref={powerMeterRef}
          power={power}
          english={english}
          shotDifficulty={null}
          skillLevel={skillLevel}
          onCommit={commitPowerMeter}
          onCancel={cancelPowerMeter}
        />
      )}
      {timingMeterOpen && (
        <ShotTimingMeter
          ref={timingMeterRef}
          power={power}
          english={english}
          shotDifficulty={null}
          skillLevel={skillLevel}
          onCommit={commitTimingShot}
          onCancel={cancelTimingShot}
        />
      )}
    </div>
  );
}

export { DEFAULT_SHOT_POWER };
