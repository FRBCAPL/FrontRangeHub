import { supabase } from '@shared/config/supabase.js';

function asResult(data, error) {
  if (error) return { success: false, error: error.message || 'Credit request failed' };
  if (data && data.success === false) return { success: false, error: data.error || 'Credit request failed', credits: data.credits };
  return data || { success: false, error: 'Credit request failed' };
}

export async function getMyCredits() {
  const { data, error } = await supabase.rpc('ladder_my_credits');
  return asResult(data, error);
}

export async function useCredits(amount, description, type) {
  const { data, error } = await supabase.rpc('ladder_use_credits', {
    p_amount: amount,
    p_description: description || 'Ladder credit payment',
    p_type: type || 'match_fee'
  });
  return asResult(data, error);
}

export async function recordLadderPayment(payment) {
  const { data, error } = await supabase.rpc('ladder_record_payment', {
    p_amount: payment.amount,
    p_payment_method: payment.paymentMethod || 'other',
    p_description: payment.description || 'Ladder payment',
    p_type: payment.type || 'other',
    p_notes: payment.notes || null,
    p_status: payment.status || 'pending_verification',
    p_match_id: payment.matchId || null,
    p_tournament_registration_id: payment.tournamentRegistrationId || null
  });
  return asResult(data, error);
}

export async function listPendingLadderPayments() {
  const { data, error } = await supabase.rpc('ladder_admin_pending_payments');
  return asResult(data, error);
}

export async function verifyLadderPayment(paymentId, verified, notes) {
  const { data, error } = await supabase.rpc('ladder_admin_verify_payment', {
    p_id: paymentId,
    p_verified: verified,
    p_notes: notes || null
  });
  return asResult(data, error);
}
