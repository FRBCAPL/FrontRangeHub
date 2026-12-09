// Exhaustive main-bracket search used by tests. Plays results straight onto a
// cloned state and re-derives with the production engine (deriveTournament).
import { deriveTournament } from './vcDerive.js';
import { PRELIM_SCHEDULES } from './vcTopology.js';
import { checkInvariants, playPrelimsByBits, runningEvent } from './vcTestKit.js';

/** Distinct orderings of a multiset of string tokens. */
function distinctPermutations(tokens) {
  const counts = new Map();
  tokens.forEach((t) => counts.set(t, (counts.get(t) || 0) + 1));
  const out = [];
  const walk = (prefix) => {
    if (prefix.length === tokens.length) { out.push([...prefix]); return; }
    for (const [t, c] of counts) {
      if (!c) continue;
      counts.set(t, c - 1);
      prefix.push(t);
      walk(prefix);
      prefix.pop();
      counts.set(t, c);
    }
  };
  walk([]);
  return out;
}

function combinations(list, k) {
  if (k === 0) return [[]];
  if (list.length < k) return [];
  const [head, ...rest] = list;
  return [...combinations(rest, k - 1).map((c) => [head, ...c]), ...combinations(rest, k)];
}

function signature(slots, waitingId, lossOf) {
  const parts = [];
  for (let m = 0; m < 4; m += 1) {
    const pair = [slots[m * 2], slots[m * 2 + 1]].map((id) => (id ? String(lossOf(id)) : 'x')).sort();
    parts.push(pair.join(''));
  }
  return `${parts.join('|')}${waitingId ? '+W' : ''}`;
}

/** Every distinct loss arrangement reachable from real preliminary outcomes. */
export function feasibleArrangements() {
  const seen = new Map();
  for (const n of [3, 4, 5]) {
    const count = PRELIM_SCHEDULES[n].length;
    for (let bits = 0; bits < 2 ** count; bits += 1) {
      for (let dw = 0; dw <= 4; dw += 1) {
        const s = playPrelimsByBits(runningEvent(dw, n, 5 + bits), bits);
        if (!s.bracket || deriveTournament(s).complete) continue;
        const view = deriveTournament(s);
        const lossOf = (id) => view.teamById[id].losses;
        const b = s.bracket;
        const dwIds = b.dwIds;
        const others = b.fieldIds.filter((id) => !dwIds.includes(id) && id !== b.waitingTeamId);
        const byLoss = { 0: others.filter((id) => lossOf(id) === 0), 1: others.filter((id) => lossOf(id) === 1) };
        for (const dwMatches of combinations([0, 1, 2, 3], dwIds.length)) {
          const base = Array(8).fill(null);
          dwMatches.forEach((m, i) => { base[m * 2] = dwIds[i]; });
          const open = base.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
          const tokens = [
            ...byLoss[0].map(() => '0'), ...byLoss[1].map(() => '1'),
            ...Array(open.length - others.length).fill('x'),
          ];
          for (const pattern of distinctPermutations(tokens)) {
            const pools = { 0: [...byLoss[0]], 1: [...byLoss[1]] };
            const slots = [...base];
            open.forEach((slotIdx, k) => { slots[slotIdx] = pattern[k] === 'x' ? null : pools[pattern[k]].shift(); });
            const sig = signature(slots, b.waitingTeamId, lossOf);
            if (seen.has(sig)) continue;
            const state = structuredClone(s);
            state.bracket = { ...state.bracket, slots };
            seen.set(sig, { sig, state, dw, n, bits });
          }
        }
      }
    }
  }
  return [...seen.values()];
}

/**
 * Depth-first over every outcome of the lowest-numbered ready match.
 * `results(a, b)` lists results to branch on. Calls onLeaf(view) where no
 * further match can be played.
 */
export function searchOutcomes(state, { results, onLeaf, onNode }) {
  const view = deriveTournament(state);
  checkInvariants(view);
  if (onNode) onNode(view, state);
  const next = view.matches.find((m) => m.status === 'ready' && m.phase === 'main');
  if (!next) {
    onLeaf(view, state);
    return;
  }
  const teams = next.slots.map((s) => s.teamId);
  for (const result of results(teams[0], teams[1])) {
    state.matches[next.id] = { status: 'complete', teams, result };
    searchOutcomes(state, { results, onLeaf, onNode });
    delete state.matches[next.id];
  }
}

export const WINNERS_ONLY = (a, b) => [
  { kind: 'winner', winnerId: a },
  { kind: 'winner', winnerId: b },
];

export const WITH_DOUBLE_FORFEIT = (a, b) => [...WINNERS_ONLY(a, b), { kind: 'double-forfeit' }];
