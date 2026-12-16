import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { USAPL_VEGAS_CUP } from '../../data/usaplVegasCup.js';
import { usaplWinnerTickerItems } from '../../data/usaplVegasSeeds.js';
import { useUsaplVegasSeedStats } from '../../hooks/useUsaplVegasSeedStats.js';

function loopTrack(items) {
  if (!items.length) return items;
  let base = [...items];
  while (base.length < 6) base = base.concat(items);
  return [
    ...base.map((item, index) => ({ ...item, key: `${item.key}-a-${index}` })),
    ...base.map((item, index) => ({ ...item, key: `${item.key}-b-${index}` })),
  ];
}

/** Scrolling name line. Pass `items` for other lists; the default is division winners. */
export function UsaplVegasTicker({
  items,
  label,
  ariaLabel,
  labelTo = null,
  showLabel = false,
}) {
  const track = loopTrack(items);
  const labelNode = labelTo ? (
    <Link className="usapl-vegas-ticker-label" to={labelTo}>{label}</Link>
  ) : (
    <span className="usapl-vegas-ticker-label">{label}</span>
  );

  return (
    <div
      className={`usapl-vegas-ticker${showLabel ? ' is-cup-winners' : ''}`}
      role="marquee"
      tabIndex={0}
      aria-label={ariaLabel}
    >
      {labelNode}
      <div className="usapl-vegas-ticker-window">
        <div className="usapl-vegas-ticker-track">
          {track.map((item) => (
            <span className="usapl-vegas-ticker-item" key={item.key}>
              {item.text}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function UsaplVegasWinnerTicker() {
  const { board } = useUsaplVegasSeedStats();
  const items = useMemo(
    () => usaplWinnerTickerItems(board),
    [board]
  );
  const lines = items.length
    ? items
    : [{ key: 'placeholder', text: 'Division winners will appear here as sessions finish' }];

  return (
    <UsaplVegasTicker
      items={lines}
      label={`${USAPL_VEGAS_CUP.year} Division winners`}
      ariaLabel={`${USAPL_VEGAS_CUP.year} division winners`}
      labelTo="/usapl/past-divisions"
    />
  );
}
