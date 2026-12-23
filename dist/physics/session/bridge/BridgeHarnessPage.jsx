/**
 * Isolated browser harness for Phase 4F.2/4F.3 gate verification.
 * NOT the production Play Pool path. Not linked from ordinary menus.
 * Open: #/play-pool/bridge-harness
 */
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  createLocalPlaySession,
  createHumanLocalAdapter
} from '../adapters/index.js';
import { createCommandEnvelope, COMMAND_TYPES } from '../contracts.js';
import PresentationBridgeMount from './PresentationBridgeMount.jsx';

export default function BridgeHarnessPage() {
  const [log, setLog] = useState([]);
  const [bridgeGen, setBridgeGen] = useState(null);
  const bridgeRef = useRef(null);
  const bridgeReadyLogged = useRef(false);

  const session = useMemo(() => createLocalPlaySession({
    discipline: 'nineball',
    players: [
      { id: 'p1', seat: 1, controller: 'human' },
      { id: 'p2', seat: 2, controller: 'computer' }
    ],
    policyProfile: 'local-deterministic'
  }), []);

  const human = useMemo(
    () => createHumanLocalAdapter({ session, playerId: 'p1', seat: 1 }),
    [session]
  );

  const names = useMemo(() => ({ 1: 'Human', 2: 'CPU' }), []);

  const push = useCallback((msg) => {
    setLog((prev) => [...prev.slice(-40), `${new Date().toISOString()} ${msg}`]);
  }, []);

  // Stable callback: log first readiness only; avoid setState storms under StrictMode.
  const onBridge = useCallback((b) => {
    bridgeRef.current = b;
    const gen = typeof b.generation === 'function' ? b.generation() : null;
    setBridgeGen(gen);
    if (!bridgeReadyLogged.current) {
      bridgeReadyLogged.current = true;
      push(`bridge ready gen=${gen} disposed=${b.isDisposed()} session=${b.sessionId}`);
    }
  }, [push]);

  const startMatch = () => {
    const snap = session.getSnapshot();
    if (snap.lifecycle === 'rack_active' || snap.lifecycle === 'shot_in_flight') {
      push(`START_MATCH skipped — already ${snap.lifecycle}`);
      return;
    }
    const r = session.dispatch(
      createCommandEnvelope({
        commandId: `harness_start_${Date.now()}`,
        type: COMMAND_TYPES.START_MATCH,
        expectedStateVersion: snap.stateVersion,
        payload: { breakerSeat: 1 }
      }),
      { actorId: 'host', allowSystem: true }
    );
    push(`START_MATCH ok=${r.ok} life=${session.getSnapshot().lifecycle} v=${session.getSnapshot().stateVersion}`);
  };

  const fireShot = () => {
    const t0 = performance.now();
    const a = human.commitAndBeginShot({
      angle: 0,
      power: 0.65,
      timingOffset: 0,
      english: 0,
      englishDirection: 90
    });
    const start = bridgeRef.current?.startAnimation?.();
    push(
      `SHOT ok=${a.ok} life=${session.getSnapshot().lifecycle} animStart=${start?.ok} owner=${session.getAnimationOwnerId?.()}`
    );

    const watch = () => {
      const life = session.getSnapshot().lifecycle;
      if (life === 'shot_in_flight') {
        requestAnimationFrame(watch);
        return;
      }
      const dt = (performance.now() - t0).toFixed(1);
      push(`SHOT settled life=${life} durationMs=${dt} renderTicks=${document.querySelector('[data-testid=bridge-render-tick]')?.textContent}`);
    };
    requestAnimationFrame(watch);
  };

  const disposeBridge = () => {
    bridgeRef.current?.dispose?.();
    push(`bridge disposed gen=${bridgeRef.current?.generation?.()} humanAlive=${!human.isDisposed()}`);
  };

  return (
    <div style={{ padding: 16, fontFamily: 'system-ui, sans-serif', maxWidth: 720 }}>
      <h1>Play Pool — Presentation Bridge Harness</h1>
      <p data-testid="harness-banner">
        Isolated GameSession + PresentationBridgeMount. Production SimplePoolGame is not used.
      </p>
      <p data-testid="harness-bridge-gen">bridgeGen={String(bridgeGen)}</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <button type="button" data-testid="harness-start" onClick={startMatch}>Start match</button>
        <button type="button" data-testid="harness-shot" onClick={fireShot}>Fire soft shot</button>
        <button type="button" data-testid="harness-dispose" onClick={disposeBridge}>Dispose bridge</button>
      </div>
      <PresentationBridgeMount
        session={session}
        humanAdapter={human}
        names={names}
        onBridge={onBridge}
      />
      <pre data-testid="harness-log" style={{ background: '#111', color: '#9f9', padding: 12, minHeight: 160 }}>
        {log.join('\n')}
      </pre>
    </div>
  );
}
