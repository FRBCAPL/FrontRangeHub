/**
 * Phase 5 — deterministic session RNG with independent derived streams.
 *
 * Match seed → stream seeds (rack / strike / ai / match) so draws in one
 * stream never advance another. Production uses a fresh random match seed;
 * explicit seeds are for tests / trusted authority only.
 */

import { PHYSICS_ENGINE_VERSION } from '../../engine/poolPhysics.js';
import { TABLE_CONFIG_VERSION } from '../../constants.js';
import { RACK_GENERATION_VERSION } from '../../gameRules.js';
import { SHOT_EXECUTION_VERSION } from '../shotExecution.js';
import {
  SHOT_POLICY_BOUNDARY_VERSION,
  SHIPPING_LOCAL_PROFILE
} from '../shotPolicyBoundary.js';
import { SHIPPING_LOCAL_POLICY_VERSION } from '../shippingLocalPolicy.js';
import { SESSION_CONTRACT_VERSION } from '../contracts.js';
import { TABLE_PLACEMENT_VERSION } from '../tablePlacement.js';
import { SETTLE_SHOT_VERSION } from '../settleShot.js';
import { DECISION_SETTLEMENT_VERSION } from '../decisionSettlement.js';
import { MATCH_LIFECYCLE_VERSION } from '../matchLifecycle.js';

export const SESSION_RNG_VERSION = '5.0';
export const SESSION_RNG_ALGORITHM = 'mulberry32';
export const STREAM_IDS = Object.freeze(['match', 'rack', 'strike', 'ai']);

/**
 * Fresh production match seed (not player-controlled).
 * @returns {string} unsigned 32-bit hex
 */
export function freshMatchSeed() {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(2);
    crypto.getRandomValues(buf);
    return `${(buf[0] >>> 0).toString(16).padStart(8, '0')}${(buf[1] >>> 0).toString(16).padStart(8, '0')}`;
  }
  const a = (Math.random() * 0x100000000) >>> 0;
  const b = (Math.random() * 0x100000000) >>> 0;
  return `${a.toString(16).padStart(8, '0')}${b.toString(16).padStart(8, '0')}`;
}

/** @param {string|number} seed */
export function normalizeMatchSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    return (seed >>> 0).toString(16).padStart(8, '0');
  }
  const s = String(seed || '').trim();
  if (!s) return freshMatchSeed();
  return s;
}

/** FNV-1a 32-bit → unsigned int */
export function hashToUint32(text) {
  let h = 0x811c9dc5;
  const str = String(text);
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Mulberry32 — documented, versioned PRNG in [0, 1).
 * @param {number} seedUint32
 * @returns {() => number}
 */
export function mulberry32(seedUint32) {
  let t = seedUint32 >>> 0;
  return function next() {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function deriveStreamSeed(matchSeed, streamId) {
  return hashToUint32(`${normalizeMatchSeed(matchSeed)}|${SESSION_RNG_VERSION}|${streamId}`);
}

/**
 * @param {string|number} matchSeed
 * @param {{ drawCounts?: Record<string, number> }} [opts] resume prior draw positions (Phase 6)
 */
export function createSessionRngBundle(matchSeed, opts = {}) {
  const seed = normalizeMatchSeed(matchSeed);
  const resumeCounts = opts.drawCounts && typeof opts.drawCounts === 'object'
    ? opts.drawCounts
    : {};
  /** @type {Record<string, () => number>} */
  const streams = {};
  /** @type {Record<string, number>} */
  const drawCounts = {};
  for (let i = 0; i < STREAM_IDS.length; i += 1) {
    const id = STREAM_IDS[i];
    const raw = mulberry32(deriveStreamSeed(seed, id));
    drawCounts[id] = 0;
    const advance = Math.max(0, Math.floor(Number(resumeCounts[id]) || 0));
    for (let n = 0; n < advance; n += 1) {
      raw();
      drawCounts[id] += 1;
    }
    streams[id] = () => {
      drawCounts[id] += 1;
      return raw();
    };
  }
  return {
    matchSeed: seed,
    version: SESSION_RNG_VERSION,
    algorithm: SESSION_RNG_ALGORITHM,
    streams,
    drawCounts,
    next(streamId) {
      const fn = streams[streamId];
      if (!fn) throw new Error(`Unknown RNG stream: ${streamId}`);
      return fn();
    },
    snapshot() {
      return {
        matchSeed: seed,
        version: SESSION_RNG_VERSION,
        algorithm: SESSION_RNG_ALGORITHM,
        drawCounts: { ...drawCounts }
      };
    }
  };
}

/**
 * Reproducibility version tuple (Phase 5).
 * @param {object} [extra]
 */
export function describeReproducibilityTuple(extra = {}) {
  return {
    phase: '5',
    rng: {
      version: SESSION_RNG_VERSION,
      algorithm: SESSION_RNG_ALGORITHM,
      streams: [...STREAM_IDS]
    },
    physics: PHYSICS_ENGINE_VERSION,
    tableConfig: TABLE_CONFIG_VERSION,
    rackGeneration: RACK_GENERATION_VERSION,
    shotExecution: SHOT_EXECUTION_VERSION,
    shotPolicyBoundary: SHOT_POLICY_BOUNDARY_VERSION,
    shippingLocalPolicy: SHIPPING_LOCAL_POLICY_VERSION,
    shippingLocalProfile: SHIPPING_LOCAL_PROFILE,
    tablePlacement: TABLE_PLACEMENT_VERSION,
    settleShot: SETTLE_SHOT_VERSION,
    decisionSettlement: DECISION_SETTLEMENT_VERSION,
    matchLifecycle: MATCH_LIFECYCLE_VERSION,
    sessionContract: SESSION_CONTRACT_VERSION,
    ...extra
  };
}
