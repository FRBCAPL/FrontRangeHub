import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listOperatorFollowUp, resendOperatorInvite } from '../../services/duezyAdminService.js';
import { shortDateTime } from '../../utils/duezyAdminStats.js';
import { DUEZY_PATH } from '../../data/duezyOptions.js';

const STATUS = {
  not_signed_in: { label: 'Not signed in', tone: 'is-locked' },
  signed_in_no_league: { label: 'Signed in · no league yet', tone: 'is-grace' },
  using_duezy: { label: 'Using Duezy', tone: 'is-active' },
};

function backendHint(msg) {
  if (/not found|404|Deploy the latest atlasbackend/i.test(msg)) {
    return 'Follow-up needs a backend update. Deploy atlasbackend, then refresh.';
  }
  return msg;
}

/** Recently approved operators: who never opened Duezy, who signed in, who created a league. */
export default function DuezyAdminFollowUp({ refreshKey = 0, onCount = null }) {
  const [operators, setOperators] = useState(undefined);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(() => {
    setError('');
    listOperatorFollowUp()
      .then((rows) => {
        const list = Array.isArray(rows) ? rows : [];
        setOperators(list);
        if (onCount) onCount(list.filter((op) => op.status !== 'using_duezy').length);
      })
      .catch((e) => {
        setOperators([]);
        if (onCount) onCount(0);
        setError(backendHint(e?.message || 'Could not load follow-up.'));
      });
  }, [onCount]);

  useEffect(() => { load(); }, [load, refreshKey]);

  const resend = async (op) => {
    if (!window.confirm(`Resend the Duezy invite to ${op.email}?`)) return;
    setBusyId(op.id);
    setError('');
    setNotice('');
    try {
      await resendOperatorInvite(op.id);
      setNotice(`Duezy invite sent to ${op.email}.`);
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId('');
    }
  };

  if (operators === undefined) {
    return (
      <section className="dz-panel dz-stack">
        <h2 className="dz-h3">Approved · waiting to start</h2>
        <p className="dz-muted dz-small">Checking who has opened Duezy…</p>
      </section>
    );
  }

  const waiting = operators.filter((op) => op.status !== 'using_duezy');

  return (
    <section className={`dz-panel dz-stack${waiting.length ? ' dz-admin-followup' : ''}`}>
      <div className="dz-row dz-row--wrap">
        <div>
          <h2 className="dz-h3">Approved · waiting to start</h2>
          <p className="dz-small dz-muted" style={{ margin: '4px 0 0' }}>
            Last 90 days. “Not signed in” means that email has never signed in on this site.
            Last sign-in is any sign-in with that email, not only Duezy.
          </p>
        </div>
        {waiting.length ? <span className="dz-admin-badge is-locked">{waiting.length} need a nudge</span> : null}
      </div>

      {error ? <p className="dz-error" role="alert">{error}</p> : null}
      {notice ? <p className="dz-small" role="status">{notice}</p> : null}

      {!operators.length ? (
        <p className="dz-muted dz-small">No recent approvals to follow up.</p>
      ) : (
        <ul className="dz-admin-pending-list">
          {operators.map((op) => {
            const st = STATUS[op.status] || STATUS.not_signed_in;
            return (
              <li key={op.id}>
                <div className="dz-admin-pending-info">
                  <strong>{op.name || op.email}</strong>
                  <span>{op.email}</span>
                  <small>
                    approved {shortDateTime(op.approved_at, true)}
                    {op.approval_email_sent_at ? ` · email ${shortDateTime(op.approval_email_sent_at, true)}` : ' · email not recorded'}
                    {op.last_sign_in_at ? ` · last sign-in ${shortDateTime(op.last_sign_in_at, true)}` : ' · never signed in'}
                    {op.leagues ? ` · ${op.leagues} league${op.leagues === 1 ? '' : 's'}` : ''}
                  </small>
                  <span className={`dz-admin-badge ${st.tone}`}>{st.label}</span>
                </div>
                <div className="dz-admin-pending-actions">
                  {op.owner_id ? (
                    <Link to={`${DUEZY_PATH}/admin/account/${op.owner_id}`} className="dz-btn dz-btn--ghost dz-btn--sm">
                      Open account
                    </Link>
                  ) : null}
                  {op.status !== 'using_duezy' ? (
                    <button
                      type="button"
                      className="dz-btn dz-btn--primary dz-btn--sm"
                      disabled={busyId === op.id}
                      onClick={() => resend(op)}
                    >
                      {busyId === op.id ? 'Sending…' : 'Resend Duezy email'}
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
