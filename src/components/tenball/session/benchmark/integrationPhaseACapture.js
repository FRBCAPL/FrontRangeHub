/**
 * Full Play Pool integration Phase A capture (legacy OR session).
 * Paste into standalone Chrome DevTools on `#/play-pool` after a match has started.
 *
 * Requires SimplePoolGame debug hook: window.__playPoolIsPhysicsActive
 * (measurement-only; does not change authority).
 *
 * This is NOT the isolated session harness — it samples the shipping UI rAF loop.
 */
import { summarizeFrames, captureEnvironment } from './measureFrames.js';

export const INTEGRATION_PHASE_A_CAPTURE_VERSION = '4f.4';

export const INTEGRATION_CAPTURE_CONSOLE_SNIPPET = String.raw`(() => {
  const summarize = (frames) => {
    if (!frames.length) return { sampleFrames: 0 };
    const sorted = [...frames].sort((a, b) => a - b);
    const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
    const over33 = frames.filter((f) => f > 33).length;
    const over50 = frames.filter((f) => f > 50).length;
    return {
      medianFrameMs: Math.round(pct(0.5) * 10) / 10,
      p95FrameMs: Math.round(pct(0.95) * 10) / 10,
      meanFrameMs: Math.round((frames.reduce((a, b) => a + b, 0) / frames.length) * 100) / 100,
      longFramesOver33: over33,
      longFramesOver50: over50,
      sampleFrames: frames.length
    };
  };

  window.__playPoolCapturePhaseA = async function capturePhaseA(label = 'shot') {
    const engine = window.__playPoolEngineMode || document.querySelector('[data-engine]')?.getAttribute('data-engine') || 'unknown';
    if (typeof window.__playPoolIsPhysicsActive !== 'function') {
      return { ok: false, reason: 'missing-__playPoolIsPhysicsActive-hook' };
    }
    console.info('[PhaseA] Arming… strike now. Sampling starts when physics becomes active.');
    const armStart = performance.now();
    while (!window.__playPoolIsPhysicsActive() && performance.now() - armStart < 30000) {
      await new Promise((r) => requestAnimationFrame(r));
    }
    if (!window.__playPoolIsPhysicsActive()) {
      return { ok: false, reason: 'never-saw-physics-active', engine };
    }
    const frames = [];
    const wallStart = performance.now();
    let last = wallStart;
    await new Promise((resolve) => {
      function tick(t) {
        frames.push(t - last);
        last = t;
        const wall = performance.now() - wallStart;
        const active = window.__playPoolIsPhysicsActive();
        if ((!active && frames.length > 3) || wall > 14000) {
          resolve({ timedOut: wall > 14000 && active });
          return;
        }
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    }).then((meta) => {
      window.__playPoolLastPhaseA = {
        version: '4f.4-integration',
        ok: true,
        label,
        engineMode: engine,
        phase: 'A_strike_to_physical_rest',
        measurementClass: 'full-play-pool-integration',
        durationMs: Math.round(performance.now() - wallStart),
        ...summarize(frames),
        timedOut: Boolean(meta?.timedOut),
        capturedAt: new Date().toISOString(),
        viewport: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio },
        userAgent: navigator.userAgent
      };
      console.info('[PhaseA] done', window.__playPoolLastPhaseA);
      return window.__playPoolLastPhaseA;
    });
    return window.__playPoolLastPhaseA;
  };

  window.__playPoolDownloadLastPhaseA = function downloadLastPhaseA(filename) {
    const payload = window.__playPoolLastPhaseA;
    if (!payload) {
      console.warn('No capture yet — run await __playPoolCapturePhaseA("fullRackBreak")');
      return;
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || ('phase4f4-integration-' + (payload.engineMode || 'engine') + '-' + Date.now() + '.json');
    a.click();
    URL.revokeObjectURL(url);
  };

  console.info('Ready. Usage:\\n  await __playPoolCapturePhaseA("fullRackBreak")  // then strike\\n  __playPoolDownloadLastPhaseA()');
  return 'integration Phase A capture installed';
})()`;

/**
 * Node-safe metadata describing the two measurement classes.
 */
export function describeBenchmarkClasses() {
  return {
    version: INTEGRATION_PHASE_A_CAPTURE_VERSION,
    isolatedSessionHarness: {
      route: '#/play-pool/benchmark-harness',
      engines: ['session'],
      rendering: 'empty onRender (no SimplePoolGame canvas/React flight path)',
      comparableToLegacyUi: false,
      useFor: 'session-engine physics loop regression / harness automation'
    },
    fullPlayPoolIntegration: {
      route: '#/play-pool',
      engines: ['legacy', 'session'],
      rendering: 'shipping SimplePoolGame (canvas + React host path)',
      comparableAcrossEngines: true,
      requiredForDefinitiveComparison: true,
      procedure: 'Toggle experimental in admin → new match → DevTools snippet __playPoolCapturePhaseA → matched strikes → export JSON; preserve phase4f1-browser-baseline.json'
    }
  };
}

export { summarizeFrames, captureEnvironment };
