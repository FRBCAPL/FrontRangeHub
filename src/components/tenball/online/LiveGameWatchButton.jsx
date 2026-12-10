import React, { useState } from 'react';
import { FaCrown } from 'react-icons/fa';
import styles from './LiveGameWatchButton.module.css';

function gameLabel(game) {
  const [a, b] = Array.isArray(game?.players) ? game.players : [];
  if (game?.mode === 'public' && (!a || !b)) {
    return `${a || b || 'Open table'} has the table`;
  }
  return `${a || 'Player 1'} vs ${b || 'Player 2'}`;
}

function tableDetail(game) {
  if (game?.mode === 'public') {
    const parts = [];
    if (game.streak?.count > 1) parts.push(`${game.streak.count} wins in a row`);
    parts.push(`${Number(game.queueLength) || 0} in line`);
    return parts.join(' · ');
  }
  return game?.spectatorCount > 0 ? `${game.spectatorCount} watching` : null;
}

/** One pill: single game opens directly, several open a small picker. */
function GamePill({ list, onWatch, publicTables }) {
  const [open, setOpen] = useState(false);
  if (list.length === 0) return null;
  const single = list.length === 1;
  const label = publicTables
    ? (single ? 'Challenge table — join the line' : `Challenge tables (${list.length})`)
    : (single ? 'Watch live game' : `Watch live games (${list.length})`);
  return (
    <>
      <button
        type="button"
        className={publicTables ? styles.challengeBtn : styles.watchBtn}
        onClick={() => (single ? onWatch?.(list[0]) : setOpen((v) => !v))}
        aria-expanded={single ? undefined : open}
        title={single ? `${gameLabel(list[0])}${tableDetail(list[0]) ? ` · ${tableDetail(list[0])}` : ''}` : undefined}
      >
        {publicTables
          ? <FaCrown className={styles.crown} aria-hidden="true" />
          : <span className={styles.liveDot} aria-hidden="true" />}
        {label}
      </button>
      {!single && open && (
        <ul className={styles.menu}>
          {list.map((g) => (
            <li key={g.roomId}>
              <button
                type="button"
                className={styles.menuItem}
                onClick={() => {
                  setOpen(false);
                  onWatch?.(g);
                }}
              >
                {gameLabel(g)}
                {tableDetail(g) ? <span className={styles.count}>{tableDetail(g)}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/**
 * Launcher-card pills: "Challenge table" (public, winner stays) and
 * "Watch live game" (private matches open to watchers).
 */
export default function LiveGameWatchButton({ games, onWatch }) {
  const list = Array.isArray(games) ? games : [];
  if (list.length === 0) return null;
  const tables = list.filter((g) => g.mode === 'public');
  const matches = list.filter((g) => g.mode !== 'public');
  return (
    <div className={styles.wrap}>
      <GamePill list={tables} onWatch={onWatch} publicTables />
      <GamePill list={matches} onWatch={onWatch} />
    </div>
  );
}
