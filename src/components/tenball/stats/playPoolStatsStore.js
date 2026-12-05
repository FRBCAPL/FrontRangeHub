/**
 * Play Pool match stats — local mirror + optional Supabase sync when signed in.
 * Guests never write. Failures never affect gameplay.
 */
import { supabase } from '@shared/config/supabase.js';

const TABLE = 'play_pool_match_results';
const TENANT_ID = 'frpl';
const LOCAL_PREFIX = 'frph-play-pool-stats:';

const DISCIPLINES = new Set([
  'eightball',
  'nineball',
  'tenball',
  'onepocket',
  'straightpool'
]);

const MODES = new Set(['solo_cpu', 'local_h2h', 'online_private']);
const RESULTS = new Set(['win', 'loss', 'draw']);

function localKey(userId) {
  return `${LOCAL_PREFIX}${String(userId || '').slice(0, 80)}`;
}

function readLocal(userId) {
  try {
    const raw = localStorage.getItem(localKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocal(userId, rows) {
  try {
    localStorage.setItem(localKey(userId), JSON.stringify(rows.slice(0, 500)));
  } catch {
    /* private mode / quota */
  }
}

export function normalizeMatchResultInput(input = {}) {
  const discipline = String(input.discipline || '').trim();
  const mode = String(input.mode || '').trim();
  const result = String(input.result || '').trim();
  if (!DISCIPLINES.has(discipline)) return { ok: false, reason: 'bad-discipline' };
  if (!MODES.has(mode)) return { ok: false, reason: 'bad-mode' };
  if (!RESULTS.has(result)) return { ok: false, reason: 'bad-result' };
  const mySeat = Number(input.mySeat);
  const winnerSeat = Number(input.winnerSeat);
  return {
    ok: true,
    row: {
      id: input.id || `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      tenant_id: TENANT_ID,
      user_id: input.userId || null,
      discipline,
      mode,
      result,
      match_format: String(input.matchFormat || 'single').slice(0, 40),
      my_seat: mySeat === 1 || mySeat === 2 ? mySeat : null,
      winner_seat: winnerSeat === 1 || winnerSeat === 2 ? winnerSeat : null,
      wins: input.wins && typeof input.wins === 'object'
        ? { 1: Number(input.wins[1]) || 0, 2: Number(input.wins[2]) || 0 }
        : null,
      opponent_label: input.opponentLabel
        ? String(input.opponentLabel).slice(0, 80)
        : null,
      created_at: input.createdAt || new Date().toISOString()
    }
  };
}

export function summarizePlayPoolStats(rows = []) {
  const byDiscipline = {};
  const byMode = {};
  let wins = 0;
  let losses = 0;
  let draws = 0;

  const bump = (bag, key, result) => {
    if (!bag[key]) bag[key] = { played: 0, wins: 0, losses: 0, draws: 0 };
    bag[key].played += 1;
    if (result === 'win') bag[key].wins += 1;
    else if (result === 'loss') bag[key].losses += 1;
    else bag[key].draws += 1;
  };

  for (const row of rows) {
    const result = row.result;
    if (result === 'win') wins += 1;
    else if (result === 'loss') losses += 1;
    else draws += 1;
    bump(byDiscipline, row.discipline || 'unknown', result);
    bump(byMode, row.mode || 'unknown', result);
  }

  return {
    played: rows.length,
    wins,
    losses,
    draws,
    byDiscipline,
    byMode
  };
}

export async function recordPlayPoolMatchResult({ userId, ...rest }) {
  if (!userId) return { ok: false, reason: 'guest' };
  const normalized = normalizeMatchResultInput({ ...rest, userId });
  if (!normalized.ok) return normalized;

  const row = normalized.row;
  const local = readLocal(userId);
  local.unshift(row);
  writeLocal(userId, local);

  try {
    const { error } = await supabase.from(TABLE).insert({
      tenant_id: row.tenant_id,
      user_id: userId,
      discipline: row.discipline,
      mode: row.mode,
      result: row.result,
      match_format: row.match_format,
      my_seat: row.my_seat,
      winner_seat: row.winner_seat,
      wins: row.wins,
      opponent_label: row.opponent_label
    });
    if (error) {
      return { ok: true, local: true, cloud: false, reason: error.message || 'cloud-write-failed' };
    }
    return { ok: true, local: true, cloud: true };
  } catch (err) {
    return { ok: true, local: true, cloud: false, reason: err?.message || String(err) };
  }
}

export async function listPlayPoolMatchResults(userId, { limit = 200 } = {}) {
  if (!userId) return [];
  const local = readLocal(userId);

  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select('id, discipline, mode, result, match_format, my_seat, winner_seat, wins, opponent_label, created_at')
      .eq('user_id', userId)
      .eq('tenant_id', TENANT_ID)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) return local.slice(0, limit);
    const cloud = Array.isArray(data) ? data : [];
    if (!cloud.length) return local.slice(0, limit);
    // Prefer cloud when available; keep any newer local-only rows.
    const cloudIds = new Set(cloud.map((r) => r.id));
    const extras = local.filter((r) => r.id && !cloudIds.has(r.id) && String(r.id).startsWith('local_'));
    return [...extras, ...cloud].slice(0, limit);
  } catch {
    return local.slice(0, limit);
  }
}
