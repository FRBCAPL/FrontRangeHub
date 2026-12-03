import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FaLightbulb } from 'react-icons/fa';
import eightBallImg from '../../assets/8ball.svg';
import nineBallImg from '../../assets/ball9.svg';
import tenBallImg from '../../assets/tenball.svg';
import onePocketImg from '../../assets/ball1.svg';
import straightPoolImg from '../../assets/ball14.svg';
import styles from './LearnTopicModal.module.css';

function resolveTopicVisual(topicId = '') {
  const id = String(topicId);
  if (id.startsWith('eight') || id.includes('eight')) {
    return { accent: 'eight', icon: eightBallImg, alt: '8-Ball' };
  }
  if (id.startsWith('nine') || id.includes('nine')) {
    return { accent: 'nine', icon: nineBallImg, alt: '9-Ball' };
  }
  if (id.startsWith('one-pocket') || id.includes('one-pocket') || id.includes('onepocket')) {
    return { accent: 'onepocket', icon: onePocketImg, alt: 'One Pocket' };
  }
  if (id.startsWith('sp-') || id.includes('straight')) {
    return { accent: 'straight', icon: straightPoolImg, alt: 'Straight Pool' };
  }
  // Default / How to Play / 10-Ball topics
  if (id === 'howto' || id.includes('how-to') || id.includes('howto')) {
    return { accent: 'ten', icon: tenBallImg, alt: 'Play Pool' };
  }
  return { accent: 'ten', icon: tenBallImg, alt: '10-Ball' };
}

const LearnTopicModal = ({ topic, onClose }) => {
  useEffect(() => {
    if (!topic) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [topic, onClose]);

  if (!topic) return null;

  const steps = (topic.steps || []).filter(Boolean);
  const moreTips = topic.moreTips || [];
  const visual = resolveTopicVisual(topic.id);

  return createPortal(
    <div className={styles.overlay} onClick={onClose}>
      <div
        className={`${styles.card} ${styles[`accent_${visual.accent}`] || ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="learn-topic-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className={styles.header}>
          <div className={styles.headerMain}>
            {visual.icon && (
              <img src={visual.icon} alt="" className={styles.headerIcon} aria-hidden />
            )}
            <div>
              <p className={styles.kicker}>{visual.alt}</p>
              <h2 id="learn-topic-title">{topic.label}</h2>
            </div>
          </div>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        <div className={styles.body}>
          {steps.map((item, index) => (
            <section key={item.title} className={styles.section}>
              <div className={styles.sectionHead}>
                <span className={styles.stepIndex}>
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3>{item.title}</h3>
              </div>
              <p className={styles.content}>{item.content}</p>
              {item.proTip && (
                <div className={styles.tip}>
                  <FaLightbulb className={styles.tipIcon} aria-hidden />
                  <div>
                    <h4>Tip</h4>
                    <p>{item.proTip}</p>
                  </div>
                </div>
              )}
            </section>
          ))}

          {moreTips.length > 0 && (
            <aside className={styles.alsoKnow}>
              <h3>Also know</h3>
              <ul>
                {moreTips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </aside>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default LearnTopicModal;
