import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadComponent, render } from './vcRenderKit.js';
import { createEventState, deriveTournament } from '../engine/vcEngine.js';
import { makeTeams, must, playPrelimsByBits, runningEvent } from '../engine/vcTestKit.js';

const noop = () => ({ ok: true });

function states() {
  const out = {};
  out.setup = createEventState({ eventId: 'e', year: 2026, now: 'n' });
  out.prelimsLive = must(runningEvent(4, 5, 1), 'startMatch', { matchId: 'P1' });
  let s = playPrelimsByBits(runningEvent(4, 5, 2), 0b01001);
  out.nineTeam = s;
  const v = deriveTournament(s);
  s = must(s, 'recordResult', { matchId: 'M1', result: { kind: 'winner', winnerId: v.matchById.M1.slots[1].teamId } });
  s = must(s, 'startMatch', { matchId: 'M8' });
  out.m8Live = s;
  let c = playPrelimsByBits(runningEvent(4, 5, 4), 0b11111);
  const cv = deriveTournament(c);
  const m = ['M1', 'M2', 'M3', 'M4'].find((id) => cv.matchById[id].slots.some((x) => x.teamId === c.prelim.positions.A));
  c = must(c, 'recordResult', { matchId: m, result: { kind: 'double-forfeit' } });
  out.conflict = c;
  let done = playPrelimsByBits(runningEvent(4, 5, 5), 0b00000);
  for (let i = 0; i < 30; i += 1) {
    const dv = deriveTournament(done);
    const next = dv.matches.find((x) => x.status === 'ready');
    if (!next) break;
    done = must(done, 'recordResult', { matchId: next.id, result: { kind: 'winner', winnerId: next.slots[0].teamId } });
  }
  out.complete = done;
  let carried = playPrelimsByBits(runningEvent(4, 5, 5), 0b00110);
  for (let i = 0; i < 30; i += 1) {
    const cv2 = deriveTournament(carried);
    const next = cv2.matches.find((x) => x.status === 'ready');
    if (!next) break;
    carried = must(carried, 'recordResult', { matchId: next.id, result: { kind: 'winner', winnerId: next.slots[i % 3 ? 0 : 1].teamId } });
  }
  out.carriedFinal = carried;
  return out;
}

