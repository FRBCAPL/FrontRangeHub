import { supabase } from '@shared/config/supabase.js';
import { parseFargoTeamRosters } from '../data/usaplFargoRosterImport.js';
import { USAPL_FARGO_LEAGUE_ID } from '../data/usaplPublicReports.js';

const FUNCTION_NAME = 'usapl-fargo-rosters';

export const USAPL_FARGO_FUNCTION_HINT =
  'Deploy the FargoRate import function once: supabase functions deploy usapl-fargo-rosters';

function isMissingFunction(error) {
  const msg = String(error?.message || error || '');
  return /not found|404|failed to send a request|functionsfetcherror/i.test(msg);
}

/** FargoRate's division dropdown for the league: [{ id, name }]. */
export async function fetchFargoLeagueDivisions(leagueId = USAPL_FARGO_LEAGUE_ID) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.functions.invoke(FUNCTION_NAME, {
    body: { action: 'divisions', leagueId },
  });
  if (error) {
    throw new Error(isMissingFunction(error) ? USAPL_FARGO_FUNCTION_HINT : (error.message || 'Could not load FargoRate divisions.'));
  }
  if (data?.error) throw new Error(data.error);
  if (!Array.isArray(data?.divisions)) {
    throw new Error(`Redeploy the FargoRate function to load divisions: supabase functions deploy ${FUNCTION_NAME}`);
  }
  return data.divisions;
}

/**
 * Fetches FargoRate "Player Standings by Team" for the given division IDs.
 * Returns { [divisionId]: { teams, error? } }.
 */
export async function fetchFargoTeamRosters(divisionIds) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.functions.invoke(FUNCTION_NAME, {
    body: { divisionIds },
  });
  if (error) {
    throw new Error(isMissingFunction(error) ? USAPL_FARGO_FUNCTION_HINT : (error.message || 'FargoRate import failed.'));
  }
  if (data?.error) throw new Error(data.error);
  const out = {};
  (data?.reports || []).forEach((r) => {
    out[r.divisionId] = r.error
      ? { teams: [], error: r.error }
      : { teams: parseFargoTeamRosters(r.html) };
  });
  return out;
}
