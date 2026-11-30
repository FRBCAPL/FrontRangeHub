/**
 * Phase 4E — human local-player command adapter (isolated).
 *
 * NOT wired into SimplePoolGame production path (Phase 4F cutover only).
 * Presentation (aim drag, meter animation) stays outside; committed actions
 * become validated session commands with trusted actor context.
 */
import {
  ADAPTER_CONTRACT_VERSION,
  makeCommand,
  trustedContext,
  COMMAND_TYPES
} from './adapterCommon.js';
import { SESSION_LIFECYCLE } from '../contracts.js';

/**
 * @param {object} args
 * @param {ReturnType<import('../createGameSession.js').createGameSession>} args.session
 * @param {string} args.playerId  must match a session player id
 * @param {number} [args.seat]
 */
export function createHumanLocalAdapter({ session, playerId, seat = null }) {
  if (!session || typeof session.dispatch !== 'function') {
    throw new Error('createHumanLocalAdapter requires a session');
  }
  if (playerId == null || playerId === '') {
    throw new Error('createHumanLocalAdapter requires trusted playerId');
  }

  let disposed = false;
  const unsubs = [];
  const eventLog = [];

  const ctx = () => trustedContext({
    actorId: playerId,
    adapter: 'local'
  });

  function assertLive() {
    if (disposed) throw new Error('human-adapter-disposed');
  }

  function snap() {
    return session.getSnapshot();
  }

  function dispatch(type, payload = {}) {
    assertLive();
    return session.dispatch(
      makeCommand(type, snap().stateVersion, payload),
      ctx()
    );
  }

  /**
   * Commit shot intent after presentation finishes aiming/meter.
   * timingOffset may come from ShotTimingMeter; angle/power from UI.
   */
  function submitShotIntent(intent) {
    return dispatch(COMMAND_TYPES.SUBMIT_SHOT_INTENT, {
      ...intent,
      // Human adapter default; harness may pass strikeKind:'computer' explicitly.
      strikeKind: intent?.strikeKind === 'computer' ? 'computer' : 'human'
    });
  }

  function beginShot() {
    return dispatch(COMMAND_TYPES.BEGIN_SHOT, {});
  }

  /** Convenience: intent then begin (still two commands / two versions). */
  function commitAndBeginShot(intent) {
    const a = submitShotIntent(intent);
    if (!a.ok) return a;
    return beginShot();
  }

  function placeCue(x, y, opts = {}) {
    return dispatch(COMMAND_TYPES.PLACE_CUE, {
      x,
      y,
      region: opts.region,
      requireBallInHand: opts.requireBallInHand
    });
  }

  function setCall(ballId, pocketId) {
    return dispatch(COMMAND_TYPES.SET_CALL, { ballId, pocketId });
  }

  function resolveDecision(option, extra = {}) {
    const pending = snap().pendingDecision;
    return dispatch(COMMAND_TYPES.RESOLVE_DECISION, {
      decisionId: extra.decisionId ?? pending?.id,
      option,
      ...extra
    });
  }

  /** Host-capable local player may request restart only if session opted in. */
  function requestLocalRestart(payload = {}) {
    assertLive();
    return session.dispatch(
      makeCommand(
        COMMAND_TYPES.AUTHORIZE_LOCAL_RESTART,
        snap().stateVersion,
        { reason: 'human-local-restart', ...payload }
      ),
      trustedContext({ actorId: 'host', adapter: 'local', allowSystem: true })
    );
  }

  function subscribe(fn) {
    assertLive();
    const off = session.subscribe((ev) => {
      eventLog.push(ev);
      try {
        fn(ev);
      } catch {
        /* presentation isolation */
      }
    });
    unsubs.push(off);
    return off;
  }

  function dispose() {
    disposed = true;
    while (unsubs.length) {
      const off = unsubs.pop();
      try {
        off();
      } catch {
        /* ignore */
      }
    }
  }

  return {
    kind: 'human-local',
    version: ADAPTER_CONTRACT_VERSION,
    playerId,
    seat,
    /** Production SimplePoolGame must NOT call this until 4F */
    productionWiring: 'isolated-until-4f',
    getSnapshot: snap,
    submitShotIntent,
    beginShot,
    commitAndBeginShot,
    placeCue,
    setCall,
    resolveDecision,
    requestLocalRestart,
    subscribe,
    dispose,
    isDisposed: () => disposed,
    readEventLog: () => [...eventLog],
    canAct: () => {
      const s = snap();
      if (disposed) return false;
      if (s.lifecycle === SESSION_LIFECYCLE.CLOSED
        || s.lifecycle === SESSION_LIFECYCLE.MATCH_COMPLETE) return false;
      return true;
    }
  };
}
