import React, { useEffect, useState } from 'react';
import { listPlayPoolMatchResults } from './playPoolStatsStore.js';
import { summarizeGamesAndMatches } from './gamesAndMatches.js';
import RecordStrips from './RecordStrips.jsx';
import styles from '../account/PlayPoolAccount.module.css';
import own from './ShotStats.module.css';
import StatsModeFilter from './StatsModeFilter.jsx';
import GameStatsView from './GameStatsView.jsx';
import { DISCIPLINE_LABEL, DISCIPLINE_ORDER, filterByMode } from './statsLabels.js';
import useBackClose from '@shared/hooks/useBackClose.js';

const TABS = [['overall', 'Overall'], ...DISCIPLINE_ORDER.map((k) => [k, DISCIPLINE_LABEL[k]])];

export default function PlayPoolStatsPanel({ account, open, onClose, onSignIn = null }) {
  const signedIn = Boolean(account?.userId);
  const playerName = signedIn
    ? String(account.displayName || String(account.email || '').split('@')[0] || '').trim()
    : '';
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modeFilter, setModeFilter] = useState('all');
  const [tab, setTab] = useState('overall');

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

  useEffect(() => {
    if (!open) setTab('overall');
  }, [open]);

  useBackClose(Boolean(open), onClose);

  if (!open) return null;

  const shownRows = filterByMode(rows, modeFilter);
  const record = summarizeGamesAndMatches(shownRows);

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
          <h3 id="play-pool-stats-title" className={styles.statsTitle}>
            {playerName ? <span className={styles.statsTitleName}>{playerName}</span> : null}
            <br /><span>Play Pool Stats</span>
          </h3>
          <button type="button" className={styles.secondaryBtn} onClick={onClose}>Close</button>
        </div>

        {!signedIn ? (
          <>
            <p className={styles.modalHint}>Sign in and play to see your stats.</p>
            {onSignIn && (
              <button type="button" className={styles.primaryBtn} onClick={onSignIn}>Sign in</button>
            )}
          </>
        ) : (
          <>
            <div className={own.tabs} role="tablist" aria-label="Stats by game">
              {TABS.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  className={`${own.tab} ${tab === key ? own.tabActive : ''}`}
                  onClick={() => setTab(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {loading ? (
              <p className={styles.modalHint}>Loading…</p>
            ) : (
              <div role="tabpanel">
                <StatsModeFilter value={modeFilter} onChange={setModeFilter} />
                {tab === 'overall' ? (
                  <RecordStrips record={record} />
                ) : (
                  <GameStatsView
                    discipline={tab}
                    rows={shownRows.filter((r) => r.discipline === tab)}
                    mode={modeFilter}
                  />
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
