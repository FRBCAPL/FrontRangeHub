/**
 * Online coin flip — seat 1 calls; server lands the coin; winner chooses breaker.
 * Reuses offline CoinFlipBreak chrome with server-scripted outcomes.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import CoinFlipBreak from '../CoinFlipBreak.jsx';

function waitForMessage(client, predicate, ms = 20000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      off();
      reject(new Error('coin-flip-timeout'));
    }, ms);
    const off = client.subscribe((msg) => {
      if (!predicate(msg)) return;
      clearTimeout(timer);
      off();
      resolve(msg);
    });
  });
}

export default function OnlineCoinFlip({
  client,
  seat,
  name1,
  name2,
  onError = null
}) {
  const [externalFlip, setExternalFlip] = useState(null);
  const [flipWinner, setFlipWinner] = useState(null);
  const mySeat = Number(seat) === 2 ? 2 : 1;
  const resultSeenRef = useRef(false);

  useEffect(() => {
    if (!client?.subscribe) return undefined;
    return client.subscribe((msg) => {
      if (msg.type !== 'coin_flip.result') return;
      resultSeenRef.current = true;
      const land = msg.land === 'tails' ? 'tails' : 'heads';
      const call = msg.call === 'tails' ? 'tails' : 'heads';
      const winner = Number(msg.winnerSeat) === 2 ? 2 : 1;
      setFlipWinner(winner);
      setExternalFlip({
        call,
        land,
        flipWinner: winner,
        key: `${call}:${land}:${winner}:${msg.stateVersion || Date.now()}`
      });
    });
  }, [client]);

  const resolveFlip = useCallback(async (call) => {
    if (!client) throw new Error('client-missing');
    const resultP = waitForMessage(
      client,
      (m) => m.type === 'coin_flip.result'
    );
    client.send({ type: 'coin_flip.call', call });
    const msg = await resultP;
    const land = msg.land === 'tails' ? 'tails' : 'heads';
    const winner = Number(msg.winnerSeat) === 2 ? 2 : 1;
    setFlipWinner(winner);
    return { land, flipWinner: winner };
  }, [client]);

  const onChooseBreak = useCallback(async (breakerSeat) => {
    if (!client) throw new Error('client-missing');
    const startedP = waitForMessage(
      client,
      (m) => m.type === 'match.started' || m.type === 'error',
      20000
    );
    client.send({
      type: 'coin_flip.choose',
      breakerSeat: Number(breakerSeat) === 2 ? 2 : 1
    });
    const msg = await startedP;
    if (msg.type === 'error') {
      const err = new Error(msg.reason || 'coin-flip-choose-failed');
      if (typeof onError === 'function') onError(err);
      throw err;
    }
  }, [client, onError]);

  return (
    <CoinFlipBreak
      name1={name1}
      name2={name2}
      vsComputer={false}
      canCall={mySeat === 1}
      canChooseBreak={flipWinner != null && flipWinner === mySeat}
      resolveFlip={mySeat === 1 ? resolveFlip : null}
      externalFlip={mySeat === 2 ? externalFlip : null}
      onChooseBreak={onChooseBreak}
      onDone={() => {
        /* match.started swaps lobby to the table */
      }}
    />
  );
}
