import { supabase } from '@shared/config/supabase.js';
import { USAPL_TENANT_ID } from '../data/usaplConstants.js';
import { USAPL_VEGAS_CUP } from '../data/usaplVegasCup.js';
import { normalizeUsaplTeamKey } from '../data/usaplVegasSeeds.js';

const TABLE = 'usapl_vegas_rosters';

export const USAPL_VEGAS_ROSTERS_SQL =
  'Run supabase-migrations/usapl-vegas-rosters-2026-12.sql in the Supabase SQL editor, then refresh.';

export function isUsaplVegasRostersTableError(error) {
  const msg = String(error?.message || error || '');
  return /usapl_vegas_rosters|could not find the table|schema cache/i.test(msg);
}

/**
 * Capitalize the start of each name part (first / last / hyphen / apostrophe),
 * but keep the rest as typed so names like DiFranco / McDonald stay correct.
 */
export function capitalizeUsaplPersonName(raw) {
  return String(raw || '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((part) => part
      .split('-')
      .map((bit) => bit
        .split("'")
        .map((chunk) => (chunk
          ? `${chunk.charAt(0).toUpperCase()}${chunk.slice(1)}`
          : ''))
        .join("'"))
      .join('-'))
    .join(' ');
}

export function emptyUsaplVegasPlayer(overrides = {}) {
  return {
    name: '',
    eightBall: true,
    tenBall: true,
    coreEightBall: false,
    coreTenBall: false,
    ...overrides,
  };
}

export function normalizeUsaplVegasPlayer(row) {
  if (typeof row === 'string') {
    return emptyUsaplVegasPlayer({ name: capitalizeUsaplPersonName(row) });
  }

  const legacyCore = Boolean(row?.core);
  const eightBall = row?.eightBall == null ? true : Boolean(row.eightBall);
  const tenBall = row?.tenBall == null ? true : Boolean(row.tenBall);
  const coreEightBall = row?.coreEightBall == null
    ? legacyCore
    : Boolean(row.coreEightBall);
  const coreTenBall = row?.coreTenBall == null
    ? legacyCore
    : Boolean(row.coreTenBall);

  return emptyUsaplVegasPlayer({
    name: capitalizeUsaplPersonName(row?.name || ''),
    eightBall,
    tenBall,
    coreEightBall: eightBall ? coreEightBall : false,
    coreTenBall: tenBall ? coreTenBall : false,
  });
}

export function normalizeUsaplVegasPlayers(players) {
  const list = Array.isArray(players) ? players : [];
  return list.map(normalizeUsaplVegasPlayer).filter((row) => row.name);
}

export function rowToVegasRoster(row) {
  if (!row) return null;
  return {
    id: row.id,
    year: Number(row.year) || USAPL_VEGAS_CUP.year,
    teamName: row.team_name || '',
    teamKey: row.team_key || normalizeUsaplTeamKey(row.team_name),
    players: normalizeUsaplVegasPlayers(row.players),
    notes: String(row.notes || '').trim(),
    updatedAt: row.updated_at || '',
  };
}

export async function listUsaplVegasRosters(year = USAPL_VEGAS_CUP.year) {
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('tenant_id', USAPL_TENANT_ID)
    .eq('year', year)
    .order('team_name', { ascending: true });
  if (error) throw error;
  return (data || []).map(rowToVegasRoster);
}

export async function upsertUsaplVegasRoster({
  teamName,
  players,
  notes = '',
  year = USAPL_VEGAS_CUP.year,
}) {
  const name = String(teamName || '').trim();
  if (!name) throw new Error('Team name is required.');
  const cleaned = normalizeUsaplVegasPlayers(players);
  if (!cleaned.length) throw new Error('Add at least one player.');

  const { data, error } = await supabase
    .from(TABLE)
    .upsert({
      tenant_id: USAPL_TENANT_ID,
      year,
      team_name: name,
      team_key: normalizeUsaplTeamKey(name),
      players: cleaned,
      notes: String(notes || '').trim(),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'tenant_id,year,team_key' })
    .select('*')
    .single();

  if (error) {
    if (isUsaplVegasRostersTableError(error)) throw new Error(USAPL_VEGAS_ROSTERS_SQL);
    throw error;
  }
  return rowToVegasRoster(data);
}

export async function deleteUsaplVegasRoster(teamName, year = USAPL_VEGAS_CUP.year) {
  const key = normalizeUsaplTeamKey(teamName);
  if (!key) return;
  const { error } = await supabase
    .from(TABLE)
    .delete()
    .eq('tenant_id', USAPL_TENANT_ID)
    .eq('year', year)
    .eq('team_key', key);
  if (error) {
    if (isUsaplVegasRostersTableError(error)) throw new Error(USAPL_VEGAS_ROSTERS_SQL);
    throw error;
  }
}
