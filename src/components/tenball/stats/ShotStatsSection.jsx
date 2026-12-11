import React from 'react';
import { avg, pct, summarizeShotStats } from './summarizeShotStats.js';
import styles from '../account/PlayPoolAccount.module.css';
import own from './ShotStats.module.css';

const RACK_RUN_GAMES = new Set(['eightball', 'nineball', 'tenball']);

/**
 * Break & run / break / foul stats for already-filtered rows.
 * With `discipline`, only tiles that apply to that game are shown.
 */
export default function ShotStatsSection({ rows, discipline = null }) {
  const { total } = summarizeShotStats(rows);

  if (total.matches === 0) {
    return (
      <>
        <h4 className={styles.statsSub}>Break &amp; run stats</h4>
        <p className={own.note}>
          Shot stats start with games finished after this update. Play a game while signed in to see them here.
        </p>
      </>
    );
  }

  const showRackRuns = !discipline || RACK_RUN_GAMES.has(discipline);
  const showHighRun = !discipline || discipline === 'straightpool';
  const showBestTurn = discipline !== 'straightpool' && discipline !== 'onepocket';

  return (
    <>
      <h4 className={styles.statsSub}>{showRackRuns ? 'Break & run stats' : 'Racks'}</h4>
      <div className={styles.statStrip}>
        {showRackRuns && (
          <>
            <div><strong>{total.breakAndRuns}</strong><span>Break &amp; runs</span></div>
            <div><strong>{total.runOuts}</strong><span>Run-outs</span></div>
            <div><strong>{total.goldenBreaks}</strong><span>Game ball on break</span></div>
          </>
        )}
        <div>
          <strong>{pct(total.racksWon, total.racksPlayed)}</strong>
          <span>Racks won ({total.racksWon}/{total.racksPlayed})</span>
        </div>
      </div>

      <h4 className={styles.statsSub}>Breaking</h4>
      <div className={styles.statStrip}>
        <div><strong>{total.breaks}</strong><span>Breaks</span></div>
        <div><strong>{avg(total.breakBalls, total.breaks)}</strong><span>Balls per break</span></div>
        <div><strong>{pct(total.dryBreaks, total.breaks)}</strong><span>Dry breaks</span></div>
        <div><strong>{total.breakScratches}</strong><span>Scratches on break</span></div>
      </div>

      <h4 className={styles.statsSub}>Shooting</h4>
      <div className={styles.statStrip}>
        {showBestTurn && <div><strong>{total.bestTurn}</strong><span>Most balls in one turn</span></div>}
        {showHighRun && <div><strong>{total.highRun || '—'}</strong><span>Straight pool high run</span></div>}
        <div><strong>{avg(total.fouls, total.racksPlayed)}</strong><span>Fouls per rack</span></div>
        <div><strong>{total.scratches}</strong><span>Scratches</span></div>
      </div>
    </>
  );
}
