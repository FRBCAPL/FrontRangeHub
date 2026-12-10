import React from 'react';
import { matchLabel } from '../matchFormat';
import { SpectatorsAllowedNote } from './OnlineSpectatorParts.jsx';
import styles from './OnlinePrivateLobby.module.css';

const STATUS_COPY = {
  waiting: 'Waiting for both players to ready up',
  coin_flip: 'Coin flip next…',
  playing: 'Match starting…'
};

/**
 * Private-table waiting room: invite code, two seats, ready CTA.
 */
export default function OnlineWaitingRoom({
  room,
  seat,
  myUserId,
  disciplineLabel,
  readyCount,
  busy,
  copied,
  onCopy,
  onToggleReady,
  onLeave
}) {
  const me = room?.seats?.find((s) => s.userId === myUserId);
  const statusKey = room?.status || 'waiting';
  const statusLine = STATUS_COPY[statusKey] || 'Getting the table ready…';
  const bothReady = readyCount >= 2;

  return (
    <section className={styles.waitingRoom} aria-label="Waiting room">
      <header className={styles.waitingHeader}>
        <p className={styles.waitingKicker}>{disciplineLabel}</p>
        <h2 className={styles.waitingTitle}>Your table</h2>
        {room?.matchFormat && (
          <p className={styles.waitingFormat}>{matchLabel(room.matchFormat)}</p>
        )}
      </header>

      <div className={styles.inviteBlock}>
        <span className={styles.inviteLabel}>Invite code</span>
        <div className={styles.inviteRow}>
          <span className={styles.inviteCode} aria-live="polite">{room?.code || '————'}</span>
          <button type="button" className={styles.copyBtn} onClick={onCopy} disabled={!room?.code}>
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <p className={styles.inviteHint}>Share this code with your opponent.</p>
      </div>

      <SpectatorsAllowedNote room={room} />

      <div className={styles.seatGrid}>
        {(room?.seats || [{ seat: 1 }, { seat: 2 }]).map((s) => {
          const n = Number(s.seat) === 2 ? 2 : 1;
          const isYou = Number(seat) === n;
          const filled = Boolean(s.userId);
          const ready = Boolean(s.ready);
          const offline = filled && !s.connected;
          return (
            <article
              key={n}
              className={[
                styles.seatTile,
                isYou ? styles.seatYou : '',
                ready ? styles.seatReady : '',
                !filled ? styles.seatEmpty : '',
                offline ? styles.seatOffline : ''
              ].filter(Boolean).join(' ')}
            >
              <span className={styles.seatTag}>
                Seat {n}
                {isYou ? ' · you' : ''}
              </span>
              <strong className={styles.seatName}>
                {filled ? (s.displayName || `Player ${n}`) : 'Waiting…'}
              </strong>
              <span className={styles.seatState}>
                {!filled ? 'Open' : offline ? 'Offline' : ready ? 'Ready' : 'Not ready'}
              </span>
            </article>
          );
        })}
      </div>

      <p className={`${styles.waitingStatus}${bothReady ? ` ${styles.waitingStatusGo}` : ''}`}>
        {bothReady ? 'Both ready — coin flip coming up' : `${readyCount}/2 ready · ${statusLine}`}
      </p>

      <div className={styles.waitingActions}>
        <button
          type="button"
          className={me?.ready ? styles.readyBtnOn : styles.readyBtn}
          disabled={busy}
          onClick={onToggleReady}
        >
          {me?.ready ? 'Unready' : 'Ready up'}
        </button>
        <button type="button" className={styles.leaveBtn} onClick={onLeave}>
          Leave table
        </button>
      </div>
    </section>
  );
}
