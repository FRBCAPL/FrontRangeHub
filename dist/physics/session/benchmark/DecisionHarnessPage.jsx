/**
 * Controlled decision-card browser harness — Phase 4F.4.
 * NOT production Play Pool. Open: #/play-pool/decision-harness
 *
 * Raises deterministic pending decisions and resolves via the same option ids
 * as SimplePoolGame / decisionOptionCatalog.
 */
import React, { useCallback, useMemo, useState } from 'react';
import {
  DECISION_OPTION_LABELS,
  listCatalogForHarness,
  raiseDecisionFixture,
  resolveDecisionOption,
  DECISION_FIXTURE_VERSION
} from './decisionFixtures.js';
import { SESSION_LIFECYCLE } from '../contracts.js';

export default function DecisionHarnessPage() {
  const catalog = useMemo(() => listCatalogForHarness(), []);
  const [kind, setKind] = useState(catalog[0]?.kind || '');
  const [log, setLog] = useState([]);
  const [pending, setPending] = useState(null);
  const [flags, setFlags] = useState(null);
  const [sessionRef, setSessionRef] = useState(null);
  const [matrix, setMatrix] = useState([]);

  const push = useCallback((msg) => {
    setLog((prev) => [...prev.slice(-60), `${new Date().toISOString().slice(11, 19)} ${msg}`]);
  }, []);

  const raise = () => {
    const raised = raiseDecisionFixture(kind);
    if (!raised.ok) {
      push(`RAISE ${kind} failed: ${raised.reason || JSON.stringify(raised.errors)}`);
      setPending(null);
      setSessionRef(null);
      setFlags(null);
      return;
    }
    setSessionRef(raised.session);
    setPending(raised.pending);
    setFlags(raised.flags);
    push(
      `RAISE ${kind} ok life=${raised.session.getSnapshot().lifecycle} options=${(raised.pending?.options || []).join(',')}`
    );
  };

  const resolve = (option) => {
    if (!sessionRef || !pending) {
      push('resolve skipped — raise a decision first');
      return;
    }
    const beforeLife = sessionRef.getSnapshot().lifecycle;
    const r = resolveDecisionOption(sessionRef, pending, option);
    const snap = sessionRef.getSnapshot();
    const row = {
      kind: pending.kind,
      option,
      ok: r.ok,
      beforeLife,
      afterLife: snap.lifecycle,
      pendingCleared: snap.pendingDecision == null,
      errors: r.errors || null
    };
    setMatrix((prev) => [...prev, row]);
    push(
      `RESOLVE ${pending.kind} → ${option} ok=${r.ok} life=${snap.lifecycle} cleared=${row.pendingCleared}`
    );
    setPending(snap.pendingDecision);
    setFlags(snap.pendingDecision ? flags : null);
  };

  const runAllOptions = () => {
    const entry = catalog.find((c) => c.kind === kind);
    if (!entry) return;
    const rows = [];
    for (const option of entry.options) {
      const raised = raiseDecisionFixture(kind);
      if (!raised.ok || !raised.pending) {
        rows.push({ kind, option, ok: false, reason: raised.reason || 'raise-failed' });
        continue;
      }
      const r = resolveDecisionOption(raised.session, raised.pending, option);
      const snap = raised.session.getSnapshot();
      rows.push({
        kind,
        option,
        ok: r.ok && snap.pendingDecision == null && snap.lifecycle !== SESSION_LIFECYCLE.AWAITING_DECISION,
        afterLife: snap.lifecycle,
        pendingCleared: snap.pendingDecision == null
      });
    }
    setMatrix((prev) => [...prev, ...rows]);
    push(`MATRIX ${kind} ${rows.filter((x) => x.ok).length}/${rows.length} ok`);
  };

  const download = () => {
    const blob = new Blob([JSON.stringify({ version: DECISION_FIXTURE_VERSION, matrix, log }, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phase4f4-decision-matrix-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ padding: 16, fontFamily: 'system-ui, sans-serif', maxWidth: 880 }}>
      <h1>Play Pool — Decision Card Harness</h1>
      <p data-testid="decision-harness-banner">
        Controlled fixtures for every catalog decision kind. Option ids match production cards.
        Fixture v{DECISION_FIXTURE_VERSION}
      </p>
      <label>
        Kind{' '}
        <select
          data-testid="decision-kind"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          {catalog.map((c) => (
            <option key={c.kind} value={c.kind}>{c.kind}</option>
          ))}
        </select>
      </label>
      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <button type="button" data-testid="decision-raise" onClick={raise}>Raise decision</button>
        <button type="button" data-testid="decision-matrix" onClick={runAllOptions}>Resolve all options</button>
        <button type="button" data-testid="decision-download" onClick={download}>Download matrix</button>
      </div>
      {flags ? (
        <pre data-testid="decision-flags">{JSON.stringify(flags, null, 2)}</pre>
      ) : null}
      {pending ? (
        <div data-testid="decision-card" style={{ border: '1px solid #444', padding: 12, marginTop: 12 }}>
          <h3>{pending.kind}</h3>
          <p>toPlayer={String(pending.toPlayer)} id={String(pending.id)}</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(pending.options || []).map((option) => (
              <button
                key={option}
                type="button"
                data-testid={`decision-option-${option}`}
                data-option-id={option}
                onClick={() => resolve(option)}
              >
                {DECISION_OPTION_LABELS[option] || option}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <pre data-testid="decision-log" style={{ background: '#111', color: '#9f9', padding: 12, minHeight: 140 }}>
        {log.join('\n')}
      </pre>
      <pre data-testid="decision-matrix-out" style={{ background: '#181818', color: '#ccc', padding: 12 }}>
        {JSON.stringify(matrix.slice(-20), null, 2)}
      </pre>
    </div>
  );
}
