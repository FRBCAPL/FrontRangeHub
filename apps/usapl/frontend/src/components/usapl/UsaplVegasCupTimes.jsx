import React from 'react';
import { USAPL_VEGAS_CUP } from '../../data/usaplVegasCup.js';

/** Vegas Cup start / arrival times from usaplVegasCup.js; renders nothing when unset. */
export default function UsaplVegasCupTimes({ className = '' }) {
  const { vegasStartTime, vegasDivisionWinnersArrive } = USAPL_VEGAS_CUP;
  if (!vegasStartTime && !vegasDivisionWinnersArrive) return null;
  return (
    <div className={`usapl-vegas-times ${className}`.trim()}>
      {vegasStartTime ? <p><strong>Play starts:</strong> {vegasStartTime}</p> : null}
      {vegasDivisionWinnersArrive ? <p><strong>Division winners:</strong> be there by {vegasDivisionWinnersArrive}</p> : null}
    </div>
  );
}
