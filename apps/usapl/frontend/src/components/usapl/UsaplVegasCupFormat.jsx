import React from 'react';
import vegasCupTrophy from '@frontend/assets/usapl_vegas_cup_trophy.jpg';
import { USAPL_VEGAS_CUP } from '../../data/usaplVegasCup.js';
import { USAPL_VEGAS_FORMAT, USAPL_VEGAS_FORMAT_FINALE } from '../../data/usaplVegasFormat.js';
import UsaplVegasCupCard from './UsaplVegasCupCard.jsx';
import UsaplNationalsHandbookLink from './UsaplNationalsHandbookLink.jsx';

function FormatFinale({ finale }) {
  return (
    <div className="usapl-vegas-finale">
      <img className="usapl-vegas-finale-trophy" src={vegasCupTrophy} alt="Vegas Cup trophy" />
      <div className="usapl-vegas-finale-text">
        <p className="usapl-vegas-finale-kicker">{finale.kicker}</p>
        <p className="usapl-vegas-finale-headline">{finale.headline}</p>
        {finale.points.map((point) => <p key={point}>{point}</p>)}
        <p className="usapl-vegas-finale-trophy-note">{finale.trophy}</p>
      </div>
      <img className="usapl-vegas-finale-trophy" src={vegasCupTrophy} alt="" aria-hidden="true" />
    </div>
  );
}

export default function UsaplVegasCupFormat() {
  return (
    <UsaplVegasCupCard id="vegas-format" wide>
      <details className="usapl-vegas-format-toggle">
        <summary>
          <span className="usapl-vegas-format-title">
            <h2>Tournament Format Explained</h2>
            <span className="usapl-vegas-format-chevron" aria-hidden="true">▾</span>
          </span>
          <span className="usapl-vegas-format-guides">
            <UsaplNationalsHandbookLink className="usapl-btn usapl-vegas-format-guide" />
            {USAPL_VEGAS_CUP.playerGuidePdf ? (
              <a
                className="usapl-btn usapl-vegas-format-guide"
                href={USAPL_VEGAS_CUP.playerGuidePdf}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(event) => event.stopPropagation()}
              >
                Player Guide
              </a>
            ) : null}
          </span>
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
          <div className="usapl-actions usapl-vegas-guide-actions">
            <UsaplNationalsHandbookLink />
            {USAPL_VEGAS_CUP.playerGuidePdf ? (
              <a className="usapl-btn" href={USAPL_VEGAS_CUP.playerGuidePdf} target="_blank" rel="noopener noreferrer">
                Player guide (PDF)
              </a>
            ) : null}
          </div>
        </div>
        <FormatFinale finale={USAPL_VEGAS_FORMAT_FINALE} />
      </details>
    </UsaplVegasCupCard>
  );
}
