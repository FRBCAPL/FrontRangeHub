import React from 'react';
import styles from './ShotCoachPanel.module.css';

/**
 * Compact coach card: current shot advice plus tappable run / safety options.
 */
export default function ShotCoachPanel({
  card = null,
  options = [],
  activeId = null,
  suggestedId = null,
  onPick
}) {
  if (!card) return null;

  return (
    <div className={styles.panel} aria-label="Shot coach">
      <div className={styles.card}>
        <strong>{card.title}</strong>
        <span>{card.line}</span>
        {card.tip ? <em>{card.tip}</em> : null}
      </div>
      {options.length > 0 && (
        <div className={styles.options}>
          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              className={
                option.id === activeId
                  ? `${styles.option} ${styles.optionOn}`
                  : (option.id === suggestedId ? `${styles.option} ${styles.optionSuggest}` : styles.option)
              }
              title={option.detail}
              onClick={() => onPick?.(option)}
            >
              <span>{option.label}</span>
              <small>{option.detail}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
