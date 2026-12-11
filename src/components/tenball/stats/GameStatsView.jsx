import React from 'react';
import { summarizeGamesAndMatches, isMatchFormat } from './gamesAndMatches.js';
import { DISCIPLINE_LABEL, MODE_LABEL } from './statsLabels.js';
import ShotStatsSection from './ShotStatsSection.jsx';
import RecordStrips from './RecordStrips.jsx';
import styles from '../account/PlayPoolAccount.module.css';
import own from './ShotStats.module.css';

const RECENT_LIMIT = 10;
const RESULT_TAG = { win: 'W', loss: 'L', draw: 'D' };

function scoreLine(row) {
  const w = row.wins;
  if (!w || !isMatchFormat(row.match_format)) return '';
  const me = row.my_seat === 2 ? 2 : 1;
  return `${Number(w[me]) || 0}–${Number(w[me === 1 ? 2 : 1]) || 0}`;
}

function formatLabel(format) {
  if (!isMatchFormat(format)) return 'Game';
  const [kind, n] = String(format).split('-');
  return kind === 'race' ? `Race to ${n}` : `Best of ${n}`;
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

/** One game's tab: games/matches record, break & run stats and recent play (rows already mode-filtered). */
export default function GameStatsView({ discipline, rows, mode }) {
  const record = summarizeGamesAndMatches(rows);
  const label = DISCIPLINE_LABEL[discipline] || discipline;

  if (rows.length === 0) {
    return <p className={own.note}>No {label} games{mode === 'all' ? '' : ' in this mode'} yet.</p>;
  }

  return (
    <>
      <RecordStrips record={record} />

      {mode === 'all' && Object.keys(record.byMode).length > 1 && (
        <>
          <h4 className={styles.statsSub}>By mode</h4>
          <ul className={styles.statsList}>
            {Object.entries(record.byMode).map(([key, val]) => (
              <li key={key}>
                <strong>{MODE_LABEL[key] || key}</strong>
                <span>
                  Games {val.games.won}–{val.games.lost}
                  {val.matches.played > 0 ? ` · Matches ${val.matches.won}–${val.matches.lost}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <ShotStatsSection rows={rows} discipline={discipline} />

      <h4 className={styles.statsSub}>Recent games &amp; matches</h4>
      <ul className={styles.statsList}>
        {rows.slice(0, RECENT_LIMIT).map((row) => (
          <li key={row.id}>
            <strong>
              <span className={own[`result_${row.result}`]}>{RESULT_TAG[row.result] || '?'}</span>
              {' '}{scoreLine(row)} vs {row.opponent_label || 'Opponent'}
            </strong>
            <span>
              {[formatLabel(row.match_format), MODE_LABEL[row.mode], detailLine(row.details), shortDate(row.created_at)]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
