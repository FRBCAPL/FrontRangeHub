/**
 * Serialization helpers for rules contracts (replay / MP / recovery ready).
 */
import { structuredCloneSafe } from './contracts.js';

const DISALLOWED = new Set(['function', 'symbol', 'undefined']);

/**
 * Throws if value is not JSON-serializable (no functions, symbols, circular refs).
 * @param {unknown} value
 * @param {string} [label]
 */
export function assertSerializable(value, label = 'value') {
  const seen = new WeakSet();
  const walk = (v, path) => {
    const t = typeof v;
    if (v == null) return;
    if (DISALLOWED.has(t)) {
      throw new Error(`${label} not serializable at ${path}: ${t}`);
    }
    if (t === 'bigint') {
      throw new Error(`${label} not serializable at ${path}: bigint`);
    }
    if (t !== 'object') return;
    if (seen.has(v)) {
      throw new Error(`${label} not serializable at ${path}: circular`);
    }
    seen.add(v);
    if (Array.isArray(v)) {
      v.forEach((item, i) => walk(item, `${path}[${i}]`));
      return;
    }
    for (const [k, child] of Object.entries(v)) {
      walk(child, `${path}.${k}`);
    }
  };
  walk(value, label);
}

/**
 * Round-trip through JSON; returns deep clone.
 * @template T
 * @param {T} value
 * @returns {T}
 */
export function roundTripJson(value) {
  assertSerializable(value);
  return JSON.parse(JSON.stringify(value));
}

/**
 * Deep clone without mutating the source (structuredClone or JSON).
 * @template T
 * @param {T} value
 * @returns {T}
 */
export function deepFreezeClone(value) {
  return structuredCloneSafe(value);
}

/**
 * Shallow freeze of object graph leaves for immutability tests (best-effort).
 * @param {object} obj
 */
export function deepFreeze(obj) {
  if (obj == null || typeof obj !== 'object') return obj;
  Object.freeze(obj);
  for (const v of Object.values(obj)) {
    if (v && typeof v === 'object' && !Object.isFrozen(v)) deepFreeze(v);
  }
  return obj;
}
