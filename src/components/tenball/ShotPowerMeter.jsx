import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { powerErrorFromOffset, powerMeterParams } from './shotPowerDifficulty.js';
import { shotDifficultyLabel } from './shotGeometryDifficulty.js';
import styles from './ShotTimingMeter.module.css';

/**
 * Oscillating power-accuracy meter (same UX as hit timing).
 * Power intent comes from the power bars; this meter is the stroke —
 * green ≈ delivering that intent. Left = firmer than set; right = softer.
 * Delivered speed also scales tip english (faster → less spin).
 */
const ShotPowerMeter = forwardRef(function ShotPowerMeter({
  onCommit,
  onCancel,
  power = 0.5,
  english = 0,
  railsBeforeObject = 0,
  shotDifficulty = null,
  skillLevel = 1
}, ref) {
  const params = useMemo(
    () => powerMeterParams({ power, english, railsBeforeObject, shotDifficulty, skillLevel }),
    [power, english, railsBeforeObject, shotDifficulty, skillLevel]
  );
  const paramsRef = useRef(params);
  paramsRef.current = params;

  const posRef = useRef(0);
  const [pos, setPos] = useState(0);
  const doneRef = useRef(false);
  const onCommitRef = useRef(onCommit);
  const onCancelRef = useRef(onCancel);
  onCommitRef.current = onCommit;
  onCancelRef.current = onCancel;

  useEffect(() => {
    doneRef.current = false;
    const start = performance.now();
    let frame = 0;
    const tick = (now) => {
      const t = (now - start) / 1000;
      const { hz } = paramsRef.current;
      const next = Math.sin(t * hz * Math.PI * 2);
      posRef.current = next;
      setPos(next);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const finish = (raw) => {
    if (doneRef.current) return;
    doneRef.current = true;
    const { sweetHalf } = paramsRef.current;
    onCommitRef.current?.(powerErrorFromOffset(raw, sweetHalf));
  };

  useImperativeHandle(ref, () => ({
    commit: () => finish(posRef.current),
    cancel: () => {
      if (doneRef.current) return;
      doneRef.current = true;
      onCancelRef.current?.();
    }
  }), []);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (doneRef.current) return;
        doneRef.current = true;
        onCancelRef.current?.();
        return;
      }
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        finish(posRef.current);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const commit = (event) => {
    event.preventDefault();
    event.stopPropagation();
    finish(posRef.current);
  };

  // Hold cancel until click so the gesture's pointerup cannot fall through onto Shoot.
  const armCancel = (event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const cancel = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (doneRef.current) return;
    doneRef.current = true;
    onCancelRef.current?.();
  };

  const markerLeft = `${((pos + 1) / 2) * 100}%`;
  const sweetWidth = `${params.sweetHalf * 100}%`;
  const inSweet = Math.abs(pos) <= params.sweetHalf;
  const demandLabel = params.rails > 0
    ? (params.difficulty < 0.45 ? 'Kick — focus' : 'Tough kick')
    : params.shotDifficulty != null
      ? shotDifficultyLabel(params.shotDifficulty)
      : params.difficulty < 0.33
        ? 'Soft speed'
        : params.difficulty < 0.66
          ? 'Firm speed'
          : 'Hard speed';

  return createPortal(
    <div className={styles.wrap} role="dialog" aria-label="Power accuracy">
      <div className={styles.card}>
        <p className={styles.title}>Stroke accuracy</p>
        <p className={styles.hint}>
          Green matches the power you set — miss and you hit firmer or softer
          <span className={styles.demand}> · {demandLabel}</span>
          {params.rails > 0 ? (
            <span className={styles.demand}> · {params.rails} rail{params.rails === 1 ? '' : 's'} before ball</span>
          ) : null}
        </p>
        <div className={styles.trackWithEnds}>
          <span className={styles.trackEndLabel} aria-hidden>More</span>
          <button
            type="button"
            className={styles.track}
            onPointerDown={commit}
            aria-label="Commit stroke now. Left delivers more power than set, right delivers less."
          >
            <span
              className={styles.sweet}
              style={{ width: sweetWidth }}
              aria-hidden
            >
              <span className={styles.perfectMark} title="Perfect" aria-hidden />
            </span>
            <span
              className={`${styles.marker}${inSweet ? ` ${styles.markerSweet}` : ''}`}
              style={{ left: markerLeft }}
              aria-hidden
            />
          </button>
          <span className={styles.trackEndLabel} aria-hidden>Less</span>
        </div>
        <div className={styles.actions}>
          <button type="button" className={styles.strike} onPointerDown={commit}>
            Stroke
          </button>
          <button
            type="button"
            className={styles.cancel}
            onPointerDown={armCancel}
            onClick={cancel}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
});

export default ShotPowerMeter;
