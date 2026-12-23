import React from 'react';
import { createPortal } from 'react-dom';
import { Link, Navigate } from 'react-router-dom';

const PAGES = {
  testing: {
    title: '3D testing',
    src: '/play-pool-3d/index.html'
  },
  game: {
    title: '3D game',
    src: '/play-pool-3d/eightball.html'
  }
};

const ADMIN_FLAG = 'playPool3dAdmin';

export default function PlayPool3dAdminPage({
  canAdmin = false,
  adminLoading = false,
  page = 'testing'
}) {
  const view = PAGES[page] || PAGES.testing;

  // Set the flag before the iframe document runs. StrictMode remounts would
  // otherwise clear it between the parent effect and the iframe gate script.
  if (typeof sessionStorage !== 'undefined') {
    if (canAdmin) sessionStorage.setItem(ADMIN_FLAG, '1');
    else if (!adminLoading) sessionStorage.removeItem(ADMIN_FLAG);
  }

  if (adminLoading) {
    return (
      <div style={{ padding: 24, fontFamily: 'system-ui, sans-serif' }}>
        Checking access…
      </div>
    );
  }

  if (!canAdmin) {
    return <Navigate to="/play-pool" replace />;
  }

  return createPortal(
    <div style={{ position: 'fixed', inset: 0, background: '#10141c', zIndex: 1400 }}>
      <div
        style={{
          position: 'absolute',
          top: 10,
          left: 10,
          zIndex: 2,
          display: 'flex',
          gap: 8,
          alignItems: 'center'
        }}
      >
        <Link
          to="/play-pool"
          style={{
            padding: '6px 10px',
            borderRadius: 8,
            background: 'rgba(16, 20, 28, 0.82)',
            color: '#fff',
            textDecoration: 'none',
            fontFamily: 'system-ui, sans-serif',
            fontSize: 13
          }}
        >
          ← Play Pool
        </Link>
        <span
          style={{
            padding: '6px 10px',
            borderRadius: 8,
            background: 'rgba(16, 20, 28, 0.82)',
            color: '#f6d7a7',
            fontFamily: 'system-ui, sans-serif',
            fontSize: 13
          }}
        >
          {view.title} — experiment
        </span>
        <Link
          to="/play-pool/renderers"
          style={{
            padding: '6px 10px',
            borderRadius: 8,
            background: 'rgba(16, 20, 28, 0.82)',
            color: '#fff',
            textDecoration: 'none',
            fontFamily: 'system-ui, sans-serif',
            fontSize: 13
          }}
        >
          Play 3D
        </Link>
      </div>
      <iframe
        title={view.title}
        src={view.src}
        style={{ width: '100%', height: '100%', border: 0 }}
      />
    </div>,
    document.body
  );
}
