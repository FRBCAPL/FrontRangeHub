/**
 * Optional Play Pool account — mirrors hub Supabase session when present.
 * Guests stay fully playable; auth never gates gameplay.
 */
import { useCallback, useEffect, useState } from 'react';
import { supabase, supabaseHelpers } from '@shared/config/supabase.js';
import {
  clearHubLoginStorage,
  profileFromSession,
  readStoredHubProfile,
  writeHubLoginStorage
} from '@shared/services/hubSessionState.js';

function displayNameFromProfile(profile, user) {
  const first = String(profile?.firstName || '').trim();
  const last = String(profile?.lastName || '').trim();
  const full = `${first} ${last}`.trim();
  if (full) return full.slice(0, 40);
  const email = String(profile?.email || user?.email || '').trim();
  if (email.includes('@')) return email.split('@')[0].slice(0, 40);
  return 'Player';
}

function accountFromSession(session) {
  if (!session?.user) return null;
  const stored = readStoredHubProfile();
  const profile = profileFromSession(session, stored);
  if (!profile) return null;
  return {
    userId: session.user.id,
    email: profile.email,
    displayName: displayNameFromProfile(profile, session.user),
    accessToken: session.access_token || profile.token || '',
    user: session.user
  };
}

export default function usePlayPoolAccount() {
  const [account, setAccount] = useState(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (cancelled) return;
        const next = accountFromSession(data?.session || null);
        if (next) {
          writeHubLoginStorage({
            firstName: next.displayName.split(' ')[0] || '',
            lastName: next.displayName.split(' ').slice(1).join(' ') || '',
            email: next.email,
            token: next.accessToken,
            pin: 'supabase-auth',
            userType: 'league'
          });
        }
        setAccount(next);
      } catch {
        if (!cancelled) setAccount(null);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = accountFromSession(session);
      setAccount(next);
      setReady(true);
      if (next) {
        writeHubLoginStorage({
          firstName: next.displayName.split(' ')[0] || '',
          lastName: next.displayName.split(' ').slice(1).join(' ') || '',
          email: next.email,
          token: next.accessToken,
          pin: 'supabase-auth',
          userType: 'league'
        });
      }
    });

    return () => {
      cancelled = true;
      try {
        sub?.subscription?.unsubscribe?.();
      } catch {
        /* isolate */
      }
    };
  }, []);

  const signIn = useCallback(async (email, password) => {
    setBusy(true);
    setError(null);
    try {
      const helpers = supabaseHelpers || {};
      const signInFn = helpers.signIn
        || (async (e, p) => supabase.auth.signInWithPassword({ email: e, password: p }));
      const result = await signInFn(String(email || '').trim(), String(password || ''));
      const err = result?.error || null;
      if (err) throw err;
      const session = result?.data?.session
        || (await supabase.auth.getSession()).data?.session
        || null;
      const next = accountFromSession(session);
      if (!next) throw new Error('Sign-in did not return a session.');
      setAccount(next);
      return { ok: true, account: next };
    } catch (err) {
      const message = err?.message || String(err) || 'Sign-in failed';
      setError(message);
      return { ok: false, error: message };
    } finally {
      setBusy(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      await supabase.auth.signOut();
    } catch {
      /* local clear still */
    }
    clearHubLoginStorage();
    setAccount(null);
    setBusy(false);
  }, []);

  return {
    ready,
    busy,
    error,
    account,
    signedIn: Boolean(account?.userId),
    signIn,
    signOut,
    clearError: () => setError(null)
  };
}
