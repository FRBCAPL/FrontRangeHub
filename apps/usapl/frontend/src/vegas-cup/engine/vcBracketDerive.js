import { MAIN_MATCHES, UPPER_MATCH_IDS, disciplineForSide, mainMatchDef } from './vcTopology.js';
import { outcomeOf } from './vcOutcome.js';
import { deriveLowerRounds } from './vcLowerRounds.js';
import {
  addLoss, addWin, asOfRecord, baseMatchStatus, checkRecordTeams, conflictSlot, lossesOf,
  pendingSlot, teamOrVacant, vacantSlot,
} from './vcSlots.js';

/**
 * Eligible losers of a resolved upper match: teams taking their FIRST loss there.
 * A double forfeit can produce two eligible losers for one lower destination;
 * that is a conflict unless the director has placed one of them.
 */
function eligibleLoserInfo(match, overrides) {
  const ids = match.eligibleLoserIds || [];
  if (ids.length < 2) return { ids, conflict: false, unplaced: [] };
  const chosen = overrides?.[match.id];
  if (chosen && ids.includes(chosen)) {
    return { ids: [chosen], conflict: false, unplaced: ids.filter((id) => id !== chosen) };
  }
  return { ids, conflict: true, unplaced: [] };
}

/** First eligible upper loser in match-number order; earlier unresolved matches block. */
function scanM8Entrant(out, overrides) {
  for (const id of UPPER_MATCH_IDS) {
    const m = out[id];
    if (!m.resolved) return { pending: true, waitingOn: id };
    const info = eligibleLoserInfo(m, overrides);
    if (info.conflict) return { pending: true, conflict: id };
    if (info.ids.length === 1) return { entrantId: info.ids[0], from: id };
  }
  return { none: true };
}

/**
 * While M8's opponent is undecided, an eligible loser of `matchId` might still
 * be selected for M8; its lower-bracket position must stay unresolved.
 */
function m8MaySelect(matchId, ctx) {
  const { m8, out, overrides } = ctx;
  if (!m8.used || !m8.pending) return false;
  for (const id of UPPER_MATCH_IDS) {
    if (id === matchId) return true;
    const m = out[id];
    if (m.resolved && (eligibleLoserInfo(m, overrides).ids.length > 0)) return false;
  }
  return false;
}

/**
 * Winner of an unrecorded (bye) match as it stood at `asOf`. A team that
 * advanced through a bye keeps that advancement for any match recorded
 * before the team withdrew.
 */
function byeWinnerAt(up, ctx, asOf) {
  if (asOf === Number.POSITIVE_INFINITY) return { teamId: up.winnerId };
  const slots = mainMatchDef(up.id).sources.map((src) => resolveSource(src, ctx, asOf));
  if (slots.some((s) => s.kind === 'pending' || s.kind === 'conflict')) return { pending: true };
  const teams = slots.filter((s) => s.kind === 'team');
  if (teams.length === 2) return { pending: true };
  return { teamId: teams[0]?.teamId || null };
}

function resolveSource(src, ctx, asOf) {
  const { env, bracket, out, m8, overrides } = ctx;
  if (src.type === 'seed') return teamOrVacant(env, bracket.slots[src.index], asOf);
  if (src.type === 'waiting') return teamOrVacant(env, bracket.waitingTeamId, asOf);
  if (src.type === 'm8-entrant') {
    if (m8.entrantId) return teamOrVacant(env, m8.entrantId, asOf);
    if (m8.conflict) return conflictSlot(out[m8.conflict].eligibleLoserIds, `Loser ${m8.conflict}`);
    if (m8.none) return vacantSlot('No eligible upper loser');
    return pendingSlot(`First eligible loser (awaiting ${m8.waitingOn})`);
  }
  if (src.type === 'loser' && m8.used && m8.from === src.match) {
    return resolveSource({ type: 'winner', match: 'M8' }, ctx, asOf);
  }
  const up = out[src.match];
  if (!up || !up.resolved) {
    return pendingSlot(`${src.type === 'winner' ? 'Winner' : 'Loser'} ${src.match}`);
  }
  if (src.type === 'winner') {
    const bye = up.record ? { teamId: up.winnerId } : byeWinnerAt(up, ctx, asOf);
    if (bye.pending) return pendingSlot(`Winner ${src.match}`);
    return bye.teamId ? teamOrVacant(env, bye.teamId, asOf) : vacantSlot(`No winner from ${src.match}`);
  }
  const info = eligibleLoserInfo(up, overrides);
  if (info.conflict) return conflictSlot(info.ids, `Loser ${src.match}`);
  if (!info.ids.length) return vacantSlot(`No eligible loser from ${src.match}`);
  if (m8MaySelect(src.match, ctx)) return pendingSlot(`Loser ${src.match} (awaiting M8 selection)`);
  return teamOrVacant(env, info.ids[0], asOf);
}

