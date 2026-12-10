/**
 * Play Pool MP identity. Guests use a stable per-browser dev id; signed-in
 * players also send their Supabase JWT, which the server verifies (public
 * challenge tables require it). The dev part is a fallback when the server
 * cannot verify, so private matches keep working either way.
 */
import { supabase } from '@shared/config/supabase.js';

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

/** Fresh token per connect: `sb:<jwt>;dev:<guest>` when signed in, else the dev token. */
export async function getPlayPoolMpToken(devToken) {
  try {
    const { data } = await supabase.auth.getSession();
    const jwt = data?.session?.access_token;
    return jwt ? `sb:${jwt};${devToken}` : devToken;
  } catch {
    return devToken;
  }
}
