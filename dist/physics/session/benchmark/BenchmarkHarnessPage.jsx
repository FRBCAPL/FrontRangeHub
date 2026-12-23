/**
 * One-click Phase 4F.4 performance check (isolated session + baseline compare).
 * DEV or admin only. Auto-downloads JSON when finished.
 */
import React, { useCallback, useState } from 'react';
import { captureEnvironment } from './measureFrames.js';
import { runSessionBenchmarkSuite, SESSION_SCENARIO_RUNNER_VERSION } from './runSessionScenarios.js';
import { compareSessionSuiteToBaselines } from './compareToBaselines.js';

function autoDownload(payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `phase4f4-oneclick-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function BenchmarkHarnessPage() {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const runOneClick = useCallback(async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const suite = await runSessionBenchmarkSuite({
        repeats: 5,
        includeIdle: true,
        onProgress: ({ scenario, run, repeats: n }) => {
          setProgress(`${scenario} ${run}/${n}`);
        }
      });
      const comparison = compareSessionSuiteToBaselines(suite);
      const payload = {
        ...suite,
        measurementClass: 'isolated-session-one-click',
        comparison,
        environment: captureEnvironment({
          runner: SESSION_SCENARIO_RUNNER_VERSION,
          note: 'Keep tab foreground. Auto-exported JSON.'
        })
      };
      setResult(payload);
      setProgress(comparison.invalid ? 'invalid — discarded run' : 'done — JSON downloaded');
      if (!comparison.invalid) autoDownload(payload);
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  }, []);

  const comparison = result?.comparison;

  return (
    <div style={{ padding: 24, fontFamily: 'system-ui, sans-serif', maxWidth: 720 }}>
      <h1>Play Pool — One-click performance check</h1>
      <p data-testid="benchmark-banner">
        Runs 5× idle / break / soft-cut / mid / spin on the session engine, compares to the preserved
        legacy baseline, and downloads JSON automatically. Keep this tab in the foreground (~5–10 min).
      </p>
      <button
        type="button"
        data-testid="benchmark-one-click"
        disabled={busy}
        onClick={runOneClick}
        style={{
          fontSize: 18,
          padding: '12px 20px',
          cursor: busy ? 'wait' : 'pointer',
          background: busy ? '#666' : '#1a7f37',
          color: '#fff',
          border: 'none',
          borderRadius: 6
        }}
      >
        {busy ? 'Running… keep tab focused' : 'Run performance check'}
      </button>
      <p data-testid="benchmark-progress">{progress || 'Ready'}</p>
      {error ? <pre style={{ color: '#c00' }}>{error}</pre> : null}
      {comparison ? (
        <div
          data-testid="benchmark-verdict"
          style={{
            marginTop: 16,
            padding: 16,
            background: comparison.invalid || comparison.engineeringBlocker ? '#3b1010' : '#102918',
            color: comparison.invalid || comparison.engineeringBlocker ? '#f99' : '#9f9',
            borderRadius: 6
          }}
        >
          <div><strong>{comparison.verdict}</strong></div>
          <pre style={{ whiteSpace: 'pre-wrap' }}>{JSON.stringify(comparison.vsLegacy || { reason: comparison.reason }, null, 2)}</pre>
        </div>
      ) : null}
    </div>
  );
}
