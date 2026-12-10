import { supabase } from '@shared/config/supabase.js';
import { USAPL_TENANT_ID } from '../data/usaplConstants.js';
import { USAPL_VEGAS_CUP } from '../data/usaplVegasCup.js';

const TABLE = 'usapl_fargo_sessions';

export const USAPL_FARGO_SESSIONS_SQL =
  'Run supabase-migrations/usapl-fargo-sessions-2026-12.sql in the Supabase SQL editor, then refresh.';

function tableError(error) {
  const msg = String(error?.message || error || '');
  return /usapl_fargo_sessions|could not find the table|schema cache/i.test(msg)
    ? new Error(USAPL_FARGO_SESSIONS_SQL)
    : error;
}

function rowToSession(row) {
  return {
    id: row.id,
    number: Number(row.session_number),
    label: row.label || `Session ${row.session_number}`,
    eightDivisionId: row.eight_division_id || '',
    tenDivisionId: row.ten_division_id || '',
    teams: Array.isArray(row.teams) ? row.teams : [],
    savedAt: row.saved_at || '',
  };
}

export async function listUsaplFargoSessions(year = USAPL_VEGAS_CUP.year) {
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('tenant_id', USAPL_TENANT_ID)
    .eq('year', year)
    .order('session_number', { ascending: false });
  if (error) throw tableError(error);
  return (data || []).map(rowToSession);
}

export async function saveUsaplFargoSession({ number, label, eightDivisionId, tenDivisionId, teams }, year = USAPL_VEGAS_CUP.year) {
  const { data, error } = await supabase
    .from(TABLE)
    .upsert({
      tenant_id: USAPL_TENANT_ID,
      year,
      session_number: number,
      label: label || `Session ${number}`,
      eight_division_id: eightDivisionId || null,
      ten_division_id: tenDivisionId || null,
      teams: teams || [],
      saved_at: new Date().toISOString(),
    }, { onConflict: 'tenant_id,year,session_number' })
    .select('*')
    .single();
  if (error) throw tableError(error);
  return rowToSession(data);
}

export async function deleteUsaplFargoSession(number, year = USAPL_VEGAS_CUP.year) {
  const { error } = await supabase
    .from(TABLE)
    .delete()
    .eq('tenant_id', USAPL_TENANT_ID)
    .eq('year', year)
    .eq('session_number', number);
  if (error) throw tableError(error);
}
