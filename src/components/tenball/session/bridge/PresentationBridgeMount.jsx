/**
 * Phase 4F.2 — isolated React mount for the presentation bridge.
 *
 * NOT imported by SimplePoolGame / TenBallTutorial (4F.3 cutover only).
 * Safe under StrictMode: dispose on cleanup; generation prevents stale control.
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
  const [renderTick, setRenderTick] = useState(0);
  const [lastPlan, setLastPlan] = useState(null);
  const bridgeRef = useRef(null);
  const renderRef = useRef(null);

  useEffect(() => {
    if (!session) return undefined;
    let cancelled = false;
    const bridge = createPresentationBridge({
      session,
      humanAdapter,
      aiAdapter,
      names,
      onGameplay: (proj) => {
        if (!cancelled) setGameplay(proj);
      },
      onRender: (proj) => {
        renderRef.current = proj;
        if (!cancelled) setRenderTick((n) => n + 1);
      },
      onPresentation: (plan) => {
        if (!cancelled) setLastPlan(plan);
      },
      // Node-safe: no browser rAF required for mount smoke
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
    if (typeof onBridge === 'function') onBridge(bridge);

    return () => {
      cancelled = true;
      bridge.dispose();
      if (bridgeRef.current === bridge) bridgeRef.current = null;
    };
  }, [session, humanAdapter, aiAdapter, names, onBridge]);

  const balls = renderRef.current?.balls?.length ?? gameplay?.match?.gameId ?? '—';

  return (
    <div data-play-pool-bridge="isolated" data-render-tick={renderTick}>
      <p data-testid="bridge-lifecycle">{gameplay?.lifecycle || 'idle'}</p>
      <p data-testid="bridge-discipline">{gameplay?.discipline || ''}</p>
      <p data-testid="bridge-balls">{String(balls)}</p>
      <p data-testid="bridge-plan">{lastPlan?.kind || ''}</p>
    </div>
  );
}
