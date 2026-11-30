/**
 * Phase 4F.3 — admin-only indicator of which gameplay engine is active.
 */
import React from 'react';

export default function SessionEngineBadge({ engineMode = 'legacy', visible = false }) {
  if (!visible) return null;
  const session = engineMode === 'session';
  return (
    <div
      data-testid="play-pool-engine-badge"
      data-engine={session ? 'session' : 'legacy'}
      style={{
        alignSelf: 'stretch',
        margin: '0 8px 4px',
        padding: '6px 10px',
        borderRadius: 8,
        border: `1px solid ${session ? '#c9a227' : '#445'}`,
        background: session ? 'rgba(80, 60, 10, 0.85)' : 'rgba(20, 24, 36, 0.85)',
        color: session ? '#ffe08a' : '#9aa3b5',
        fontSize: 12,
        fontWeight: 700,
        letterSpacing: 0.02,
        textAlign: 'center'
      }}
      title={session
        ? 'This match uses the experimental GameSession engine'
        : 'This match uses the shipping SimplePoolGame engine'}
    >
      {session ? 'Engine: Session (experimental)' : 'Engine: Legacy'}
    </div>
  );
}
