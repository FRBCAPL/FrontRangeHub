import React from 'react';
import { FaEye } from 'react-icons/fa';
import { matchLabel } from '../matchFormat';
import lobbyStyles from './OnlinePrivateLobby.module.css';
import styles from './OnlineSpectator.module.css';

/** "Allow others to watch" checkbox on the Create a table panel. */
export function AllowSpectatorsToggle({ checked, onChange, disabled = false }) {
  return (
    <label className={`${styles.allowRow}${checked ? ` ${styles.allowRowOn}` : ''}`}>
      <input
        type="checkbox"
        checked={Boolean(checked)}
        disabled={disabled}
        onChange={(e) => onChange?.(e.target.checked)}
      />
      <FaEye className={styles.allowIcon} aria-hidden="true" />
      <span>
        <span className={styles.allowTitle}>Allow others to watch</span>
        <span className={styles.allowHint}>
          Anyone can watch from the Play Pool page once the match starts. Viewers cannot play.
        </span>
      </span>
    </label>
  );
}

/** Waiting-room note for players when the table is open to watchers. */
export function SpectatorsAllowedNote({ room }) {
  if (!room?.allowSpectators) return null;
  const n = Number(room.spectatorCount) || 0;
  return (
    <div className={styles.watchBlock}>
      <span className={styles.watchingTag}>Open to watchers</span>
      <p className={lobbyStyles.inviteHint}>
        This game shows as “Watch live game” on the Play Pool page once it starts.
        {n > 0 ? ` ${n} watching now.` : ''}
      </p>
    </div>
  );
}

const SPECTATOR_STATUS = {
  waiting: 'Waiting for the players to ready up…',
  coin_flip: 'Players are flipping for the break…',
  playing: 'Loading the table…'
};

/** Spectator view before the table is live (waiting room / coin flip). */
export function SpectatorWaiting({ room, disciplineLabel, onLeave }) {
  const seats = room?.seats || [];
  const nameFor = (n) => {
    const s = seats.find((x) => Number(x.seat) === n);
    return s?.userId ? (s.displayName || `Player ${n}`) : 'Open seat';
  };
  return (
    <section className={lobbyStyles.waitingRoom} aria-label="Watching">
      <header className={lobbyStyles.waitingHeader}>
        <p className={lobbyStyles.waitingKicker}>
          <span className={styles.watchingTag}>Watching</span>
          {' · '}
          {disciplineLabel}
        </p>
        <h2 className={styles.watchTitle}>
          {nameFor(1)} vs {nameFor(2)}
        </h2>
        {room?.matchFormat && (
          <p className={lobbyStyles.waitingFormat}>{matchLabel(room.matchFormat)}</p>
        )}
      </header>
      <p className={styles.watchStatus} aria-live="polite">
        {SPECTATOR_STATUS[room?.status] || 'Getting the table ready…'}
      </p>
      <div className={lobbyStyles.waitingActions}>
        <button type="button" className={lobbyStyles.leaveBtn} onClick={onLeave}>
          Stop watching
        </button>
      </div>
    </section>
  );
}

/** Live-banner suffix for players: "· 2 watching". */
export function spectatorCountLabel(room) {
  const n = Number(room?.spectatorCount) || 0;
  return n > 0 ? ` · ${n} watching` : '';
}
