import { isPrelimMatchId } from './vcTopology.js';
import { describeResult, validateResult } from './vcOutcome.js';
import { refuse } from './vcErrors.js';
import { teamName } from './vcState.js';
import { deriveTournament } from './vcDerive.js';
import { relocateForWithdrawal } from './vcSeeding.js';
import { syncBracket } from './vcLifecycle.js';

function requireRunning(state) {
  if (state.status !== 'running') refuse('Start the tournament first.');
}

function requireMatch(view, matchId) {
  const m = view.matchById[matchId];
  if (!m) refuse(`Match ${matchId} is not part of the current bracket.`);
  return m;
}

function requireUndecided(view) {
  if (view.qualifiers.length === 2) refuse('Only two eligible teams remain; both already qualify.');
}

function teamsOf(match) {
  return match.slots.map((s) => s.teamId);
}

function requirePlayable(match) {
  if (match.status !== 'ready' && match.status !== 'in-progress') {
    refuse(`${match.id} is not ready (${match.status}).`);
  }
  if (match.status === 'ready' && match.busyTeamIds.length) {
    refuse(`A team in ${match.id} is already playing another match.`);
  }
}

const nameFn = (state) => (id) => teamName(state, id);

export function startMatch(state, { matchId }, ctx) {
  requireRunning(state);
  const view = deriveTournament(state);
  requireUndecided(view);
  const m = requireMatch(view, matchId);
  if (m.status !== 'ready') refuse(`${matchId} cannot start (${m.status}).`);
  if (m.busyTeamIds.length) {
    refuse(`${teamName(state, m.busyTeamIds[0])} is already playing another match.`);
  }
  const teams = teamsOf(m);
  state.matches[matchId] = { status: 'in-progress', teams, startedAt: ctx.now, seq: state.seq + 1 };
  return { state, text: `${matchId} started: ${teams.map(nameFn(state)).join(' vs ')}` };
}

export function unstartMatch(state, { matchId }) {
  requireRunning(state);
  const rec = state.matches[matchId];
  if (!rec || rec.status !== 'in-progress') refuse(`${matchId} is not in progress.`);
  delete state.matches[matchId];
  return { state, text: `${matchId} start undone.` };
}

export function recordResult(state, { matchId, result }, ctx) {
  requireRunning(state);
  const view = deriveTournament(state);
  requireUndecided(view);
  const m = requireMatch(view, matchId);
  if (m.status === 'complete') refuse(`${matchId} already has a result. Use Correct result to change it.`);
  requirePlayable(m);
  const teams = m.record?.teams || teamsOf(m);
  const problem = validateResult(result, { teams, prelim: isPrelimMatchId(matchId) });
  if (problem) refuse(problem);
  state.matches[matchId] = {
    status: 'complete',
    teams,
    seq: m.record?.seq ?? state.seq + 1,
    startedAt: m.record?.startedAt || null,
    completedAt: ctx.now,
    result: { ...result },
  };
  return { state, text: `${matchId}: ${describeResult(state.matches[matchId], nameFn(state))}` };
}

function mismatchIds(view) {
  return view.issues.filter((i) => i.type === 'mismatch').map((i) => i.matchId);
}

/** Applies `mutate`, then refuses if any already-started match would change. */
function guardedChange(state, matchId, mutate, ctx) {
  const before = new Set(mismatchIds(deriveTournament(state)));
  const prelim = isPrelimMatchId(matchId);
  if (prelim && Object.keys(state.matches).some((id) => /^M\d+$/.test(id))) {
    refuse('Preliminary results are locked because main-bracket play has started.', { flagged: true, matchIds: [matchId] });
  }
  mutate(state);
  const notes = syncBracket(state, ctx);
  const broken = mismatchIds(deriveTournament(state)).filter((id) => !before.has(id) && id !== matchId);
  if (broken.length) {
    refuse(
      `Correction blocked: it would change ${broken.join(', ')}, which already started or finished. Resolve those matches first.`,
      { flagged: true, matchIds: broken },
    );
  }
  return notes;
}

export function correctResult(state, { matchId, result }, ctx) {
  requireRunning(state);
  const rec = state.matches[matchId];
  if (!rec || rec.status !== 'complete') refuse(`${matchId} has no result to correct.`);
  const problem = validateResult(result, { teams: rec.teams, prelim: isPrelimMatchId(matchId) });
  if (problem) refuse(problem);
  const previous = describeResult(rec, nameFn(state));
  const notes = guardedChange(state, matchId, (s) => {
    s.matches[matchId] = { ...rec, result: { ...result }, correctedAt: ctx.now };
  }, ctx);
  const now = describeResult(state.matches[matchId], nameFn(state));
  return { state, text: `${matchId} corrected: ${previous} → ${now}`, notes, data: { previous: rec.result } };
}

export function clearResult(state, { matchId }, ctx) {
  requireRunning(state);
  const rec = state.matches[matchId];
  if (!rec || rec.status !== 'complete') refuse(`${matchId} has no result to clear.`);
  if (rec.result?.withdrawal) refuse('This forfeit came from a withdrawal and cannot be cleared.');
  const notes = guardedChange(state, matchId, (s) => {
    s.matches[matchId] = { status: 'in-progress', teams: rec.teams, seq: rec.seq, startedAt: rec.startedAt || ctx.now };
  }, ctx);
  return { state, text: `${matchId} result cleared (back to in progress).`, notes, data: { previous: rec.result } };
}

export function withdrawTeam(state, { teamId, kind }, ctx) {
  requireRunning(state);
  if (!state.teams.some((t) => t.id === teamId)) refuse('Unknown team.');
  if (state.withdrawals[teamId]) refuse('That team was already removed.');
  const view = deriveTournament(state);
  if (view.qualifiers.some((q) => q.teamId === teamId)) {
    refuse('Withdrawal after qualification requires director intervention outside the app.', { flagged: true });
  }
  if (view.teamById[teamId]?.status === 'eliminated') refuse('That team is already eliminated.');
  const label = kind === 'disqualified' ? 'disqualified' : 'withdrew';
  const notes = [];
  const active = view.matches.find((m) => m.status === 'in-progress' && m.record.teams.includes(teamId));
  if (active) {
    state.matches[active.id] = {
      ...active.record,
      status: 'complete',
      completedAt: ctx.now,
      result: { kind: 'forfeit', forfeitTeamId: teamId, withdrawal: true },
    };
    notes.push(`${active.id} awarded to the opponent by forfeit.`);
  }
  state.withdrawals[teamId] = {
    kind: kind === 'disqualified' ? 'disqualified' : 'withdrawn',
    at: ctx.now,
    seq: state.seq + 1,
  };
  if (state.bracket && !view.locked) {
    const r = relocateForWithdrawal(state.bracket, teamId, ctx.rng);
    state.bracket = r.bracket;
    notes.push(...r.notes);
  }
  return { state, text: `${teamName(state, teamId)} ${label}.`, notes };
}

export function resolvePlacement(state, { matchId, teamId }) {
  requireRunning(state);
  const view = deriveTournament(state);
  const m = requireMatch(view, matchId);
  if (m.eligibleLoserIds.length !== 2 || !m.eligibleLoserIds.includes(teamId)) {
    refuse('There is no placement decision for that team in this match.');
  }
  if (state.loserOverrides[matchId]) refuse('A placement decision was already made for this match.');
  state.loserOverrides[matchId] = teamId;
  return { state, text: `Director placed ${teamName(state, teamId)} as the eligible loser of ${matchId}.` };
}
