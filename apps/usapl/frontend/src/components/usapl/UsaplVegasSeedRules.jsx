import React, { useState } from 'react';
import { USAPL_VEGAS_REDEMPTION_NOTE, USAPL_VEGAS_SEED_RULES } from '../../data/usaplVegasSeedRules.js';
import UsaplVegasRosterKey from './UsaplVegasRosterKey.jsx';

export default function UsaplVegasSeedRules() {
  const [open, setOpen] = useState(false);

  return (
    <div className={`usapl-seed-howto${open ? ' is-open' : ''}`}>
      <button
        type="button"
        className="usapl-seed-howto-toggle"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span>How seeding &amp; player eligibility work</span>
        <span className="usapl-seed-howto-chevron" aria-hidden="true">▾</span>
      </button>
      {open ? (
        <div className="usapl-seed-howto-body">
          <ul className="usapl-seed-howto-grid">
            {USAPL_VEGAS_SEED_RULES.map((rule) => (
              <li key={rule.title}>
                <strong>{rule.title}</strong>
                <span>{rule.copy}</span>
              </li>
            ))}
          </ul>
          <p className="usapl-seed-howto-foot">{USAPL_VEGAS_REDEMPTION_NOTE}</p>
          <UsaplVegasRosterKey />
        </div>
      ) : null}
    </div>
  );
}
