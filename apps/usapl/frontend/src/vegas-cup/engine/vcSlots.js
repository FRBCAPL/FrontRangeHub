// Slot states. A pending slot is never a bye: only `vacant` is a confirmed vacancy.
export const teamSlot = (teamId) => ({ kind: 'team', teamId });
export const pendingSlot = (label) => ({ kind: 'pending', label });
export const vacantSlot = (label) => ({ kind: 'vacant', label });
export const conflictSlot = (teamIds, label) => ({ kind: 'conflict', teamIds, label });

export function slotTeamIds(slots) {
  return slots.filter((s) => s.kind === 'team').map((s) => s.teamId);
}

export function createEnv(state) {
  const withdrawals = state.withdrawals || {};
  const withdrawn = new Set(Object.keys(withdrawals));
  const withdrawnSeq = new Map(Object.entries(withdrawals).map(([id, w]) => [id, w.seq ?? 0]));
  return {
    withdrawn,
    withdrawnSeq,
    losses: new Map(),
    wins: new Map(),
    eliminatedIn: new Map(),
    lastSide: new Map(),
    issues: [],
  };
}

export function lossesOf(env, teamId) {
  return env.losses.get(teamId) || 0;
}

export function addLoss(env, teamId, matchId) {
  const next = lossesOf(env, teamId) + 1;
  env.losses.set(teamId, next);
  if (next === 2) env.eliminatedIn.set(teamId, matchId);
}

export function addWin(env, teamId) {
  env.wins.set(teamId, (env.wins.get(teamId) || 0) + 1);
}

/**
 * Moment a match is resolved "as of": a recorded match is fixed at the time it
 * was created, so later withdrawals never rewrite it. Unrecorded matches see
 * every withdrawal.
 */
export function asOfRecord(record) {
  if (!record) return Number.POSITIVE_INFINITY;
  return record.seq ?? Number.NEGATIVE_INFINITY;
}

export function teamOrVacant(env, teamId, asOf) {
  if (!teamId) return vacantSlot('Bye');
  if (env.withdrawn.has(teamId) && env.withdrawnSeq.get(teamId) < asOf) return vacantSlot('Withdrawn');
  return teamSlot(teamId);
}

/** Status for a match from its record and resolved slots. */
export function baseMatchStatus(record, slots) {
  if (record?.status === 'complete') return 'complete';
  if (record?.status === 'in-progress') return 'in-progress';
  if (slots.some((s) => s.kind === 'pending' || s.kind === 'conflict')) return 'blocked';
  if (slots.some((s) => s.kind === 'vacant')) return 'bye';
  return 'ready';
}

/** Flags a record whose stored teams no longer match the derived slots. */
export function checkRecordTeams(env, matchId, record, slots) {
  if (!record) return;
  const derived = slotTeamIds(slots);
  const stored = record.teams || [];
  const same = derived.length === 2 && stored.length === 2
    && derived.every((id) => stored.includes(id));
  if (!same) {
    env.issues.push({
      type: 'mismatch',
      blocking: true,
      matchId,
      message: `${matchId} was recorded with different teams than the bracket now shows. Director review required.`,
    });
  }
}
