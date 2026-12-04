/**
 * Dev identity for Play Pool MP until Supabase JWT verification is wired.
 * Stable per-browser so reconnects keep the same seat.
 */

const STORAGE_KEY = 'frph-play-pool-mp-dev-id';

function randomId() {
  return `guest_${Math.random().toString(36).slice(2, 10)}`;
}

export function getPlayPoolMpDevIdentity() {
  let userId = null;
  try {
    userId = localStorage.getItem(STORAGE_KEY);
  } catch {
    /* private mode */
  }
  if (!userId) {
    userId = randomId();
    try {
      localStorage.setItem(STORAGE_KEY, userId);
    } catch {
      /* ignore */
    }
  }
  const displayName = userId.replace(/^guest_/, 'Player ');
  return {
    userId,
    displayName,
    token: `dev:${userId}`,
    mode: 'dev'
  };
}
