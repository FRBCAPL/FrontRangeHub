import { LOWER_FINAL_ID, UPPER_FINAL_ID } from './vcTopology.js';
import { createEnv, lossesOf } from './vcSlots.js';
import { derivePrelims, divisionWinnerIds, prelimStandings, prelimTeamIds } from './vcPrelims.js';
import { deriveMain } from './vcBracketDerive.js';
import { validDwSlots } from './vcSeeding.js';

const OPEN_STATUSES = new Set(['ready', 'blocked']);

export function isMainLocked(state) {
  return Object.entries(state.matches || {}).some(([id, rec]) => /^M\d+$/.test(id) && rec);
}

/** Survivors and division winners eligible for main-bracket placement. */
export function mainField(state, env, stats) {
  const alive = (id) => !env.withdrawn.has(id) && lossesOf(env, id) < 2;
  return {
    dwIds: divisionWinnerIds(state).filter(alive),
    survivorIds: prelimTeamIds(state).filter(alive),
    stats,
    dwSlots: state.prelim?.dwSlots || null,
  };
}

function teamStatus(id, env, qualifiers, waitingId, state) {
  const w = state.withdrawals?.[id];
  if (w) return w.kind === 'disqualified' ? 'disqualified' : 'withdrawn';
  if (lossesOf(env, id) >= 2) return 'eliminated';
  if (qualifiers.includes(id)) return 'qualified';
  if (id === waitingId) return 'waiting';
  return 'active';
}

function qualifierPath(id, main) {
  if (!main) return '';
  if (main.matches[UPPER_FINAL_ID]?.winnerId === id) return 'Upper-bracket survivor';
  if (main.matches[LOWER_FINAL_ID]?.winnerId === id) return 'Lower-bracket survivor';
  return 'Last eligible team remaining';
}

/** Full read model. Pure: same state in, same view out. */
export function deriveTournament(state) {
  const env = createEnv(state);
  const started = state.status === 'running';
  const prelim = derivePrelims(state, env);
  const bracketReady = Boolean(state.bracket) && prelim.complete;
  const main = bracketReady ? deriveMain(state, env) : null;

  const allMatches = [...prelim.matches, ...(main ? Object.values(main.matches) : [])];
  const active = started
    ? state.teams.map((t) => t.id).filter((id) => !env.withdrawn.has(id) && lossesOf(env, id) < 2)
    : [];
  const inProgress = allMatches.filter((m) => m.status === 'in-progress');
  const blockingIssues = env.issues.filter((i) => i.blocking);

  let qualifiers = [];
  let complete = false;
  if (started && active.length === 2) {
    qualifiers = active;
    complete = !blockingIssues.length && !inProgress.length;
    if (inProgress.length) {
      env.issues.push({
        type: 'stop-match',
        blocking: true,
        matchId: inProgress[0].id,
        message: `Only two eligible teams remain, so both qualify. ${inProgress.map((m) => m.id).join(', ')} is no longer needed — use Undo start.`,
      });
    }
  }
  if (complete) {
    allMatches.forEach((m) => { if (OPEN_STATUSES.has(m.status)) m.status = 'not-needed'; });
  }

  const busy = new Set(inProgress.flatMap((m) => m.record?.teams || []));
  allMatches.forEach((m) => {
    m.busyTeamIds = m.status === 'ready'
      ? m.slots.filter((s) => s.kind === 'team' && busy.has(s.teamId)).map((s) => s.teamId)
      : [];
  });

  if (started && !complete) {
    if (active.length < 2) {
      env.issues.push({
        type: 'too-few-teams', blocking: true,
        message: 'Fewer than two eligible teams remain. Director decision required.',
      });
    } else if (!inProgress.length && !allMatches.some((m) => m.status === 'ready')
      && !(prelim.complete && !main)) {
      env.issues.push({
        type: 'stalled', blocking: true,
        message: 'No match can be played and the tournament is not finished. Director review required.',
      });
    }
  }

  const waitingId = main?.m8?.used && !main.matches.M8.resolved ? state.bracket.waitingTeamId : null;
  const teams = state.teams.map((t) => ({
    ...t,
    losses: lossesOf(env, t.id),
    wins: env.wins.get(t.id) || 0,
    eliminatedIn: env.eliminatedIn.get(t.id) || null,
    status: teamStatus(t.id, env, qualifiers, waitingId, state),
  }));

  let phase = 'setup';
  if (started) phase = complete ? 'complete' : (main ? 'main' : 'prelims');

  return {
    phase,
    started,
    complete,
    locked: isMainLocked(state),
    teams,
    teamById: Object.fromEntries(teams.map((t) => [t.id, t])),
    prelim: {
      matches: prelim.matches,
      complete: prelim.complete,
      standings: prelimStandings(state, env, prelim.stats),
      stats: prelim.stats,
    },
    main,
    matches: allMatches,
    matchById: Object.fromEntries(allMatches.map((m) => [m.id, m])),
    activeTeamIds: active,
    qualifiers: qualifiers.map((id) => ({ teamId: id, path: qualifierPath(id, main) })),
    qualifierIds: complete ? qualifiers : [],
    issues: env.issues,
    field: mainField(state, env, prelim.stats),
    dwDraw: Object.entries(validDwSlots(state.prelim?.dwSlots, divisionWinnerIds(state)) || {})
      .map(([teamId, slot]) => ({ matchId: `M${slot / 2 + 1}`, teamId }))
      .sort((a, b) => a.matchId.localeCompare(b.matchId)),
  };
}
