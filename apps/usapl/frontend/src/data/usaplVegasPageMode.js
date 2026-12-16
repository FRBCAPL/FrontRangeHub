/** Which public Vegas Cup layout is showing. */
export const USAPL_VEGAS_PAGE_BEFORE = 'before';
export const USAPL_VEGAS_PAGE_AFTER = 'after';

export function normalizeVegasPagePhase(value) {
  return value === USAPL_VEGAS_PAGE_AFTER ? USAPL_VEGAS_PAGE_AFTER : USAPL_VEGAS_PAGE_BEFORE;
}

function cleanName(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, 80);
}

function winnerRow(name, place) {
  const team = cleanName(name);
  if (!team) return null;
  return { name: team, place: cleanName(place) };
}

/** Names the admin typed. Any typed name wins over the bracket. */
export function typedVegasWinners(page) {
  return [
    winnerRow(page?.winnerOne, page?.placeOne),
    winnerRow(page?.winnerTwo, page?.placeTwo),
  ].filter(Boolean);
}

/** Finished-bracket qualifiers, in bracket order. Bracket rows have no location. */
export function bracketVegasWinners(view) {
  if (!view?.complete) return [];
  return (view.qualifiers || [])
    .map((row) => winnerRow(view.teamById?.[row.teamId]?.name, ''))
    .filter(Boolean);
}

/**
 * After-page ticker rows.
 * Typed names are used whenever at least one is filled, because this year's
 * bracket may not have finished.
 */
export function displayVegasWinners(page, view) {
  const typed = typedVegasWinners(page);
  if (typed.length) return { winners: typed, source: 'typed' };
  const bracket = bracketVegasWinners(view);
  if (bracket.length) return { winners: bracket, source: 'bracket' };
  return { winners: [], source: 'none' };
}

/** Same shape as the division-winner ticker: "Team · Location". */
export function vegasWinnerTickerItems(winners = []) {
  return winners.map((row, index) => ({
    key: `vegas-${index}-${row.name}`,
    text: [row.name, row.place].filter(Boolean).join(' · '),
  }));
}
