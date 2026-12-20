/**
 * Phase 4A — structured session events with subscriber isolation.
 */
import { immutableClone, SESSION_EVENT_TYPES } from './contracts.js';

/**
 * @returns {{
 *   subscribe: (fn: Function) => () => void,
 *   emit: (type: string, payload?: object) => void,
 *   drainOrdered: () => object[],
 *   clearLog: () => void
 * }}
 */
export function createEventBus() {
  const listeners = new Set();
  /** @type {object[]} */
  const orderedLog = [];
  let seq = 0;

  function subscribe(fn) {
    if (typeof fn !== 'function') {
      throw new Error('subscribe requires a function');
    }
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }

  /**
   * Emit an immutable event. Subscriber failures are swallowed so they
   * cannot corrupt authoritative gameplay.
   */
  function emit(type, payload = {}) {
    if (!type || typeof type !== 'string') {
      throw new Error('emit requires event type string');
    }
    seq += 1;
    const event = immutableClone({
      seq,
      type,
      at: Date.now(),
      payload: payload && typeof payload === 'object' ? payload : {}
    });
    orderedLog.push(event);
    for (const fn of [...listeners]) {
      try {
        fn(event);
      } catch {
        // Presentation subscriber failure must not affect authority.
      }
    }
    return event;
  }

  function drainOrdered() {
    return orderedLog.map((e) => immutableClone(e));
  }

  function clearLog() {
    orderedLog.length = 0;
  }

  return {
    subscribe,
    emit,
    drainOrdered,
    clearLog,
    clearListeners: () => {
      listeners.clear();
    },
    SESSION_EVENT_TYPES
  };
}
