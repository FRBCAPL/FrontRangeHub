import React, { useState } from 'react';

const RULES = [
  { title: 'One win per title', copy: 'Each first-place finish counts as one division win.' },
  { title: 'Double Play counts twice', copy: '8-ball 1st and 10-ball 1st are two separate wins.' },
  { title: 'More wins, higher seed', copy: 'Ties share a seed (T-2). Top seeds may get a bye.' },
  { title: 'Must be active & current on dues', copy: 'Inactive, DQ’d, or behind-on-dues teams keep their titles but do not take a seed.' },
];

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
        <span>How seeding works</span>
        <span className="usapl-seed-howto-chevron" aria-hidden="true">▾</span>
      </button>
      {open ? (
        <div className="usapl-seed-howto-body">
          <ul className="usapl-seed-howto-grid">
            {RULES.map((rule) => (
              <li key={rule.title}>
                <strong>{rule.title}</strong>
                <span>{rule.copy}</span>
              </li>
            ))}
          </ul>
          <p className="usapl-seed-howto-foot">
            All active teams that do not win a division are eligible for the Redemption Tournament.
          </p>
        </div>
      ) : null}
    </div>
  );
}
