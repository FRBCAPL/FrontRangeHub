/**
 * Single-game sessions start a fresh engine match per game (wins reset to 0–0),
 * so the HUD keeps a running tally by adding each match's new wins exactly once.
 */

/**
 * @param {{ matchId: unknown, 1: number, 2: number }|null} seen  last wins applied
 * @param {{ 1?: number, 2?: number }} wins  absolute engine wins for `matchId`
 * @param {unknown} matchId
 * @returns {{ seen: { matchId: unknown, 1: number, 2: number }, delta: { 1: number, 2: number } }}
 */
export function nextSessionTally(seen, wins, matchId = null) {
  const p1 = Number(wins?.[1]) || 0;
  const p2 = Number(wins?.[2]) || 0;
  const sameMatch = Boolean(seen) && seen.matchId === matchId;
  return {
    seen: { matchId, 1: p1, 2: p2 },
    delta: {
      1: Math.max(0, p1 - (sameMatch ? seen[1] : 0)),
      2: Math.max(0, p2 - (sameMatch ? seen[2] : 0))
    }
  };
}

/** Saved session tally; falls back to the engine match wins if missing or invalid. */
export function readSessionScores(saved, fallback) {
  const n1 = Number(saved?.[1]);
  const n2 = Number(saved?.[2]);
  const valid = (n) => Number.isInteger(n) && n >= 0 && n < 10000;
  if (!valid(n1) || !valid(n2)) return fallback;
  return { 1: Math.max(n1, fallback[1]), 2: Math.max(n2, fallback[2]) };
}
