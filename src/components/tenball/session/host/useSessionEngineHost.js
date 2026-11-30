/**
 * Phase 4F.3 — mount one session runtime for a SimplePoolGame instance.
 */
import { useEffect, useRef } from 'react';
import { createSessionMatchRuntime } from './createSessionMatchRuntime.js';
import { applyPresentationPlan } from './applyPresentationPlan.js';
import { buildHostViewPatch } from './syncHostViewFromSession.js';
import { resetLegacyAuthorityHits } from './sessionAuthorityGuards.js';

/**
 * @param {object} args
 * @param {boolean} args.enabled
 * @param {string} args.discipline
 * @param {boolean} args.vsComputer
 * @param {object} [args.matchFormat]
 * @param {number} args.breakerSeat
 * @param {object} args.names
 * @param {(fn: (prev: object) => object) => void} args.setGameState
 * @param {() => object} [args.getPresentationHost]  late-bound tip/splash/decision hooks
 */
export function useSessionEngineHost({
  enabled,
  discipline,
  vsComputer,
  matchFormat,
  breakerSeat,
  names,
  setGameState,
  getPresentationHost
}) {
  const runtimeRef = useRef(null);
  const hostRef = useRef(getPresentationHost);
  const namesRef = useRef(names);
  const matchFormatRef = useRef(matchFormat);
  namesRef.current = names;
  matchFormatRef.current = matchFormat;

  useEffect(() => {
    hostRef.current = getPresentationHost;
  }, [getPresentationHost]);

  useEffect(() => {
    if (!enabled) {
      runtimeRef.current = null;
      return undefined;
    }
    resetLegacyAuthorityHits();
    let cancelled = false;
    const runtime = createSessionMatchRuntime({
      discipline,
      vsComputer,
      matchFormat: matchFormatRef.current,
      breakerSeat,
      names: namesRef.current || {},
      onRender: (proj) => {
        if (cancelled || !proj) return;
        setGameState((prev) => ({
          ...prev,
          ...buildHostViewPatch({ renderProj: proj, prev }),
          isAnimating: true
        }));
      },
      onGameplay: (proj) => {
        if (cancelled || !proj) return;
        setGameState((prev) => ({
          ...prev,
          ...buildHostViewPatch({ gameplayProj: proj, prev })
        }));
        const host = typeof hostRef.current === 'function' ? hostRef.current() : null;
        if (host && typeof host.onGameplayProjection === 'function') {
          try {
            host.onGameplayProjection(proj);
          } catch {
            /* presentation isolation */
          }
        }
      },
      onPresentation: (plan) => {
        if (cancelled) return;
        const host = typeof hostRef.current === 'function' ? hostRef.current() : {};
        applyPresentationPlan(plan, host || {});
      }
    });
    runtimeRef.current = runtime;

    // Seed table from authoritative session snapshot (skip legacy createRack).
    const snap = runtime.getSnapshot();
    const table = snap.table || {};
    setGameState((prev) => ({
      ...prev,
      balls: (table.balls || []).map((b) => ({ ...b })),
      cueBall: {
        ...(prev.cueBall || {}),
        ...(table.cueBall || {}),
        vx: 0,
        vy: 0,
        visible: true,
        isMoving: false
      },
      isAnimating: false,
      currentPlayer: snap.rules?.shooter || breakerSeat || 1,
      gamePhase: snap.rules?.phase || 'break',
      ballInHand: Boolean(table.cueBall?.ballInHand),
      scratchOccurred: table.cueBall?.region === 'kitchen'
    }));

    return () => {
      cancelled = true;
      runtime.dispose();
      if (runtimeRef.current === runtime) runtimeRef.current = null;
    };
  }, [
    enabled,
    discipline,
    vsComputer,
    breakerSeat,
    // matchFormat / names: identity from parent; stringify would remount too often
    setGameState
  ]);

  return runtimeRef;
}