function processMatch(def, ctx) {
  const record = ctx.state.matches?.[def.id] || null;
  const slots = def.sources.map((src) => resolveSource(src, ctx, asOfRecord(record)));
  return finishMatch(def, slots, record, ctx);
}

function finishMatch(def, slots, record, ctx) {
  const { env } = ctx;
  const status = baseMatchStatus(record, slots);
  const match = {
    id: def.id,
    phase: 'main',
    side: def.side,
    discipline: disciplineForSide(def.side),
    sources: def.sources,
    slots,
    record,
    status,
    winnerId: null,
    loserIds: [],
    eligibleLoserIds: [],
    resolved: false,
  };
  slots.forEach((s) => { if (s.kind === 'team') env.lastSide.set(s.teamId, def.side); });
  checkRecordTeams(env, def.id, record, slots);
  if (status === 'complete') {
    const out = outcomeOf(record);
    match.winnerId = out.winnerId;
    match.loserIds = out.loserIds;
    match.eligibleLoserIds = def.side === 'upper'
      ? out.loserIds.filter((id) => lossesOf(env, id) === 0)
      : [];
    if (out.winnerId) addWin(env, out.winnerId);
    out.loserIds.forEach((id) => addLoss(env, id, def.id));
    match.resolved = true;
  } else if (status === 'bye') {
    const present = slots.find((s) => s.kind === 'team');
    match.winnerId = present ? present.teamId : null;
    match.resolved = true;
  }
  return match;
}

function noteConflicts(env, matches, overrides) {
  matches.forEach((m) => {
    if (m.side !== 'upper' || !m.resolved) return;
    const info = eligibleLoserInfo(m, overrides);
    if (info.conflict) {
      env.issues.push({
        type: 'placement-conflict',
        blocking: true,
        matchId: m.id,
        teamIds: info.ids,
        message: `Double forfeit in ${m.id}: both teams remain eligible but the bracket has one lower-bracket position. Director decision required.`,
      });
    }
    info.unplaced.forEach((id) => {
      if (env.withdrawn.has(id)) return;
      env.issues.push({
        type: 'unplaced-team',
        blocking: true,
        matchId: m.id,
        teamIds: [id],
        message: `A team from the ${m.id} double forfeit has no bracket position. Director must withdraw or disqualify it.`,
      });
    });
  });
}

/** Main bracket (M1–M14) in dependency order. Requires a generated bracket. */
export function deriveMain(state, env) {
  const bracket = state.bracket;
  const overrides = state.loserOverrides || {};
  const out = {};
  const ctx = {
    env, state, bracket, out, overrides, m8: { used: false }, resolveSource, byeWinnerAt, finishMatch,
  };
  MAIN_MATCHES.forEach((def) => {
    if (def.round) return;
    if (def.id === 'M8') {
      // Pre-play removal of the waiting team clears bracket.waitingTeamId
      // (M8 cancelled). After play starts, M8 stays in the topology and a
      // removed waiting team simply leaves a bye.
      const waitingId = bracket.waitingTeamId;
      const used = Boolean(waitingId);
      ctx.m8 = used ? { used: true, ...scanM8Entrant(out, overrides) } : { used: false };
      if (!used) {
        out.M8 = {
          id: 'M8', phase: 'main', side: 'lower', discipline: disciplineForSide('lower'),
          sources: def.sources, slots: [], record: null, status: 'unused', winnerId: null,
          loserIds: [], eligibleLoserIds: [], resolved: false,
        };
        return;
      }
      if (ctx.m8.none && !env.withdrawn.has(waitingId)) {
        env.issues.push({
          type: 'm8-no-opponent',
          blocking: true,
          matchId: 'M8',
          message: 'No eligible upper-bracket loser exists for the waiting team. Director decision required.',
        });
      }
    }
    out[def.id] = processMatch(def, ctx);
  });
  deriveLowerRounds(ctx);
  noteConflicts(env, Object.values(out), overrides);
  return { matches: out, m8: ctx.m8 };
}
