import React from 'react';

export default function VegasCupHistory({ state }) {
  const items = [...state.history].reverse();
  return (
    <section className="usapl-card vc-section">
      <h2>Action log</h2>
      {!items.length ? <p className="vc-muted">No actions yet.</p> : null}
      <ol className="vc-log" reversed>
        {items.map((h) => (
          <li key={h.seq}>
            <span className="vc-muted">#{h.seq} · {new Date(h.at).toLocaleTimeString()}</span> {h.text}
            {h.notes?.length ? <span className="vc-muted"> — {h.notes.join(' ')}</span> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
