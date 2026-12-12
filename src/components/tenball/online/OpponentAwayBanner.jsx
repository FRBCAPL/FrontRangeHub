import React, { useEffect, useState } from 'react';
import styles from './OnlinePrivateLobby.module.css';

/** Seats (other than the viewer's) whose socket the match server reports as closed. */
export function awaySeatsFor(room, { seat, spectator }) {
  return (room?.seats || []).filter((s) => (
    s?.userId
    && s.connected === false
    && (spectator || Number(s.seat) !== Number(seat))
  ));
}

function formatClock(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Mount only while someone is away. `reconnectMsLeft` comes from the server
 * (private live matches); without it the banner counts time away instead.
 */
export default function OpponentAwayBanner({ names, isPublic, spectator, reconnectMsLeft = null }) {
  const [startedAt] = useState(() => Date.now());
  const [deadlineAt, setDeadlineAt] = useState(null);
  const [now, setNow] = useState(startedAt);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    // The countdown usually lands one room update after the disconnect itself.
    if (reconnectMsLeft == null) return;
    setDeadlineAt((prev) => prev ?? Date.now() + reconnectMsLeft);
  }, [reconnectMsLeft]);

  const who = names.join(' and ');
  const plural = names.length > 1;
  const secondsLeft = deadlineAt != null ? Math.max(0, Math.ceil((deadlineAt - now) / 1000)) : null;
  const secondsAway = Math.max(0, Math.floor((now - startedAt) / 1000));

  let note;
  if (secondsLeft != null) {
    note = spectator
      ? 'If they are not back in time, the match ends as a forfeit.'
      : 'If they are not back in time, you win by forfeit.';
  } else if (spectator) note = 'The match will continue if they reconnect.';
  else if (isPublic) note = 'If they are not back within a minute, the table is yours by forfeit.';
  else note = 'Waiting for them to reconnect.';

  return (
    <div className={styles.awayBanner} role="status" aria-live="polite">
      <strong>{who} {plural ? 'have' : 'has'} disconnected</strong>
      {/* Hidden from the live region so screen readers are not re-read every second. */}
      <span aria-hidden="true">
        {' · '}
        {secondsLeft != null
          ? <>{formatClock(secondsLeft)} left to reconnect</>
          : <>away {formatClock(secondsAway)}</>}
      </span>
      <span className={styles.awayNote}>{note}</span>
    </div>
  );
}
