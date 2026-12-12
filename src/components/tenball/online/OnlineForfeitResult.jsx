import React from 'react';
import styles from './OnlinePrivateLobby.module.css';

function describe(forfeit, seat, spectator) {
  const { winnerSeat, winnerName, loserName, reason } = forfeit;
  const timedOut = reason === 'timeout';
  if (spectator || seat == null) {
    return {
      title: `${winnerName} wins by forfeit`,
      detail: timedOut
        ? `${loserName} did not reconnect in time.`
        : `${loserName} left the match.`
    };
  }
  if (Number(seat) === Number(winnerSeat)) {
    return {
      title: 'You win by forfeit',
      detail: timedOut
        ? `${loserName} did not reconnect in time.`
        : `${loserName} left the match.`
    };
  }
  return {
    title: 'Match forfeited',
    detail: timedOut
      ? `You did not reconnect in time, so ${winnerName} wins the match.`
      : `You left the match, so ${winnerName} wins.`
  };
}

export default function OnlineForfeitResult({ forfeit, seat, spectator, onBack }) {
  const { title, detail } = describe(forfeit, seat, spectator);
  return (
    <div className={styles.wrap}>
      <div className={styles.forfeitCard} role="status" aria-live="polite">
        <h1 className={styles.brand}>{title}</h1>
        <p className={styles.tagline}>{detail}</p>
        <button type="button" className={styles.primaryBtn} onClick={onBack} autoFocus>
          Back to Play Pool
        </button>
      </div>
    </div>
  );
}
