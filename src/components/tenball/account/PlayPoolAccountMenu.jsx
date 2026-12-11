import React, { useEffect, useRef, useState } from 'react';
import styles from './PlayPoolAccount.module.css';

/** "Signed in as <name> ▾" pill; clicking it reveals Sign out. */
export default function PlayPoolAccountMenu({ name, busy = false, onSignOut }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event) => {
      if (!wrapRef.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className={styles.accountMenuWrap} ref={wrapRef}>
      <button
        type="button"
        className={`${styles.accountPill} ${styles.accountPillBtn}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        Signed in as <strong>{name}</strong>
        <span className={styles.accountCaret} aria-hidden>▾</span>
      </button>
      {open && (
        <div className={styles.accountMenu} role="menu">
          <button
            type="button"
            role="menuitem"
            className={styles.accountMenuItem}
            disabled={busy}
            onClick={() => {
              setOpen(false);
              onSignOut?.();
            }}
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
