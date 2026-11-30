/**
 * Phase 4F.2 — isolated React mount for the presentation bridge.
 *
 * NOT imported by SimplePoolGame / TenBallTutorial (4F.3 cutover only).
 * Safe under StrictMode: dispose on cleanup; generation prevents stale control.
 *
 * Render vs gameplay:
 * - onGameplay → React state (scoreboard / decisions / coaching) — stateVersion gated
 * - onRender → DOM/canvas refs only — must NOT setState every physics frame
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPresentationBridge } from './createPresentationBridge.js';

/**
 * @param {object} props
 * @param {object} props.session
 * @param {object} [props.humanAdapter]
 * @param {object} [props.aiAdapter]
 * @param {object} [props.names]
 * @param {(bridge: object) => void} [props.onBridge]
 */
export default function PresentationBridgeMount({
  session,
  humanAdapter = null,
  aiAdapter = null,
  names = {},
  onBridge = null
}) {
  const [gameplay, setGameplay] = useState(null);
  const [lastPlan, setLastPlan] = useState(null);
  const bridgeRef = useRef(null);
  const renderTickElRef = useRef(null);
  const ballsElRef = useRef(null);
  const renderCountRef = useRef(0);
  const onBridgeRef = useRef(onBridge);
  onBridgeRef.current = onBridge;

  // Stabilize names by value so parent inline objects do not remount the bridge.
  const namesKey = JSON.stringify(names || {});
  const namesStableRef = useRef(names || {});
  if (JSON.stringify(namesStableRef.current) !== namesKey) {
    namesStableRef.current = names || {};
  }

  useEffect(() => {
    if (!session) return undefined;
    let cancelled = false;
    const bridge = createPresentationBridge({
      session,
      humanAdapter,
      aiAdapter,
      names: namesStableRef.current,
      onGameplay: (proj) => {
        if (!cancelled) setGameplay(proj);
      },
      onRender: (proj) => {
        // High-frequency path: mutate DOM text only — no React setState.
        renderCountRef.current += 1;
        if (renderTickElRef.current) {
          renderTickElRef.current.textContent = String(renderCountRef.current);
          renderTickElRef.current.setAttribute('data-render-tick', String(renderCountRef.current));
        }
        if (ballsElRef.current) {
          const n = proj?.balls?.length ?? '—';
          ballsElRef.current.textContent = String(n);
        }
      },
      onPresentation: (plan) => {
        if (!cancelled) setLastPlan(plan);
      },
      rafOpts: {
        raf: typeof requestAnimationFrame === 'function'
          ? requestAnimationFrame.bind(globalThis)
          : undefined,
        caf: typeof cancelAnimationFrame === 'function'
          ? cancelAnimationFrame.bind(globalThis)
          : undefined
      }
    });
    bridgeRef.current = bridge;
    // Ref callback — do not put onBridge in effect deps (avoids remount loops).
    if (typeof onBridgeRef.current === 'function') onBridgeRef.current(bridge);

    return () => {
      cancelled = true;
      bridge.dispose();
      if (bridgeRef.current === bridge) bridgeRef.current = null;
    };
  }, [session, humanAdapter, aiAdapter, namesKey]);

  return (
    <div data-play-pool-bridge="isolated">
      <p data-testid="bridge-lifecycle">{gameplay?.lifecycle || 'idle'}</p>
      <p data-testid="bridge-discipline">{gameplay?.discipline || ''}</p>
      <p data-testid="bridge-balls" ref={ballsElRef}>
        {gameplay?.match?.gameId ?? '—'}
      </p>
      <p data-testid="bridge-render-tick" ref={renderTickElRef} data-render-tick="0">0</p>
      <p data-testid="bridge-plan">{lastPlan?.kind || ''}</p>
      <p data-testid="bridge-session">{gameplay?.sessionId || ''}</p>
    </div>
  );
}
