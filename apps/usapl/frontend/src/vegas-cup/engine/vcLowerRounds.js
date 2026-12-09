import { LOWER_ROUNDS, MAIN_MATCHES } from './vcTopology.js';
import { randomInt, seededRandom } from './vcRandom.js';
import { asOfRecord, pendingSlot, teamOrVacant, vacantSlot } from './vcSlots.js';

// Lower bracket by rounds. A round is paired only once every team that can
// enter it is known, so pairings never depend on which table finishes first.
// Full round: the topology pairings. Otherwise: the bye goes to the team with
// the fewest byes so far, then the choice that avoids rematches, then a draw
// seeded from the event (same result on every device and after reloads).

const ROUND_DEFS = Object.fromEntries(LOWER_ROUNDS.map((r) => [r, MAIN_MATCHES.filter((d) => d.round === r)]));
const ROUND_UPPER = {
  A: ['M1', 'M2', 'M3', 'M4'],
  B: ['M1', 'M2', 'M3', 'M4', 'M5', 'M6'],
  C: ['M1', 'M2', 'M3', 'M4', 'M5', 'M6'],
  D: ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7'],
};
const UPPER_ROUND_OF = { M1: 'A', M2: 'A', M3: 'A', M4: 'A', M5: 'B', M6: 'B', M7: 'D' };

export const BYE_LABEL = 'odd number of teams this round';
export const EMPTY_LABEL = 'no team this round';
export const CARRY_LABEL = 'no other team this round';

/**
 * Pairings are fixed as of the first match started in this round or any later
 * round; withdrawals after that never reshuffle them.
 */
function roundAsOf(round, state) {
  const later = LOWER_ROUNDS.slice(LOWER_ROUNDS.indexOf(round));
  let asOf = Number.POSITIVE_INFINITY;
  later.forEach((r) => ROUND_DEFS[r].forEach((d) => {
    const rec = state.matches?.[d.id];
    if (rec) asOf = Math.min(asOf, asOfRecord(rec));
  }));
  return asOf;
}

/** Team that moved on from a lower match without (or after) playing it, as of `asOf`. */
export function lowerAdvancer(m, env, asOf) {
  if (!m.resolved) return pendingSlot(`Winner ${m.id}`);
  if (m.record) return m.winnerId ? teamOrVacant(env, m.winnerId, asOf) : vacantSlot(`No winner from ${m.id}`);
  const present = (m.assigned || []).filter((id) => teamOrVacant(env, id, asOf).kind === 'team');
  if (present.length === 1) return teamOrVacant(env, present[0], asOf);
  if (!present.length) return vacantSlot(`No team from ${m.id}`);
  return pendingSlot(`Winner ${m.id}`);
}

function upstreamIds(round, ctx) {
  const ids = [...ROUND_UPPER[round]];
  const { m8 } = ctx;
  if (m8.used && m8.from && LOWER_ROUNDS.indexOf(UPPER_ROUND_OF[m8.from]) <= LOWER_ROUNDS.indexOf(round)) ids.push('M8');
  LOWER_ROUNDS.slice(0, LOWER_ROUNDS.indexOf(round)).forEach((r) => ROUND_DEFS[r].forEach((d) => ids.push(d.id)));
  return ids;
}

function byeCounts(round, ctx, asOf) {
  const counts = new Map();
  upstreamIds(round, ctx).forEach((id) => {
    const m = ctx.out[id];
    if (!m || m.record || !m.resolved) return;
    let teamId = null;
    if (m.round) {
      const adv = lowerAdvancer(m, ctx.env, asOf);
      teamId = adv.kind === 'team' ? adv.teamId : null;
    } else {
      const adv = ctx.byeWinnerAt(m, ctx, asOf);
      teamId = adv.teamId || null;
    }
    if (teamId) counts.set(teamId, (counts.get(teamId) || 0) + 1);
  });
  return counts;
}

function playedPairs(round, ctx) {
  const pairs = new Set();
  const add = (rec) => {
    if (rec?.status === 'complete' && rec.teams?.length === 2) pairs.add([...rec.teams].sort().join('|'));
  };
  Object.entries(ctx.state.matches || {}).forEach(([id, rec]) => { if (/^P\d$/.test(id)) add(rec); });
  upstreamIds(round, ctx).forEach((id) => add(ctx.state.matches?.[id]));
  return pairs;
}

function resolveEntry(src, ctx, asOf) {
  if (src.type === 'winner') return { slot: lowerAdvancer(ctx.out[src.match], ctx.env, asOf), origin: src.match, drop: false };
  const viaM8 = ctx.m8.used && ctx.m8.from === src.match;
  return { slot: ctx.resolveSource(src, ctx, asOf), origin: viaM8 ? 'M8' : src.match, drop: !viaM8 };
}

function matchings(list) {
  if (!list.length) return [[]];
  const [a, ...rest] = list;
  const out = [];
  rest.forEach((b, i) => {
    matchings(rest.filter((_, j) => j !== i)).forEach((m) => out.push([[a, b], ...m]));
  });
  return out;
}

