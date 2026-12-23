import React from 'react';
import styles from './RendererLabControls.module.css';

const MODES = [
  { id: 'classic', label: 'Classic' },
  { id: 'enhanced', label: 'Enhanced' },
  { id: 'room', label: '3D' }
];

const VIEWS = [
  { id: 'top', label: 'Overhead' },
  { id: 'high', label: 'Table' },
  { id: 'low', label: 'Cue' },
  { id: 'orbit', label: 'Orbit' }
];

export default function RendererLabControls({
  mode,
  view,
  quality,
  status = '',
  onMode,
  onView,
  onQuality,
  onRetry
}) {
  return (
    <div className={styles.bar} aria-label="Renderer testing">
      <div className={styles.group}>
        {MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={mode === item.id ? styles.on : styles.button}
            onClick={() => onMode(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {mode === 'room' && (
        <>
          <div className={styles.group}>
            {VIEWS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={view === item.id ? styles.on : styles.button}
                onClick={() => onView(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <label className={styles.quality}>
            Quality
            <select value={quality} onChange={(event) => onQuality(event.target.value)}>
              <option>Eco</option>
              <option>Balanced</option>
              <option>High</option>
              <option>Ultra</option>
            </select>
          </label>
        </>
      )}
      {status ? <span className={styles.status}>{status}</span> : null}
      {status && onRetry ? (
        <button type="button" className={styles.button} onClick={onRetry}>
          Retry 3D
        </button>
      ) : null}
    </div>
  );
}
