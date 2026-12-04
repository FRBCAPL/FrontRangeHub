import React, { useState } from 'react';
import { FaChevronDown, FaChevronUp } from 'react-icons/fa';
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

function normalizeSummaries(activeSummary, summaries) {
  if (Array.isArray(summaries) && summaries.length) {
    return summaries.filter((s) => s?.ok);
  }
  if (activeSummary?.ok) return [activeSummary];
  return [];
}

function saveKey(active) {
  return `${active.sessionId || active.matchSeed || 'save'}-${active.matchId || active.savedAt || 0}`;
}

function matchMeta(active) {
  const wins1 = Number(active?.wins?.[1]) || 0;
  const wins2 = Number(active?.wins?.[2]) || 0;
  const names = active?.playerNames || {};
  const p1 = (names[1] || '').trim() || 'You';
  const p2 = active?.vsComputer
    ? 'Computer'
    : ((names[2] || '').trim() || 'Player 2');
  return {
    wins1,
    wins2,
    p1,
    p2,
    discipline: DISCIPLINE_LABEL[active.discipline] || active.discipline || '',
    matchLine: formatMatch(active.matchFormat),
    vsLine: active?.vsComputer ? 'vs Computer' : 'vs Friend'
  };
}

/**
 * Resume / replay entry on the Play Pool launcher.
 * Replay launcher entry stays off until sequential replay UX is player-ready.
 */
const SHOW_REPLAY_LAUNCHER = false;

function SavedMatchRow({
  active,
  index,
  total,
  compact,
  hideDisciplineInHeadline,
  onContinue,
  onDiscardActive
}) {
  const meta = matchMeta(active);
  const continueHandler = typeof onContinue === 'function'
    ? () => onContinue(active)
    : undefined;
  const discardHandler = typeof onDiscardActive === 'function'
    ? () => onDiscardActive(active)
    : undefined;

  return (
    <div className={styles.matchRow}>
      <div className={styles.matchRowCopy}>
        {!compact && (
          <h3 className={styles.resumeHeadline}>
            {hideDisciplineInHeadline
              ? 'Continue match'
              : `Continue your ${meta.discipline}`}
          </h3>
        )}
        {total > 1 && (
          <p className={styles.matchIndex}>
            Match {index + 1} of {total}
          </p>
        )}
        <p className={styles.resumeDetails}>
          <span>{meta.matchLine}</span>
          <span className={styles.sep} aria-hidden="true" />
          <span>{meta.vsLine}</span>
          <span className={styles.sep} aria-hidden="true" />
          <span
            className={styles.scoreChip}
            aria-label={`Score ${meta.p1} ${meta.wins1} to ${meta.p2} ${meta.wins2}`}
          >
            <strong>{meta.p1}</strong>
            {' '}
            {meta.wins1}
            <span className={styles.scoreDash}>–</span>
            {meta.wins2}
            {' '}
            <strong>{meta.p2}</strong>
          </span>
        </p>
      </div>
      <div className={styles.matchRowActions}>
        {continueHandler && (
          <button type="button" className={styles.continueBtn} onClick={continueHandler}>
            Continue
          </button>
        )}
        {discardHandler && (
          <button type="button" className={styles.discardBtn} onClick={discardHandler}>
            Discard
          </button>
        )}
      </div>
    </div>
  );
}

export default function ResumeMatchPanel({
  activeSummary = null,
  summaries = null,
  replaySummary = null,
  onContinue = null,
  onDiscardActive = null,
  onReplay = null,
  compact = false,
  hideDisciplineInHeadline = false,
  /** Card banners start collapsed; expand lists saves + continue. */
  expandable = null
}) {
  const actives = normalizeSummaries(activeSummary, summaries);
  const replay = SHOW_REPLAY_LAUNCHER && replaySummary?.ok ? replaySummary : null;
  const canExpand = expandable == null ? compact : Boolean(expandable);
  const [expanded, setExpanded] = useState(!canExpand);

  if (!actives.length && !replay) return null;

  const count = actives.length;
  const summaryLabel = count === 1 ? '1 saved match' : `${count} saved matches`;

  return (
    <div
      className={`${styles.panel}${compact ? ` ${styles.panelCompact}` : ''}${canExpand ? ` ${styles.panelExpandable}` : ''}`}
      data-testid="resume-match-panel"
    >
      <div className={`${styles.resumeBanner}${expanded ? ` ${styles.resumeBannerOpen}` : ''}`}>
        <div className={styles.resumeAccent} aria-hidden="true" />
        <div className={styles.resumeBody}>
          <div className={styles.resumeCopy}>
            <p className={styles.resumeEyebrow}>Saved match ready</p>
            <p className={styles.saveCount}>{summaryLabel}</p>
          </div>
          {canExpand && (
            <div className={styles.resumeActions}>
              <button
                type="button"
                className={styles.expandBtn}
                aria-expanded={expanded}
                aria-label={expanded ? 'Hide saved matches' : 'Show saved matches'}
                onClick={() => setExpanded((open) => !open)}
              >
                {expanded ? <FaChevronUp aria-hidden /> : <FaChevronDown aria-hidden />}
                <span>{expanded ? 'Less' : 'Details'}</span>
              </button>
            </div>
          )}
        </div>

        {expanded && (
          <div className={styles.matchList}>
            {actives.map((active, index) => (
              <SavedMatchRow
                key={saveKey(active)}
                active={active}
                index={index}
                total={count}
                compact={compact}
                hideDisciplineInHeadline={hideDisciplineInHeadline}
                onContinue={onContinue}
                onDiscardActive={onDiscardActive}
              />
            ))}
          </div>
        )}
      </div>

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