function scorePairing(pairing, played) {
  let rematches = 0;
  let offTemplate = 0;
  pairing.forEach(([a, b]) => {
    if (played.has([a.slot.teamId, b.slot.teamId].sort().join('|'))) rematches += 1;
    if (a.match !== b.match) offTemplate += 1;
  });
  return [rematches, offTemplate];
}

function better(x, y) {
  for (let i = 0; i < x.length; i += 1) if (x[i] !== y[i]) return x[i] < y[i];
  return false;
}

function bestPairing(teams, played) {
  let best = null;
  matchings(teams).forEach((p) => {
    const score = scorePairing(p, played);
    if (!best || better(score, best.score)) best = { pairing: p, score };
  });
  return best;
}

function seededDraw(key, n) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return randomInt(n, seededRandom(h >>> 0));
}

/** Who plays whom in a round, or why it cannot be paired yet. */
export function pairRound(round, ctx) {
  const defs = ROUND_DEFS[round];
  const asOf = roundAsOf(round, ctx.state);
  const entries = defs.flatMap((d, mi) => d.sources.map((src, si) => ({ pos: mi * 2 + si, match: mi, ...resolveEntry(src, ctx, asOf) })));
  const waiting = entries.find((e) => e.slot.kind === 'pending' || e.slot.kind === 'conflict');
  if (waiting) return { ready: false, label: `Round ${round} — awaiting ${waiting.slot.label}` };

  const teams = entries.filter((e) => e.slot.kind === 'team');
  if (teams.length === entries.length) {
    return { ready: true, games: defs.map((_, mi) => ({ entries: [entries[mi * 2], entries[mi * 2 + 1]] })) };
  }

  if (teams.length === 1) {
    // Alone in the round: moves on without a bye box, but it still counts as a
    // bye when later byes are shared out.
    const games = defs.map(() => ({ entries: [null, null], emptyLabel: EMPTY_LABEL }));
    games[0] = { entries: [teams[0], null], emptyLabel: CARRY_LABEL };
    return { ready: true, games, repaired: true, carried: true };
  }
  const played = playedPairs(round, ctx);
  let byeEntry = null;
  let rest = teams;
  if (teams.length % 2 === 1) {
    const counts = byeCounts(round, ctx, asOf);
    const byesOf = (e) => counts.get(e.slot.teamId) || 0;
    const fewest = Math.min(...teams.map(byesOf));
    let candidates = teams.filter((e) => byesOf(e) === fewest);
    const rematchesWithout = (c) => (bestPairing(teams.filter((t) => t !== c), played)?.score[0] ?? 0);
    const leastRematch = Math.min(...candidates.map(rematchesWithout));
    candidates = candidates.filter((c) => rematchesWithout(c) === leastRematch);
    const key = [ctx.state.eventId, ctx.state.createdAt, round, ...candidates.map((c) => c.slot.teamId)].join('|');
    byeEntry = candidates.length === 1 ? candidates[0] : candidates[seededDraw(key, candidates.length)];
    rest = teams.filter((t) => t !== byeEntry);
  }
  const pairs = bestPairing(rest, played)?.pairing || [];
  const games = defs.map(() => ({ entries: [null, null], emptyLabel: EMPTY_LABEL }));
  pairs.forEach(([a, b], i) => { games[i] = { entries: a.pos < b.pos ? [a, b] : [b, a] }; });
  if (byeEntry) games[pairs.length] = { entries: [byeEntry, null], emptyLabel: BYE_LABEL };
  return { ready: true, games, repaired: true };
}

/** Builds M9–M14 round by round onto ctx.out. */
export function deriveLowerRounds(ctx) {
  LOWER_ROUNDS.forEach((round) => {
    const plan = pairRound(round, ctx);
    ROUND_DEFS[round].forEach((def, mi) => {
      const record = ctx.state.matches?.[def.id] || null;
      const matchAsOf = asOfRecord(record);
      let slots;
      let assigned = [];
      let origins = [null, null];
      if (!plan.ready) {
        slots = [pendingSlot(plan.label), pendingSlot(plan.label)];
      } else {
        const game = plan.games[mi];
        assigned = game.entries.filter(Boolean).map((e) => e.slot.teamId);
        origins = game.entries.map((e) => (e ? { from: e.origin, drop: e.drop } : null));
        slots = game.entries.map((e) => (e ? teamOrVacant(ctx.env, e.slot.teamId, matchAsOf) : vacantSlot(game.emptyLabel)));
      }
      const match = ctx.finishMatch(def, slots, record, ctx);
      match.round = round;
      match.assigned = assigned;
      match.origins = origins;
      match.repaired = Boolean(plan.repaired);
      if (plan.ready && !assigned.length && !record) match.status = 'not-needed';
      if (plan.carried && assigned.length && !record && match.status === 'bye') match.status = 'carried';
      ctx.out[def.id] = match;
    });
  });
}
