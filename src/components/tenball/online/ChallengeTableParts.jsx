import React, { useEffect, useState } from 'react';
import { FaCrown, FaLock, FaUsers } from 'react-icons/fa';
import { matchLabel } from '../matchFormat';
import lobbyStyles from './OnlinePrivateLobby.module.css';
import styles from './ChallengeTable.module.css';

/** Seconds left until `deadline` (ms epoch), ticking once a second. */
export function useCountdown(deadline) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!deadline) return undefined;
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [deadline]);
  return deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0;
}

/** Private (code) vs public challenge table — Create panel. */
export function TableModePicker({ mode, onChange, verified, disabled = false }) {
  return (
    <div className={styles.modeRow} role="radiogroup" aria-label="Table type">
      <button
        type="button"
        role="radio"
        aria-checked={mode === 'private'}
        className={mode === 'private' ? styles.modeOn : styles.mode}
        disabled={disabled}
        onClick={() => onChange('private')}
      >
        <FaLock aria-hidden="true" />
        <span>
          <strong>Private match</strong>
          <small>Invite one opponent with a code.</small>
        </span>
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={mode === 'public'}
        className={mode === 'public' ? styles.modeOnPublic : styles.mode}
        disabled={disabled}
        onClick={() => onChange('public')}
      >
        <FaCrown aria-hidden="true" />
        <span>
          <strong>Public challenge table</strong>
          <small>
            {verified
              ? 'Winner stays. Anyone can join the line.'
              : 'Sign in on the Play Pool page to host one.'}
          </small>
        </span>
      </button>
    </div>
  );
}

function seatName(room, n) {
  const s = (room?.seats || []).find((x) => Number(x.seat) === n);
  return s?.userId ? (s.displayName || `Player ${n}`) : null;
}

/** Mirrors the server: "Winner breaks" gives the break to the table holder. */
function holderBreaks(room) {
  return room?.matchFormat?.breakRule === 'winner';
}

function streakText(room) {
  const st = room?.challenge?.streak;
  if (!st?.count) return null;
  const name = seatName(room, st.seat);
  if (!name) return null;
  return `${name} holds the table · ${st.count} win${st.count === 1 ? '' : 's'} in a row`;
}

function lastResultText(room) {
  const r = room?.challenge?.lastResult;
  if (!r) return null;
  return r.forfeit
    ? `${r.loserName} left — ${r.winnerName} wins by forfeit.`
    : `${r.winnerName} beat ${r.loserName}.`;
}

