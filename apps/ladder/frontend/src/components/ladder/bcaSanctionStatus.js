import { supabase } from '@shared/config/supabase.js';
import { supabaseDataService } from '@shared/services/services/supabaseDataService.js';
import { ladderSanctionFieldsFromProfile } from './ladderSanctionDisplay.js';

/**
 * Sanction flag for the BCA pay screen.
 * Reads the live ladder profile. Does not read or change the payment record.
 */
export async function getLiveBcaSanctionStatus(email) {
  const userResult = await supabaseDataService.getUserByEmail(email);
  if (!userResult.success || !userResult.data?.id) return null;

  const { data, error } = await supabase
    .from('ladder_profiles')
    .select('sanctioned, sanction_year, is_active')
    .eq('user_id', userResult.data.id);

  if (error) throw error;

  const rows = data || [];
  const profile = rows.find((row) => row.is_active && ladderSanctionFieldsFromProfile(row).sanctioned)
    || rows.find((row) => row.is_active)
    || rows[0]
    || null;

  const fields = ladderSanctionFieldsFromProfile(profile);
  const user = userResult.data;
  const name = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();

  return {
    player: {
      name,
      email: user.email || email,
      sanctioned: fields.sanctioned,
      sanctionYear: fields.sanctionYear
    },
    payment: null
  };
}
