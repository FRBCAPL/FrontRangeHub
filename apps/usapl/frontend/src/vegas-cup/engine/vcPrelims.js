import { EIGHT_BALL, PRELIM_SCHEDULES } from './vcTopology.js';
import { outcomeOf } from './vcOutcome.js';
import {
  addLoss, addWin, asOfRecord, baseMatchStatus, checkRecordTeams, lossesOf, teamOrVacant,
} from './vcSlots.js';

export function prelimTeamIds(state) {
  return state.teams.filter((t) => !t.divisionWinner).map((t) => t.id);
}

export function divisionWinnerIds(state) {
  return state.teams.filter((t) => t.divisionWinner).map((t) => t.id);
}

/** [{ id, positions: ['A','B'], teams: [idA, idB] }] for the drawn field. */
export function prelimSchedule(state) {
  const positions = state.prelim?.positions;
  if (!positions) return [];
  const count = Object.keys(positions).length;
  const schedule = PRELIM_SCHEDULES[count] || [];
  return schedule.map(([id, a, b]) => ({ id, positions: [a, b], teams: [positions[a], positions[b]] }));
}

export function emptyPrelimStats() {
  return { played: 0, wins: 0, losses: 0, pointsFor: 0, pointsAgainst: 0, winMargins: [], forfeitWins: 0 };
}

function statsFor(stats, id) {
  if (!stats.has(id)) stats.set(id, emptyPrelimStats());
  return stats.get(id);
}

function applyPrelimOutcome(env, stats, matchId, record) {
  const out = outcomeOf(record);
  const [a, b] = record.teams;
  if (out.scored) {
    const r = record.result;
    [[a, r.scoreA, r.scoreB], [b, r.scoreB, r.scoreA]].forEach(([id, pf, pa]) => {
      const s = statsFor(stats, id);
      s.played += 1;
      s.pointsFor += pf;
      s.pointsAgainst += pa;
    });
  }
  if (out.winnerId) {
    const s = statsFor(stats, out.winnerId);
    s.wins += 1;
    s.winMargins.push(out.margin);
    if (out.forfeit) s.forfeitWins += 1;
    addWin(env, out.winnerId);
  }
  out.loserIds.forEach((id) => {
    statsFor(stats, id).losses += 1;
    addLoss(env, id, matchId);
  });
  return out;
}

/** Derives preliminary matches into env (losses/wins) and returns matches + stats. */
export function derivePrelims(state, env) {
  const stats = new Map();
  prelimTeamIds(state).forEach((id) => statsFor(stats, id));
  const matches = prelimSchedule(state).map((def) => {
    const record = state.matches?.[def.id] || null;
    const slots = def.teams.map((id) => teamOrVacant(env, id, asOfRecord(record)));
    let status = baseMatchStatus(record, slots);
    let winnerId = null;
    let loserIds = [];
    checkRecordTeams(env, def.id, record, slots);
    if (record?.status === 'complete') {
      const out = applyPrelimOutcome(env, stats, def.id, record);
      winnerId = out.winnerId;
      loserIds = out.loserIds;
    }
    if (status === 'bye') winnerId = null;
    def.teams.forEach((id) => env.lastSide.set(id, 'prelim'));
    return {
      id: def.id,
      phase: 'prelim',
      side: 'prelim',
      discipline: EIGHT_BALL,
      positions: def.positions,
      slots,
      record,
      status,
      winnerId,
      loserIds,
      resolved: status === 'complete' || status === 'bye',
    };
  });
  const complete = matches.length > 0 && matches.every((m) => m.resolved);
  return { matches, stats, complete };
}

export function waitingKey(stats) {
  const margin = stats.winMargins.length ? Math.min(...stats.winMargins) : Number.POSITIVE_INFINITY;
  return [margin, stats.pointsFor - stats.pointsAgainst, stats.pointsFor];
}

function compareKeys(a, b) {
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}

/**
 * Waiting-team order: smallest winning margin (forfeit win = 0), then lowest
 * signed point differential, then lowest points scored. `topTied` is the set
 * a random draw chooses from.
 */
export function rankWaitingCandidates(ids, stats) {
  const ranked = ids
    .map((id) => ({ id, key: waitingKey(stats.get(id) || emptyPrelimStats()) }))
    .sort((x, y) => compareKeys(x.key, y.key));
  const topTied = ranked.filter((r) => compareKeys(r.key, ranked[0].key) === 0).map((r) => r.id);
  return { ranked, topTied };
}

export function prelimStandings(state, env, stats) {
  return prelimTeamIds(state).map((id) => {
    const s = stats.get(id) || emptyPrelimStats();
    return {
      teamId: id,
      ...s,
      differential: s.pointsFor - s.pointsAgainst,
      totalLosses: lossesOf(env, id),
      eliminated: lossesOf(env, id) >= 2,
      withdrawn: env.withdrawn.has(id),
    };
  });
}
