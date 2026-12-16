import React from 'react';
import { USAPL_VEGAS_CUP } from '../../data/usaplVegasCup.js';

/** Official CSI player guide for the USAPL National Championships. */
export default function UsaplNationalsHandbookLink({ className = 'usapl-btn' }) {
  if (!USAPL_VEGAS_CUP.nationalsHandbookUrl) return null;
  return (
    <a
      className={className}
      href={USAPL_VEGAS_CUP.nationalsHandbookUrl}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
    >
      2027 Nationals Handbook
    </a>
  );
}
