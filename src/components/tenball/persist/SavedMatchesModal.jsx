import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import useBackClose from '@shared/hooks/useBackClose.js';
import styles from './SavedMatchesModal.module.css';

/** Launcher → list of this player's saved matches for one game. */
export default function SavedMatchesModal({ open, title, subtitle, onClose, children }) {
  useBackClose(Boolean(open), onClose);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className={styles.overlay} onClick={onClose} role="presentation">
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="saved-matches-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className={styles.header}>
          <h2 id="saved-matches-title">{title}</h2>
          {subtitle ? <p>{subtitle}</p> : null}
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <div className={styles.body}>{children}</div>
      </div>
    </div>,
    document.body
  );
}
