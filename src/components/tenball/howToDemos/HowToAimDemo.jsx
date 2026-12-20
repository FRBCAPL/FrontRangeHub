import React, { useState } from 'react';
import game from '../SimplePoolGame.module.css';
import HowToPlayCluster from './HowToPlayCluster.jsx';
import styles from './HowToAimDemo.module.css';

const AIM = Math.atan2(126 - 150, 372 - 168);

/**
 * Real table picture, the same Lock Aim row as the game, and the real side cue after lock.
 */
export default function HowToAimDemo({ mode = 'aim' }) {
  const [angle, setAngle] = useState(AIM);
  const [locked, setLocked] = useState(false);
  const [hit, setHit] = useState(null);

  const nudge = (dir, event) => {
    const step = event.shiftKey ? 0.008 : 0.02;
    setAngle((current) => current + dir * step);
  };

  const caption = hit != null
    ? `That stroke was Hit ${hit}%. The table did not take the shot — this is the same cue.`
    : locked
      ? (mode === 'lock'
        ? 'Aim is locked. Nudge with ‹ › or the wheel, then stroke the cue. Tap the felt to unlock.'
        : 'Aim is locked. Nudge with ‹ › or the wheel. Hold Shift for a smaller step. Tap the felt to unlock.')
      : 'Move over the table or drag the cue. Click the felt, or tap Lock Aim.';

  const shootRow = (
    <div className={game.shootRow}>
      <div className={game.nudgeControl}>
        <button
          type="button"
          className={`${game.fineAimButton} ${game.fineAimLeft}`}
          aria-label="Nudge aim left"
          onClick={(event) => nudge(-1, event)}
        >
          ‹
        </button>
        <span className={game.nudgeLabel}>Nudge</span>
      </div>
      <button
        type="button"
        className={game.shootButton}
        onClick={() => {
          setLocked((value) => !value);
          setHit(null);
        }}
      >
        {locked ? 'Side Cue' : 'Lock aim'}
      </button>
      <div className={game.nudgeControl}>
        <button
          type="button"
          className={`${game.fineAimButton} ${game.fineAimRight}`}
          aria-label="Nudge aim right"
          onClick={(event) => nudge(1, event)}
        >
          ›
        </button>
        <span className={game.nudgeLabel}>Nudge</span>
      </div>
    </div>
  );

  return (
    <div className={styles.wrap}>
      <p className={styles.caption}>{caption}</p>
      <HowToPlayCluster
        angle={angle}
        locked={locked}
        aimable
        onAngle={setAngle}
        onToggleLock={() => {
          setLocked((value) => !value);
          setHit(null);
        }}
        showCue
        cueEnabled={locked}
        onCueFire={(payload) => setHit(Math.round((Number(payload?.power) || 0) * 100))}
        shootRow={shootRow}
      />
    </div>
  );
}
