/**
 * Split saved results into games (every rack) and matches (race to 2+ / best of 3+).
 * Single-game rows count from `result` — their `wins` is a running session tally.
 */

/** True for race-N (N ≥ 2) and bestof-N (N ≥ 3). */
export function isMatchFormat(format) {
  const m = /^(race|bestof)-(\d+)$/.exec(String(format || ''));
  if (!m) return false;
  const n = Number(m[2]);
  return m[1] === 'race' ? n >= 2 : n >= 3;
}

function emptyRecord() {
  return {
    games: { played: 0, won: 0, lost: 0, tied: 0 },
    matches: { played: 0, won: 0, lost: 0 }
  };
}

function addRow(rec, row) {
  if (isMatchFormat(row.match_format)) {
    rec.matches.played += 1;
    if (row.result === 'win') rec.matches.won += 1;
    else if (row.result === 'loss') rec.matches.lost += 1;
    const w = row.wins;
    if (w && typeof w === 'object') {
      const me = row.my_seat === 2 ? 2 : 1;
      const won = Math.max(0, Number(w[me]) || 0);
      const lost = Math.max(0, Number(w[me === 1 ? 2 : 1]) || 0);
      rec.games.played += won + lost;
      rec.games.won += won;
      rec.games.lost += lost;
      return;
    }
  }
  rec.games.played += 1;
  if (row.result === 'win') rec.games.won += 1;
  else if (row.result === 'loss') rec.games.lost += 1;
  else rec.games.tied += 1;
}

/** @returns {{ games, matches, byMode: Record<string, { games, matches }> }} */
export function summarizeGamesAndMatches(rows = []) {
  const total = emptyRecord();
  const byMode = {};
  for (const row of rows) {
    if (!row) continue;
    addRow(total, row);
    const key = row.mode || 'unknown';
    if (!byMode[key]) byMode[key] = emptyRecord();
    addRow(byMode[key], row);
  }
  return { ...total, byMode };
}
