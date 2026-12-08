import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@shared/config/supabase.js';
import { getPlayPoolVisitorId, listPlayPoolPageVisits } from '../visits/playPoolPageVisits';
import { listPlayPoolPlaySessions, filterLivePlaySessions } from '../visits/playPoolPlaySessions';
import {
  formatDiscipline,
  formatMode,
  playSessionHistory,
  sessionDurationLabel,
  sessionIsMine,
  sessionWhoLabel,
  summarizeGameplayFunnel,
  visitWhen,
  visitsSinceIso
} from '../visits/playPoolPlaySessionStats';
import styles from './PlayPoolAdmin.module.css';

const RANGES = [
  { id: 1, label: 'Today' },
  { id: 7, label: '7 days' },
  { id: 30, label: '30 days' },
  { id: 90, label: '90 days' }
];

const LIVE_MS = 90_000;

function Stat({ label, value, note }) {
  return (
    <div className={styles.statCard}>
      <strong>{value}</strong>
      <span>{label}</span>
      {note ? <span>{note}</span> : null}
    </div>
  );
}

export default function PlayPoolAdminGameplay() {
  const [range, setRange] = useState(7);
  const [visits, setVisits] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [mineEmail, setMineEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [includeMine, setIncludeMine] = useState(false);
  const [selectedPerson, setSelectedPerson] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    supabase.auth.getSession()
      .then(({ data }) => setMineEmail(String(data?.session?.user?.email || '')))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    const sinceIso = visitsSinceIso(range === 1 ? 1 : range);
    Promise.all([
      listPlayPoolPageVisits({ sinceIso }),
      listPlayPoolPlaySessions({ sinceIso })
    ])
      .then(([visitRows, sessionRows]) => {
        if (!alive) return;
        setVisits(visitRows);
        setSessions(sessionRows);
      })
      .catch((err) => {
        if (!alive) return;
        setVisits([]);
        setSessions([]);
        setError(err?.message || 'Could not load gameplay data.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => { alive = false; };
  }, [range, reloadKey]);

  const mineId = getPlayPoolVisitorId();
  const funnel = useMemo(
    () => summarizeGameplayFunnel({ visits, sessions, mineId, mineEmail }),
    [visits, sessions, mineId, mineEmail]
  );
  const live = useMemo(
    () => filterLivePlaySessions(
      includeMine ? sessions : sessions.filter((row) => !sessionIsMine(row, mineId, mineEmail)),
      LIVE_MS
    ),
    [sessions, includeMine, mineId, mineEmail]
  );
  const people = useMemo(() => {
    const list = playSessionHistory(sessions, mineId, mineEmail);
    return includeMine ? list : list.filter((p) => !p.isMine);
  }, [sessions, mineId, mineEmail, includeMine]);

  const selected = people.find((p) => p.key === selectedPerson) || null;

  return (
    <div className={styles.panel}>
      <h2>Gameplay</h2>
      <p className={styles.hint}>
        Live table presence, today&apos;s play funnel, and per-player session history.
        Guests stay anonymous; signed-in players show email from auth.
        Run <code>play-pool-play-sessions-2026-05.sql</code> in Supabase if this is empty.
      </p>

      <div className={styles.visitRanges} role="group" aria-label="Date range">
        {RANGES.map((r) => (
          <button
            key={r.id}
            type="button"
            className={range === r.id ? styles.visitRangeActive : styles.visitRange}
            onClick={() => setRange(r.id)}
          >
            {r.label}
          </button>
        ))}
        <button
          type="button"
          className={styles.btnGhost}
          disabled={loading}
          onClick={() => setReloadKey((n) => n + 1)}
        >
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      <label className={styles.visitMine}>
        <input
          type="checkbox"
          checked={includeMine}
          onChange={(event) => setIncludeMine(event.target.checked)}
        />
        Include my own play
      </label>

      {loading ? <p className={styles.hint}>Loading…</p> : null}
      {error ? <p className={styles.visitError}>{error}</p> : null}

      {!loading && !error ? (
        <>
          <h3 className={styles.visitSubhead}>Live now</h3>
          <div className={styles.statGrid}>
            <Stat label="At a table" value={live.length} note="Seen in last 90s" />
            <Stat label="Today · visitors" value={funnel.visitsToday} note={`${funnel.visitViewsToday} page views`} />
            <Stat label="Today · started" value={funnel.sessionsStarted} />
            <Stat label="Today · finished" value={funnel.matchesFinished} />
          </div>
          {live.length === 0 ? (
            <p className={styles.hint}>Nobody actively at a table right now.</p>
          ) : (
            <table className={styles.visitTable}>
              <thead>
                <tr>
                  <th>Who</th>
                  <th>Game</th>
                  <th>Mode</th>
                  <th>Shots</th>
                  <th>Last seen</th>
                </tr>
              </thead>
              <tbody>
                {live.map((row) => {
                  const mine = sessionIsMine(row, mineId, mineEmail);
                  return (
                    <tr key={row.id} className={mine ? styles.visitYou : undefined}>
                      <td>{sessionWhoLabel(row, mine)}</td>
                      <td>{formatDiscipline(row.discipline)}{row.lesson ? ' · lesson' : ''}</td>
                      <td>{formatMode(row.mode)}</td>
                      <td>{row.shot_count || 0}</td>
                      <td>{visitWhen(row.last_seen_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          <h3 className={styles.visitSubhead}>Funnel · today (Mountain)</h3>
          <div className={styles.statGrid}>
            <Stat label="Opened Play Pool" value={funnel.visitsToday} />
            <Stat label="Started a table" value={funnel.sessionsStarted} />
            <Stat label="Took a shot" value={funnel.sessionsWithShots} />
            <Stat label="Finished a match" value={funnel.matchesFinished} />
          </div>
          <p className={styles.hint}>
            Range ({range === 1 ? 'today' : `${range} days`}): {funnel.range.people} players ·{' '}
            {funnel.range.sessionsStarted} sessions · {funnel.range.sessionsWithShots} with shots ·{' '}
            {funnel.range.matchesFinished} finished · {funnel.range.totalShots} shots
          </p>

          <h3 className={styles.visitSubhead}>Players</h3>
          {people.length === 0 ? (
            <p className={styles.hint}>No play sessions in this range yet.</p>
          ) : (
            <table className={styles.visitTable}>
              <thead>
                <tr>
                  <th>Who</th>
                  <th>Sessions</th>
                  <th>Shots</th>
                  <th>Finished</th>
                  <th>Modes</th>
                  <th>Last active</th>
                </tr>
              </thead>
              <tbody>
                {people.slice(0, 80).map((person) => (
                  <tr
                    key={person.key}
                    className={person.isMine ? styles.visitYou : undefined}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSelectedPerson(person.key === selectedPerson ? null : person.key)}
                  >
                    <td>{person.label}</td>
                    <td>{person.sessionCount}</td>
                    <td>{person.shots}</td>
                    <td>{person.matchesFinished}</td>
                    <td>{person.modes}</td>
                    <td>{visitWhen(person.lastSeen)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {selected ? (
            <>
              <h3 className={styles.visitSubhead}>History · {selected.label}</h3>
              <table className={styles.visitTable}>
                <thead>
                  <tr>
                    <th>Started</th>
                    <th>Game</th>
                    <th>Mode</th>
                    <th>Format</th>
                    <th>Shots</th>
                    <th>Racks</th>
                    <th>Result</th>
                    <th>Length</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.sessions.slice(0, 40).map((row) => (
                    <tr key={row.id}>
                      <td>{visitWhen(row.started_at)}</td>
                      <td>{formatDiscipline(row.discipline)}</td>
                      <td>{formatMode(row.mode)}</td>
                      <td>{row.match_format || 'single'}</td>
                      <td>{row.shot_count || 0}</td>
                      <td>{row.rack_count || 0}</td>
                      <td>
                        {row.match_clinched
                          ? 'Finished'
                          : (row.ended_at ? (row.end_reason || 'Left') : 'Open')}
                      </td>
                      <td>{sessionDurationLabel(row)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : null}

          <h3 className={styles.visitSubhead}>Recent sessions</h3>
          <table className={styles.visitTable}>
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>Game</th>
                <th>Shots</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {(includeMine ? sessions : sessions.filter((row) => !sessionIsMine(row, mineId, mineEmail)))
                .slice(0, 40)
                .map((row) => {
                  const mine = sessionIsMine(row, mineId, mineEmail);
                  const liveRow = !row.ended_at && filterLivePlaySessions([row], LIVE_MS).length > 0;
                  return (
                    <tr key={row.id} className={mine ? styles.visitYou : undefined}>
                      <td>{visitWhen(row.started_at)}</td>
                      <td>{sessionWhoLabel(row, mine)}</td>
                      <td>
                        {formatDiscipline(row.discipline)} · {formatMode(row.mode)}
                      </td>
                      <td>{row.shot_count || 0}</td>
                      <td>
                        {liveRow
                          ? 'Live'
                          : row.match_clinched
                            ? 'Finished'
                            : (row.ended_at ? (row.end_reason || 'Left') : 'Idle')}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </>
      ) : null}
    </div>
  );
}
