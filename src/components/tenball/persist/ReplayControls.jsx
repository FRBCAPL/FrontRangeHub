import React, { useCallback, useEffect, useState } from 'react';
import styles from './ReplayControls.module.css';

/**
 * Minimal sequential shot playback controls for isolated replay.
 */
export default function ReplayControls({
  getRuntime = null,
  onHud = null
}) {
  const [status, setStatus] = useState(null);
  const [message, setMessage] = useState('');

  const syncHost = useCallback((player, st) => {
    const snap = player.session?.getSnapshot?.();
    const table = snap?.table;
    if (typeof onHud === 'function') {
      onHud({
        status: st,
        balls: table?.balls || [],
        cueBall: table?.cueBall || null,
        wins: st?.wins || null,
        shooter: st?.shooter || null
      });
    }
  }, [onHud]);

  const refresh = useCallback(() => {
    const rt = typeof getRuntime === 'function' ? getRuntime() : null;
    const player = rt?.shotReplay;
    if (!player) {
      setStatus(null);
      setMessage('No recorded shots available to replay.');
      return null;
    }
    const st = player.status();
    setStatus(st);
    setMessage('');
    syncHost(player, st);
    return player;
  }, [getRuntime, syncHost]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const run = (fnName) => {
    const player = refresh();
    if (!player || typeof player[fnName] !== 'function') return;
    const result = player[fnName]();
    if (!result?.ok && result?.reason) {
      setMessage(result.reason);
    } else {
      setMessage('');
    }
    const st = player.status();
    setStatus(st);
    syncHost(player, st);
  };

  if (!status) {
    return (
      <div className={styles.bar} data-testid="replay-controls">
        <span className={styles.label}>{message || 'Replay'}</span>
      </div>
    );
  }

  return (
    <div className={styles.bar} data-testid="replay-controls">
      <span className={styles.label}>
        Replay shot {status.index + 1} / {status.total}
        {status.phase === 'post' ? ' · result' : ' · setup'}
      </span>
      <div className={styles.actions}>
        <button type="button" className={styles.btn} disabled={!status.hasPrev} onClick={() => run('prev')}>
          Prev
        </button>
        <button
          type="button"
          className={styles.btnPrimary}
          disabled={!status.canPlay}
          onClick={() => run('playCurrentShot')}
        >
          Play Shot
        </button>
        <button type="button" className={styles.btn} disabled={!status.hasNext} onClick={() => run('next')}>
          Next
        </button>
      </div>
      {message ? <span className={styles.msg}>{message}</span> : null}
    </div>
  );
}
