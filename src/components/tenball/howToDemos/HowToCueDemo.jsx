import React, { useMemo } from 'react';
import SideCueShootPanel from '../controls/SideCueShootPanel.jsx';
import styles from './HowToCueDemo.module.css';

const PRACTICE_CUE = { visible: true, x: 0, y: 0 };

/**
 * The real side cue, scaled down so a how-to step can be played.
 * Strokes stay inside this demo — nothing is sent to the table.
 */
export default function HowToCueDemo({ emphasis = 'cue' }) {
  const cueBall = useMemo(() => PRACTICE_CUE, []);
  const caption = emphasis === 'power'
    ? 'Pull back for Loaded. Stroke through the ball to keep it. Stopping on the ball makes Hit softer.'
    : 'Same cue as the table. Drag the tip, pull back, then stroke through.';

  return (
    <div className={styles.wrap}>
      <p className={styles.caption}>{caption}</p>
      <div className={styles.frame}>
        <div className={styles.scale}>
          <SideCueShootPanel
            enabled
            cueBall={cueBall}
            aimAngle={0}
            suggestedPower={0.4}
            suggestedLabel="Try 40% to pocket"
            onFire={() => {}}
          />
        </div>
      </div>
    </div>
  );
}
