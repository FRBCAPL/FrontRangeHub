import React, { useRef, useState } from 'react';
import ShotTimingMeter from '../ShotTimingMeter.jsx';
import ShotPowerMeter from '../ShotPowerMeter.jsx';
import { clamp01 } from './labConfig.js';
import styles from './StrokeLabPage.module.css';

const POWER_STEPS = [0.12, 0.22, 0.32, 0.45, 0.58, 0.72, 0.88, 1];

/**
 * Baseline: power ladder → Shoot → timing meter → power meter (same components as production).
 */
export default function MetersMode({
  enabled,
  ladderPower,
  onLadderPower,
  onFire
}) {
  const [phase, setPhase] = useState('idle'); // idle | timing | power
  const timingRef = useRef(null);
  const powerRef = useRef(null);
  const timingOffsetRef = useRef(0);

  if (!enabled) {
    return (
      <div className={styles.metersBox}>
        <p className={styles.muted}>Aim on the table, then set power and Shoot.</p>
      </div>
    );
  }

  if (phase === 'timing') {
    return (
      <ShotTimingMeter
        ref={timingRef}
        onCommit={(offset) => {
          timingOffsetRef.current = offset;
          setPhase('power');
        }}
        onCancel={() => setPhase('idle')}
        power={ladderPower}
        english={0}
        skillLevel={1}
      />
    );
  }

  if (phase === 'power') {
    return (
      <ShotPowerMeter
        ref={powerRef}
        onCommit={(powerOffset) => {
          onFire?.({
            power: clamp01(ladderPower),
            timingOffset: timingOffsetRef.current,
            powerOffset,
            intendedPower: clamp01(ladderPower),
            smoothness: null
          });
          setPhase('idle');
        }}
        onCancel={() => setPhase('idle')}
        power={ladderPower}
        english={0}
        skillLevel={1}
      />
    );
  }

  return (
    <div className={styles.metersBox} data-testid="meters-mode">
      <div className={styles.ladder} role="group" aria-label="Power ladder">
        {POWER_STEPS.map((p) => (
          <button
            key={p}
            type="button"
            className={styles.ladderStep}
            data-active={Math.abs(ladderPower - p) < 0.04 ? '1' : '0'}
            style={{ opacity: 0.35 + p * 0.65 }}
            onClick={() => onLadderPower?.(p)}
          >
            {Math.round(p * 100)}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={styles.shootBtn}
        onClick={() => setPhase('timing')}
      >
        Shoot
      </button>
    </div>
  );
}
