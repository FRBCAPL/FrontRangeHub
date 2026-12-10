/**
 * Play Pool admin inbox — messages sent from the beta “Message admin” form.
 * Same atlasbackend AdminMessage collection as Ladder Contact Admin.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { BACKEND_URL } from '@shared/config/config.js';
import { supabase } from '@shared/config/supabase.js';
import styles from './PlayPoolAdmin.module.css';
import useBackClose from '@shared/hooks/useBackClose.js';

const TYPE = 'play_pool_feedback';

/** Prefer live Supabase session (auto-refreshed); fall back to stored hub JWT. */
async function authHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  try {
    const { data } = await supabase.auth.getSession();
    const access = data?.session?.access_token;
    if (access) {
      headers.Authorization = `Bearer ${access}`;
      return headers;
    }
  } catch {
    /* use stored token */
  }
  const token = localStorage.getItem('authToken') || localStorage.getItem('userToken') || '';
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

function formatWhen(value) {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString();
  } catch {
    return String(value);
  }
}

function statusClass(status) {
  if (status === 'new') return styles.msgStatusNew;
  if (status === 'read') return styles.msgStatusRead;
  if (status === 'replied') return styles.msgStatusReplied;
  return styles.msgStatusResolved;
}

export default function PlayPoolAdminMessages() {
  const [messages, setMessages] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [adminNotes, setAdminNotes] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({ type: TYPE, limit: '80' });
      if (statusFilter) qs.set('status', statusFilter);
      const res = await fetch(`${BACKEND_URL}/api/ladder/admin-messages?${qs}`, {
        headers: await authHeaders()
      });
      if (!res.ok) {
        let detail = `Could not load messages (${res.status})`;
        try {
          const body = await res.json();
          detail = body.message || body.error || detail;
        } catch {
          /* ignore */
        }
        throw new Error(detail);
      }
      const data = await res.json();
      setMessages(Array.isArray(data.messages) ? data.messages : []);
    } catch (err) {
      setMessages([]);
      setError(err?.message || 'Could not load Play Pool messages.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const runAction = async (messageId, action, extra = {}) => {
    setActionBusy(true);
    setError('');
    try {
      const res = await fetch(`${BACKEND_URL}/api/ladder/admin-messages/${messageId}/${action}`, {
        method: 'PUT',
        headers: await authHeaders(),
        body: JSON.stringify(extra)
      });
      if (!res.ok) {
        let detail = `Update failed (${res.status})`;
        try {
          const body = await res.json();
          detail = body.message || body.error || detail;
        } catch {
          /* ignore */
        }
        throw new Error(detail);
      }
      setSelected(null);
      setAdminNotes('');
      await load();
    } catch (err) {
      setError(err?.message || 'Could not update message.');
    } finally {
      setActionBusy(false);
    }
  };

  const openMessage = async (msg) => {
    setSelected(msg);
    setAdminNotes(msg.adminNotes || '');
    if (msg.status === 'new' && msg._id) {
      try {
        await fetch(`${BACKEND_URL}/api/ladder/admin-messages/${msg._id}/read`, {
          method: 'PUT',
          headers: await authHeaders(),
          body: '{}'
        });
        setMessages((prev) => prev.map((m) => (
          m._id === msg._id ? { ...m, status: 'read' } : m
        )));
        setSelected((cur) => (cur && cur._id === msg._id ? { ...cur, status: 'read' } : cur));
      } catch {
        /* listing still works if mark-read fails */
      }
    }
  };

  const newCount = messages.filter((m) => m.status === 'new').length;

  useBackClose(Boolean(selected), () => setSelected(null));

  return (
    <div className={styles.panel}>
      <h2>Messages</h2>
      <p className={styles.hint}>
        Notes from Play Pool players (beta “Message admin”). Same inbox store as Ladder admin messages;
        filtered to Play Pool only.
      </p>

      <div className={styles.msgToolbar}>
        <label className={styles.msgFilter}>
          Status
          <select
            className={styles.select}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All</option>
            <option value="new">New</option>
            <option value="read">Read</option>
            <option value="replied">Replied</option>
            <option value="resolved">Resolved</option>
          </select>
        </label>
        <button type="button" className={styles.btnGhost} onClick={load} disabled={loading}>
          Refresh
        </button>
        {newCount > 0 ? (
          <span className={styles.msgNewBadge}>{newCount} new</span>
        ) : null}
      </div>

      {error ? <p className={styles.msgError}>{error}</p> : null}

      {loading ? (
        <p className={styles.hint}>Loading…</p>
      ) : messages.length === 0 ? (
        <p className={styles.hint}>No Play Pool messages yet.</p>
      ) : (
        <ul className={styles.msgList}>
          {messages.map((msg) => (
            <li key={msg._id}>
              <button
                type="button"
                className={styles.msgRow}
                onClick={() => openMessage(msg)}
              >
                <div className={styles.msgRowTop}>
                  <strong>{msg.subject || '(no subject)'}</strong>
                  <span className={`${styles.msgStatus} ${statusClass(msg.status)}`}>
                    {msg.status || '—'}
                  </span>
                </div>
                <div className={styles.msgMeta}>
                  {msg.from || 'Unknown'} · {msg.fromEmail || '—'}
                </div>
                <div className={styles.msgPreview}>
                  {(msg.message || '').length > 140
                    ? `${msg.message.slice(0, 140)}…`
                    : (msg.message || '')}
                </div>
                <div className={styles.msgWhen}>{formatWhen(msg.createdAt)}</div>
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected ? (
        <div
          className={styles.msgDetailBackdrop}
          role="presentation"
          onClick={() => setSelected(null)}
        >
          <div
            className={styles.msgDetail}
            role="dialog"
            aria-modal="true"
            aria-label="Message detail"
            onClick={(e) => e.stopPropagation()}
          >
            <header className={styles.msgDetailHead}>
              <h3>{selected.subject}</h3>
              <button type="button" className={styles.btnGhost} onClick={() => setSelected(null)}>
                Close
              </button>
            </header>
            <p className={styles.msgMeta}>
              From {selected.from} ({selected.fromEmail}) · {formatWhen(selected.createdAt)}
            </p>
            <pre className={styles.msgBody}>{selected.message}</pre>

            <label className={styles.msgNotes}>
              Admin notes
              <textarea
                className={styles.textarea}
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value.slice(0, 1000))}
                rows={3}
                maxLength={1000}
                placeholder="Optional notes…"
              />
            </label>

            <div className={styles.actions}>
              {selected.status === 'new' ? (
                <button
                  type="button"
                  className={styles.btnGhost}
                  disabled={actionBusy}
                  onClick={() => runAction(selected._id, 'read')}
                >
                  Mark read
                </button>
              ) : null}
              <button
                type="button"
                className={styles.btn}
                disabled={actionBusy}
                onClick={() => runAction(selected._id, 'replied', {
                  repliedBy: 'Admin',
                  adminNotes
                })}
              >
                Mark replied
              </button>
              <button
                type="button"
                className={styles.btnGhost}
                disabled={actionBusy}
                onClick={() => runAction(selected._id, 'resolved', { adminNotes })}
              >
                Resolve
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
