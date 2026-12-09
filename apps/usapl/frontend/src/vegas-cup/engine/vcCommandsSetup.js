import {
  MAX_DIVISION_WINNERS, MAX_PRELIM_TEAMS, MIN_PRELIM_TEAMS, PRELIM_POSITIONS,
} from './vcTopology.js';
import { shuffle } from './vcRandom.js';
import { refuse } from './vcErrors.js';
import { normalizeTeamName, teamName, teamNameKey } from './vcState.js';
import { prelimTeamIds, divisionWinnerIds } from './vcPrelims.js';

function requireSetup(state) {
  if (state.status !== 'setup') refuse('The tournament has started; the field is locked.');
}

function fieldProblem(state) {
  const dw = divisionWinnerIds(state).length;
  const prelim = prelimTeamIds(state).length;
  if (dw > MAX_DIVISION_WINNERS) return `At most ${MAX_DIVISION_WINNERS} division winners can be designated.`;
  if (prelim < MIN_PRELIM_TEAMS) {
    return `Only ${prelim} preliminary team(s). Fewer than three preliminary teams requires a director decision; no approved schedule exists.`;
  }
  if (prelim > MAX_PRELIM_TEAMS) {
    return `${prelim} preliminary teams. The approved schedules support three to five preliminary teams.`;
  }
  return '';
}

export function setTeams(state, { teams }) {
  requireSetup(state);
  if (!Array.isArray(teams)) refuse('Team list is missing.');
  const seenIds = new Set();
  const seenNames = new Set();
  const clean = teams.map((t) => {
    const name = normalizeTeamName(t.name);
    if (!t.id || !name) refuse('Every team needs a name.');
    if (seenIds.has(t.id)) refuse('Duplicate team id.');
    if (seenNames.has(teamNameKey(name))) refuse(`"${name}" is listed twice.`);
    seenIds.add(t.id);
    seenNames.add(teamNameKey(name));
    return { id: t.id, name, divisionWinner: Boolean(t.divisionWinner), source: t.source || 'manual' };
  });
  const dw = clean.filter((t) => t.divisionWinner).length;
  if (dw > MAX_DIVISION_WINNERS) refuse(`At most ${MAX_DIVISION_WINNERS} division winners can be designated.`);
  state.teams = clean;
  state.prelim = { positions: null };
  return { state, text: `Field updated: ${clean.length} teams, ${dw} division winner(s).` };
}

export function drawPrelims(state, _payload, ctx) {
  requireSetup(state);
  const problem = fieldProblem(state);
  if (problem) refuse(problem);
  const ids = shuffle(prelimTeamIds(state), ctx.rng);
  const positions = {};
  ids.forEach((id, i) => { positions[PRELIM_POSITIONS[i]] = id; });
  state.prelim = { positions, drawnAt: ctx.now };
  const text = Object.entries(positions).map(([p, id]) => `${p}: ${teamName(state, id)}`).join(', ');
  return { state, text: `Preliminary draw — ${text}` };
}

export function startTournament(state, _payload, ctx) {
  requireSetup(state);
  const problem = fieldProblem(state);
  if (problem) refuse(problem);
  const positions = state.prelim?.positions;
  const drawn = positions ? Object.values(positions) : [];
  const prelimIds = prelimTeamIds(state);
  if (!drawn.length || drawn.length !== prelimIds.length || !prelimIds.every((id) => drawn.includes(id))) {
    refuse('Perform the preliminary draw for the current field before starting.');
  }
  state.status = 'running';
  state.startedAt = ctx.now;
  return { state, text: 'Tournament started. Field locked.' };
}
