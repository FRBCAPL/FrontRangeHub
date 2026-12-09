import { describeResult } from './engine/vcOutcome.js';

export const STATUS_LABELS = {
  ready: 'Ready',
  'in-progress': 'In progress',
  complete: 'Final',
  blocked: 'Awaiting results',
  bye: 'Bye',
  carried: 'Advances',
  'not-needed': 'Not needed',
  unused: 'Not used',
};

export const TEAM_STATUS_LABELS = {
  active: 'Active',
  waiting: 'Waiting (M8)',
  eliminated: 'Eliminated',
  withdrawn: 'Withdrawn',
  disqualified: 'Disqualified',
  qualified: 'Qualified for Vegas',
};

export function teamNameOf(view, teamId) {
  return view.teamById[teamId]?.name || 'Unknown team';
}

export function slotText(view, slot) {
  if (!slot) return '—';
  if (slot.kind === 'team') return teamNameOf(view, slot.teamId);
  if (slot.kind === 'vacant') {
    if (/^no (other )?team this round$/.test(slot.label)) return slot.label.charAt(0).toUpperCase() + slot.label.slice(1);
    return `Bye (${slot.label})`;
  }
  if (slot.kind === 'conflict') return `Director decision needed (${slot.label})`;
  return slot.label;
}

export function phaseLabel(match) {
  if (match.phase === 'prelim') return 'Preliminary';
  if (match.id === 'M8') return 'Lower · conditional';
  return match.side === 'upper' ? 'Upper bracket' : 'Lower bracket';
}

export function resultText(view, match) {
  if (!match.record || match.record.status !== 'complete') return '';
  return describeResult(match.record, (id) => teamNameOf(view, id));
}

export function newOpId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `op-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
