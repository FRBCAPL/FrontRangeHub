/**
 * Reusable local Chrome benchmark harness — Phase 4F.4+.
 * NOT production Play Pool. Open: #/play-pool/benchmark-harness (DEV or admin).
 *
 * This page measures the ISOLATED session engine (empty onRender).
 * It does NOT measure legacy SimplePoolGame and is NOT a definitive
 * legacy-vs-session UI comparison. Use the integration capture on #/play-pool
 * for matched full-UI Phase A (see OPERATOR_HANDOFF_4F4.md).
 */
import React, { useCallback, useState } from 'react';
import { captureEnvironment } from './measureFrames.js';
import { runSessionBenchmarkSuite, SESSION_SCENARIO_RUNNER_VERSION } from './runSessionScenarios.js';
import {
  describeBenchmarkClasses,
  INTEGRATION_CAPTURE_CONSOLE_SNIPPET
} from './integrationPhaseACapture.js';

export default function BenchmarkHarnessPage() {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [result, setResult] = useState(null);
  const [repeats, setRepeats] = useState(5);
  const [error, setError] = useState(null);
  const classes = describeBenchmarkClasses();

  const run = useCallback(async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const commitMeta = typeof window !== 'undefined'
        ? window.__playPoolBenchmarkCommit || null
        : null;
      const suite = await runSessionBenchmarkSuite({
        repeats: Math.max(1, Math.min(10, Number(repeats) || 5)),
        includeIdle: true,
        onProgress: ({ scenario, run, repeats: n }) => {
          setProgress(`${scenario} ${run}/${n}`);
        }
      });
      const payload = {
        ...suite,
        measurementClass: 'isolated-session-engine',
        comparableToLegacyUi: false,
        benchmarkClasses: classes,
        environment: captureEnvironment({
          buildHint: 'prefer vite preview / production dist + standalone Chrome foreground',
          commit: commitMeta,
          measurementBoundaries: 'phase4f4-perf-boundaries.md Phase A (+ settlementDurationMs)',
          compareAgainst: 'NOT a substitute for matched #/play-pool legacy/session integration captures'
        })
      };
      setResult(payload);
      setProgress('done');
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  }, [repeats, classes]);

  const download = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phase4f4-benchmark-isolated-session-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyIntegrationSnippet = async () => {
    try {
      await navigator.clipboard.writeText(INTEGRATION_CAPTURE_CONSOLE_SNIPPET);
      setProgress('integration snippet copied — paste on #/play-pool DevTools console');
    } catch {
      setError('Clipboard blocked — copy snippet from OPERATOR_HANDOFF_4F4.md');
    }
  };

  const invalidHints = result && (
    (result.scenarios?.fullRackBreak?.aggregate?.p95FrameMs?.median || 0) > 100
    || (result.scenarios?.fullRackBreak?.aggregate?.durationMs?.median || 0) > 20000
  );

  return (
    <div style={{ padding: 16, fontFamily: 'system-ui, sans-serif', maxWidth: 920 }}>
      <h1>Play Pool — Isolated Session Benchmark</h1>
      <p data-testid="benchmark-banner" style={{ borderLeft: '4px solid #c80', paddingLeft: 12 }}>
        <strong>Isolated session engine only.</strong> Empty <code>onRender</code> — no shipping canvas,
        no React flight path, <strong>no legacy engine</strong>. Useful for session physics-loop checks.
        Definitive legacy vs session comparison requires full Play Pool integration captures on{' '}
        <code>#/play-pool</code> (copy snippet below). Keep this tab <strong>foreground</strong>.
      </p>
      <p>Runner v{SESSION_SCENARIO_RUNNER_VERSION}</p>
      <label>
        Repeats per scenario{' '}
        <input
          type="number"
          min={1}
          max={10}
          value={repeats}
          disabled={busy}
          onChange={(e) => setRepeats(e.target.value)}
          data-testid="benchmark-repeats"
        />
      </label>
      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <button type="button" data-testid="benchmark-run" disabled={busy} onClick={run}>
          {busy ? 'Running…' : 'Run isolated session suite'}
        </button>
        <button type="button" data-testid="benchmark-download" disabled={!result} onClick={download}>
          Download JSON
        </button>
        <button type="button" data-testid="benchmark-copy-integration" onClick={copyIntegrationSnippet}>
          Copy full-UI capture snippet
        </button>
      </div>
      <p data-testid="benchmark-progress">{progress || 'idle'}</p>
      {invalidHints ? (
        <p data-testid="benchmark-invalid" style={{ color: '#c00' }}>
          Likely invalid run (p95 &gt; 100 ms or duration &gt; 20 s). Tab was probably backgrounded — discard and rerun in foreground Chrome.
        </p>
      ) : null}
      {error ? <pre style={{ color: '#c00' }}>{error}</pre> : null}
      {result ? (
        <pre
          data-testid="benchmark-result"
          style={{ background: '#111', color: '#9f9', padding: 12, overflow: 'auto', maxHeight: 420 }}
        >
          {JSON.stringify(
            {
              measurementClass: result.measurementClass,
              comparableToLegacyUi: result.comparableToLegacyUi,
              scenarios: Object.fromEntries(
                Object.entries(result.scenarios || {}).map(([k, v]) => [k, v.aggregate])
              ),
              environment: result.environment
            },
            null,
            2
          )}
        </pre>
      ) : null}
      <h2>Full-UI matched capture (required for definitive comparison)</h2>
      <ol>
        <li>Build + preview: <code>cd FrontEnd && npm run build && npm run preview -- --host 127.0.0.1 --port 4173</code></li>
        <li>Chrome (foreground): <code>http://127.0.0.1:4173/#/play-pool/admin</code> → Modes → experimental off → new match → capture Phase A ×5</li>
        <li>Then experimental on → <strong>new</strong> match → same strikes ×5</li>
        <li>Paste the copied snippet in DevTools, then <code>await __playPoolCapturePhaseA(&apos;fullRackBreak&apos;)</code> and strike</li>
        <li>Export with <code>__playPoolDownloadLastPhaseA()</code>. Do not overwrite <code>phase4f1-browser-baseline.json</code></li>
      </ol>
    </div>
  );
}
