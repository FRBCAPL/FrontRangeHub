import { supabase } from '@shared/config/supabase.js';
import { USAPL_TENANT_ID } from '../data/usaplConstants.js';
import { USAPL_VEGAS_CUP } from '../data/usaplVegasCup.js';
import { normalizeUsaplTeamKey } from '../data/usaplVegasSeeds.js';

const TABLE = 'usapl_vegas_eligible_teams';

export const USAPL_VEGAS_ELIGIBLE_TEAMS_SQL =
  'Run supabase-migrations/usapl-vegas-eligible-teams-2026-12.sql in the Supabase SQL editor, then refresh.';

export function isUsaplVegasEligibleTeamsTableError(error) {
  const msg = String(error?.message || error || '');
  return /usapl_vegas_eligible_teams|could not find the table|schema cache/i.test(msg);
}

/** Capitalizes each word's first letter; keeps contractions like "Drew's" / "Raq'd" lowercase. */
export function formatUsaplTeamName(raw) {
  return String(raw || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const capped = word.charAt(0).toUpperCase() + word.slice(1);
      return capped.replace(/'([A-Za-z]{1,2})$/, (_, tail) => `'${tail.toLowerCase()}`);
    })
    .join(' ');
}

export function rowToVegasEligibleTeam(row) {
  if (!row) return null;
  return {
    id: row.id,
    year: Number(row.year) || USAPL_VEGAS_CUP.year,
    teamName: formatUsaplTeamName(row.team_name),
    teamKey: row.team_key || normalizeUsaplTeamKey(row.team_name),
    notes: String(row.notes || '').trim(),
    updatedAt: row.updated_at || '',
  };
}

export async function listUsaplVegasEligibleTeams(year = USAPL_VEGAS_CUP.year) {
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('tenant_id', USAPL_TENANT_ID)
    .eq('year', year)
    .order('team_name', { ascending: true });
  if (error) throw error;
  return (data || []).map(rowToVegasEligibleTeam);
}

export async function addUsaplVegasEligibleTeam(teamName, {
  year = USAPL_VEGAS_CUP.year,
  notes = '',
} = {}) {
  const name = String(teamName || '').trim();
  if (!name) throw new Error('Team name is required.');
  const { data, error } = await supabase
    .from(TABLE)
    .upsert({
      tenant_id: USAPL_TENANT_ID,
      year,
      team_name: name,
      team_key: normalizeUsaplTeamKey(name),
      notes: String(notes || '').trim(),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'tenant_id,year,team_key' })
    .select('*')
    .single();
  if (error) {
    if (isUsaplVegasEligibleTeamsTableError(error)) throw new Error(USAPL_VEGAS_ELIGIBLE_TEAMS_SQL);
    throw error;
  }
  return rowToVegasEligibleTeam(data);
}

export async function removeUsaplVegasEligibleTeam(teamName, year = USAPL_VEGAS_CUP.year) {
  const key = normalizeUsaplTeamKey(teamName);
  if (!key) return;
  const { error } = await supabase
    .from(TABLE)
    .delete()
    .eq('tenant_id', USAPL_TENANT_ID)
    .eq('year', year)
    .eq('team_key', key);
  if (error) {
    if (isUsaplVegasEligibleTeamsTableError(error)) throw new Error(USAPL_VEGAS_ELIGIBLE_TEAMS_SQL);
    throw error;
  }
}
