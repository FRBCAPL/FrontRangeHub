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

function formatElapsed(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`;
}

/** Mount only while someone is away; the timer counts from mount. */
export default function OpponentAwayBanner({ names, isPublic, spectator }) {
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(startedAt);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const elapsed = Math.max(0, Math.floor((now - startedAt) / 1000));
  const who = names.join(' and ');
  const plural = names.length > 1;

  let note;
  if (spectator) note = 'The match will continue if they reconnect.';
  else if (isPublic) note = 'If they are not back within a minute, the table is yours by forfeit.';
  else note = 'You can wait for them to reconnect, or leave online when you are done.';

  return (
    <div className={styles.awayBanner} role="status" aria-live="polite">
      <strong>{who} {plural ? 'have' : 'has'} disconnected</strong>
      {' · '}waiting {formatElapsed(elapsed)}
      <span className={styles.awayNote}>{note}</span>
    </div>
  );
}
