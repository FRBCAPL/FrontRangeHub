import React from 'react';
import { pct } from './summarizeShotStats.js';
import styles from '../account/PlayPoolAccount.module.css';

/** Games (every rack) and Matches (race to 2+) tiles for one `summarizeGamesAndMatches` record. */
export default function RecordStrips({ record }) {
  const { games, matches } = record;
  return (
    <>
      <h4 className={styles.statsSub}>Games</h4>
      <div className={styles.statStrip}>
        <div><strong>{games.played}</strong><span>Played</span></div>
        <div><strong>{games.won}</strong><span>Won</span></div>
        <div><strong>{games.lost}</strong><span>Lost</span></div>
        {games.tied > 0
          ? <div><strong>{games.tied}</strong><span>Ties</span></div>
          : <div><strong>{pct(games.won, games.played)}</strong><span>Win rate</span></div>}
      </div>

      <h4 className={styles.statsSub}>Matches <small>(race to 2 or more)</small></h4>
      <div className={styles.statStrip}>
        <div><strong>{matches.played}</strong><span>Played</span></div>
        <div><strong>{matches.won}</strong><span>Won</span></div>
        <div><strong>{matches.lost}</strong><span>Lost</span></div>
        <div><strong>{pct(matches.won, matches.played)}</strong><span>Win rate</span></div>
      </div>
    </>
  );
}
