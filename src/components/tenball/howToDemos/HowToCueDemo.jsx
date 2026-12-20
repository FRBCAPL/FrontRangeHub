import React, { useState } from 'react';
import HowToPlayCluster from './HowToPlayCluster.jsx';
import styles from './HowToCueDemo.module.css';

const AIM = Math.atan2(126 - 150, 372 - 168);

/**
 * The live table cue, already locked, so the side cue can be practiced.
 * Strokes stay inside this demo — nothing is sent to the table.
 */
export default function HowToCueDemo({ emphasis = 'cue' }) {
  const [hit, setHit] = useState(null);
  const caption = hit != null
    ? `That stroke was Hit ${hit}%. The table did not take the shot — this is the same cue.`
    : emphasis === 'power'
      ? 'Pull back for Loaded. Stroke through the ball to keep it. Stopping on the ball makes Hit softer.'
      : 'Same table as the game. Drag the tip, pull back, then stroke through.';

  return (
    <div className={styles.wrap}>
      <p className={styles.caption}>{caption}</p>
      <HowToPlayCluster
        angle={AIM}
        locked
        aimable={false}
        showCue
        cueEnabled
        onCueFire={(payload) => setHit(Math.round((Number(payload?.power) || 0) * 100))}
      />
    </div>
  );
}
