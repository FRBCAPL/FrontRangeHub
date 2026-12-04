import React, { useEffect, useRef, useState } from 'react';
import TableDecisionCard from './TableDecisionCard';
import styles from './SimplePoolGame.module.css';

const SeatChoice = ({ name, vote, canVote, onChoose }) => (
  <div className={styles.playAgainSeat}>
    <strong>{name}</strong>
    {vote === null ? (
      canVote ? (
        <div className={styles.pushOutButtons}>
          <button
            type="button"
            className={styles.acceptButton}
            onPointerDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
            }}
            onPointerUp={(event) => {
              if (event.button > 0) return;
              onChoose(true);
            }}
          >
            Yes
          </button>
          <button
            type="button"
            className={styles.declineButton}
            onPointerDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
            }}
            onPointerUp={(event) => {
              if (event.button > 0) return;
              onChoose(false);
            }}
          >
            No
          </button>
        </div>
      ) : (
        <span className={styles.playAgainNo}>Waiting…</span>
      )
    ) : (
      <span className={vote ? styles.playAgainYes : styles.playAgainNo}>
        {vote ? 'Yes' : 'No'}
      </span>
    )}
  </div>
);

/**
 * Offline: both seats vote locally, then onDone(votes).
 * Online: pass voteSeat + onVote; only that seat can press; externalVotes mirrors the peer.
 * Online completion is driven by rematch.accepted / rematch.declined (not onDone).
 */
export default function PlayAgainPrompt({
  playerOne,
  playerTwo,
  vsComputer,
  keepSessionScores = false,
  onDone,
  voteSeat = null,
  externalVotes = null,
  onVote = null
}) {
  const [votes, setVotes] = useState({ 1: null, 2: null });
  const done = useRef(false);
  const online = voteSeat === 1 || voteSeat === 2;

  useEffect(() => {
    if (!externalVotes) return;
    setVotes({
      1: externalVotes[1] === true ? true : externalVotes[1] === false ? false : null,
      2: externalVotes[2] === true ? true : externalVotes[2] === false ? false : null
    });
  }, [externalVotes]);

  const choose = (seat, yes) => {
    if (done.current) return;
    if (online && Number(voteSeat) !== Number(seat)) return;
    if (votes[seat] !== null) return;

    if (online && typeof onVote === 'function') {
      onVote(seat, yes);
      setVotes((prev) => ({ ...prev, [seat]: yes }));
      return;
    }

    const next = { ...votes, [seat]: yes };
    setVotes(next);
    const seats = vsComputer ? [1] : [1, 2];
    if (seats.every((id) => next[id] !== null)) {
      done.current = true;
      onDone?.(next);
    }
  };

  return (
    <TableDecisionCard>
      <h3>Another game?</h3>
      <p>
        {online
          ? 'Each player answers for themselves. '
          : (!vsComputer ? 'Does each player want another game? ' : null)}
        {keepSessionScores ? 'Session score stays on the board.' : 'A new match starts fresh.'}
      </p>
      <SeatChoice
        name={playerOne}
        vote={votes[1]}
        canVote={!online || Number(voteSeat) === 1}
        onChoose={(yes) => choose(1, yes)}
      />
      {!vsComputer && (
        <SeatChoice
          name={playerTwo}
          vote={votes[2]}
          canVote={!online || Number(voteSeat) === 2}
          onChoose={(yes) => choose(2, yes)}
        />
      )}
    </TableDecisionCard>
  );
}
