import React, { useState } from 'react';
import SideCueShootPanel from '../controls/SideCueShootPanel.jsx';
import game from '../SimplePoolGame.module.css';
import cueStyles from './HowToCueDemo.module.css';
import HowToFelt from './playSample/HowToFelt.jsx';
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
        ? 'Aim is locked. Nudge with ‹ › or the wheel, then stroke the cue.'
        : 'Aim is locked. Nudge with ‹ › or the wheel. Hold Shift for a smaller step.')
      : 'Move over the table or drag the cue. Click the felt, or tap Lock Aim.';

  return (
    <div className={styles.wrap}>
      <p className={styles.caption}>{caption}</p>
      <HowToFelt
        angle={angle}
        locked={locked}
        aimable
        onAngle={setAngle}
        onToggleLock={() => setLocked((value) => !value)}
      />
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
          {locked ? 'Cancel' : 'Lock aim'}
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
      {mode === 'lock' && locked && (
        <div className={cueStyles.frame}>
          <div className={cueStyles.scale}>
            <SideCueShootPanel
              enabled
              cueBall={{ visible: true, x: 0, y: 0 }}
              aimAngle={0}
              onFire={(payload) => setHit(Math.round((Number(payload?.power) || 0) * 100))}
              suggestedPower={0.4}
              suggestedLabel="Try 40% to pocket"
            />
          </div>
        </div>
      )}
    </div>
  );
}
