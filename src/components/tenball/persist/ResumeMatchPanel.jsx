import React from 'react';
import styles from './ResumeMatchPanel.module.css';

const DISCIPLINE_LABEL = {
  tenball: '10-Ball',
  nineball: '9-Ball',
  eightball: '8-Ball',
  onepocket: 'One Pocket',
  straightpool: 'Straight Pool (14.1)'
};

function formatMatch(format) {
  if (!format) return 'Match';
  if (format.type === 'race') return `Race to ${format.length || '?'}`;
  if (format.type === 'bestof') return `Best of ${format.length || '?'}`;
  return 'Single game';
}

/**
 * Minimal resume / replay entry points — existing Play Pool visual language.
 */
export default function ResumeMatchPanel({
  activeSummary = null,
  replaySummary = null,
  onContinue = null,
  onDiscardActive = null,
  onReplay = null
}) {
  if (!activeSummary?.ok && !replaySummary?.ok) return null;

  const active = activeSummary?.ok ? activeSummary : null;
  const replay = replaySummary?.ok ? replaySummary : null;
  const wins = active?.wins || { 1: 0, 2: 0 };
  const names = active?.playerNames || {};
  const p1 = (names[1] || '').trim() || 'You';
  const p2 = active?.vsComputer
    ? 'Computer'
    : ((names[2] || '').trim() || 'Computer');

  return (
    <div className={styles.panel} data-testid="resume-match-panel">
      {active && (
        <div className={styles.card}>
          <div className={styles.kicker}>Resume Match</div>
          <div className={styles.meta}>
            {DISCIPLINE_LABEL[active.discipline] || active.discipline}
            {' · '}
            {formatMatch(active.matchFormat)}
            {active.vsComputer ? ' · vs Computer' : ''}
          </div>
          <div className={styles.scoreRow}>
            <div className={styles.scoreBlock}>
              <div className={styles.scoreValue}>{Number(wins[1]) || 0}</div>
              <div className={styles.scoreName}>{p1}</div>
            </div>
            <div className={styles.scoreMid}>{formatMatch(active.matchFormat)}</div>
            <div className={styles.scoreBlock}>
              <div className={styles.scoreValue}>{Number(wins[2]) || 0}</div>
              <div className={styles.scoreName}>{p2}</div>
            </div>
          </div>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={onContinue}>
              Continue Match
            </button>
            {typeof onDiscardActive === 'function' && (
              <button type="button" className={styles.secondary} onClick={onDiscardActive}>
                Discard Save
              </button>
            )}
          </div>
        </div>
      )}
      {replay && (
        <div className={styles.cardMuted}>
          <div className={styles.kicker}>Replay</div>
          <div className={styles.meta}>
            Last completed · {DISCIPLINE_LABEL[replay.discipline] || replay.discipline}
          </div>
          <button type="button" className={styles.secondary} onClick={onReplay}>
            Replay Last Match
          </button>
        </div>
      )}
    </div>
  );
}
