import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { listAccounts } from '../../services/duezyAdminService.js';
import { PHASES, filterAccounts, summarizeAccounts } from '../../utils/duezyAdminStats.js';
import { money } from '../../utils/duezyMath.js';
import { DUEZY_PATH } from '../../data/duezyOptions.js';
import DuezySectionTabs from './DuezySectionTabs.jsx';
import DuezyAdminAccountsTable from './DuezyAdminAccountsTable.jsx';
import DuezyAdminPendingOperators from './DuezyAdminPendingOperators.jsx';
import DuezyAdminFollowUp from './DuezyAdminFollowUp.jsx';

const TABS = ['overview', 'approvals', 'followup', 'accounts'];

function Stat({ label, value, hint, tone = '' }) {
  return (
    <div className={`dz-admin-stat ${tone}`}>
      <small>{label}</small>
      <strong>{value}</strong>
      {hint ? <span>{hint}</span> : null}
    </div>
  );
}

/** Owner admin home, split into Overview / Approvals / Follow-up / Accounts. */
export default function DuezyAdminPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.includes(params.get('tab')) ? params.get('tab') : 'overview';
  const [accounts, setAccounts] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [phase, setPhase] = useState('');
  const [followKey, setFollowKey] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [waitingCount, setWaitingCount] = useState(0);

  const setTab = (id) => setParams(id === 'overview' ? {} : { tab: id }, { replace: true });
  const onPendingCount = useCallback((n) => setPendingCount(n), []);
  const onWaitingCount = useCallback((n) => setWaitingCount(n), []);

  useEffect(() => {
    listAccounts().then(setAccounts).catch((e) => setError(e.message));
  }, []);

  const stats = useMemo(() => summarizeAccounts(accounts || []), [accounts]);
  const shown = useMemo(() => filterAccounts(accounts || [], { query, phase }), [accounts, query, phase]);

  if (!accounts && !error) return <p className="dz-muted dz-center">Loading accounts…</p>;

  return (
    <div className="dz-stack dz-stack--lg dz-admin-page">
      <div className="dz-row">
        <div>
          <span className="dz-eyebrow">Duezy admin</span>
          <h1 className="dz-h1">Admin</h1>
        </div>
        <Link to={DUEZY_PATH} className="dz-btn dz-btn--ghost dz-btn--sm">My leagues</Link>
      </div>

      <DuezySectionTabs
        label="Admin sections"
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'approvals', label: 'Approvals', count: pendingCount, tone: 'bad' },
          { id: 'followup', label: 'Follow-up', count: waitingCount, tone: 'bad' },
          { id: 'accounts', label: 'Accounts', count: stats.total || undefined },
        ]}
      />

      {/* Keep these mounted so tab badges stay current even when another section is open. */}
      <div hidden={tab !== 'approvals'}>
        <DuezyAdminPendingOperators
          onCount={onPendingCount}
          onChanged={() => setFollowKey((n) => n + 1)}
        />
      </div>
      <div hidden={tab !== 'followup'}>
        <DuezyAdminFollowUp refreshKey={followKey} onCount={onWaitingCount} />
      </div>

      {tab === 'overview' ? (
        error ? (
          <div className="dz-card dz-stack">
            <p className="dz-error" role="alert">{error}</p>
            <Link to={DUEZY_PATH} className="dz-link dz-small">Back to my leagues</Link>
          </div>
        ) : (
          <>
            <section className="dz-admin-stats">
              <Stat label="Monthly revenue" value={money(stats.mrr)} hint={`${money(stats.arr)} a year · list price`} tone="is-good" />
              <Stat label="Paying" value={stats.counts.active} hint={stats.counts.grace ? `${stats.counts.grace} payment failed` : 'accounts'} />
              <Stat
                label="On trial"
                value={stats.counts.trial + stats.counts.trial_plan}
                hint={`${stats.counts.trial_plan} chose a plan${stats.upcomingMrr ? ` (${money(stats.upcomingMrr)}/mo)` : ''}`}
              />
              <Stat label="Trials ending ≤ 7 days" value={stats.trialsEndingSoon} hint="no plan yet" tone={stats.trialsEndingSoon ? 'is-warn' : ''} />
              <Stat label="Free (comp)" value={stats.counts.comp} />
              <Stat label="Locked" value={stats.counts.locked} hint="trial ended, no plan" tone={stats.counts.locked ? 'is-bad' : ''} />
            </section>
            {(pendingCount || waitingCount) ? (
              <section className="dz-panel dz-stack">
                <h2 className="dz-h3">Needs you</h2>
                {pendingCount ? (
                  <button type="button" className="dz-link" onClick={() => setTab('approvals')}>
                    {pendingCount} operator {pendingCount === 1 ? 'account' : 'accounts'} to approve ›
                  </button>
                ) : null}
                {waitingCount ? (
                  <button type="button" className="dz-link" onClick={() => setTab('followup')}>
                    {waitingCount} approved {waitingCount === 1 ? 'user has' : 'users have'} not started Duezy ›
                  </button>
                ) : null}
              </section>
            ) : (
              <p className="dz-muted dz-small">No approvals or follow-ups waiting.</p>
            )}
          </>
        )
      ) : null}

      {tab === 'accounts' ? (
        error ? (
          <div className="dz-card dz-stack">
            <p className="dz-error" role="alert">{error}</p>
          </div>
        ) : (
          <section className="dz-panel dz-stack">
            <div className="dz-admin-filters">
              <input type="search" placeholder="Search email or name" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search accounts" />
              <select value={phase} onChange={(e) => setPhase(e.target.value)} aria-label="Filter by status">
                <option value="">All statuses ({stats.total})</option>
                {PHASES.map((p) => <option key={p.id} value={p.id}>{p.label} ({stats.counts[p.id] || 0})</option>)}
              </select>
            </div>
            <DuezyAdminAccountsTable accounts={shown} />
          </section>
        )
      ) : null}
    </div>
  );
}
