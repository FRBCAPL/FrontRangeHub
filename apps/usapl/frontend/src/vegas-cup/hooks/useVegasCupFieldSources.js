import { useEffect, useState } from 'react';
import { listUsaplVegasEligibleTeams } from '../../services/usaplVegasEligibleTeams.js';
import { listUsaplVegasIneligible } from '../../services/usaplVegasIneligible.js';
import { listUsaplDivisions } from '../../services/usaplDivisions.js';
import { normalizeUsaplTeamKey, usaplVegasSeedBoard } from '../../data/usaplVegasSeeds.js';

export function teamIdForName(name) {
  return `t-${normalizeUsaplTeamKey(name)}`;
}

/** Suggested field from existing USAPL data: division champions + eligible teams. */
export function useVegasCupFieldSources(year) {
  const [sources, setSources] = useState({ loading: true, teams: [], error: '' });
  useEffect(() => {
    let alive = true;
    (async () => {
      const errors = [];
      const safe = (p, label) => p.catch((err) => { errors.push(`${label}: ${err.message || err}`); return []; });
      const [divisions, ineligible, eligible] = await Promise.all([
        safe(listUsaplDivisions(), 'Divisions'),
        safe(listUsaplVegasIneligible(year), 'Ineligible list'),
        safe(listUsaplVegasEligibleTeams(year), 'Eligible teams'),
      ]);
      const board = usaplVegasSeedBoard(divisions, year, ineligible);
      const seen = new Set();
      const teams = [];
      board.forEach((row) => {
        const id = teamIdForName(row.name);
        if (seen.has(id)) return;
        seen.add(id);
        teams.push({ id, name: row.name, divisionWinner: true, source: 'division-winner', note: row.seedLabel });
      });
      eligible.forEach((row) => {
        const id = teamIdForName(row.teamName);
        if (seen.has(id)) return;
        seen.add(id);
        teams.push({ id, name: row.teamName, divisionWinner: false, source: 'eligible', note: '' });
      });
      if (alive) setSources({ loading: false, teams, error: errors.join(' · ') });
    })();
    return () => { alive = false; };
  }, [year]);
  return sources;
}
