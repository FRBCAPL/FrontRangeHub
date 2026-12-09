// Authoritative 2026 Vegas Cup topology. Every bracket size (7, 8, 9 teams,
// reduced attendance) runs on this one structure; size differences are
// expressed only through byes, vacancies and the conditional M8 waiting team.

export const EIGHT_BALL = '8-ball';
export const TEN_BALL = '10-ball';

export const PRELIM_POSITIONS = ['A', 'B', 'C', 'D', 'E'];

export const PRELIM_SCHEDULES = {
  5: [['P1', 'A', 'B'], ['P2', 'C', 'D'], ['P3', 'A', 'C'], ['P4', 'B', 'E'], ['P5', 'D', 'E']],
  4: [['P1', 'A', 'B'], ['P2', 'C', 'D'], ['P3', 'A', 'C'], ['P4', 'B', 'D']],
  3: [['P1', 'A', 'B'], ['P2', 'B', 'C'], ['P3', 'C', 'A']],
};

export const MIN_PRELIM_TEAMS = 3;
export const MAX_PRELIM_TEAMS = 5;
export const MAX_DIVISION_WINNERS = 4;
export const BRACKET_SLOT_COUNT = 8;
export const OPENING_MATCH_COUNT = 4;

const seed = (index) => ({ type: 'seed', index });
const winner = (match) => ({ type: 'winner', match });
const loser = (match) => ({ type: 'loser', match });

export const MAIN_MATCHES = [
  { id: 'M1', side: 'upper', sources: [seed(0), seed(1)] },
  { id: 'M2', side: 'upper', sources: [seed(2), seed(3)] },
  { id: 'M3', side: 'upper', sources: [seed(4), seed(5)] },
  { id: 'M4', side: 'upper', sources: [seed(6), seed(7)] },
  { id: 'M5', side: 'upper', sources: [winner('M1'), winner('M2')] },
  { id: 'M6', side: 'upper', sources: [winner('M3'), winner('M4')] },
  { id: 'M7', side: 'upper', sources: [winner('M5'), winner('M6')] },
  { id: 'M8', side: 'lower', conditional: true, sources: [{ type: 'waiting' }, { type: 'm8-entrant' }] },
  // Lower bracket is played in rounds A–D. When every source of a round is a
  // team these are the pairings; otherwise the round is re-paired (vcLowerRounds.js).
  { id: 'M9', side: 'lower', round: 'A', sources: [loser('M1'), loser('M2')] },
  { id: 'M10', side: 'lower', round: 'A', sources: [loser('M3'), loser('M4')] },
  { id: 'M11', side: 'lower', round: 'B', sources: [winner('M9'), loser('M6')] },
  { id: 'M12', side: 'lower', round: 'B', sources: [winner('M10'), loser('M5')] },
  { id: 'M13', side: 'lower', round: 'C', sources: [winner('M11'), winner('M12')] },
  { id: 'M14', side: 'lower', round: 'D', sources: [winner('M13'), loser('M7')] },
];

export const LOWER_ROUNDS = ['A', 'B', 'C', 'D'];

export const UPPER_MATCH_IDS = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7'];
export const UPPER_FINAL_ID = 'M7';
export const LOWER_FINAL_ID = 'M14';
export const M8_ID = 'M8';

export function disciplineForSide(side) {
  return side === 'lower' ? TEN_BALL : EIGHT_BALL;
}

export function isPrelimMatchId(matchId) {
  return /^P\d$/.test(String(matchId || ''));
}

export function mainMatchDef(matchId) {
  return MAIN_MATCHES.find((m) => m.id === matchId) || null;
}

export function sourceLabel(src) {
  if (src.type === 'seed') return `Seed slot ${src.index + 1}`;
  if (src.type === 'winner') return `Winner ${src.match}`;
  if (src.type === 'loser') return `Eligible loser ${src.match}`;
  if (src.type === 'waiting') return 'Waiting team';
  return 'M8 opponent (first eligible upper loser)';
}
