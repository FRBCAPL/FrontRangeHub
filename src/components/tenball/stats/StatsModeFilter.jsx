import React from 'react';
import { MODE_FILTERS } from './statsLabels.js';
import own from './ShotStats.module.css';

/** All / vs Computer / Local / Online pills. */
export default function StatsModeFilter({ value, onChange }) {
  return (
    <div className={own.filters} role="group" aria-label="Filter by mode">
      {MODE_FILTERS.map(([key, label]) => (
        <button
          key={key}
          type="button"
          className={`${own.filter} ${value === key ? own.filterActive : ''}`}
          aria-pressed={value === key}
          onClick={() => onChange(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
