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
    try {
      if (typeof client.connectWs === 'function' && !client.isConnected?.()) {
        await client.connectWs();
      }
      const resultP = waitForMessage(
        client,
        (m) => m.type === 'coin_flip.result' || m.type === 'error'
      );
      const payload = { type: 'coin_flip.call', call };
      if (typeof client.sendReliable === 'function') await client.sendReliable(payload);
      else client.send(payload);
      const msg = await resultP;
      if (msg.type === 'error') {
        throw new Error(msg.reason || 'coin-flip-call-failed');
      }
      const land = msg.land === 'tails' ? 'tails' : 'heads';
      const winner = Number(msg.winnerSeat) === 2 ? 2 : 1;
      setFlipWinner(winner);
      return { land, flipWinner: winner };
    } catch (err) {
      if (typeof onError === 'function') onError(err);
      throw err;
    }
  }, [client, onError]);

  const onChooseBreak = useCallback(async (breakerSeat) => {
    if (!client) throw new Error('client-missing');
    try {
      if (typeof client.connectWs === 'function' && !client.isConnected?.()) {
        await client.connectWs();
      }
      // Free-tier wake + first session import can exceed 20s on live hosts.
      const startedP = waitForMessage(
        client,
        (m) => m.type === 'match.started' || m.type === 'error',
        60000
      );
      const payload = {
        type: 'coin_flip.choose',
        breakerSeat: Number(breakerSeat) === 2 ? 2 : 1
      };
      if (typeof client.sendReliable === 'function') await client.sendReliable(payload);
      else client.send(payload);
      const msg = await startedP;
      if (msg.type === 'error') {
        throw new Error(msg.reason || 'coin-flip-choose-failed');
      }
    } catch (err) {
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
