import React, { useEffect, useState } from 'react';
import {
  listPlayPoolMatchResults,
  summarizePlayPoolStats
} from './playPoolStatsStore.js';
import styles from '../account/PlayPoolAccount.module.css';
import useBackClose from '@shared/hooks/useBackClose.js';

const DISCIPLINE_LABEL = {
  eightball: '8-Ball',
  nineball: '9-Ball',
  tenball: '10-Ball',
  onepocket: 'One Pocket',
  straightpool: 'Straight Pool'
};

const MODE_LABEL = {
  solo_cpu: 'vs Computer',
  local_h2h: 'Local H2H',
  online_private: 'Online'
};

export default function PlayPoolStatsPanel({ account, open, onClose }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !account?.userId) return undefined;
    let cancelled = false;
    setLoading(true);
    listPlayPoolMatchResults(account.userId)
      .then((data) => {
        if (!cancelled) setRows(Array.isArray(data) ? data : []);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, account?.userId]);

  useBackClose(Boolean(open), onClose);

  if (!open) return null;

  const summary = summarizePlayPoolStats(rows);

  return (
    <div className={styles.modalOverlay} role="presentation" onClick={onClose}>
      <div
        className={styles.statsCard}
        role="dialog"
        aria-modal="true"
        aria-labelledby="play-pool-stats-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.statsHeader}>
          <h3 id="play-pool-stats-title">Your Play Pool stats</h3>
          <button type="button" className={styles.secondaryBtn} onClick={onClose}>Close</button>
        </div>
        <p className={styles.modalHint}>
          {account?.displayName || account?.email || 'Signed in'}
          {' · '}
          Optional account tracking — gameplay is the same as guest.
        </p>
        {loading ? (
          <p className={styles.modalHint}>Loading…</p>
        ) : (
          <>
            <div className={styles.statStrip}>
              <div><strong>{summary.played}</strong><span>Played</span></div>
              <div><strong>{summary.wins}</strong><span>Wins</span></div>
              <div><strong>{summary.losses}</strong><span>Losses</span></div>
              <div><strong>{summary.draws}</strong><span>Draws</span></div>
            </div>

            <h4 className={styles.statsSub}>By game</h4>
            <ul className={styles.statsList}>
              {Object.keys(summary.byDiscipline).length === 0 && (
                <li>No finished matches yet. Play a game while signed in.</li>
              )}
              {Object.entries(summary.byDiscipline).map(([key, val]) => (
                <li key={key}>
                  <strong>{DISCIPLINE_LABEL[key] || key}</strong>
                  <span>{val.wins}–{val.losses}{val.draws ? ` (${val.draws} draw)` : ''} · {val.played} played</span>
                </li>
              ))}
            </ul>

            <h4 className={styles.statsSub}>By mode</h4>
            <ul className={styles.statsList}>
              {Object.entries(summary.byMode).map(([key, val]) => (
                <li key={key}>
                  <strong>{MODE_LABEL[key] || key}</strong>
                  <span>{val.wins}–{val.losses} · {val.played} played</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
