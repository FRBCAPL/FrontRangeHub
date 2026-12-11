import React, { useState } from 'react';
import PlayPoolSignInModal from './PlayPoolSignInModal.jsx';
import PlayPoolStatsPanel from '../stats/PlayPoolStatsPanel.jsx';
import styles from './PlayPoolAccount.module.css';

/**
 * Optional account chrome for the Play Pool menu.
 * Does not gate any game modes.
 */
export default function PlayPoolAccountBar({
  account,
  ready = false,
  busy = false,
  onSignOut,
  onClearError,
  /** Optional control shown right after the name (e.g. lobby chat toggle). */
  afterName = null
}) {
  const [signInOpen, setSignInOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);

  if (!ready) return null;

  return (
    <>
      <div className={styles.accountBar} aria-label="Play Pool account">
        {account ? (
          <>
            <span className={styles.accountPill}>
              Signed in as <strong>{account.displayName || account.email}</strong>
            </span>
            {afterName}
            <button type="button" className={styles.secondaryBtn} onClick={() => setStatsOpen(true)}>
              Stats
            </button>
            <button type="button" className={styles.secondaryBtn} onClick={onSignOut} disabled={busy}>
              Sign out
            </button>
          </>
        ) : (
          <>
            <span className={styles.guestNote}>Playing as guest — sign in to keep stats</span>
            {afterName}
            <button type="button" className={styles.secondaryBtn} onClick={() => setStatsOpen(true)}>
              Stats
            </button>
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={() => {
                onClearError?.();
                setSignInOpen(true);
              }}
            >
              Sign in
            </button>
          </>
        )}
      </div>

      <PlayPoolSignInModal
        open={signInOpen}
        onClose={() => {
          setSignInOpen(false);
          onClearError?.();
        }}
      />

      <PlayPoolStatsPanel
        account={account}
        open={statsOpen}
        onClose={() => setStatsOpen(false)}
        onSignIn={() => {
          setStatsOpen(false);
          onClearError?.();
          setSignInOpen(true);
        }}
      />
    </>
  );
}
