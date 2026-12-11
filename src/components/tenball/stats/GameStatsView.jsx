import React from 'react';
import { summarizePlayPoolStats } from './playPoolStatsStore.js';
import { pct } from './summarizeShotStats.js';
import { DISCIPLINE_LABEL, MODE_LABEL } from './statsLabels.js';
import ShotStatsSection from './ShotStatsSection.jsx';
import styles from '../account/PlayPoolAccount.module.css';
import own from './ShotStats.module.css';

const RECENT_LIMIT = 10;
const RESULT_TAG = { win: 'W', loss: 'L', draw: 'D' };

function scoreLine(row) {
  const w = row.wins;
  if (!w || row.match_format === 'single') return '';
  const me = row.my_seat === 2 ? 2 : 1;
  return `${Number(w[me]) || 0}–${Number(w[me === 1 ? 2 : 1]) || 0}`;
}

function detailLine(d) {
  if (!d) return '';
  const bits = [];
  if (d.breakAndRuns) bits.push(`${d.breakAndRuns} B&R`);
  if (d.runOuts) bits.push(`${d.runOuts} run-out${d.runOuts === 1 ? '' : 's'}`);
  if (d.goldenBreaks) bits.push('game ball on break');
  if (d.highRun) bits.push(`high run ${d.highRun}`);
  return bits.join(' · ');
}

function shortDate(iso) {
  const t = Date.parse(iso || '');
  return Number.isFinite(t)
    ? new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    : '';
}

/** One game's tab: record, break & run stats and recent matches (rows already mode-filtered). */
export default function GameStatsView({ discipline, rows, mode }) {
  const summary = summarizePlayPoolStats(rows);
  const label = DISCIPLINE_LABEL[discipline] || discipline;

  if (rows.length === 0) {
    return <p className={own.note}>No {label} matches{mode === 'all' ? '' : ' in this mode'} yet.</p>;
  }

  return (
    <>
      <div className={styles.statStrip}>
        <div><strong>{summary.played}</strong><span>Played</span></div>
        <div><strong>{summary.wins}</strong><span>Wins</span></div>
        <div><strong>{summary.losses}</strong><span>Losses</span></div>
        <div><strong>{pct(summary.wins, summary.played)}</strong><span>Win rate</span></div>
      </div>

      {mode === 'all' && Object.keys(summary.byMode).length > 1 && (
        <>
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

      <ShotStatsSection rows={rows} discipline={discipline} />

      <h4 className={styles.statsSub}>Recent matches</h4>
      <ul className={styles.statsList}>
        {rows.slice(0, RECENT_LIMIT).map((row) => (
          <li key={row.id}>
            <strong>
              <span className={own[`result_${row.result}`]}>{RESULT_TAG[row.result] || '?'}</span>
              {' '}{scoreLine(row)} vs {row.opponent_label || 'Opponent'}
            </strong>
            <span>
              {[MODE_LABEL[row.mode], detailLine(row.details), shortDate(row.created_at)]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
