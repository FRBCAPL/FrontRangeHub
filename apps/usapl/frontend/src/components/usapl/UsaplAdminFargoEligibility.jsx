import React, { useMemo, useState } from 'react';
import { normalizeUsaplTeamKey } from '../../data/usaplVegasSeeds.js';
import { USAPL_VEGAS_MIN_WEEKS, fargoRowsToPlayers, fargoTeamKey } from '../../data/usaplFargoRosterImport.js';
import { computeVegasEligibility } from '../../data/usaplFargoSessions.js';
import UsaplAdminFargoTeamCard from './UsaplAdminFargoTeamCard.jsx';
import UsaplVegasRosterModal from './UsaplVegasRosterModal.jsx';
import UsaplAdminFargoRosterCompareModal from './UsaplAdminFargoRosterCompareModal.jsx';

/** Step 2: eligibility from all saved sessions, saved per team as Vegas Cup rosters. */
export default function UsaplAdminFargoEligibility({ sessionsState, rosters, siteTeams }) {
  const { sessions, saved } = sessionsState;
  const [message, setMessage] = useState('');
  const [savingAll, setSavingAll] = useState(false);
  const [view, setView] = useState('summary');
  const [teamFilter, setTeamFilter] = useState('');
  const [search, setSearch] = useState('');
  const [openTeam, setOpenTeam] = useState('');
  const [editing, setEditing] = useState(false);
  const closeRoster = () => {
    setOpenTeam('');
    setEditing(false);
  };

  const missing = sessions.filter((s) => (s.eight || s.ten) && !s.saved);
  const result = useMemo(() => computeVegasEligibility(saved), [saved]);

  const teams = useMemo(() => result.teams.map((t) => {
    const siteName = siteTeams.get(fargoTeamKey(t.team)) || '';
    return {
      fargoName: t.team,
      siteName,
      rows: t.rows,
      existing: siteName ? rosters.byKey.get(normalizeUsaplTeamKey(siteName)) || null : null,
    };
  }), [result, siteTeams, rosters.byKey]);

  const query = search.trim().toLowerCase();
  const shown = teams
    .filter((t) => (
      (!teamFilter || t.fargoName === teamFilter)
      && (!query || t.rows.some((r) => r.name.toLowerCase().includes(query)))
    ))
    .sort((a, b) => Number(!a.siteName) - Number(!b.siteName));

  const openCard = openTeam ? teams.find((t) => t.siteName === openTeam) || null : null;

  const saveable = teams.filter((t) => t.siteName && t.rows.some((r) => r.qualifies));

  const save = (team) => rosters.saveRoster({
    teamName: team.siteName,
    players: fargoRowsToPlayers(team.rows.filter((r) => r.qualifies)),
    notes: team.existing?.notes || '',
  });

  const saveOne = async (team) => {
    const count = team.rows.filter((r) => r.qualifies).length;
    if (team.existing && !window.confirm(`Replace ${team.siteName}'s posted roster (${team.existing.players.length} players) with ${count} eligible players?`)) return;
    setMessage('');
    try {
      await save(team);
      setMessage(`Saved ${team.siteName}'s roster.`);
    } catch (err) {
      setMessage(err?.message || 'Could not save roster.');
    }
  };

  const saveAll = async () => {
    const replacing = saveable.filter((t) => t.existing).length;
    const note = replacing ? ` This replaces ${replacing} roster${replacing === 1 ? '' : 's'} already posted.` : '';
    if (!window.confirm(`Save rosters for ${saveable.length} teams?${note}`)) return;
    setSavingAll(true);
    setMessage('');
    let done = 0;
    try {
      for (const team of saveable) {
        await save(team);
        done += 1;
      }
      setMessage(`Saved ${done} rosters.`);
    } catch (err) {
      setMessage(`Saved ${done} of ${saveable.length}. ${err?.message || 'A save failed.'}`);
    } finally {
      setSavingAll(false);
    }
  };

  return (
    <section className="usapl-fargo-step">
      <h3>Step 2 · Eligibility</h3>
      {missing.length && saved.length ? (
        <p className="usapl-note">
          Not saved yet: {missing.map((s) => s.label).join(', ')}. These results only use the saved sessions, so they
          may be incomplete. Save every session before saving rosters.
        </p>
      ) : null}
      {!saved.length ? <p className="usapl-meta">No sessions saved yet. Save a session in Step 1 to see results here.</p> : null}
      {saved.length && !teams.length ? (
        <p className="usapl-note">The saved sessions have no teams. Use View teams in Step 1 to check what was imported, then Re-save.</p>
      ) : null}
      {saved.length ? (
        <>
          <p className="usapl-meta">
            Only weeks played <strong>with that team</strong> count, one session at a time (weeks are never added
            across sessions). Yes = {USAPL_VEGAS_MIN_WEEKS}+ weeks in that discipline with the team in a session.
            Core = {USAPL_VEGAS_MIN_WEEKS}+ weeks in it with the team in the most recent session (S{result.latest}*).
            Greyed players never reached {USAPL_VEGAS_MIN_WEEKS} weeks with this team and won&apos;t be saved.
            Session weeks show 8-ball / 10-ball with this team.{' '}
            <span className="usapl-fargo-name-core">Gold</span> = core (most recent session),{' '}
            <span className="usapl-fargo-name-ok">green</span> = eligible from an earlier session.{' '}
            <span className="usapl-fargo-onroster">✓</span> = on the posted roster.
          </p>
          {rosters.tableMissing ? <p className="usapl-note">{rosters.error}</p> : null}
          <div className="usapl-actions">
            <button type="button" className="usapl-btn" disabled={savingAll || !saveable.length} onClick={saveAll}>
              {savingAll ? 'Saving…' : `Save all ${saveable.length} rosters`}
            </button>
          </div>
          {message ? <p className="usapl-note">{message}</p> : null}
          <div className="usapl-fargo-filters">
            <div className="usapl-fargo-view-toggle" role="group" aria-label="View">
              <button type="button" className={`usapl-choice ${view === 'summary' ? 'selected' : ''}`} onClick={() => setView('summary')}>
                Summary
              </button>
              <button type="button" className={`usapl-choice ${view === 'weeks' ? 'selected' : ''}`} onClick={() => setView('weeks')}>
                Weeks detail
              </button>
            </div>
            <select aria-label="Team" value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)}>
              <option value="">All teams ({teams.length})</option>
              {teams.map((t) => <option key={t.fargoName} value={t.fargoName}>{t.siteName || t.fargoName}</option>)}
            </select>
            <input
              type="search"
              placeholder="Find a player…"
              aria-label="Find a player"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {query && !shown.length ? <p className="usapl-meta">No player matching “{search}”.</p> : null}
          <div className="usapl-fargo-teams">
            {shown.map((team) => (
              <UsaplAdminFargoTeamCard
                key={team.fargoName}
                team={team}
                numbers={result.numbers}
                latest={result.latest}
                view={view}
                onViewRoster={(t) => setOpenTeam(t.siteName)}
                busy={savingAll || rosters.busyKey === normalizeUsaplTeamKey(team.siteName)}
                onSave={saveOne}
              />
            ))}
          </div>
        </>
      ) : null}
      {openTeam && editing ? (
        <UsaplVegasRosterModal
          teamName={openTeam}
          roster={rosters.byKey.get(normalizeUsaplTeamKey(openTeam)) || null}
          canAdmin
          busy={rosters.busyKey === normalizeUsaplTeamKey(openTeam)}
          onSave={rosters.saveRoster}
          onClear={rosters.clearRoster}
          onClose={() => setEditing(false)}
        />
      ) : null}
      {openTeam && !editing && openCard ? (
        <UsaplAdminFargoRosterCompareModal
          team={openCard}
          busy={rosters.busyKey === normalizeUsaplTeamKey(openTeam)}
          onEdit={() => setEditing(true)}
          onReplace={() => saveOne(openCard)}
          onClose={closeRoster}
        />
      ) : null}
    </section>
  );
}
