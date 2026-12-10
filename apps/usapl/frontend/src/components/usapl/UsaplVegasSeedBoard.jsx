import React, { useMemo, useState } from 'react';
import { USAPL_VEGAS_CUP } from '../../data/usaplVegasCup.js';
import { useUsaplVegasEligibleTeams } from '../../hooks/useUsaplVegasEligibleTeams.js';
import { useUsaplVegasRosters } from '../../hooks/useUsaplVegasRosters.js';
import { useUsaplVegasSeedStats } from '../../hooks/useUsaplVegasSeedStats.js';
import UsaplVegasCupCard from './UsaplVegasCupCard.jsx';
import UsaplVegasEligibleSection from './UsaplVegasEligibleSection.jsx';
import UsaplVegasPdfPreviewModal from './UsaplVegasPdfPreviewModal.jsx';
import UsaplVegasRosterModal from './UsaplVegasRosterModal.jsx';
import UsaplVegasSeedRow from './UsaplVegasSeedRow.jsx';
import UsaplVegasSeedRules from './UsaplVegasSeedRules.jsx';
import UsaplVegasSeedSection from './UsaplVegasSeedSection.jsx';
import './usaplVegasSeeds.css';

export default function UsaplVegasSeedBoard({ canAdmin = false }) {
  const {
    board,
    ineligible,
    pending,
    setEligible,
    busyKey,
    tableMissing,
    error,
  } = useUsaplVegasSeedStats();
  const rosters = useUsaplVegasRosters();
  const eligible = useUsaplVegasEligibleTeams();
  const [openTeam, setOpenTeam] = useState(null);
  const [pdfOpen, setPdfOpen] = useState(false);

  const winnerKeys = useMemo(() => {
    const keys = new Set();
    [...board, ...ineligible].forEach((row) => {
      if (row?.key) keys.add(row.key);
    });
    return keys;
  }, [board, ineligible]);

  const eligibleTeams = useMemo(
    () => (eligible.rows || []).filter((row) => !winnerKeys.has(row.teamKey)),
    [eligible.rows, winnerKeys]
  );

  const rosterCount = useMemo(() => {
    const keys = [...board.map((row) => row.key), ...eligibleTeams.map((row) => row.teamKey)];
    return keys.filter((key) => rosters.byKey.has(key)).length;
  }, [board, eligibleTeams, rosters.byKey]);

  const openRoster = openTeam
    ? rosters.byKey.get(openTeam.key) || null
    : null;

  const seedRow = (row) => (
    <UsaplVegasSeedRow
      key={row.key}
      row={row}
      canAdmin={canAdmin}
      busy={busyKey === row.key || rosters.busyKey === row.key}
      hasRoster={rosters.byKey.has(row.key)}
      onEligibleChange={setEligible}
      onOpenRoster={setOpenTeam}
    />
  );

  return (
    <UsaplVegasCupCard id="vegas-seeds" wide>
      <details className="usapl-facts usapl-vegas-fold usapl-seed-fold">
        <summary>
          <span className="usapl-vegas-fold-title">{USAPL_VEGAS_CUP.year} Vegas Cup Seeding</span>
          <span className="usapl-seed-stats">
            <span><strong>{board.length}</strong> seeded</span>
            <span><strong>{eligibleTeams.length}</strong> eligible</span>
            <span><strong>{rosterCount}</strong> rosters posted</span>
          </span>
          <span className="usapl-seed-fold-actions">
            <span className="usapl-vegas-fold-action">
              <span className="is-show">Show Team Seeding &amp; Rosters</span>
              <span className="is-hide">Hide Seeding &amp; Rosters</span>
              <span className="usapl-seed-fold-chevron" aria-hidden="true">▾</span>
            </span>
            <button
              type="button"
              className="usapl-vegas-fold-action usapl-seed-print-btn"
              disabled={rosters.loading}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setPdfOpen(true);
              }}
            >
              Print Rosters
            </button>
          </span>
        </summary>
        <div className="usapl-facts-body usapl-seed-body">
          <p className="usapl-seed-intro">
            Division winners are seeded by how many divisions they won.
            <br />
            <strong>Tap a team name</strong> to see its tournament roster.
          </p>
          <UsaplVegasSeedRules />
          {canAdmin && tableMissing ? <p className="usapl-note">{error}</p> : null}
          {canAdmin && error && !tableMissing ? <p className="usapl-note">{error}</p> : null}
          {canAdmin && rosters.tableMissing ? <p className="usapl-note">{rosters.error}</p> : null}
          {canAdmin && rosters.error && !rosters.tableMissing ? <p className="usapl-note">{rosters.error}</p> : null}

          <UsaplVegasSeedSection
            title="Division champions"
            count={board.length}
            hint="Seeded for the Vegas Cup bracket."
          >
            {board.length ? (
              <ol className="usapl-seed-list">{board.map(seedRow)}</ol>
            ) : (
              <p className="usapl-seed-empty">
                Seeds fill in as division winners are posted.
              </p>
            )}
          </UsaplVegasSeedSection>

          <UsaplVegasEligibleSection
            canAdmin={canAdmin}
            winnerKeys={winnerKeys}
            teams={eligibleTeams}
            eligible={eligible}
            rosters={rosters}
            onOpenRoster={setOpenTeam}
          />

          {ineligible.length ? (
            <UsaplVegasSeedSection
              title="Not eligible for Vegas Cup"
              count={ineligible.length}
              tone="muted"
              hint="Won a division but are no longer active."
            >
              <ol className="usapl-seed-list">{ineligible.map(seedRow)}</ol>
            </UsaplVegasSeedSection>
          ) : null}

          {pending.length ? (
            <UsaplVegasSeedSection
              title="Division titles still to post"
              count={pending.length}
              tone="muted"
            >
              <ul className="usapl-seed-pending">
                {pending.map((slot) => (
                  <li key={slot.key}>{slot.label}</li>
                ))}
              </ul>
            </UsaplVegasSeedSection>
          ) : null}
        </div>
      </details>
      {openTeam ? (
        <UsaplVegasRosterModal
          teamName={openTeam.name}
          roster={openRoster}
          canAdmin={canAdmin}
          busy={rosters.busyKey === openTeam.key}
          onSave={rosters.saveRoster}
          onClear={rosters.clearRoster}
          onClose={() => setOpenTeam(null)}
        />
      ) : null}
      {pdfOpen ? (
        <UsaplVegasPdfPreviewModal
          getData={() => ({
            champions: board,
            eligibleTeams,
            ineligible,
            pending,
            rosters: rosters.byKey,
          })}
          onClose={() => setPdfOpen(false)}
        />
      ) : null}
    </UsaplVegasCupCard>
  );
}
