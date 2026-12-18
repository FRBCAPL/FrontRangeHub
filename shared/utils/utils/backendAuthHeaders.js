import { supabase } from '@shared/config/supabase.js';

/**
 * Headers for atlasbackend routes that require a live Supabase JWT.
 * Callers must be signed in; missing token returns headers without Authorization
 * so the backend can reject with 401.
 */
export async function getBackendAuthHeaders(extra = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...extra,
  };

  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch (_) {
    // Leave Authorization unset; backend returns 401.
  }

  return headers;
}
