import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import useBackClose from '@shared/hooks/useBackClose.js';
import HowToDemo from './HowToDemo.jsx';
import styles from './HowToTryIt.module.css';

function TryModal({ kind, title, onClose }) {
  useBackClose(true, onClose);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const inside = event.target?.closest?.('[data-try-it]');
      if (event.key === 'Enter' && !inside) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return createPortal(
    <div className={styles.overlay} onClick={onClose}>
      <div
        className={styles.card}
        data-try-it
        role="dialog"
        aria-modal="true"
        aria-label={title || 'Try it out'}
        onClick={(event) => event.stopPropagation()}
      >
        <header className={styles.header}>
          <span className={styles.headerSpacer} aria-hidden />
          <h3>{title}</h3>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <div className={styles.body}>
          <HowToDemo kind={kind} />
        </div>
      </div>
    </div>,
    document.body
  );
}

/** Text link under the step copy. The sample opens in its own window. */
export default function HowToTryIt({ kind, title }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [kind]);

  if (!kind) return null;

  return (
    <>
      <p className={styles.row}>
        <button type="button" className={styles.link} onClick={() => setOpen(true)}>
          Try It Out
        </button>
      </p>
      {open ? (
        <TryModal kind={kind} title={title} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}
