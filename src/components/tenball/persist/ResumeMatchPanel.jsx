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
 * Resume / replay entry on the Play Pool launcher.
 * Replay launcher entry stays off until sequential replay UX is player-ready.
 */
const SHOW_REPLAY_LAUNCHER = false;

export default function ResumeMatchPanel({
  activeSummary = null,
  replaySummary = null,
  onContinue = null,
  onDiscardActive = null,
  onReplay = null
}) {
  const active = activeSummary?.ok ? activeSummary : null;
  const replay = SHOW_REPLAY_LAUNCHER && replaySummary?.ok ? replaySummary : null;
  if (!active && !replay) return null;

  const wins1 = Number(active?.wins?.[1]) || 0;
  const wins2 = Number(active?.wins?.[2]) || 0;
  const names = active?.playerNames || {};
  const p1 = (names[1] || '').trim() || 'You';
  const p2 = active?.vsComputer
    ? 'Computer'
    : ((names[2] || '').trim() || 'Player 2');
  const discipline = active
    ? (DISCIPLINE_LABEL[active.discipline] || active.discipline)
    : '';
  const matchLine = active ? formatMatch(active.matchFormat) : '';
  const vsLine = active?.vsComputer ? 'vs Computer' : 'vs Friend';

  return (
    <div className={styles.panel} data-testid="resume-match-panel">
      {active && (
        <div className={styles.resumeBanner}>
          <div className={styles.resumeAccent} aria-hidden="true" />
          <div className={styles.resumeBody}>
            <div className={styles.resumeCopy}>
              <p className={styles.resumeEyebrow}>Paused match ready</p>
              <h3 className={styles.resumeHeadline}>
                Continue your {discipline}
              </h3>
              <p className={styles.resumeDetails}>
                <span>{matchLine}</span>
                <span className={styles.sep} aria-hidden="true" />
                <span>{vsLine}</span>
                <span className={styles.sep} aria-hidden="true" />
                <span className={styles.scoreChip} aria-label={`Score ${p1} ${wins1} to ${p2} ${wins2}`}>
                  <strong>{p1}</strong>
                  {' '}
                  {wins1}
                  <span className={styles.scoreDash}>–</span>
                  {wins2}
                  {' '}
                  <strong>{p2}</strong>
                </span>
              </p>
            </div>
            <div className={styles.resumeActions}>
              <button type="button" className={styles.continueBtn} onClick={onContinue}>
                Continue match
              </button>
              {typeof onDiscardActive === 'function' && (
                <button type="button" className={styles.discardBtn} onClick={onDiscardActive}>
                  Discard
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {SHOW_REPLAY_LAUNCHER && replay && (
        <div className={styles.replayRow}>
          <span className={styles.replayLabel}>
            Replay last · {DISCIPLINE_LABEL[replay.discipline] || replay.discipline}
          </span>
          <button type="button" className={styles.replayBtn} onClick={onReplay}>
            Replay
          </button>
        </div>
      )}
    </div>
  );
}
