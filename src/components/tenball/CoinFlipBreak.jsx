import React, { useEffect, useRef, useState } from 'react';
import styles from './CoinFlipBreak.module.css';

const seatName = (seat, name1, name2, vsComputer) => {
  if (seat === 1) return name1?.trim() || 'Player 1';
  return vsComputer ? 'Computer' : (name2?.trim() || 'Player 2');
};

/**
 * Unbiased heads/tails.
 * When `random` is supplied (match RNG stream), use it for authoritative reproducibility.
 * Otherwise crypto / Math.random for standalone presentation.
 */
function fairCoinSide(random) {
  if (typeof random === 'function') {
    return random() < 0.5 ? 'heads' : 'tails';
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(1);
    crypto.getRandomValues(buf);
    return (buf[0] & 1) === 0 ? 'heads' : 'tails';
  }
  return Math.random() < 0.5 ? 'heads' : 'tails';
}

/** Unbiased 50/50 seat pick. */
function fairSeat(random) {
  return fairCoinSide(random) === 'heads' ? 1 : 2;
}

const CoinFlipBreak = ({ name1, name2, vsComputer, onDone, random = null }) => {
  const [phase, setPhase] = useState('call'); // call | flipping | choose | computerPicked | done
  const [call, setCall] = useState(null);
  const [result, setResult] = useState(null);
  const [flipWinner, setFlipWinner] = useState(null);
  const [computerBreaker, setComputerBreaker] = useState(null);
  const [spinClass, setSpinClass] = useState('');
  const [spinKey, setSpinKey] = useState(0);
  const finishedRef = useRef(false);
  const timersRef = useRef([]);

  const label1 = seatName(1, name1, name2, vsComputer);
  const label2 = seatName(2, name1, name2, vsComputer);

  useEffect(() => () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const later = (fn, ms) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  };

  const finish = (breaker) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setPhase('done');
    // Start immediately — no delayed callback that can get stranded.
    onDone(breaker);
  };

  const flip = (chosen) => {
    if (phase !== 'call') return;
    setCall(chosen);
    setPhase('flipping');
    const land = fairCoinSide(random);
    // Force a fresh animation element even if the same side lands twice in a row.
    setSpinKey((k) => k + 1);
    setSpinClass(land === 'heads' ? styles.spinHeads : styles.spinTails);
    later(() => {
      setResult(land);
      // Lock the settled face so the final pose matches the announced side.
      setSpinClass(land === 'heads' ? styles.landedHeads : styles.landedTails);
      const winner = land === chosen ? 1 : 2;
      setFlipWinner(winner);
      if (vsComputer && winner === 2) {
        // Fair choice — previous 75% self-break felt stacked after a lost toss.
        const breaker = fairSeat(random);
        setPhase('choose');
        // Pause so the user sees who won, then show the pick as a Start button.
        later(() => {
          setComputerBreaker(breaker);
          setPhase('computerPicked');
        }, 900);
        return;
      }
      setPhase('choose');
    }, 1200);
  };

  const coinPose = result
    ? (result === 'heads' ? styles.landedHeads : styles.landedTails)
    : spinClass;

  const computerPickLabel = computerBreaker === 1
    ? `${label1} breaks`
    : computerBreaker === 2
      ? `${label2} breaks`
      : null;

  return (
    <div className={styles.overlay}>
      <div className={styles.card}>
        <h2>Coin flip</h2>
        <p className={styles.copy}>
          {phase === 'call' && `${label1} calls it — heads or tails. Winner chooses who breaks.`}
          {phase === 'flipping' && 'Flipping…'}
          {phase === 'choose' && flipWinner && !vsComputer && (
            <>{seatName(flipWinner, name1, name2, vsComputer)} won the toss.</>
          )}
          {phase === 'choose' && flipWinner === 1 && vsComputer && (
            <>{label1} won the toss — choose who breaks.</>
          )}
          {phase === 'choose' && flipWinner === 2 && vsComputer && (
            <>{label2} won the toss and is choosing who breaks…</>
          )}
          {phase === 'computerPicked' && computerPickLabel && (
            <>
              {label2} won the toss.
              <span className={styles.choiceReveal}> Computer chooses: {computerPickLabel}.</span>
              <span className={styles.choiceReveal}> Tap below to start.</span>
            </>
          )}
          {phase === 'done' && (
            computerPickLabel
              ? `Starting — ${computerPickLabel}.`
              : 'Starting the match…'
          )}
        </p>

        <div className={styles.coinStage}>
          <div key={spinKey} className={`${styles.coin} ${coinPose}`}>
            <div className={`${styles.face} ${styles.heads}`}>H</div>
            <div className={`${styles.face} ${styles.tails}`}>T</div>
          </div>
          {result && phase !== 'flipping' && (
            <p className={styles.landed}>
              {result === 'heads' ? 'Heads' : 'Tails'}
              {call ? ` · ${label1} called ${call}` : ''}
            </p>
          )}
        </div>

        {phase === 'call' && (
          <div className={styles.actions}>
            <button type="button" className={styles.headsBtn} onClick={() => flip('heads')}>
              Heads
            </button>
            <button type="button" className={styles.tailsBtn} onClick={() => flip('tails')}>
              Tails
            </button>
          </div>
        )}

        {phase === 'choose' && flipWinner === 1 && (
          <div className={styles.actions}>
            <button type="button" className={styles.headsBtn} onClick={() => finish(1)}>
              {label1} breaks
            </button>
            <button type="button" className={styles.tailsBtn} onClick={() => finish(2)}>
              {label2} breaks
            </button>
          </div>
        )}

        {phase === 'choose' && flipWinner === 2 && !vsComputer && (
          <div className={styles.actions}>
            <button type="button" className={styles.headsBtn} onClick={() => finish(2)}>
              {label2} breaks
            </button>
            <button type="button" className={styles.tailsBtn} onClick={() => finish(1)}>
              {label1} breaks
            </button>
          </div>
        )}

        {phase === 'computerPicked' && computerBreaker && computerPickLabel && (
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.computerChoiceBtn}
              onClick={() => finish(computerBreaker)}
            >
              {computerPickLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default CoinFlipBreak;
