import { BRACKET_SLOT_COUNT, MAX_DIVISION_WINNERS, OPENING_MATCH_COUNT } from './vcTopology.js';
import { pick, shuffle } from './vcRandom.js';
import { rankWaitingCandidates } from './vcPrelims.js';

function sameSet(a, b) {
  return a.length === b.length && a.every((id) => b.includes(id));
}

function chooseWaiting(survivorIds, stats, rng) {
  const { ranked, topTied } = rankWaitingCandidates(survivorIds, stats);
  const chosen = topTied.length === 1 ? topTied[0] : pick(topTied, rng);
  return {
    chosen,
    draw: {
      ranked: ranked.map((r) => ({ id: r.id, key: r.key.map((v) => (Number.isFinite(v) ? v : null)) })),
      tiedIds: topTied,
      randomDraw: topTied.length > 1,
    },
  };
}

/**
 * Fresh placement: division winners in separate opening matches (random),
 * preliminary survivors randomly in the remaining positions, leftovers are byes.
 * With nine teams one preliminary survivor takes the M8 waiting position.
 */
/** Drawn division-winner slots (see drawPrelims) that are usable for this field; else null. */
export function validDwSlots(dwSlots, dwIds) {
  if (!dwSlots || typeof dwSlots !== 'object') return null;
  const used = new Set();
  const out = {};
  for (const id of dwIds) {
    const slot = dwSlots[id];
    if (!Number.isInteger(slot) || slot < 0 || slot >= BRACKET_SLOT_COUNT || slot % 2 || used.has(slot)) continue;
    used.add(slot);
    out[id] = slot;
  }
  return Object.keys(out).length ? out : null;
}

export function generateBracket({ dwIds, survivorIds, stats, dwSlots }, rng) {
  if (dwIds.length > MAX_DIVISION_WINNERS) throw new Error('More than four division winners.');
  const total = dwIds.length + survivorIds.length;
  if (total > BRACKET_SLOT_COUNT + 1) throw new Error('More than nine main-bracket teams.');
  let waitingTeamId = null;
  let waitingDraw = null;
  let upperSurvivors = survivorIds;
  if (total > BRACKET_SLOT_COUNT) {
    const w = chooseWaiting(survivorIds, stats, rng);
    waitingTeamId = w.chosen;
    waitingDraw = w.draw;
    upperSurvivors = survivorIds.filter((id) => id !== waitingTeamId);
  }
  const slots = Array(BRACKET_SLOT_COUNT).fill(null);
  const matchOrder = shuffle([...Array(OPENING_MATCH_COUNT).keys()], rng);
  const drawn = validDwSlots(dwSlots, dwIds) || {};
  Object.entries(drawn).forEach(([id, slot]) => { slots[slot] = id; });
  const freeMatches = matchOrder.filter((m) => !slots[m * 2]);
  shuffle(dwIds.filter((id) => !(id in drawn)), rng).forEach((id, i) => {
    slots[freeMatches[i] * 2] = id;
  });
  const open = shuffle(slots.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0), rng);
  shuffle(upperSurvivors, rng).forEach((id, i) => {
    slots[open[i]] = id;
  });
  return {
    slots,
    waitingTeamId,
    waitingDraw,
    fieldIds: [...dwIds, ...survivorIds],
    dwIds: [...dwIds],
    vacated: [],
  };
}

/**
 * Before main-bracket play: keep the existing placement when the field is
 * unchanged (swapping only the waiting team if a correction changed it);
 * otherwise generate a fresh placement.
 */
export function reconcileBracket(prev, field, rng) {
  const ids = [...field.dwIds, ...field.survivorIds];
  if (prev && sameSet(prev.fieldIds, ids)) {
    if (!prev.waitingTeamId) return { bracket: prev, changed: false };
    const survivors = field.survivorIds.filter((id) => prev.fieldIds.includes(id));
    const { topTied } = rankWaitingCandidates(survivors, field.stats);
    if (topTied.includes(prev.waitingTeamId)) return { bracket: prev, changed: false };
    const w = chooseWaiting(survivors, field.stats, rng);
    const slots = [...prev.slots];
    const idx = slots.indexOf(w.chosen);
    if (idx >= 0) slots[idx] = prev.waitingTeamId;
    return {
      bracket: { ...prev, slots, waitingTeamId: w.chosen, waitingDraw: w.draw },
      changed: true,
      note: 'Waiting team changed after a score correction; the two teams swapped positions.',
    };
  }
  return {
    bracket: generateBracket(field, rng),
    changed: true,
    note: prev ? 'Main-bracket field changed; bracket regenerated.' : 'Main bracket generated.',
  };
}

/** Pre-play withdrawal: vacate, move the waiting team in (random vacancy), cancel M8. */
export function relocateForWithdrawal(bracket, teamId, rng) {
  const next = {
    ...bracket,
    slots: [...bracket.slots],
    vacated: [...bracket.vacated],
    fieldIds: bracket.fieldIds.filter((id) => id !== teamId),
  };
  const notes = [];
  if (next.waitingTeamId === teamId) {
    next.waitingTeamId = null;
    notes.push('Waiting team removed; M8 cancelled.');
    return { bracket: next, notes };
  }
  const idx = next.slots.indexOf(teamId);
  if (idx >= 0) {
    next.slots[idx] = null;
    next.vacated.push(idx);
  }
  if (next.waitingTeamId && next.vacated.length) {
    const target = pick(next.vacated, rng);
    next.slots[target] = next.waitingTeamId;
    next.vacated = next.vacated.filter((i) => i !== target);
    notes.push(`Waiting team moved into seed slot ${target + 1}; M8 cancelled.`);
    next.waitingTeamId = null;
  }
  return { bracket: next, notes };
}
