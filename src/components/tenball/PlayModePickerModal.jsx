/**
 * Launcher → "Play Game" picker: Tutorial / Play / Online for one discipline.
 */
import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FaGraduationCap, FaPlay, FaGlobe } from 'react-icons/fa';
import useBackClose from '@shared/hooks/useBackClose.js';
import styles from './PlayModePickerModal.module.css';

const ICONS = {
  tutorial: FaGraduationCap,
  play: FaPlay,
  online: FaGlobe
};

/**
 * @param {object} props
 * @param {null|{ title: string, ballSrc: string, accent: string, options: Array<{ kind: 'tutorial'|'play'|'online', modeId: string, title: string, summary: string, details: string[] }> }} props.game
 * @param {(modeId: string) => void} props.onSelect
 * @param {() => void} props.onClose
 */
export default function PlayModePickerModal({ game, onSelect, onClose }) {
  useBackClose(Boolean(game), onClose);
  useEffect(() => {
    if (!game) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, onClose]);

  if (!game) return null;

  return createPortal(
    <div className={styles.overlay} onClick={onClose} role="presentation">
      <div
        className={styles.modal}
        style={{ '--accent': game.accent }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="play-mode-picker-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className={styles.header}>
          {game.ballSrc ? <img src={game.ballSrc} alt="" className={styles.ball} /> : null}
          <div>
            <h2 id="play-mode-picker-title">{game.title}</h2>
            <p>Choose how you want to play.</p>
          </div>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        <div className={styles.options}>
          {game.options.map((option) => {
            const Icon = ICONS[option.kind] || FaPlay;
            return (
              <button
                key={option.modeId}
                type="button"
                className={`${styles.option} ${styles[option.kind] || ''}`}
                onClick={() => onSelect(option.modeId)}
              >
                <span className={styles.icon}><Icon /></span>
                <span className={styles.body}>
                  <span className={styles.title}>{option.title}</span>
                  <span className={styles.summary}>{option.summary}</span>
                  {option.details?.length ? (
                    <ul className={styles.details}>
                      {option.details.map((line) => <li key={line}>{line}</li>)}
                    </ul>
                  ) : null}
                </span>
                <span className={styles.arrow} aria-hidden="true">→</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  );
}
