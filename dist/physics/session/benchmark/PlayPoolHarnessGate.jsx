/**
 * Restrict Play Pool harness routes to Vite DEV or authenticated hub admins.
 * Ordinary production players must not reach test-only authority fixtures.
 */
import React from 'react';
import { Link, Navigate } from 'react-router-dom';
import { canAccessPlayPoolHarness } from './harnessAccess.js';

export { canAccessPlayPoolHarness };

/**
 * @param {{
 *   canAdmin: boolean,
 *   adminLoading?: boolean,
 *   children: React.ReactNode,
 *   title?: string
 * }} props
 */
export default function PlayPoolHarnessGate({
  canAdmin,
  adminLoading = false,
  children,
  title = 'Play Pool harness'
}) {
  const isViteDev = Boolean(import.meta.env?.DEV);

  if (canAccessPlayPoolHarness(canAdmin)) {
    return (
      <div data-testid="play-pool-harness-gate" data-harness-access={isViteDev ? 'vite-dev' : 'admin'}>
        <div
          style={{
            padding: '8px 16px',
            background: '#3b1d0f',
            color: '#f6d7a7',
            fontFamily: 'system-ui, sans-serif',
            fontSize: 13
          }}
        >
          {title} — restricted ({isViteDev ? 'Vite DEV' : 'admin'}). Not for ordinary players.
          {' '}
          <Link to="/play-pool" style={{ color: '#fff' }}>← Play Pool</Link>
        </div>
        {children}
      </div>
    );
  }

  if (adminLoading) {
    return (
      <div style={{ padding: 24, fontFamily: 'system-ui, sans-serif' }} data-testid="play-pool-harness-loading">
        Checking access…
      </div>
    );
  }

  return (
    <Navigate to="/play-pool" replace />
  );
}
