import React from 'react';
import SideCueShootPanel from '../controls/SideCueShootPanel.jsx';
import HowToFelt from './playSample/HowToFelt.jsx';
import useHowToCompact from './useHowToCompact.js';
import styles from './HowToPlayCluster.module.css';

/**
 * Mini live table: felt + side cue in the same places as the game.
 * Desktop cue sits on the right. Phone cue sits under the felt.
 */
export default function HowToPlayCluster({
  angle,
  locked = false,
  aimable = true,
  pocketId = null,
  onAngle,
  onToggleLock,
  onPocket,
  showCue = false,
  cueEnabled = false,
  onCueFire,
  shootRow = null
}) {
  const compact = useHowToCompact();

  return (
    <div className={styles.cluster}>
      <div className={styles.table}>
        <HowToFelt
          angle={angle}
          locked={locked}
          aimable={aimable}
          pocketId={pocketId}
          onAngle={onAngle}
          onToggleLock={onToggleLock}
          onPocket={onPocket}
        />
      </div>
      {showCue ? (
        <div className={styles.cue}>
          <SideCueShootPanel
            enabled={cueEnabled}
            cueBall={{ visible: true, x: 0, y: 0 }}
            aimAngle={angle}
            compact={compact}
            height={compact ? 168 : 220}
            suggestedPower={0.4}
            suggestedLabel="Try 40% to pocket"
            onFire={onCueFire}
          />
        </div>
      ) : null}
      {shootRow ? <div className={styles.shoot}>{shootRow}</div> : null}
    </div>
  );
}
