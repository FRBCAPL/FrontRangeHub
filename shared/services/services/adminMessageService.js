import { supabase } from '@shared/config/supabase.js';

const SQL_HINT = 'Run FrontEnd/supabase-migrations/admin-messages-2026-12.sql in the Supabase SQL editor.';

function needsSql(error) {
  const msg = String(error?.message || error || '');
  return /could not find the function|schema cache|does not exist|admin_messages/i.test(msg);
}

function fail(error) {
  if (needsSql(error)) {
    return { success: false, error: SQL_HINT };
  }
  return { success: false, error: error?.message || 'Request failed' };
}

export function mapAdminMessage(row) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    subject: row.subject || '',
    message: row.message || '',
    from: row.from_name || '',
    fromEmail: row.from_email || '',
    type: row.type || '',
    status: row.status || 'new',
    priority: row.priority || 'medium',
    adminNotes: row.admin_notes || '',
    repliedBy: row.replied_by || '',
    repliedAt: row.replied_at || null,
    resolvedAt: row.resolved_at || null,
    createdAt: row.created_at || null
  };
}

export async function sendAdminMessage({ subject, message, from, fromEmail, type }) {
  try {
    const { data, error } = await supabase.rpc('send_admin_message', {
      p_subject: subject,
      p_message: message,
      p_from: from || '',
      p_from_email: fromEmail || '',
      p_type: type || 'ladder_admin_message'
    });
    if (error) return fail(error);
    if (data && data.success === false) {
      return { success: false, error: data.error || 'Failed to send message' };
    }
    return { success: true, messageId: data?.messageId || null };
  } catch (error) {
    return fail(error);
  }
}

export async function listAdminMessages({ status = '', type = '', priority = '', limit = 50 } = {}) {
  try {
    const { data, error } = await supabase.rpc('list_admin_messages', {
      p_status: status || null,
      p_type: type || null,
      p_priority: priority || null,
      p_limit: limit
    });
    if (error) return fail(error);
    if (data && data.success === false) {
      return { success: false, error: data.error || 'Could not load messages' };
    }
    const rows = Array.isArray(data?.messages) ? data.messages : [];
    return { success: true, messages: rows.map(mapAdminMessage) };
  } catch (error) {
    return fail(error);
  }
}

export async function getAdminMessageStats() {
  try {
    const { data, error } = await supabase.rpc('admin_message_stats');
    if (error) return fail(error);
    if (data && data.success === false) {
      return { success: false, error: data.error || 'Could not load message stats' };
    }
    return { success: true, stats: data?.stats || {} };
  } catch (error) {
    return fail(error);
  }
}

export async function updateAdminMessage(messageId, action, { adminNotes = '', repliedBy = 'Admin' } = {}) {
  try {
    const { data, error } = await supabase.rpc('update_admin_message', {
      p_message_id: messageId,
      p_action: action,
      p_notes: adminNotes || null,
      p_replied_by: repliedBy || null
    });
    if (error) return fail(error);
    if (data && data.success === false) {
      return { success: false, error: data.error || 'Could not update message' };
    }
    return { success: true };
  } catch (error) {
    return fail(error);
  }
}