describe('director screens render for every phase', () => {
  const all = states();
  for (const [label, state] of Object.entries(all)) {
    it(`${label}`, async () => {
      const view = deriveTournament(state);
      const props = { view, state, dispatch: noop, onAction: noop, setMessage: noop };
      const control = await render('VegasCupControl.jsx', props);
      const prelims = await render('VegasCupPrelims.jsx', props);
      const bracket = await render('VegasCupBracket.jsx', props);
      const teams = await render('VegasCupTeams.jsx', props);
      const log = await render('VegasCupHistory.jsx', props);
      const results = await render('VegasCupResults.jsx', { ...props, title: 'Cup' });
      [control, prelims, bracket, teams, log, results].forEach((html) => assert.ok(html.length > 20));
      if (label === 'complete') assert.match(results, /Vegas qualifiers/);
      assert.doesNotMatch(results, /undefined|NaN/);
      if (label === 'complete') assert.match(control, /Vegas qualifiers/);
      const tv = [await render('VegasCupTvPanels.jsx', { view }, 'TvLivePanel')];
      if (view.phase === 'prelims') tv.push(await render('VegasCupTvPanels.jsx', { view }, 'TvPrelimStandings'));
      if (view.main) {
        const board = await render('VegasCupBracketDiagram.jsx', { view });
        assert.doesNotMatch(board, /vcd-clickable|role="button"/, `${label}: TV bracket is read-only`);
        tv.push(board);
      }
      if (label === 'carriedFinal') assert.equal(view.matchById.M14.status, 'carried', 'fixture: lower final advanced without a match');
      if (view.complete) {
        const html = tv[tv.length - 1];
        view.qualifierIds.forEach((id) => assert.match(html, new RegExp(`★ ${view.teamById[id].name}`), `${label}: qualifier boxes filled`));
        const { buildResults } = await import('../vcStats.js');
        const standings = await render('VegasCupTvPanels.jsx', { results: buildResults(view, state) }, 'TvStandingsPanel');
        assert.equal((standings.match(/vct-row-q/g) || []).length, 2);
        tv.push(standings);
      }
      tv.forEach((html) => assert.doesNotMatch(html, /undefined|NaN|<button/, `${label}: TV panel`));
      if (label === 'prelimsLive') assert.match(tv[0], /Now playing[\s\S]*P1/);
      if (label === 'conflict') assert.match(control, /Director attention needed/);
      if (label === 'm8Live') assert.match(bracket, /M8/);
      if (view.main) {
        const clickable = (bracket.match(/vcd-clickable/g) || []).length;
        const expected = view.matches.filter((m) => m.phase === 'main' && m.status !== 'unused'
          && (m.status === 'in-progress' || (m.status === 'ready' && !m.busyTeamIds.length)
            || (m.status === 'complete' && !m.record?.result?.withdrawal))).length;
        assert.equal(clickable, expected, `${label}: clickable bracket boxes`);
      }
      const pub = await render('VegasCupPublicBracket.jsx', { view }, 'PublicBracketBody');
      assert.doesNotMatch(pub, /undefined|NaN|<button|vcd-clickable/, `${label}: public bracket is read-only`);
      if (view.phase === 'prelims') {
        assert.match(pub, /Main bracket round 1/);
        view.dwDraw.forEach((d) => assert.match(pub, new RegExp(`★ ${view.teamById[d.teamId].name}`)));
      }
      if (label === 'setup') {
        const setup = await render('VegasCupSetup.jsx', { ...props, year: 2026 });
        assert.match(setup, /Participating teams/);
      }
      for (const match of view.matches.filter((m) => ['ready', 'in-progress', 'complete'].includes(m.status)).slice(0, 4)) {
        const form = await render('VegasCupResultForm.jsx', { view, match, mode: match.status === 'complete' ? 'correct' : 'enter', onSubmit: noop, onClear: noop, onClose: noop });
        assert.match(form, match.phase === 'prelim' ? /Final team scores/ : /Select winner/);
      }
    });
  }

  it('TV results read winner first, with the winner’s score first', async () => {
    const { resultLine } = await loadComponent('VegasCupTvPanels.jsx');
    let s = runningEvent(4, 5, 1);
    const v0 = deriveTournament(s);
    const [a, b] = v0.matchById.P1.slots.map((x) => x.teamId);
    s = must(s, 'recordResult', { matchId: 'P1', result: { kind: 'score', scoreA: 231, scoreB: 432 } });
    const v1 = deriveTournament(s);
    assert.deepEqual(resultLine(v1, v1.matchById.P1), { winner: v1.teamById[b].name, detail: `def. ${v1.teamById[a].name}`, score: '432–231' });
    const [c, d] = v1.matchById.P2.slots.map((x) => x.teamId);
    s = must(s, 'recordResult', { matchId: 'P2', result: { kind: 'forfeit', forfeitTeamId: c } });
    const v2 = deriveTournament(s);
    assert.deepEqual(resultLine(v2, v2.matchById.P2), { winner: v2.teamById[d].name, detail: `forfeit by ${v2.teamById[c].name}`, score: 'FF' });
  });

  it('after the draw (before start) the public sees matchups and division winners', async () => {
    let s = createEventState({ eventId: 'e', year: 2026, now: 'n' });
    s = must(s, 'setTeams', { teams: makeTeams(4, 5) });
    s = must(s, 'drawPrelims', {});
    const view = deriveTournament(s);
    const pub = await render('VegasCupPublicBracket.jsx', { view }, 'PublicBracketBody');
    assert.match(pub, /Preliminary round/);
    assert.match(pub, /P1/);
    assert.equal((pub.match(/★ Winner/g) || []).length, 4);
    assert.match(pub, /Starts 12:00 PM \(noon\)/);
    assert.match(pub, /Starts about 3:00 PM, after prelims finish/);
    const setup = await render('VegasCupSetup.jsx', { state: s, view, dispatch: noop, year: 2026 });
    assert.match(setup, /Main bracket round 1/);
    assert.doesNotMatch(setup, /Starts /);
  });

  it('event list shows phase, archive and remove; archived events fold away', async () => {
    const ev = (id, state, extra = {}) => ({ id, name: `Cup ${id}`, is_rehearsal: false, revision: 1, updated_at: '2026-12-09T10:00:00Z', archived_at: null, state, ...extra });
    const events = [ev('live', all.prelimsLive), ev('done', all.complete), ev('old', all.complete, { archived_at: '2026-12-01T00:00:00Z' })];
    const base = { events, year: 2026, busyId: '', onOpen: noop, onArchive: noop, onRemove: noop };
    const html = await render('VegasCupEventList.jsx', { ...base, archiveReady: true });
    assert.match(html, /Preliminaries/);
    assert.match(html, /Complete/);
    assert.equal((html.match(/>Archive</g) || []).length, 2);
    assert.equal((html.match(/>Restore</g) || []).length, 1);
    assert.equal((html.match(/>Remove</g) || []).length, 3);
    assert.match(html, /Archived \(1\)/);
    const noSql = await render('VegasCupEventList.jsx', { ...base, archiveReady: false });
    assert.doesNotMatch(noSql, />Archive</);
    assert.match(noSql, /usapl-vegas-cup-archive-2026-12\.sql/);
  });

  it('save status shows saved, unsaved and stale clearly', async () => {
    const base = { eventId: 'e', row: { name: 'Cup' }, state: all.setup, onRetry: noop, onReload: noop, onRestore: noop };
    const saved = await render('VegasCupSaveStatus.jsx', { ...base, sync: { revision: 3, dirty: false, stale: false, lastSavedAt: null } });
    assert.match(saved, /Saved · revision 3/);
    const unsaved = await render('VegasCupSaveStatus.jsx', { ...base, sync: { revision: 3, dirty: true, unsavedCount: 2, offline: true, stale: false } });
    assert.match(unsaved, /NOT SAVED · 2 change/);
    assert.match(unsaved, /offline, retrying/);
    const stale = await render('VegasCupSaveStatus.jsx', { ...base, sync: { revision: 3, dirty: true, stale: true } });
    assert.match(stale, /another window/);
  });
});
