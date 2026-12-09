// Result shapes stored on a match record (record.teams = [teamA, teamB]):
//   { kind: 'score', scoreA, scoreB }          preliminary matches only
//   { kind: 'winner', winnerId }               main-bracket matches only
//   { kind: 'forfeit', forfeitTeamId, withdrawal? }
//   { kind: 'double-forfeit' }

export function otherTeam(teams, teamId) {
  return teams[0] === teamId ? teams[1] : teams[0];
}

export function outcomeOf(record) {
  const teams = record.teams;
  const r = record.result;
  if (!r) return null;
  if (r.kind === 'score') {
    const winnerId = r.scoreA > r.scoreB ? teams[0] : teams[1];
    return {
      winnerId,
      loserIds: [otherTeam(teams, winnerId)],
      margin: Math.abs(r.scoreA - r.scoreB),
      scored: true,
    };
  }
  if (r.kind === 'winner') {
    return { winnerId: r.winnerId, loserIds: [otherTeam(teams, r.winnerId)] };
  }
  if (r.kind === 'forfeit') {
    return {
      winnerId: otherTeam(teams, r.forfeitTeamId),
      loserIds: [r.forfeitTeamId],
      margin: 0,
      forfeit: true,
    };
  }
  if (r.kind === 'double-forfeit') {
    return { winnerId: null, loserIds: [...teams], doubleForfeit: true };
  }
  return null;
}

function isScore(n) {
  return Number.isInteger(n) && n >= 0 && n <= 999;
}

/** Returns an error message, or '' when the result is acceptable for this match. */
export function validateResult(result, { teams, prelim }) {
  if (!result || typeof result !== 'object') return 'Missing result.';
  if (result.kind === 'score') {
    if (!prelim) return 'Main-bracket matches use winner selection, not scores.';
    if (!isScore(result.scoreA) || !isScore(result.scoreB)) return 'Scores must be whole numbers of 0 or more.';
    if (result.scoreA === result.scoreB) {
      return 'Tied score. Determine the winner under USAPL rules, then enter the deciding score.';
    }
    return '';
  }
  if (result.kind === 'winner') {
    if (prelim) return 'Preliminary matches need the actual final team scores.';
    return teams.includes(result.winnerId) ? '' : 'Winner must be one of the two teams.';
  }
  if (result.kind === 'forfeit') {
    return teams.includes(result.forfeitTeamId) ? '' : 'Forfeiting team must be one of the two teams.';
  }
  if (result.kind === 'double-forfeit') return '';
  return 'Unknown result type.';
}

export function describeResult(record, nameOf) {
  const out = outcomeOf(record);
  if (!out) return '';
  const r = record.result;
  if (r.kind === 'score') {
    return `${nameOf(record.teams[0])} ${r.scoreA} – ${r.scoreB} ${nameOf(record.teams[1])}`;
  }
  if (r.kind === 'winner') return `${nameOf(r.winnerId)} won`;
  if (r.kind === 'forfeit') {
    return `${nameOf(r.forfeitTeamId)} ${r.withdrawal ? 'withdrew (forfeit)' : 'forfeited'}`;
  }
  return 'Double forfeit';
}
