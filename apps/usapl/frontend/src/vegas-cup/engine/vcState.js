export const VC_SCHEMA = 1;

export function createEventState({ eventId, name, year, now }) {
  return {
    schema: VC_SCHEMA,
    eventId,
    name: name || `${year} Vegas Cup`,
    year,
    createdAt: now,
    status: 'setup',
    teams: [],
    prelim: { positions: null },
    bracket: null,
    matches: {},
    withdrawals: {},
    loserOverrides: {},
    history: [],
    appliedOps: [],
    seq: 0,
  };
}

export function normalizeTeamName(name) {
  return String(name || '').trim().replace(/\s+/g, ' ');
}

export function teamNameKey(name) {
  return normalizeTeamName(name).toLowerCase();
}

export function teamName(state, teamId) {
  return state.teams.find((t) => t.id === teamId)?.name || 'Unknown team';
}

/** Light structural check used when restoring a backup or loading saved state. */
export function validateEventShape(state) {
  if (!state || typeof state !== 'object') return 'Not a Vegas Cup event.';
  if (state.schema !== VC_SCHEMA) return 'Unsupported Vegas Cup backup version.';
  if (!Array.isArray(state.teams) || typeof state.matches !== 'object') return 'Backup is missing teams or matches.';
  if (!['setup', 'running'].includes(state.status)) return 'Backup has an unknown status.';
  if (!Array.isArray(state.history) || !Array.isArray(state.appliedOps)) return 'Backup is missing history.';
  return '';
}
