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

const CoinFlipBreak = ({
  name1,
  name2,
  vsComputer,
  onDone,
  random = null,
  /** Online: seat 1 calls; seat 2 watches. Default true (offline). */
  canCall = true,
  /** Online: only toss winner chooses breaker. Default true (offline). */
  canChooseBreak = true,
  /** Online: async (call) => ({ land, flipWinner }) from server. */
  resolveFlip = null,
  /** Online spectator: { call, land, flipWinner, key } drives the same animation. */
  externalFlip = null,
  /** Online: async (breakerSeat) => {} before onDone (server start match). */
  onChooseBreak = null
}) => {
  const [phase, setPhase] = useState('call'); // call | flipping | choose | computerPicked | done
  const [call, setCall] = useState(null);
  const [result, setResult] = useState(null);
  const [flipWinner, setFlipWinner] = useState(null);
  const [computerBreaker, setComputerBreaker] = useState(null);
  const [spinClass, setSpinClass] = useState('');
  const [spinKey, setSpinKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const finishedRef = useRef(false);
  const timersRef = useRef([]);
  const externalKeyRef = useRef(null);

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

  const finish = async (breaker) => {
    if (finishedRef.current || busy) return;
    finishedRef.current = true;
    setPhase('done');
    try {
      if (typeof onChooseBreak === 'function') {
        setBusy(true);
        await onChooseBreak(breaker);
      }
    } catch {
      finishedRef.current = false;
      setPhase('choose');
      setBusy(false);
      return;
    }
    setBusy(false);
    // Start immediately — no delayed callback that can get stranded.
    onDone?.(breaker);
  };

  const runFlipAnimation = (chosen, land, winner) => {
    setCall(chosen);
    setPhase('flipping');
    setSpinKey((k) => k + 1);
    setSpinClass(land === 'heads' ? styles.spinHeads : styles.spinTails);
    later(() => {
      setResult(land);
      setSpinClass(land === 'heads' ? styles.landedHeads : styles.landedTails);
      setFlipWinner(winner);
      if (vsComputer && winner === 2) {
        const breaker = fairSeat(random);
        setPhase('choose');
        later(() => {
          setComputerBreaker(breaker);
          setPhase('computerPicked');
        }, 900);
        return;
      }
      setPhase('choose');
    }, 1200);
  };

  // Spectator / remote seat: play the same flip when the server result arrives.
  useEffect(() => {
    if (!externalFlip?.land || !externalFlip?.call) return;
    if (externalKeyRef.current === externalFlip.key) return;
    if (phase !== 'call' && phase !== 'flipping') return;
    externalKeyRef.current = externalFlip.key;
    const land = externalFlip.land === 'tails' ? 'tails' : 'heads';
    const chosen = externalFlip.call === 'tails' ? 'tails' : 'heads';
    const winner = Number(externalFlip.flipWinner) === 2 ? 2 : 1;
    runFlipAnimation(chosen, land, winner);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- drive once per server result key
  }, [externalFlip, phase]);

  const flip = async (chosen) => {
    if (phase !== 'call' || !canCall || busy) return;
    if (typeof resolveFlip === 'function') {
      setBusy(true);
      try {
        const resolved = await resolveFlip(chosen);
        const land = resolved?.land === 'tails' ? 'tails' : 'heads';
        const winner = Number(resolved?.flipWinner) === 2
          ? 2
          : (land === chosen ? 1 : 2);
        setBusy(false);
        runFlipAnimation(chosen, land, winner);
      } catch {
        setBusy(false);
        setPhase('call');
        setCall(null);
      }
      return;
    }
    const land = fairCoinSide(random);
    const winner = land === chosen ? 1 : 2;
    runFlipAnimation(chosen, land, winner);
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
          {phase === 'call' && canCall && `${label1} calls it — heads or tails. Winner chooses who breaks.`}
          {phase === 'call' && !canCall && `Waiting for ${label1} to call heads or tails…`}
          {phase === 'flipping' && 'Flipping…'}
          {phase === 'choose' && flipWinner && !vsComputer && canChooseBreak && (
            <>{seatName(flipWinner, name1, name2, vsComputer)} won the toss — choose who breaks.</>
          )}
          {phase === 'choose' && flipWinner && !vsComputer && !canChooseBreak && (
            <>
              {seatName(flipWinner, name1, name2, vsComputer)} won the toss
              {' '}and is choosing who breaks…
            </>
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

        {phase === 'call' && canCall && (
          <div className={styles.actions}>
            <button type="button" className={styles.headsBtn} disabled={busy} onClick={() => flip('heads')}>
              Heads
            </button>
            <button type="button" className={styles.tailsBtn} disabled={busy} onClick={() => flip('tails')}>
              Tails
            </button>
          </div>
        )}

        {phase === 'choose' && flipWinner === 1 && canChooseBreak && (
          <div className={styles.actions}>
            <button type="button" className={styles.headsBtn} disabled={busy} onClick={() => finish(1)}>
              {label1} breaks
            </button>
            <button type="button" className={styles.tailsBtn} disabled={busy} onClick={() => finish(2)}>
              {label2} breaks
            </button>
          </div>
        )}

        {phase === 'choose' && flipWinner === 2 && !vsComputer && canChooseBreak && (
          <div className={styles.actions}>
            <button type="button" className={styles.headsBtn} disabled={busy} onClick={() => finish(2)}>
              {label2} breaks
            </button>
            <button type="button" className={styles.tailsBtn} disabled={busy} onClick={() => finish(1)}>
              {label1} breaks
            </button>
          </div>
        )}

        {phase === 'computerPicked' && computerBreaker && computerPickLabel && (
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.computerChoiceBtn}
              disabled={busy}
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
