import React, { useCallback, useEffect, useState } from 'react';
import { approveOperator, listPendingOperators, rejectOperator } from '../../services/duezyAdminService.js';

const shortDate = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—');

/** League-operator signups waiting for approval — after approve they use new Duezy. */
export default function DuezyAdminPendingOperators({ onChanged = null, onCount = null }) {
  const [operators, setOperators] = useState(undefined);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const load = useCallback(() => {
    setError('');
    listPendingOperators()
      .then((rows) => {
        const list = Array.isArray(rows) ? rows : [];
        setOperators(list);
        if (onCount) onCount(list.length);
      })
      .catch((e) => {
        setOperators([]);
        if (onCount) onCount(0);
        const msg = e?.message || 'Could not load pending operators.';
        // Backend not deployed yet — don't look like the whole admin page crashed.
        if (/not found|404|Deploy the latest atlasbackend/i.test(msg)) {
          setError('Operator approvals need a backend update. Deploy atlasbackend, then refresh.');
        } else {
          setError(msg);
        }
      });
  }, [onCount]);

  useEffect(() => { load(); }, [load]);

  const approve = async (op) => {
    if (!window.confirm(`Approve ${op.email}? They’ll use the new Duezy app.`)) return;
    setBusyId(op.id);
    setError('');
    try {
      await approveOperator(op.id);
      setOperators((prev) => {
        const next = (prev || []).filter((row) => row.id !== op.id);
        if (onCount) onCount(next.length);
        return next;
      });
      if (onChanged) onChanged();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId('');
    }
  };

  const reject = async (op) => {
    const reason = window.prompt(`Reject ${op.email}? Optional reason:`, '') ?? null;
    if (reason === null) return;
    setBusyId(op.id);
    setError('');
    try {
      await rejectOperator(op.id, reason.trim());
      setOperators((prev) => {
        const next = (prev || []).filter((row) => row.id !== op.id);
        if (onCount) onCount(next.length);
        return next;
      });
      if (onChanged) onChanged();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId('');
    }
  };

  if (operators === undefined) {
    return (
      <section className="dz-panel dz-stack">
        <h2 className="dz-h3">League operators to approve</h2>
        <p className="dz-muted dz-small">Loading pending signups…</p>
      </section>
    );
  }

  return (
    <section className={`dz-panel dz-stack${operators.length ? ' dz-admin-pending' : ''}`}>
      <div className="dz-row dz-row--wrap">
        <div>
          <h2 className="dz-h3">League operators to approve</h2>
          <p className="dz-small dz-muted" style={{ margin: '4px 0 0' }}>
            Waiting for access. After you approve, they get an email to open the new Duezy app and sign in.
          </p>
        </div>
        {operators.length ? (
          <span className="dz-admin-badge is-grace">{operators.length} pending</span>
        ) : null}
      </div>

      {error ? <p className="dz-error" role="alert">{error}</p> : null}

      {!operators.length ? (
        <p className="dz-muted dz-small">No operator accounts waiting.</p>
      ) : (
        <ul className="dz-admin-pending-list">
          {operators.map((op) => (
            <li key={op.id}>
              <div className="dz-admin-pending-info">
                <strong>{op.name || 'No name'}</strong>
                <span>{op.email}</span>
                <small>
                  {op.organization_name || 'No organization'}
                  {op.phone ? ` · ${op.phone}` : ''}
                  {' · '}signed up {shortDate(op.created_at)}
                </small>
              </div>
              <div className="dz-admin-pending-actions">
                <button
                  type="button"
                  className="dz-btn dz-btn--primary dz-btn--sm"
                  disabled={busyId === op.id}
                  onClick={() => approve(op)}
                >
                  {busyId === op.id ? 'Working…' : 'Approve'}
                </button>
                <button
                  type="button"
                  className="dz-btn dz-btn--ghost dz-btn--sm"
                  disabled={busyId === op.id}
                  onClick={() => reject(op)}
                >
                  Reject
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