/** Line list + join/leave. Used by watchers and in-line players. */
function LineList({ room, ct, spectator, verified }) {
  const queue = room?.challenge?.queue || [];
  const callUp = room?.challenge?.callUp;
  const myIndex = ct.ticket ? queue.findIndex((q) => q.ticket === ct.ticket) : -1;
  return (
    <div className={styles.line}>
      <h3 className={styles.lineTitle}>
        <FaUsers aria-hidden="true" /> The line
        <span className={styles.lineCount}>{queue.length}</span>
      </h3>
      {callUp && (
        <p className={styles.callUpRow}>
          Called up: <strong>{callUp.displayName}</strong>
        </p>
      )}
      {queue.length === 0 && !callUp && (
        <p className={styles.lineEmpty}>Nobody in line yet.</p>
      )}
      {queue.length > 0 && (
        <ol className={styles.lineList}>
          {queue.map((q, i) => (
            <li key={q.ticket} className={i === myIndex ? styles.lineMe : undefined}>
              {q.displayName}{i === myIndex ? ' (you)' : ''}
            </li>
          ))}
        </ol>
      )}
      {spectator && (
        <div className={styles.lineActions}>
          {ct.inLine ? (
            <button type="button" className={lobbyStyles.leaveBtn} disabled={Boolean(ct.pending)} onClick={ct.leaveLine}>
              Leave the line
            </button>
          ) : (
            <button
              type="button"
              className={lobbyStyles.primaryBtn}
              disabled={Boolean(ct.pending) || !verified}
              onClick={ct.joinLine}
            >
              {verified ? 'Join the line' : 'Sign in to join the line'}
            </button>
          )}
          {myIndex >= 0 && <span className={styles.position}>You’re #{myIndex + 1}</span>}
        </div>
      )}
    </div>
  );
}

/** Between matches: seats, streak, last result, line. */
export function ChallengeTablePanel({ room, seat, spectator, ct, verified, disciplineLabel, onLeave }) {
  const champ = seatName(room, 1) || seatName(room, 2);
  const both = seatName(room, 1) && seatName(room, 2);
  const pendingStart = room?.challenge?.pendingStart;
  const startSecs = useCountdown(pendingStart?.deadline);
  const holderName = pendingStart ? seatName(room, Number(pendingStart.holderSeat)) : null;
  let status = 'Waiting for a challenger';
  if (room?.status === 'playing') status = 'Match in progress';
  else if (pendingStart && startSecs > 0) {
    const mine = !spectator && Number(seat) === Number(pendingStart.holderSeat);
    status = mine
      ? `New challenger — rack ’em up when ready · ${startSecs}s`
      : `Waiting for ${holderName || 'the table holder'} to rack ’em · ${startSecs}s`;
  }
  else if (both) status = 'Racking the next match…';
  const result = lastResultText(room);
  const streak = streakText(room);
  return (
    <section className={lobbyStyles.waitingRoom} aria-label="Challenge table">
      <header className={lobbyStyles.waitingHeader}>
        <p className={lobbyStyles.waitingKicker}>
          <span className={styles.publicTag}>Challenge table</span>
          {' · '}
          {disciplineLabel}
        </p>
        <h2 className={styles.title}>
          {both ? `${seatName(room, 1)} vs ${seatName(room, 2)}` : (champ ? `${champ} has the table` : 'Open table')}
        </h2>
        {room?.matchFormat && (
          <p className={lobbyStyles.waitingFormat}>{matchLabel(room.matchFormat)}</p>
        )}
      </header>
      {result && <p className={styles.result}>{result}</p>}
      {streak && <p className={styles.streak}><FaCrown aria-hidden="true" /> {streak}</p>}
      <p className={styles.status} aria-live="polite">{status}</p>
      {!spectator && seat != null && !both && (
        <p className={lobbyStyles.inviteHint}>
          Your table is listed on the Play Pool page. The next player in line is called up automatically,
          {holderBreaks(room) ? ' and the table holder breaks.' : ' and the challenger breaks.'}
        </p>
      )}
      <LineList room={room} ct={ct} spectator={spectator} verified={verified} />
      {ct.notice && <p className={styles.notice}>{ct.notice}</p>}
      {ct.error && <p className={lobbyStyles.error}>{ct.error}</p>}
      <div className={lobbyStyles.waitingActions}>
        <button type="button" className={lobbyStyles.leaveBtn} onClick={onLeave}>
          {spectator ? 'Leave table' : 'Give up the table'}
        </button>
      </div>
    </section>
  );
}

/** Compact strip above the live table. */
export function ChallengeStrip({ room, ct, spectator, verified }) {
  const queue = room?.challenge?.queue || [];
  const streak = streakText(room);
  const myIndex = ct.ticket ? queue.findIndex((q) => q.ticket === ct.ticket) : -1;
  return (
    <div className={styles.strip}>
      <span className={styles.publicTag}>Challenge table</span>
      {streak && <span className={styles.stripStreak}><FaCrown aria-hidden="true" /> {streak}</span>}
      <span>
        {queue.length > 0
          ? (room?.status === 'playing'
            ? `${queue[0].displayName} is chalking up`
            : `Next up: ${queue[0].displayName}`)
          : 'No one in line'}
        {queue.length > 1 ? ` (+${queue.length - 1})` : ''}
      </span>
      {spectator && (
        ct.inLine ? (
          <button type="button" className={styles.stripBtn} disabled={Boolean(ct.pending)} onClick={ct.leaveLine}>
            {myIndex >= 0 ? `You’re #${myIndex + 1} · Leave line` : 'Leave line'}
          </button>
        ) : (
          <button
            type="button"
            className={styles.stripBtnOn}
            disabled={Boolean(ct.pending) || !verified}
            onClick={ct.joinLine}
            title={verified ? undefined : 'Sign in on the Play Pool page to play'}
          >
            {verified ? 'Join the line' : 'Sign in to play'}
          </button>
        )
      )}
    </div>
  );
}

/** "You're up!", holder "Start match", and "Get back in line?" prompts. */
export function ChallengePrompts({ ct, room, seat, spectator }) {
  const callSecs = useCountdown(ct.called?.deadline);
  const rejoinSecs = useCountdown(ct.rejoinDeadline);
  const pendingStart = room?.challenge?.pendingStart;
  const startSecs = useCountdown(pendingStart?.deadline);
  const isHolder = !spectator && seat != null && Number(pendingStart?.holderSeat) === Number(seat);
  if (isHolder && startSecs > 0) {
    const challenger = seatName(room, Number(seat) === 1 ? 2 : 1) || 'A challenger';
    return (
      <div className={styles.promptOverlay} role="alertdialog" aria-label="New challenger">
        <div className={styles.prompt}>
          <h3>New challenger</h3>
          <p>
            <strong>{challenger}</strong> is chalking up.
            {holderBreaks(room) ? ' You break.' : ` ${challenger} breaks.`}
          </p>
          <p className={styles.promptSub}>Racks automatically in {startSecs}s</p>
          <div className={styles.promptActions}>
            <button
              type="button"
              className={lobbyStyles.primaryBtn}
              disabled={ct.pending === 'challenge.start'}
              onClick={ct.startMatch}
            >
              Rack ’em up
            </button>
            <button type="button" className={lobbyStyles.leaveBtn} onClick={ct.leaveSeat}>Give up the table</button>
          </div>
        </div>
      </div>
    );
  }
  if (ct.called && callSecs > 0) {
    return (
      <div className={styles.promptOverlay} role="alertdialog" aria-label="You're up">
        <div className={styles.prompt}>
          <h3>You’re up!</h3>
          <p>
            {holderBreaks(room) ? 'Grab your cue — the table holder breaks.' : 'Grab your cue — you break.'} {callSecs}s
          </p>
          <div className={styles.promptActions}>
            <button type="button" className={lobbyStyles.primaryBtn} onClick={ct.accept}>Grab your cue</button>
            <button type="button" className={lobbyStyles.leaveBtn} onClick={ct.leaveLine}>Pass</button>
          </div>
        </div>
      </div>
    );
  }
  if (ct.rejoinDeadline && rejoinSecs > 0) {
    return (
      <div className={styles.promptOverlay} role="alertdialog" aria-label="Get back in line">
        <div className={styles.prompt}>
          <h3>Good game</h3>
          <p>Get back in line for another shot? {rejoinSecs}s</p>
          <div className={styles.promptActions}>
            <button type="button" className={lobbyStyles.primaryBtn} onClick={ct.rejoin}>Back of the line</button>
            <button type="button" className={lobbyStyles.leaveBtn} onClick={ct.declineRejoin}>Not now</button>
          </div>
        </div>
      </div>
    );
  }
  return null;
}
