/**
 * Dialogs and lobby list for saving, pausing and resuming online matches.
 */
import React from 'react';
import { createPortal } from 'react-dom';
import { matchLabel } from '../matchFormat';
import styles from './PrivateMatchPauseUi.module.css';

const DISCIPLINE_LABELS = {
  eightball: '8-Ball',
  nineball: '9-Ball',
  tenball: '10-Ball',
  onepocket: 'One Pocket',
  straightpool: 'Straight Pool'
};

function Dialog({ title, children, actions }) {
  return createPortal(
    <div className={styles.overlay} role="presentation">
      <div className={styles.card} role="dialog" aria-modal="true" aria-labelledby="pause-dialog-title">
        <h2 id="pause-dialog-title" className={styles.title}>{title}</h2>
        <div className={styles.body}>{children}</div>
        <div className={styles.actions}>{actions}</div>
      </div>
    </div>,
    document.body
  );
}

export function PrivateMatchPauseDialog({
  dialog,
  onClose,
  onPublicLeave,
  onRequestSave,
  onAnswer,
  onLeavePaused,
  onCancelResume
}) {
  if (!dialog) return null;
  switch (dialog.kind) {
    case 'confirm-public':
      return (
        <Dialog
          title="Leave this challenge match?"
          actions={(
            <>
              <button type="button" className={styles.secondary} onClick={onClose} autoFocus>Keep playing</button>
              <button type="button" className={styles.danger} onClick={onPublicLeave}>Leave and forfeit</button>
            </>
          )}
        >
          <p>Public challenge matches cannot be saved or paused. Leaving this match counts as a forfeit, and your opponent wins.</p>
          <p>If your connection drops instead, you have time to come back and keep playing.</p>
        </Dialog>
      );
    case 'confirm-private':
      return (
        <Dialog
          title="Save & pause this match?"
          actions={(
            <>
              <button type="button" className={styles.secondary} onClick={onClose} autoFocus>Keep playing</button>
              <button type="button" className={styles.primary} onClick={onRequestSave}>Ask opponent</button>
            </>
          )}
        >
          <p>Your opponent has to agree. If they accept, the match is saved and you can both leave without forfeiting.</p>
          <p>Either of you can resume it later from <strong>Saved online matches</strong> in the online lobby. Play continues once you are both back.</p>
        </Dialog>
      );
    case 'waiting-answer':
      return (
        <Dialog
          title="Waiting for your opponent"
          actions={<button type="button" className={styles.secondary} onClick={() => onAnswer(false)}>Cancel request</button>}
        >
          <p role="status">You asked to save and pause. Waiting for your opponent to accept or decline.</p>
        </Dialog>
      );
    case 'incoming':
      return (
        <Dialog
          title="Save & pause?"
          actions={(
            <>
              <button type="button" className={styles.secondary} onClick={() => onAnswer(false)}>Decline</button>
              <button type="button" className={styles.primary} onClick={() => onAnswer(true)} autoFocus>Accept and save</button>
            </>
          )}
        >
          <p><strong>{dialog.name}</strong> wants to save and pause this match. If you accept, you can both leave without forfeiting and continue later.</p>
        </Dialog>
      );
    case 'saving':
      return (
        <Dialog title="Saving match" actions={null}>
          <p role="status">Saving the match on both devices…</p>
        </Dialog>
      );
    case 'paused-waiting':
      return (
        <Dialog
          title="Match paused"
          actions={<button type="button" className={styles.secondary} onClick={onLeavePaused}>Leave</button>}
        >
          <p role="status">This match is saved. Waiting for your opponent to resume it. Play continues from where you stopped once you are both here.</p>
          <p>Leaving now does not forfeit the match.</p>
        </Dialog>
      );
    case 'resume-waiting':
      return (
        <Dialog
          title="Resuming saved match"
          actions={<button type="button" className={styles.secondary} onClick={onCancelResume}>Cancel</button>}
        >
          <p role="status">Waiting for your opponent to resume this saved match too. Play continues once you are both back.</p>
        </Dialog>
      );
    default:
      return null;
  }
}

export function SavedPrivateMatchList({ matches, onResume, onDiscard, disabled = false }) {
  if (!matches?.length) return null;
  return (
    <section className={styles.savedPanel} aria-label="Saved online matches">
      <h2 className={styles.savedTitle}>Saved online matches</h2>
      <p className={styles.savedHint}>Private matches that both players agreed to save. Both players resume to continue.</p>
      <ul className={styles.savedList}>
        {matches.map((item) => (
          <li key={item.roomId} className={styles.savedItem}>
            <div className={styles.savedInfo}>
              <strong>{DISCIPLINE_LABELS[item.discipline] || 'Pool'}</strong>
              {' · '}
              {(item.players || []).join(' vs ')}
              {item.matchFormat ? <> · {matchLabel(item.matchFormat)}</> : null}
              {item.wins ? <> · {Number(item.wins[1]) || 0}–{Number(item.wins[2]) || 0}</> : null}
              <div className={styles.savedTime}>Saved {new Date(item.savedAt).toLocaleString()}</div>
            </div>
            <div className={styles.savedButtons}>
              <button type="button" className={styles.primary} disabled={disabled} onClick={() => onResume(item)}>
                Resume
              </button>
              <button type="button" className={styles.secondary} onClick={() => onDiscard(item)}>
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
