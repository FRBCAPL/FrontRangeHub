import React from 'react';

export default function UsaplVegasSeedSection({
  title,
  count = null,
  hint = '',
  tone = 'gold',
  children,
}) {
  return (
    <section className={`usapl-seed-section tone-${tone}`} aria-label={title}>
      <header className="usapl-seed-section-head">
        <h3>{title}</h3>
        {count != null ? <span className="usapl-seed-count">{count}</span> : null}
      </header>
      {hint ? <p className="usapl-seed-section-hint">{hint}</p> : null}
      {children}
    </section>
  );
}
