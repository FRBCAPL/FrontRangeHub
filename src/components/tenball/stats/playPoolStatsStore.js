/**
 * Play Pool match stats — local mirror + optional Supabase sync when signed in.
 * Guests never write. Failures never affect gameplay.
 */
import { supabase } from '@shared/config/supabase.js';

const TABLE = 'play_pool_match_results';
const TENANT_ID = 'frpl';
const LOCAL_PREFIX = 'frph-play-pool-stats:';
/** Survives remounts — prevents double inserts from Strict Mode / duplicate terminals. */
const RECENT_PREFIX = 'frph-play-pool-stats-recent:';
const RECENT_TTL_MS = 120_000;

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

function recentKey(userId) {
  return `${RECENT_PREFIX}${String(userId || '').slice(0, 80)}`;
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

/** Content fingerprint for dedupe (ignores id / exact timestamp). */
export function matchResultFingerprint(row = {}) {
  const wins = row.wins && typeof row.wins === 'object'
    ? `${Number(row.wins[1]) || 0}-${Number(row.wins[2]) || 0}`
    : '';
  return [
    row.discipline || '',
    row.mode || '',
    row.result || '',
    row.match_format || row.matchFormat || '',
    row.my_seat ?? row.mySeat ?? '',
    row.winner_seat ?? row.winnerSeat ?? '',
    wins,
    row.opponent_label || row.opponentLabel || ''
  ].join('|');
}

function readRecentFingerprints(userId) {
  try {
    const raw = localStorage.getItem(recentKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function markRecentFingerprint(userId, fp) {
  if (!userId || !fp) return;
  try {
    const now = Date.now();
    const bag = readRecentFingerprints(userId);
    bag[fp] = now;
    for (const [key, ts] of Object.entries(bag)) {
      if (!ts || now - Number(ts) > RECENT_TTL_MS) delete bag[key];
    }
    localStorage.setItem(recentKey(userId), JSON.stringify(bag));
  } catch {
    /* ignore */
  }
}

function wasRecentlyRecorded(userId, fp) {
  if (!userId || !fp) return false;
  const bag = readRecentFingerprints(userId);
  const ts = Number(bag[fp]);
  return Boolean(ts && Date.now() - ts < RECENT_TTL_MS);
}

const DETAIL_KEYS = [
  'racksPlayed', 'racksWon', 'breaks', 'breaksMade', 'dryBreaks', 'breakScratches', 'breakBalls',
  'breakAndRuns', 'runOuts', 'goldenBreaks', 'fouls', 'scratches', 'bestTurn', 'highRun'
];

/** Whitelist + clamp shot stats so a bad client can't store junk. */
export function normalizeMatchDetails(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = { v: 1 };
  for (const key of DETAIL_KEYS) {
    const n = Math.floor(Number(raw[key]));
    out[key] = Number.isFinite(n) && n > 0 ? Math.min(n, 9999) : 0;
  }
  return out;
}

const SELECT_BASE = 'id, discipline, mode, result, match_format, my_seat, winner_seat, wins, opponent_label, created_at';

/** Until the `details` migration is applied, retry reads/writes without the column. */
function isMissingDetailsColumn(error) {
  const text = `${error?.message || ''} ${error?.details || ''} ${error?.hint || ''}`;
  return /details/i.test(text) && /column|schema cache/i.test(text);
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
      details: normalizeMatchDetails(input.details),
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

/**
 * Drop local_ mirrors that already exist in cloud (same fingerprint).
 * Keeps true offline-only rows.
 */
function mergeLocalAndCloud(localRows, cloudRows) {
  const cloud = Array.isArray(cloudRows) ? cloudRows : [];
  const local = Array.isArray(localRows) ? localRows : [];
  if (!cloud.length) return local;

  const cloudIds = new Set(cloud.map((r) => r.id).filter(Boolean));
  const cloudFingerprints = new Set(cloud.map((r) => matchResultFingerprint(r)));

  const extras = local.filter((r) => {
    if (!r?.id) return false;
    if (cloudIds.has(r.id)) return false;
    // Synced rows used to keep local_* ids while cloud got a UUID — same game twice.
    if (cloudFingerprints.has(matchResultFingerprint(r))) return false;
    return String(r.id).startsWith('local_');
  });

  return [...extras, ...cloud];
}

export async function recordPlayPoolMatchResult({ userId, clientEventId = null, ...rest }) {
  if (!userId) return { ok: false, reason: 'guest' };
  const normalized = normalizeMatchResultInput({ ...rest, userId });
  if (!normalized.ok) return normalized;

  const row = normalized.row;
  const fp = clientEventId
    ? `event:${clientEventId}`
    : matchResultFingerprint(row);

  if (wasRecentlyRecorded(userId, fp)) {
    return { ok: true, deduped: true, local: true, cloud: false };
  }

  // Also skip if an identical local row was just written (same fingerprint, last 2 min).
  const local = readLocal(userId);
  const now = Date.now();
  const dupLocal = local.some((r) => {
    if (matchResultFingerprint(r) !== matchResultFingerprint(row)) return false;
    const ts = Date.parse(r.created_at || '');
    return Number.isFinite(ts) && now - ts < RECENT_TTL_MS;
  });
  if (dupLocal) {
    markRecentFingerprint(userId, fp);
    return { ok: true, deduped: true, local: true, cloud: false };
  }

  markRecentFingerprint(userId, fp);
  local.unshift(row);
  writeLocal(userId, local);

  try {
    const insertRow = {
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
    };
    const insert = (payload) => supabase.from(TABLE).insert(payload).select('id, created_at').maybeSingle();
    let { data, error } = await insert(row.details ? { ...insertRow, details: row.details } : insertRow);
    if (error && row.details && isMissingDetailsColumn(error)) {
      ({ data, error } = await insert(insertRow));
    }
    if (error) {
      return { ok: true, local: true, cloud: false, reason: error.message || 'cloud-write-failed' };
    }
    // Align local id with cloud so list merge never double-counts this row.
    if (data?.id) {
      const next = readLocal(userId).map((r) => (
        r.id === row.id
          ? { ...r, id: data.id, created_at: data.created_at || r.created_at }
          : r
      ));
      writeLocal(userId, next);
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
    const query = (columns) => supabase
      .from(TABLE)
      .select(columns)
      .eq('user_id', userId)
      .eq('tenant_id', TENANT_ID)
      .order('created_at', { ascending: false })
      .limit(limit);
    let { data, error } = await query(`${SELECT_BASE}, details`);
    if (error && isMissingDetailsColumn(error)) ({ data, error } = await query(SELECT_BASE));
    if (error) return local.slice(0, limit);
    const cloud = Array.isArray(data) ? data : [];
    if (!cloud.length) return local.slice(0, limit);

    const merged = mergeLocalAndCloud(local, cloud).slice(0, limit);
    // Prune local mirrors already represented in cloud so future opens stay clean.
    try {
      const offlineOnly = local.filter((r) => {
        if (!String(r.id || '').startsWith('local_')) return false;
        return !cloud.some((c) => matchResultFingerprint(c) === matchResultFingerprint(r));
      });
      writeLocal(userId, [...offlineOnly, ...cloud].slice(0, 500));
    } catch {
      /* ignore prune */
    }
    return merged;
  } catch {
    return local.slice(0, limit);
  }
}
