import { outcomeOf } from './engine/vcOutcome.js';

// Elimination stage: teams knocked out in the same stage share a finishing place.
const STAGE_OF = {
  M1: 1, M2: 1, M3: 1, M4: 1, M8: 1, M9: 1, M10: 1,
  M5: 2, M6: 2, M11: 2, M12: 2,
  M13: 3,
  M7: 4, M14: 4,
};
const stageOf = (matchId) => (/^P\d$/.test(matchId || '') ? 0 : (STAGE_OF[matchId] ?? 0));

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

function emptyLine(team) {
  return {
    teamId: team.id,
    name: team.name,
    divisionWinner: Boolean(team.divisionWinner),
    prelim: { wins: 0, losses: 0, pointsFor: 0, pointsAgainst: 0 },
    bracket: { wins: 0, losses: 0 },
    byes: 0,
    forfeitWins: 0,
    forfeitLosses: 0,
    wins: team.wins,
    losses: team.losses,
    status: team.status,
    eliminatedIn: team.eliminatedIn,
  };
}

/** Everything the Results tab shows, derived from the tournament view and event log. */
export function buildResults(view, state) {
  const lines = new Map(view.teams.map((t) => [t.id, emptyLine(t)]));
  const played = [];
  let forfeits = 0;
  let byes = 0;

  view.matches.forEach((m) => {
    const rec = m.record;
    if (rec?.status === 'complete') {
      const out = outcomeOf(rec);
      played.push(m);
      if (out.forfeit || out.doubleForfeit) forfeits += 1;
      rec.teams.forEach((id) => {
        const line = lines.get(id);
        if (!line) return;
        const won = out.winnerId === id;
        if (m.phase === 'prelim') {
          if (won) line.prelim.wins += 1; else line.prelim.losses += 1;
          if (rec.result.kind === 'score') {
            const mine = rec.teams[0] === id ? rec.result.scoreA : rec.result.scoreB;
            const theirs = rec.teams[0] === id ? rec.result.scoreB : rec.result.scoreA;
            line.prelim.pointsFor += mine;
            line.prelim.pointsAgainst += theirs;
          }
        } else if (won) line.bracket.wins += 1;
        else line.bracket.losses += 1;
        if (out.forfeit) {
          if (won) line.forfeitWins += 1; else line.forfeitLosses += 1;
        }
        if (out.doubleForfeit) line.forfeitLosses += 1;
      });
    } else if (!rec && m.phase === 'main' && (m.status === 'bye' || m.status === 'carried') && m.winnerId) {
      byes += 1;
      const line = lines.get(m.winnerId);
      if (line) line.byes += 1;
    }
  });

  const standings = finishingOrder(view, lines);
  const remaining = view.matches.filter((m) => ['ready', 'in-progress', 'blocked'].includes(m.status)).length;
  return {
    summary: {
      played: played.length,
      remaining,
      forfeits,
      byes,
      corrections: (state.history || []).filter((h) => h.type === 'correctResult' || h.type === 'clearResult').length,
      withdrawals: Object.keys(state.withdrawals || {}).length,
      teamsAlive: view.activeTeamIds.length,
      teams: view.teams.length,
    },
    qualifiers: view.qualifiers.map((q) => ({ ...q, name: lines.get(q.teamId)?.name, confirmed: view.qualifierIds.includes(q.teamId) })),
    standings,
    lines: standings.map((s) => lines.get(s.teamId)),
    matches: played,
  };
}

function finishingOrder(view, lines) {
  const rows = [];
  const qualifierIds = view.qualifierIds;
  const upperFirst = [...qualifierIds].sort((a, b) => {
    const pa = view.qualifiers.find((q) => q.teamId === a)?.path || '';
    const pb = view.qualifiers.find((q) => q.teamId === b)?.path || '';
    return pa.startsWith('Upper') ? -1 : pb.startsWith('Upper') ? 1 : 0;
  });
  upperFirst.forEach((id) => rows.push({ teamId: id, group: 'qualified', label: 'Qualified for Vegas', stage: 99 }));

  view.teams
    .filter((t) => !qualifierIds.includes(t.id) && (t.status === 'active' || t.status === 'waiting' || t.status === 'qualified'))
    .forEach((t) => rows.push({ teamId: t.id, group: 'alive', label: 'Still in the tournament', stage: 98 }));

  const out = view.teams.filter((t) => t.status === 'eliminated')
    .map((t) => ({ teamId: t.id, group: 'eliminated', stage: stageOf(t.eliminatedIn), label: `Eliminated in ${t.eliminatedIn}` }))
    .sort((a, b) => b.stage - a.stage || lines.get(a.teamId).name.localeCompare(lines.get(b.teamId).name));
  rows.push(...out);

  view.teams.filter((t) => t.status === 'withdrawn' || t.status === 'disqualified')
    .forEach((t) => rows.push({ teamId: t.id, group: 'removed', label: t.status === 'disqualified' ? 'Disqualified' : 'Withdrew', stage: -1 }));

  // Both qualifiers advance (no final between them), so they share "Q".
  // Teams still playing hold the top places; eliminated teams rank below them.
  const ahead = rows.filter((r) => r.group === 'qualified' || r.group === 'alive').length;
  rows.forEach((r) => { r.place = r.group === 'qualified' ? 'Q' : ''; });
  let done = 0;
  for (let i = 0; i < rows.length;) {
    if (rows[i].group !== 'eliminated') { i += 1; continue; }
    let j = i;
    while (j < rows.length && rows[j].group === 'eliminated' && rows[j].stage === rows[i].stage) j += 1;
    const label = `${j - i > 1 ? 'T-' : ''}${ordinal(ahead + done + 1)}`;
    for (let k = i; k < j; k += 1) rows[k].place = label;
    done += j - i;
    i = j;
  }
  return rows;
}

/** Plain-text summary for pasting into a message or the league page. */
export function resultsText(view, results, title) {
  const lines = [title || 'Vegas Cup results', ''];
  if (results.qualifiers.length) {
    lines.push(view.complete ? 'Vegas qualifiers:' : 'Remaining teams:');
    results.qualifiers.forEach((q) => lines.push(`  ${q.name}${q.path ? ` (${q.path})` : ''}`));
    lines.push('');
  }
  lines.push('Final standings:');
  results.standings.forEach((s) => {
    const name = results.lines.find((l) => l.teamId === s.teamId)?.name;
    lines.push(`  ${s.place ? `${s.place}  ` : ''}${name} — ${s.label}`);
  });
  return lines.join('\n');
}
