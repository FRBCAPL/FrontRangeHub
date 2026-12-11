import React, { useState } from 'react';
import PlayPoolSignInModal from './PlayPoolSignInModal.jsx';
import PlayPoolAccountMenu from './PlayPoolAccountMenu.jsx';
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
  /** Optional control shown after the Stats button (e.g. lobby chat toggle). */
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
            <PlayPoolAccountMenu
              name={account.displayName || account.email}
              busy={busy}
              onSignOut={onSignOut}
            />
            <button type="button" className={`${styles.secondaryBtn} ${styles.statsBtn}`} onClick={() => setStatsOpen(true)}>
              Stats
            </button>
            {afterName}
          </>
        ) : (
          <>
            <span className={styles.guestNote}>Playing as guest — sign in to keep stats</span>
            <button type="button" className={`${styles.secondaryBtn} ${styles.statsBtn}`} onClick={() => setStatsOpen(true)}>
              Stats
            </button>
            {afterName}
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
