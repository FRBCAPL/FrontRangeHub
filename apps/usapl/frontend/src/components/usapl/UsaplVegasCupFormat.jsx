import React from 'react';
import { USAPL_VEGAS_FORMAT, USAPL_VEGAS_FORMAT_FINALE } from '../../data/usaplVegasFormat.js';
import UsaplVegasCupCard from './UsaplVegasCupCard.jsx';

function FormatFinale({ finale }) {
  return (
    <div className="usapl-vegas-finale">
      <p className="usapl-vegas-finale-kicker">{finale.kicker}</p>
      <p className="usapl-vegas-finale-headline">{finale.headline}</p>
      {finale.points.map((point) => <p key={point}>{point}</p>)}
    </div>
  );
}

export default function UsaplVegasCupFormat() {
  return (
    <UsaplVegasCupCard id="vegas-format" wide>
      <details className="usapl-vegas-format-toggle">
        <summary>
          <h2>How the Vegas Cup works</h2>
          <span className="usapl-vegas-format-chevron" aria-hidden="true">▾</span>
        </summary>
        <div className="usapl-vegas-format">
          {USAPL_VEGAS_FORMAT.map((section) => (
            <section key={section.title}>
              <h3>
                {section.title}
                {section.when ? <span>{section.when}</span> : null}
              </h3>
              <ul>
                {section.points.map((point) => <li key={point}>{point}</li>)}
              </ul>
            </section>
          ))}
        </div>
        <FormatFinale finale={USAPL_VEGAS_FORMAT_FINALE} />
      </details>
    </UsaplVegasCupCard>
  );
}
