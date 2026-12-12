/**
 * Browser Back during a match → "Leave this game?" (Stay is the default).
 */
import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import useBackClose from '@shared/hooks/useBackClose.js';
import styles from './LeaveGameConfirmModal.module.css';

export default function LeaveGameConfirmModal({ open, online = false, onStay, onLeave }) {
  useBackClose(Boolean(open), onStay);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onStay?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onStay]);

  if (!open) return null;

  return createPortal(
    <div className={styles.overlay} onClick={onStay} role="presentation">
      <div
        className={styles.modal}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="leave-game-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="leave-game-title">{online ? 'Leave this online match?' : 'Leave this game?'}</h2>
        <p>
          {online
            ? 'If the match is under way, leaving counts as a forfeit and your opponent wins. You’ll go back to the Play Pool menu.'
            : 'Your unfinished match is saved. You can continue it later from the Play Pool menu.'}
        </p>
        <div className={styles.actions}>
          <button type="button" className={styles.stay} onClick={onStay} autoFocus>
            Keep playing
          </button>
          <button type="button" className={styles.leave} onClick={onLeave}>
            {online ? 'Leave match' : 'Leave game'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
