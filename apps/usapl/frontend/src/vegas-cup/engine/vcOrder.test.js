import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { deriveTournament } from './vcEngine.js';
import { seededRandom, randomInt } from './vcRandom.js';
import { act, checkInvariants, must } from './vcTestKit.js';
import { feasibleArrangements } from './vcMainSearch.js';

/** Decision depends only on the match and its two teams, never on timing. */
function decide(seed, matchId, teams) {
  let h = seed;
  for (const ch of `${matchId}:${[...teams].sort().join(',')}`) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return teams[h % 2];
}

function playRandomOrder(start, decisionSeed, orderSeed) {
  const rng = seededRandom(orderSeed);
  let s = start;
  for (let guard = 0; guard < 80; guard += 1) {
    const view = deriveTournament(s);
    checkInvariants(view);
    const inProgress = view.matches.filter((m) => m.status === 'in-progress');
    const ready = view.matches.filter((m) => m.status === 'ready' && !m.busyTeamIds.length);
    if (!inProgress.length && !ready.length) return { s, view };
    const finishOne = inProgress.length && (!ready.length || rng() < 0.5);
    if (finishOne) {
      const m = inProgress[randomInt(inProgress.length, rng)];
      s = must(s, 'recordResult', { matchId: m.id, result: { kind: 'winner', winnerId: decide(decisionSeed, m.id, m.record.teams) } });
    } else {
      const m = ready[randomInt(ready.length, rng)];
      s = must(s, 'startMatch', { matchId: m.id });
      const clash = view.matches.find((o) => o.id !== m.id && o.status === 'ready'
        && o.slots.some((x) => m.slots.some((y) => y.teamId === x.teamId)));
      if (clash) assert.equal(act(s, 'startMatch', { matchId: clash.id }).ok, false, 'team cannot start two matches');
    }
  }
  throw new Error('order run did not terminate');
}

function fingerprint(view) {
  const winners = view.matches.map((m) => `${m.id}:${m.status}:${m.winnerId || '-'}`).join(' ');
  return `${[...view.qualifierIds].sort().join('+')} | ${winners}`;
}

describe('out-of-order completion gives identical results', () => {
  const arrangements = feasibleArrangements();
  const picks = arrangements.filter((a, i) => a.sig.endsWith('+W') || i % 9 === 0);
  let runs = 0;
  it(`${picks.length} arrangements × 12 decision sets (512 with a waiting team) × 8 random orders`, () => {
    picks.forEach((arr) => {
      const decisionSets = arr.sig.endsWith('+W') ? 512 : 12;
      for (let d = 1; d <= decisionSets; d += 1) {
        let expected = null;
        for (let o = 1; o <= 8; o += 1) {
          const { view } = playRandomOrder(structuredClone(arr.state), d * 7919, d * 1000 + o);
          assert.ok(view.complete, `${arr.sig} d${d} o${o}: ${view.issues.map((i) => i.message).join(' | ')}`);
          const fp = fingerprint(view);
          if (expected === null) expected = fp;
          assert.equal(fp, expected, `${arr.sig} decision ${d} order ${o} diverged`);
          runs += 1;
        }
      }
    });
    console.log(`out-of-order runs: ${runs}`);
  });
});
