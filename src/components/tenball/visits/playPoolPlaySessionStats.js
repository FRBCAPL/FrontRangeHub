import { visitIsMine, visitWhoKey, visitWhoLabel, visitWhen, visitsSinceIso } from './playPoolVisitStats.js';
import { filterLivePlaySessions } from './playPoolPlaySessions.js';

export { visitWhen, visitsSinceIso, visitIsMine, visitWhoKey, visitWhoLabel };

const TZ = 'America/Denver';

function denverDateKey(isoOrDate) {
  const date = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value || '00';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function sessionWhoKey(row) {
  return visitWhoKey(row);
}

export function sessionIsMine(row, mineId = '', mineEmail = '') {
  return visitIsMine(row, mineId, mineEmail);
}

export function sessionWhoLabel(row, mine = false) {
  return visitWhoLabel(row, mine);
}

export function formatMode(mode) {
  switch (mode) {
    case 'solo_cpu': return 'vs Computer';
    case 'local_h2h': return 'Local 2P';
    case 'online_private': return 'Online';
    case 'tutorial': return 'Tutorial';
    case 'replay': return 'Replay';
    default: return mode || '—';
  }
}

export function formatDiscipline(discipline) {
  switch (discipline) {
    case 'eightball': return '8-Ball';
    case 'nineball': return '9-Ball';
    case 'tenball': return '10-Ball';
    case 'onepocket': return 'One Pocket';
    case 'straightpool': return 'Straight Pool';
    default: return discipline || '—';
  }
}

/**
 * Daily funnel + live snapshot from visits + sessions.
 * Visits = opened Play Pool. Sessions = entered a table.
 */
export function summarizeGameplayFunnel({
  visits = [],
  sessions = [],
  mineId = '',
  mineEmail = '',
  now = new Date()
} = {}) {
  const todayKey = denverDateKey(now);
  const isMineVisit = (row) => visitIsMine(row, mineId, mineEmail);
  const isMineSession = (row) => sessionIsMine(row, mineId, mineEmail);

  const visitOthers = visits.filter((row) => !isMineVisit(row));
  const sessionOthers = sessions.filter((row) => !isMineSession(row));

  const visitsToday = visitOthers.filter((row) => row.created_at && denverDateKey(row.created_at) === todayKey);
  const sessionsToday = sessionOthers.filter((row) => row.started_at && denverDateKey(row.started_at) === todayKey);

  const started = sessionsToday.length;
  const withShots = sessionsToday.filter((row) => (Number(row.shot_count) || 0) > 0).length;
  const clinched = sessionsToday.filter((row) => row.match_clinched).length;
  const live = filterLivePlaySessions(sessionOthers);

  return {
    todayKey,
    visitsToday: new Set(visitsToday.map(visitWhoKey)).size,
    visitViewsToday: visitsToday.length,
    sessionsStarted: started,
    sessionsWithShots: withShots,
    matchesFinished: clinched,
    liveNow: live.length,
    liveSessions: live,
    range: {
      sessionsStarted: sessionOthers.length,
      sessionsWithShots: sessionOthers.filter((row) => (Number(row.shot_count) || 0) > 0).length,
      matchesFinished: sessionOthers.filter((row) => row.match_clinched).length,
      totalShots: sessionOthers.reduce((sum, row) => sum + (Number(row.shot_count) || 0), 0),
      people: new Set(sessionOthers.map(sessionWhoKey)).size
    }
  };
}

export function sessionDurationLabel(row, now = Date.now()) {
  const start = Date.parse(row.started_at || '');
  if (!Number.isFinite(start)) return '—';
  const end = row.ended_at ? Date.parse(row.ended_at) : Date.parse(row.last_seen_at || '') || now;
  const ms = Math.max(0, (Number.isFinite(end) ? end : now) - start);
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return '<1 min';
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem ? `${hrs}h ${rem}m` : `${hrs}h`;
}

/** Per-person history from sessions (newest activity first). */
export function playSessionHistory(sessions = [], mineId = '', mineEmail = '') {
  const people = new Map();
  sessions.forEach((row) => {
    const key = sessionWhoKey(row);
    let person = people.get(key);
    if (!person) {
      const mine = sessionIsMine(row, mineId, mineEmail);
      person = {
        key,
        label: sessionWhoLabel(row, mine),
        isMine: mine,
        sessions: [],
        shots: 0,
        clinched: 0,
        modes: new Set()
      };
      people.set(key, person);
    }
    person.sessions.push(row);
    person.shots += Number(row.shot_count) || 0;
    if (row.match_clinched) person.clinched += 1;
    if (row.mode) person.modes.add(row.mode);
  });

  return [...people.values()]
    .map((p) => ({
      key: p.key,
      label: p.label,
      isMine: p.isMine,
      sessionCount: p.sessions.length,
      shots: p.shots,
      matchesFinished: p.clinched,
      modes: [...p.modes].map(formatMode).join(', ') || '—',
      lastSeen: p.sessions[0]?.last_seen_at || p.sessions[0]?.started_at || '',
      sessions: p.sessions
    }))
    .sort((a, b) => String(b.lastSeen).localeCompare(String(a.lastSeen)));
}
