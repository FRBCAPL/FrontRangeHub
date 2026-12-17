import styles from './LadderPlayerManagement.module.css';

const TITLES = {
  players: 'Ladder Player Management',
  matches: 'Ladder Match Manager',
  emails: 'Email Manager',
  payments: 'Payment Approvals',
  forfeits: 'Forfeit Requests',
  overdue: 'Overdue Matches',
  tournaments: 'Tournament Management'
};

const VIEWS = [
  ['players', 'Players'],
  ['matches', 'Matches'],
  ['emails', 'Email'],
  ['payments', 'Payments'],
  ['forfeits', 'Forfeits'],
  ['overdue', 'Overdue'],
  ['tournaments', 'Tournaments']
];

const TAB_COUNTS = {
  payments: 'payments',
  forfeits: 'forfeits',
  overdue: 'overdue'
};

export default function LadderAdminToolbar({
  currentView,
  onView,
  selectedLadder,
  onLadder,
  onHome,
  counts = {},
  canMakeMatch,
  showMatchHistory,
  onAddPlayer,
  onQuickAdd,
  onApplications,
  onScoreMatch,
  onCreateMatch,
  onPendingMatches,
  onToggleHistory,
  onLms,
  onSwap,
  onFindUser,
  onTv,
  onBackup,
  onViewBackups,
  onFixPositions,
  onBulkFargo,
  onAutoBackup,
  onSmackBack
}) {
  return (
    <div className={styles.adminShell}>
      <div className={styles.topBar}>
        <h2>{TITLES[currentView] || 'Ladder Admin'}</h2>
        <div className={styles.topBarActions}>
          <div className={styles.ladderSelector}>
            <label htmlFor="ladderSelect">Ladder</label>
            <select
              id="ladderSelect"
              value={selectedLadder}
              onChange={(e) => onLadder(e.target.value)}
              className={styles.ladderSelect}
            >
              <option value="499-under">499 & Under</option>
              <option value="500-549">500-549</option>
              <option value="550-plus">550+</option>
              <option value="test-ladder">Test Ladder</option>
            </select>
          </div>
          <button type="button" className={styles.quietButton} onClick={onHome}>
            Ladder home
          </button>
        </div>
      </div>

      <div className={styles.viewTabs} role="tablist">
        {VIEWS.map(([id, label]) => {
          const waiting = TAB_COUNTS[id] ? Number(counts[TAB_COUNTS[id]] || 0) : 0;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={currentView === id}
              className={currentView === id ? styles.viewTabActive : styles.viewTab}
              onClick={() => onView(id)}
            >
              {label}
              {waiting > 0 ? <span className={styles.tabCount}>{waiting}</span> : null}
            </button>
          );
        })}
      </div>

      {currentView === 'players' && (
        <>
          <div className={styles.actionBar}>
            <button type="button" className={styles.quietButton} onClick={onAddPlayer}>Add player</button>
            <button type="button" className={styles.quietButton} onClick={onQuickAdd}>Quick add</button>
            <button type="button" className={styles.quietButton} onClick={onApplications}>Applications</button>
            <button type="button" className={styles.quietButton} onClick={onScoreMatch} disabled={!canMakeMatch}>Score match</button>
            <button type="button" className={styles.quietButton} onClick={onCreateMatch} disabled={!canMakeMatch}>Create match</button>
            <button type="button" className={styles.quietButton} onClick={onPendingMatches}>Pending matches</button>
            <button type="button" className={styles.quietButton} onClick={onToggleHistory}>
              {showMatchHistory ? 'Hide history' : 'Match history'}
            </button>
            <button type="button" className={styles.quietButton} onClick={onLms}>LMS</button>
          </div>
          <details className={styles.moreTools}>
            <summary>More tools</summary>
            <p className={styles.toolLabel}>Lookups and backups</p>
            <div className={styles.actionBar}>
              <button type="button" className={styles.quietButton} onClick={onFindUser}>Find user</button>
              <button type="button" className={styles.quietButton} onClick={onTv}>TV displays</button>
              <button type="button" className={styles.quietButton} onClick={onBackup}>Backup ladder</button>
              <button type="button" className={styles.quietButton} onClick={onViewBackups}>View backups</button>
              <button type="button" className={styles.quietButton} onClick={onAutoBackup}>Backup status</button>
              <button type="button" className={styles.quietButton} onClick={onBulkFargo}>Bulk Fargo update</button>
              <button type="button" className={styles.quietButton} onClick={onSmackBack}>Check SmackBack</button>
            </div>
            <p className={styles.toolLabel}>Changes positions</p>
            <div className={styles.actionBar}>
              <button type="button" className={styles.quietButton} onClick={onSwap}>Swap positions</button>
              <button type="button" className={styles.quietButton} onClick={onFixPositions}>Fix positions</button>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
