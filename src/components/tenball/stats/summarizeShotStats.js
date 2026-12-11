/**
 * Roll up per-match `details` (shot stats) across saved match results.
 * Matches saved before shot stats existed have no details and are skipped.
 */

const SUM_KEYS = [
  'racksPlayed', 'racksWon', 'breaks', 'breaksMade', 'dryBreaks', 'breakScratches', 'breakBalls',
  'breakAndRuns', 'runOuts', 'goldenBreaks', 'fouls', 'scratches'
];
const MAX_KEYS = ['bestTurn', 'highRun'];

function emptyBag() {
  const bag = { matches: 0 };
  for (const k of [...SUM_KEYS, ...MAX_KEYS]) bag[k] = 0;
  return bag;
}

function addInto(bag, d) {
  bag.matches += 1;
  for (const k of SUM_KEYS) bag[k] += Number(d[k]) || 0;
  for (const k of MAX_KEYS) bag[k] = Math.max(bag[k], Number(d[k]) || 0);
}

export function summarizeShotStats(rows = []) {
  const total = emptyBag();
  const byDiscipline = {};
  for (const row of rows) {
    const d = row?.details;
    if (!d || typeof d !== 'object') continue;
    addInto(total, d);
    const key = row.discipline || 'unknown';
    if (!byDiscipline[key]) byDiscipline[key] = emptyBag();
    addInto(byDiscipline[key], d);
  }
  return { total, byDiscipline };
}

/** "61%" or "—" when there is nothing to divide by. */
export function pct(part, whole) {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : '—';
}

/** One decimal average or "—". */
export function avg(part, whole) {
  return whole > 0 ? (part / whole).toFixed(1) : '—';
}
