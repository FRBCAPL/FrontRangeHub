/**
 * Phase 4F.3 — mount one session runtime for a SimplePoolGame instance.
 * With mountKey, Vite HMR / React remounts reattach instead of starting a new rack.
 */
import { useEffect, useRef } from 'react';
import {
  createSessionMatchRuntime,
  acquireSessionMount,
  releaseSessionMount
} from './createSessionMatchRuntime.js';
import { applyPresentationPlan } from './applyPresentationPlan.js';

import { buildHostViewPatch } from './syncHostViewFromSession.js';
import { resetLegacyAuthorityHits } from './sessionAuthorityGuards.js';

/**
 * @param {object} args
 * @param {boolean} args.enabled
 * @param {string|null} [args.mountKey]  stable id for HMR-safe reattach; omit = dispose on unmount
 * @param {string} args.discipline
 * @param {boolean} args.vsComputer
 * @param {object} [args.matchFormat]
 * @param {number} args.breakerSeat
 * @param {string|null} [args.matchSeed]
 * @param {object} args.names
 * @param {(fn: (prev: object) => object) => void} args.setGameState
 * @param {() => object} [args.getPresentationHost]  late-bound tip/splash/decision hooks
 */
export function useSessionEngineHost({
  enabled,
  mountKey = null,
  discipline,
  vsComputer,
  matchFormat,
  breakerSeat,
  matchSeed = null,
  names,
  setGameState,
  getPresentationHost,
  resumeCheckpoint = null,
  replayMode = false,
  getPresentationMeta = null,
  onResumeHydrated = null,
  onSessionEvent = null
}) {
  const runtimeRef = useRef(null);
  const onSessionEventRef = useRef(onSessionEvent);
  onSessionEventRef.current = onSessionEvent;
  const hostRef = useRef(getPresentationHost);
  const namesRef = useRef(names);
  const matchFormatRef = useRef(matchFormat);
  const presentationMetaRef = useRef(getPresentationMeta);
  const onResumeHydratedRef = useRef(onResumeHydrated);
  const configRef = useRef({
    discipline,
    vsComputer,
    breakerSeat,
    matchSeed,
    resumeCheckpoint,
    replayMode
  });
  namesRef.current = names;
  matchFormatRef.current = matchFormat;
  presentationMetaRef.current = getPresentationMeta;
  onResumeHydratedRef.current = onResumeHydrated;
  configRef.current = {
    discipline,
    vsComputer,
    breakerSeat,
    matchSeed,
    resumeCheckpoint,
    replayMode
  };
  const resumeSessionId = resumeCheckpoint?.authority?.sessionId || null;

  useEffect(() => {
    hostRef.current = getPresentationHost;
  }, [getPresentationHost]);

  useEffect(() => {
    if (!enabled) {
      runtimeRef.current = null;
      return undefined;
    }

    let cancelled = false;
    const cfg = configRef.current;

    const bindHandlers = (runtime) => {
      const onRender = (proj) => {
        if (cancelled || !proj) return;
        // Prefer canvas-only flight paint (no React tree) during shot_in_flight.
        // Resume / reattach also calls onRender with a settled table — that must
        // not look like a stroke, or the turn splash sticks on the wrong seat.
        let life = null;
        try {
          life = runtime.getLifecycle?.() ?? runtime.session?.getLifecycle?.() ?? null;
        } catch {
          life = null;
        }
        const host = typeof hostRef.current === 'function' ? hostRef.current() : null;
        if (
          life === 'shot_in_flight'
          && host
          && typeof host.onFlightRender === 'function'
        ) {
          try {
            if (host.onFlightRender(proj) === true) return;
          } catch {
            /* fall through to React patch */
          }
        }
        // Fallback: ball positions only — never touch isAnimating (aim UI depends on it).
        setGameState((prev) => ({
          ...prev,
          ...buildHostViewPatch({ renderProj: proj, prev })
        }));
      };
      const onGameplay = (proj) => {
        if (cancelled || !proj) return;
        const host = typeof hostRef.current === 'function' ? hostRef.current() : null;
        // Merge settled table from lightweight render read when available.
        let renderProj = null;
        try {
          renderProj = runtime.getRenderProjection?.() || null;
        } catch {
          renderProj = null;
        }
        // Prefer live authority snapshot over the event payload projection so a
        // mid-flight publish cannot leave the HUD on the previous shooter after settle.
        let authorityProj = proj;
        let life = null;
        try {
          life = runtime.getLifecycle?.() ?? proj?.lifecycle ?? null;
          if (life !== 'shot_in_flight') {
            const snap = runtime.getSnapshot?.();
            if (snap?.rules) {
              authorityProj = {
                ...proj,
                shooter: snap.rules.shooter ?? proj.shooter,
                phase: snap.rules.phase ?? proj.phase,
                lifecycle: snap.lifecycle ?? proj.lifecycle,
                pendingDecision: snap.pendingDecision ?? proj.pendingDecision
              };
            }
          }
        } catch {
          authorityProj = proj;
        }
        // Only clear flight/aim-hide when the stroke is over — clearing on SHOT_BEGAN
        // wiped strokeActive and let the ghost ring paint mid-shot.
        if (life !== 'shot_in_flight' && host && typeof host.clearFlightRender === 'function') {
          try {
            host.clearFlightRender();
          } catch {
            /* isolate */
          }
        }
        setGameState((prev) => ({
          ...prev,
          ...buildHostViewPatch({ renderProj, gameplayProj: authorityProj, prev })
        }));
        if (host && typeof host.onGameplayProjection === 'function') {
          try {
            host.onGameplayProjection(authorityProj);
          } catch {
            /* presentation isolation */
          }
        }
      };
      const onPresentation = (plan) => {
        if (cancelled) return;
        const host = typeof hostRef.current === 'function' ? hostRef.current() : {};
        applyPresentationPlan(plan, host || {});
      };
      const onAiTelegraph = (plan) => {
        if (cancelled || !plan) return;
        const host = typeof hostRef.current === 'function' ? hostRef.current() : null;
        if (host && typeof host.onAiTelegraph === 'function') {
          try {
            host.onAiTelegraph(plan);
          } catch {
            /* presentation isolation */
          }
        }
      };
      if (typeof runtime.attachPresentation === 'function') {
        runtime.attachPresentation({ onGameplay, onRender, onPresentation, onAiTelegraph });
      }
      // Host splash/tip gate + bridge foul/win gate — AI must not stroke under turn splash.
      if (runtime.ai && typeof runtime.ai.setCanAct === 'function') {
        runtime.ai.setCanAct(() => {
          const host = typeof hostRef.current === 'function' ? hostRef.current() : null;
          if (host && typeof host.canAiAct === 'function') {
            try {
              if (!host.canAiAct()) return false;
            } catch {
              /* isolate */
            }
          }
          try {
            return Boolean(runtime.bridge?.canAiAct?.()?.ok);
          } catch {
            return true;
          }
        });
      }
    };

    const seedHostFromSnapshot = (runtime) => {
      let snap;
      try {
        snap = runtime.getSnapshot();
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error('[play-pool] getSnapshot failed while seeding host', err);
        return;
      }
      const table = snap?.table || {};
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
        currentPlayer: snap.rules?.shooter || cfg.breakerSeat || 1,
        gamePhase: snap.rules?.phase || 'break',
        ballInHand: Boolean(table.cueBall?.ballInHand),
        // Break kitchen placement is not scratch BIH — see syncHostViewFromSession.
        scratchOccurred: Boolean(table.cueBall?.ballInHand)
          && table.cueBall?.region === 'kitchen'
          && snap.rules?.phase !== 'break'
      }));
    };

    let runtime;
    let created = true;
    const wantsResume = Boolean(cfg.resumeCheckpoint);

    const runtimeArgs = {
      discipline: cfg.discipline,
      vsComputer: cfg.vsComputer,
      matchFormat: matchFormatRef.current,
      breakerSeat: cfg.breakerSeat,
      matchSeed: cfg.matchSeed,
      names: namesRef.current || {},
      autoStartMatch: !wantsResume,
      resumeCheckpoint: cfg.resumeCheckpoint || null,
      replayMode: Boolean(cfg.replayMode),
      getPresentation: () => {
        if (typeof presentationMetaRef.current === 'function') {
          try {
            return presentationMetaRef.current() || {};
          } catch {
            return {};
          }
        }
        return {
          playerNames: namesRef.current || {},
          vsComputer: Boolean(cfg.vsComputer)
        };
      },
      enableAutosave: !cfg.replayMode
    };

    try {
      // Hydrating a save must not reattach a leftover live session under the same key.
      if (mountKey && wantsResume) {
        releaseSessionMount(mountKey);
      }
      if (mountKey) {
        const acquired = acquireSessionMount(
          mountKey,
          () => {
            resetLegacyAuthorityHits();
            return createSessionMatchRuntime(runtimeArgs);
          },
          cfg.discipline || null
        );
        runtime = acquired.runtime;
        created = acquired.created;
        if (!created && typeof console !== 'undefined' && console.info) {
          console.info('[play-pool] reattached session mount', mountKey, cfg.discipline);
        }
      } else {
        resetLegacyAuthorityHits();
        runtime = createSessionMatchRuntime(runtimeArgs);
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('[play-pool] session host failed to start', err);
      throw err;
    }

    runtimeRef.current = runtime;
    bindHandlers(runtime);
    let unsubscribeEvents = null;
    try {
      // Read-only observers (stats). The session bus isolates subscriber errors.
      unsubscribeEvents = runtime.session?.subscribe?.((ev) => {
        if (!cancelled && typeof onSessionEventRef.current === 'function') onSessionEventRef.current(ev);
      }) || null;
    } catch {
      unsubscribeEvents = null;
    }
    seedHostFromSnapshot(runtime);
    if (wantsResume && created && typeof onResumeHydratedRef.current === 'function') {
      try {
        onResumeHydratedRef.current();
      } catch {
        /* isolate */
      }
    }

    return () => {
      cancelled = true;
      try { unsubscribeEvents?.(); } catch { /* ignore */ }
      // Soft detach so HMR remounts can reacquire the same GameSession.
      if (typeof runtime.attachPresentation === 'function') {
        runtime.attachPresentation({
          onGameplay: null,
          onRender: null,
          onPresentation: null,
          onAiTelegraph: null
        });
      }
      if (runtimeRef.current === runtime) runtimeRef.current = null;
      // Without a mountKey, dispose on unmount (standalone / tests).
      if (!mountKey) {
        try {
          runtime.dispose();
        } catch {
          /* ignore */
        }
      }
    };
  }, [
    enabled,
    mountKey,
    // Remount when discipline changes so 9-Ball never keeps an 8-Ball rack.
    discipline,
    // Re-run once when a save is applied; cleared after hydrate via onResumeHydrated.
    resumeSessionId,
    setGameState
  ]);

  return runtimeRef;
}

/** Intentional end of a latched match (leave / new flip / cancel). */
export { releaseSessionMount };
