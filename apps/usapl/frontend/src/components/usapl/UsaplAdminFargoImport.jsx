import React, { useMemo } from 'react';
import { useUsaplFargoSessions } from '../../hooks/useUsaplFargoSessions.js';
import { useUsaplVegasEligibleTeams } from '../../hooks/useUsaplVegasEligibleTeams.js';
import { useUsaplVegasRosters } from '../../hooks/useUsaplVegasRosters.js';
import { useUsaplVegasSeedStats } from '../../hooks/useUsaplVegasSeedStats.js';
import { fargoTeamKey } from '../../data/usaplFargoRosterImport.js';
import UsaplAdminSubnav from './UsaplAdminSubnav.jsx';
import UsaplAdminFargoSessions from './UsaplAdminFargoSessions.jsx';
import UsaplAdminFargoEligibility from './UsaplAdminFargoEligibility.jsx';

/** Admin: save FargoRate sessions, then build Vegas Cup rosters from eligibility across them. */
export default function UsaplAdminFargoImport() {
  const sessionsState = useUsaplFargoSessions();
  const rosters = useUsaplVegasRosters();
  const seeds = useUsaplVegasSeedStats();
  const eligible = useUsaplVegasEligibleTeams();

  const siteTeams = useMemo(() => {
    const map = new Map();
    [...seeds.board, ...seeds.ineligible].forEach((row) => row?.name && map.set(fargoTeamKey(row.name), row.name));
    (eligible.rows || []).forEach((row) => row?.teamName && map.set(fargoTeamKey(row.teamName), row.teamName));
    return map;
  }, [seeds.board, seeds.ineligible, eligible.rows]);

  return (
    <section className="usapl-admin-fargo">
      <UsaplAdminSubnav />
      <h2>FargoRate rosters</h2>
      <p className="usapl-lede">
        Save each session&apos;s weeks from FargoRate, then turn the eligibility results into Vegas Cup rosters.
      </p>
      <UsaplAdminFargoSessions state={sessionsState} />
      <UsaplAdminFargoEligibility sessionsState={sessionsState} rosters={rosters} siteTeams={siteTeams} />
    </section>
  );
}
