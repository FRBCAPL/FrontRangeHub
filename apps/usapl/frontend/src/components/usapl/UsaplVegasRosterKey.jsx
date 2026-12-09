import React from 'react';
import { USAPL_VEGAS_ROSTER_KEY } from '../../data/usaplVegasSeedRules.js';

export default function UsaplVegasRosterKey({ title = 'Roster key' }) {
  return (
    <div className="usapl-vegas-roster-key">
      {title ? <p className="usapl-vegas-roster-key-title">{title}</p> : null}
      <dl>
        {USAPL_VEGAS_ROSTER_KEY.map((item) => (
          <div key={item.term}>
            <dt>{item.term}</dt>
            <dd>{item.copy}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
