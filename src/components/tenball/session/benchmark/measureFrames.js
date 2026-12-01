/**
 * Phase 4F.4 — reusable frame-time measurement helpers (browser or Node).
 * Benchmark-only. Not imported by production SimplePoolGame.
 */

export const BENCHMARK_MEASURE_VERSION = '4f.4';

/** @param {number[]} frames */
export function summarizeFrames(frames) {
  if (!frames.length) {
    return {
      medianFrameMs: null,
      p95FrameMs: null,
      meanFrameMs: null,
      longFramesOver33: 0,
      longFramesOver50: 0,
      longFrameRate33: 0,
      longFrameRate50: 0,
      sampleFrames: 0
    };
  }
  const sorted = [...frames].sort((a, b) => a - b);
  const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
  const mean = frames.reduce((a, b) => a + b, 0) / frames.length;
  const over33 = frames.filter((f) => f > 33).length;
  const over50 = frames.filter((f) => f > 50).length;
  return {
    medianFrameMs: Math.round(pct(0.5) * 10) / 10,
    p95FrameMs: Math.round(pct(0.95) * 10) / 10,
    meanFrameMs: Math.round(mean * 100) / 100,
    longFramesOver33: over33,
    longFramesOver50: over50,
    longFrameRate33: Math.round((over33 / frames.length) * 1000) / 1000,
    longFrameRate50: Math.round((over50 / frames.length) * 1000) / 1000,
    sampleFrames: frames.length
  };
}

/**
 * Sample rAF deltas until `shouldStop(now, frames)` returns true.
 * @param {{ shouldStop: (now: number, frames: number[]) => boolean, maxMs?: number, raf?: Function }} args
 */
export function sampleUntil({
  shouldStop,
  maxMs = 15000,
  raf = globalThis.requestAnimationFrame?.bind(globalThis)
} = {}) {
  if (typeof raf !== 'function') {
    return Promise.reject(new Error('requestAnimationFrame unavailable'));
  }
  return new Promise((resolve) => {
    const frames = [];
    // Wall-clock timeout (not rAF timestamp) — background tabs throttle rAF and can
    // desync DOMHighResTimeStamp from performance.now(), missing maxMs otherwise.
    const wallStart = performance.now();
    let lastRaf = null;
    function tick(t) {
      if (lastRaf != null) frames.push(t - lastRaf);
      lastRaf = t;
      const wallElapsed = performance.now() - wallStart;
      const stop = shouldStop(t, frames);
      if (stop || wallElapsed > maxMs) {
        resolve({
          ...summarizeFrames(frames),
          durationMs: Math.round(wallElapsed),
          timedOut: wallElapsed > maxMs && !stop
        });
        return;
      }
      raf(tick);
    }
    raf(tick);
  });
}

/** Idle aiming: fixed wall-clock sample. */
export function sampleIdle(durationMs = 5000, raf) {
  const start = performance.now();
  return sampleUntil({
    shouldStop: (now) => now - start >= durationMs,
    maxMs: durationMs + 2000,
    raf
  });
}

/**
 * Aggregate N run summaries into median/min/max variability.
 * @param {object[]} runs  summarizeFrames (+ durationMs) results
 */
export function aggregateRuns(runs) {
  const pick = (key) => runs.map((r) => r[key]).filter((v) => typeof v === 'number');
  const median = (arr) => {
    if (!arr.length) return null;
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };
  const nums = (key) => {
    const arr = pick(key);
    return {
      median: median(arr),
      min: arr.length ? Math.min(...arr) : null,
      max: arr.length ? Math.max(...arr) : null,
      samples: arr.length
    };
  };
  return {
    runs: runs.length,
    p95FrameMs: nums('p95FrameMs'),
    medianFrameMs: nums('medianFrameMs'),
    durationMs: nums('durationMs'),
    longFramesOver50: nums('longFramesOver50'),
    longFramesOver33: nums('longFramesOver33')
  };
}

export function captureEnvironment(extra = {}) {
  return {
    capturedAt: new Date().toISOString(),
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'node',
    viewport: typeof window !== 'undefined'
      ? { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio }
      : null,
    ...extra
  };
}
