import React from 'react';
import { USAPL_VEGAS_LARGE_ROSTER_NOTE, USAPL_VEGAS_PLAYABLE_ROSTER_SIZE } from '../../data/usaplVegasSeedRules.js';
import UsaplVegasRosterKey from './UsaplVegasRosterKey.jsx';

function DisciplineTags({ player }) {
  const tags = [];
  if (player.eightBall) {
    tags.push({
      key: '8',
      label: player.coreEightBall ? '8-ball core' : '8-ball',
      core: Boolean(player.coreEightBall),
    });
  }
  if (player.tenBall) {
    tags.push({
      key: '10',
      label: player.coreTenBall ? '10-ball core' : '10-ball',
      core: Boolean(player.coreTenBall),
    });
  }
  if (!tags.length) {
    tags.push({ key: 'none', label: 'Not marked eligible', core: false });
  }
  return (
    <div className="usapl-vegas-roster-tags">
      {tags.map((tag) => (
        <span
          key={tag.key}
          className={`usapl-vegas-roster-core-tag${tag.core ? ' is-core' : ''}`}
        >
          {tag.label}
        </span>
      ))}
    </div>
  );
}

export default function UsaplVegasRosterView({ roster, teamName }) {
  const players = roster?.players || [];
  const notes = String(roster?.notes || '').trim();

  if (!players.length) {
    return (
      <p className="usapl-meta">
        No tournament roster posted yet for {teamName || 'this team'}.
      </p>
    );
  }

  return (
    <div className="usapl-vegas-roster-view">
      {players.length > USAPL_VEGAS_PLAYABLE_ROSTER_SIZE ? (
        <p className="usapl-vegas-roster-declare" role="note">
          <strong>{players.length} players listed.</strong> {USAPL_VEGAS_LARGE_ROSTER_NOTE}
        </p>
      ) : null}
      <ol className="usapl-vegas-roster-list">
        {players.map((player, index) => (
          <li key={`${player.name}-${index}`}>
            <span className="usapl-vegas-roster-num">{index + 1}</span>
            <div className="usapl-vegas-roster-player-wrap">
              <span className="usapl-vegas-roster-player">{player.name}</span>
              <DisciplineTags player={player} />
            </div>
          </li>
        ))}
      </ol>
      {notes ? <p className="usapl-vegas-roster-notes">{notes}</p> : null}
      <UsaplVegasRosterKey />
    </div>
  );
}
