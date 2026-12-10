import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFargoRoster,
  divisionFargoReports,
  fargoDivisionDiscipline,
  fargoDivisionsFor,
  fargoNameToDisplay,
  matchFargoTeam,
  parseFargoTeamRosters,
} from './usaplFargoRosterImport.js';

const th = (label) => `<th class="data numeric" scope="col">${label}</th>`;
const player = (team, name, weeks) => `<tr>
<td class="highlight" data-bucket="${team}" data-th="0" data-value="${name}">${name}</td><td data-th="1" data-value="2000">2000</td><td data-th="2" data-value="${weeks}">${weeks}</td>
</tr>`;
const subtitle = (team) => `<tr class="subtitle-row"><td class="subtitle" colspan="3" data-bucket="${team}" data-value="">${team}</td></tr>`;

const report = (rows) => `<div><b>$10</b> per player</div>
<table class="tablesaw report-table-modern"><thead><tr>${th('NAME')}${th('MVP')}${th('WKS')}</tr></thead>
<tbody>${rows.join('\n')}</tbody></table>`;

const EIGHT = report([
  subtitle('Drews Qrew'), player('Drews Qrew', 'Mosley, Troy', 11), player('Drews Qrew', 'Handy, Amy', 8), player('Drews Qrew', 'Read, Christina', 1),
  subtitle('I Raq&#39;d &amp; I Ran'), player('I Raq&#39;d &amp; I Ran', 'Brown, Josh', 10),
]);
const TEN = report([
  subtitle('Drews Qrew'), player('Drews Qrew', 'Mosley, Troy', 3), player('Drews Qrew', 'Read, Christina', 9),
]);

describe('FargoRate roster import', () => {
  it('parses teams, players and weeks, decoding entities', () => {
    const teams = parseFargoTeamRosters(EIGHT);
    assert.deepEqual(teams.map((t) => t.team), ['Drews Qrew', "I Raq'd & I Ran"]);
    assert.deepEqual(teams[0].players, [
      { name: 'Mosley, Troy', weeks: 11 },
      { name: 'Handy, Amy', weeks: 8 },
      { name: 'Read, Christina', weeks: 1 },
    ]);
  });

  it('returns nothing for a report without NAME/WKS columns', () => {
    assert.deepEqual(parseFargoTeamRosters('<table><tr><th>X</th></tr></table>'), []);
    assert.deepEqual(parseFargoTeamRosters(''), []);
  });

  it('matches team names loosely and flips Last, First', () => {
    const teams = parseFargoTeamRosters(EIGHT);
    assert.equal(matchFargoTeam(teams, "Drew's Qrew")?.team, 'Drews Qrew');
    assert.equal(matchFargoTeam(teams, "i raq'd & i ran")?.team, "I Raq'd & I Ran");
    assert.equal(matchFargoTeam(teams, 'Nobody'), null);
    assert.equal(fargoNameToDisplay('Crosby, William Dee'), 'William Dee Crosby');
    assert.equal(fargoNameToDisplay('Cher'), 'Cher');
  });

  it('merges disciplines: eligible at 8+ weeks, core only for the latest session', () => {
    const team8 = matchFargoTeam(parseFargoTeamRosters(EIGHT), 'Drews Qrew');
    const team10 = matchFargoTeam(parseFargoTeamRosters(TEN), 'Drews Qrew');
    const rows = buildFargoRoster([{ discipline: '8', team: team8 }, { discipline: '10', team: team10 }]);
    const by = Object.fromEntries(rows.map((r) => [r.name, r]));
    assert.deepEqual(by['Troy Mosley'], {
      name: 'Troy Mosley', weeks: { 8: 11, 10: 3 }, eightBall: true, tenBall: false, coreEightBall: true, coreTenBall: false,
    });
    assert.equal(by['Amy Handy'].eightBall, true);
    assert.equal(by['Christina Read'].eightBall, false);
    assert.equal(by['Christina Read'].tenBall, true);
    const older = buildFargoRoster([{ discipline: '8', team: team8 }], { latestSession: false });
    assert.ok(older.every((r) => !r.coreEightBall && !r.coreTenBall));
    assert.equal(older.find((r) => r.name === 'Troy Mosley').eightBall, true);
  });

  it('maps division FargoRate IDs to disciplines in format order', () => {
    const reports = divisionFargoReports({ id: 'wed-13861-13061', format: 'Double play 8-ball & 10-ball' });
    assert.deepEqual(reports.map((r) => r.discipline), ['8', '10']);
    assert.deepEqual(divisionFargoReports({ id: 'none', format: '8-ball' }), []);
    const single = divisionFargoReports({ id: 'x', format: '10-ball', fargoDivisionId: '2aef836f-8ce3-4218-9f61-b49f017bdf93' });
    assert.deepEqual(single.map((r) => r.discipline), ['10']);
  });
});

describe('FargoRate league divisions', () => {
  const list = [
    { id: 'a', name: '13061 Wednesday 10 ball' },
    { id: 'b', name: '13062 - Weds 10 Ball' },
    { id: 'c', name: '13063 Weds 10 Ball' },
    { id: 'd', name: '13861 Wednesday 8 Ball' },
    { id: 'e', name: '13862 Weds. 8 Ball' },
    { id: 'f', name: '13863 - Weds 8 Ball' },
    { id: 'g', name: '2026 FRUSAPL Vegas Cup Tournament' },
  ];

  it('reads the discipline from the name, not the session number', () => {
    assert.equal(fargoDivisionDiscipline('13861 Wednesday 8 Ball'), '8');
    assert.equal(fargoDivisionDiscipline('13063 Weds 10 Ball'), '10');
    assert.equal(fargoDivisionDiscipline('2026 FRUSAPL Vegas Cup Tournament'), null);
  });

  it('lists each discipline newest session first', () => {
    assert.deepEqual(fargoDivisionsFor(list, '8').map((d) => d.id), ['f', 'e', 'd']);
    assert.deepEqual(fargoDivisionsFor(list, '10').map((d) => d.id), ['c', 'b', 'a']);
  });
});
