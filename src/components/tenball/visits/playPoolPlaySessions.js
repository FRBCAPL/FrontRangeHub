/**
 * Play Pool gameplay sessions — live presence + funnel + history.
 * Failures never affect gameplay.
 */
import { supabase } from '@shared/config/supabase.js';
import { getPlayPoolVisitorId } from './playPoolPageVisits.js';

const TABLE = 'play_pool_play_sessions';
const TENANT_ID = 'frpl';

function newId() {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  } catch {
    /* ignore */
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function createPlaySessionId() {
  return newId();
}

/**
 * Upsert a session row. Client-owned counters are absolute values.
 * @returns {{ ok: boolean, reason?: string }}
 */
export async function upsertPlayPoolPlaySession(row = {}) {
  try {
    const id = row.id;
    if (!id) return { ok: false, reason: 'no-id' };
    const visitor_id = String(row.visitorId || getPlayPoolVisitorId()).slice(0, 64);
    if (visitor_id.length < 8) return { ok: false, reason: 'bad-visitor' };

    const payload = {
      id,
      tenant_id: TENANT_ID,
      visitor_id,
      discipline: row.discipline || null,
      mode: row.mode || null,
      match_format: String(row.matchFormat || 'single').slice(0, 40),
      lesson: Boolean(row.lesson),
      started_at: row.startedAt || new Date().toISOString(),
      last_seen_at: row.lastSeenAt || new Date().toISOString(),
      ended_at: row.endedAt || null,
      end_reason: row.endReason ? String(row.endReason).slice(0, 40) : null,
      shot_count: Math.max(0, Number(row.shotCount) || 0),
      rack_count: Math.max(0, Number(row.rackCount) || 0),
      match_clinched: Boolean(row.matchClinched)
    };

    const { error } = await supabase.from(TABLE).upsert(payload, { onConflict: 'id' });
    if (error) {
      if (/play_pool_play_sessions|relation|schema cache/i.test(error.message || '')) {
        return { ok: false, reason: 'table-missing' };
      }
      return { ok: false, reason: error.message || 'upsert-failed' };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err?.message || String(err) };
  }
}

const CHUNK = 1000;

/** Newest first by started_at. Admin RLS required. */
export async function listPlayPoolPlaySessions({ sinceIso, limit = 5000, liveOnly = false } = {}) {
  const rows = [];
  while (rows.length < limit) {
    let query = supabase
      .from(TABLE)
      .select(
        'id, visitor_id, visitor_email, user_id, discipline, mode, match_format, lesson, started_at, last_seen_at, ended_at, end_reason, shot_count, rack_count, match_clinched'
      )
      .eq('tenant_id', TENANT_ID)
      .order('started_at', { ascending: false })
      .order('id', { ascending: false })
      .range(rows.length, Math.min(rows.length + CHUNK, limit) - 1);
    if (sinceIso) query = query.gte('started_at', sinceIso);
    if (liveOnly) {
      query = query.is('ended_at', null);
    }
    const { data, error } = await query;
    if (error) {
      if (/play_pool_play_sessions|relation|schema cache/i.test(error.message || '')) {
        throw new Error(
          'Gameplay monitoring is not set up yet. Run play-pool-play-sessions-2026-05.sql in Supabase, then refresh.'
        );
      }
      throw error;
    }
    rows.push(...(data || []));
    if (!data || data.length < CHUNK) break;
  }
  return rows;
}

/** Live = not ended and last_seen within windowMs (default 90s). */
export function filterLivePlaySessions(rows = [], windowMs = 90_000, now = Date.now()) {
  return (rows || []).filter((row) => {
    if (row.ended_at) return false;
    const seen = Date.parse(row.last_seen_at || row.started_at || '');
    return Number.isFinite(seen) && now - seen <= windowMs;
  });
}
