import { supabase } from '@shared/config/supabase.js';

const SQL_HINT = 'Run FrontEnd/supabase-migrations/ladder-reschedule-2026-12.sql in Supabase, then try again.';

function asError(error, fallback) {
  const message = error?.message || error?.error || fallback;
  if (
    error?.code === 'PGRST202' ||
    /request_match_reschedule|list_my_reschedule_requests|respond_match_reschedule|schema cache/i.test(message)
  ) {
    return SQL_HINT;
  }
  return message || fallback;
}

function mapRequest(row) {
  if (!row) return null;
  return {
    _id: row.id,
    matchId: row.matchId,
    status: row.status,
    role: row.role,
    reason: row.reason,
    currentDate: row.currentDate,
    proposedDates: Array.isArray(row.proposedDates) ? row.proposedDates : [],
    proposedTimes: row.proposedTimes || {},
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
    rescheduleCount: row.rescheduleCount || 0,
    requestedBy: {
      firstName: row.requestedBy?.firstName || 'Opponent',
      lastName: row.requestedBy?.lastName || ''
    }
  };
}

export function formatRescheduleDay(value) {
  const day = String(value || '').slice(0, 10);
  const [year, month, date] = day.split('-').map(Number);
  if (!year || !month || !date) return 'Date pending';
  return new Date(year, month - 1, date).toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
}

export async function requestMatchReschedule({ matchId, proposedDates, proposedTimes, reason }) {
  const { data, error } = await supabase.rpc('request_match_reschedule', {
    p_match_id: matchId,
    p_proposed_dates: proposedDates,
    p_proposed_times: proposedTimes || {},
    p_reason: reason
  });
  if (error) return { success: false, error: asError(error, 'Could not send the reschedule.') };
  if (data?.success === false) return { success: false, error: data.error || 'Could not send the reschedule.' };
  return { success: true, id: data?.id };
}

export async function listMyRescheduleRequests() {
  const { data, error } = await supabase.rpc('list_my_reschedule_requests');
  if (error) return { success: false, requests: [], error: asError(error, 'Could not load reschedule requests.') };
  if (data?.success === false) {
    return { success: false, requests: [], error: data.error || 'Could not load reschedule requests.' };
  }
  let rows = data?.requests;
  if (typeof rows === 'string') {
    try { rows = JSON.parse(rows); } catch { rows = []; }
  }
  if (!Array.isArray(rows)) rows = [];
  return { success: true, requests: rows.map(mapRequest).filter(Boolean) };
}

export async function respondToReschedule({
  requestId,
  action,
  selectedDate,
  selectedTime,
  responseNote,
  counterDates,
  counterTimes,
  counterReason
}) {
  const { data, error } = await supabase.rpc('respond_match_reschedule', {
    p_request_id: requestId,
    p_action: action,
    p_selected_date: selectedDate || null,
    p_selected_time: selectedTime || null,
    p_response_note: responseNote || null,
    p_counter_dates: counterDates || [],
    p_counter_times: counterTimes || {},
    p_counter_reason: counterReason || null
  });
  if (error) return { success: false, error: asError(error, 'Could not reply to the reschedule.') };
  if (data?.success === false) return { success: false, error: data.error || 'Could not reply to the reschedule.' };
  return { success: true, ...data };
}
