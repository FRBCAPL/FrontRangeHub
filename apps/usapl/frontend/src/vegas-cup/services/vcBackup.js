import { validateEventShape } from '../engine/vcState.js';

export const BACKUP_KIND = 'usapl-vegas-cup-backup';

export function buildBackup({ eventId, name, revision, state, now = new Date().toISOString() }) {
  return { kind: BACKUP_KIND, version: 1, eventId, name, revision, exportedAt: now, state };
}

export function backupFileName(name, revision) {
  const slug = String(name || 'vegas-cup').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${slug}-rev${revision}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '')}.json`;
}

/** Browser download of a backup for this event row (used before removing an event). */
export function downloadBackup(row) {
  const text = JSON.stringify(buildBackup({ eventId: row.id, name: row.name, revision: row.revision, state: row.state }), null, 1);
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = backupFileName(row.name, row.revision);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Parses and checks a backup file. Returns { backup, summary } or { error }. */
export function parseBackup(text, currentEventId) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: 'That file is not a Vegas Cup backup (not valid JSON).' };
  }
  if (data?.kind !== BACKUP_KIND || data.version !== 1) return { error: 'That file is not a Vegas Cup backup.' };
  if (data.eventId !== currentEventId) {
    return { error: 'This backup belongs to a different Vegas Cup event. Open that event to restore it.' };
  }
  const problem = validateEventShape(data.state);
  if (problem) return { error: problem };
  const results = Object.values(data.state.matches || {}).filter((m) => m.status === 'complete').length;
  return {
    backup: data,
    summary: {
      name: data.name,
      revision: data.revision,
      exportedAt: data.exportedAt,
      results,
      teams: data.state.teams.length,
      lastAction: data.state.history.at(-1)?.text || '',
    },
  };
}
