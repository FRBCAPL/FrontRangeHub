import {
  USAPL_VEGAS_MIN_WEEKS,
  fargoDivisionDiscipline,
  fargoLookupRoster,
  fargoLookupTeamNames,
  fargoTeamKey,
} from './usaplFargoRosterImport.js';
import { playerCompareKey } from './usaplFargoRosterCompare.js';

/** Session number = last digit of the division's leading number ("13863 - Weds 8 Ball" -> 3). */
export function fargoSessionNumber(name) {
  const m = String(name || '').match(/^\s*(\d+)/);
  return m ? Number(m[1].slice(-1)) : null;
}

/** Pairs FargoRate divisions into sessions, newest first: [{ number, label, eight, ten }]. */
export function pairFargoSessions(divisions) {
  const map = new Map();
  (divisions || []).forEach((d) => {
    const discipline = fargoDivisionDiscipline(d.name);
    const number = fargoSessionNumber(d.name);
    if (!discipline || number == null) return;
    const session = map.get(number) || { number, label: `Session ${number}`, eight: null, ten: null };
    session[discipline === '8' ? 'eight' : 'ten'] = d;
    map.set(number, session);
  });
  return [...map.values()].sort((a, b) => b.number - a.number);
}

/** A lookup (see useFargoDivisionLookup) as storable teams: [{ team, players: [{ name, weeks }] }]. */
export function fargoSessionTeams(lookup) {
  return fargoLookupTeamNames(lookup).map((team) => ({
    team,
    players: fargoLookupRoster(lookup, team, { latestSession: false }).map(({ name, weeks }) => ({ name, weeks })),
  }));
}

const met = (weeks) => (weeks || 0) >= USAPL_VEGAS_MIN_WEEKS;

function maxWeeks(into, weeks) {
  ['8', '10'].forEach((d) => {
    if (weeks?.[d] != null) into[d] = Math.max(into[d] || 0, weeks[d]);
  });
}

/**
 * Vegas Cup eligibility from saved sessions ([{ number, teams }]). Everything is per team:
 * only weeks played for that team count, and weeks are never added across sessions.
 * - Eligible for the team: 8+ weeks in one discipline with that team in one session.
 * - Eligible in a discipline: 8+ weeks in it with that team in one session.
 * - Core in a discipline: 8+ weeks in it with that team in the most recent session.
 * A player can be eligible on several teams. Returns { latest, numbers, teams: [{ key, team, rows }] };
 * rows include members who don't qualify (`qualifies: false`) so they can be shown but not saved.
 */
export function computeVegasEligibility(sessions) {
  const sorted = [...(sessions || [])].sort((a, b) => a.number - b.number);
  const numbers = sorted.map((s) => s.number);
  const latest = numbers.length ? numbers[numbers.length - 1] : null;
  const teams = new Map();

  sorted.forEach((session) => (session.teams || []).forEach((t) => {
    const teamKey = fargoTeamKey(t.team);
    if (!teamKey) return;
    if (!teams.has(teamKey)) teams.set(teamKey, { key: teamKey, team: t.team, members: new Map() });
    const team = teams.get(teamKey);
    team.team = t.team;
    (t.players || []).forEach((p) => {
      const playerKey = playerCompareKey(p.name);
      if (!playerKey) return;
      if (!team.members.has(playerKey)) team.members.set(playerKey, { name: p.name, sessions: {} });
      const member = team.members.get(playerKey);
      member.name = p.name;
      member.sessions[session.number] = member.sessions[session.number] || {};
      maxWeeks(member.sessions[session.number], p.weeks);
    });
  }));

  const teamList = [...teams.values()].map((team) => {
    const rows = [...team.members.values()].map((member) => {
      const onTeam = Object.values(member.sessions);
      const eightBall = onTeam.some((w) => met(w['8']));
      const tenBall = onTeam.some((w) => met(w['10']));
      const latestWeeks = member.sessions[latest] || {};
      return {
        name: member.name,
        sessions: member.sessions,
        eightBall,
        tenBall,
        coreEightBall: met(latestWeeks['8']),
        coreTenBall: met(latestWeeks['10']),
        qualifies: eightBall || tenBall,
      };
    });
    rows.sort((a, b) => Number(b.qualifies) - Number(a.qualifies) || a.name.localeCompare(b.name));
    return { key: team.key, team: team.team, rows };
  });
  teamList.sort((a, b) => a.team.localeCompare(b.team));
  return { latest, numbers, teams: teamList };
}
