import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FaChevronLeft, FaChevronRight, FaLightbulb } from 'react-icons/fa';
import eightBallImg from '../../assets/8ball.svg';
import nineBallImg from '../../assets/ball9.svg';
import tenBallImg from '../../assets/tenball.svg';
import onePocketImg from '../../assets/ball1.svg';
import straightPoolImg from '../../assets/ball14.svg';
import useBackClose from '@shared/hooks/useBackClose.js';
import HowToTryIt from './howToDemos/HowToTryIt.jsx';
import styles from './LearnTopicModal.module.css';

function resolveTopicVisual(topicId = '') {
  const id = String(topicId);
  if (id === 'how-to-play' || id.includes('how-to') || id.includes('howto')) {
    return { accent: 'howto', icon: tenBallImg, alt: 'Controls' };
  }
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
  return { accent: 'ten', icon: tenBallImg, alt: '10-Ball' };
}

function StepBody({ item, index, total, compact }) {
  return (
    <section className={`${styles.section} ${compact ? styles.sectionFocus : ''}`}>
      <div className={styles.sectionHead}>
        <span className={styles.stepIndex}>
          {String(index + 1).padStart(2, '0')}
          {total > 1 ? (
            <span className={styles.stepOf}>/{String(total).padStart(2, '0')}</span>
          ) : null}
        </span>
        <h3>{item.title}</h3>
      </div>
      <p className={styles.content}>{item.content}</p>
      <HowToTryIt kind={item.demo} title={item.title} />
      {item.proTip && (
        <div className={styles.tip}>
          <div className={styles.tipLabel}>
            <FaLightbulb className={styles.tipIcon} aria-hidden />
            <h4>Tip</h4>
          </div>
          <p>{item.proTip}</p>
        </div>
      )}
    </section>
  );
}

const LearnTopicModal = ({ topic, onClose }) => {
  const steps = (topic?.steps || []).filter(Boolean);
  const moreTips = topic?.moreTips || [];
  const paged = Boolean(topic?.paged) && steps.length > 1;
  const [stepIndex, setStepIndex] = useState(0);
  useBackClose(Boolean(topic), onClose);

  useEffect(() => {
    setStepIndex(0);
  }, [topic?.id]);

  useEffect(() => {
    if (!topic) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (!paged) return;
      const inControl = event.target?.closest?.('button, a, input, textarea, canvas');
      if (event.key === 'Enter' && inControl) return;
      if (event.key === 'ArrowRight' || event.key === 'Enter') {
        event.preventDefault();
        if (stepIndex >= steps.length - 1) onClose();
        else setStepIndex((i) => i + 1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [topic, onClose, paged, steps.length, stepIndex]);

  if (!topic) return null;

  const visual = resolveTopicVisual(topic.id);
  const safeIndex = Math.min(stepIndex, Math.max(0, steps.length - 1));
  const current = steps[safeIndex];
  const progress = steps.length ? ((safeIndex + 1) / steps.length) * 100 : 0;
  const isLast = safeIndex >= steps.length - 1;

  return createPortal(
    <div className={styles.overlay} onClick={onClose}>
      <div
        className={`${styles.card} ${paged ? styles.cardPaged : ''} ${styles[`accent_${visual.accent}`] || ''}`}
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

        {paged && (
          <div className={styles.progressBlock} aria-hidden={false}>
            <div className={styles.progressTrack}>
              <div className={styles.progressFill} style={{ width: `${progress}%` }} />
            </div>
            <div className={styles.progressMeta}>
              <span>Step {safeIndex + 1} of {steps.length}</span>
              <div className={styles.progressDots} role="tablist" aria-label="Guide steps">
                {steps.map((step, index) => (
                  <button
                    key={step.title}
                    type="button"
                    role="tab"
                    aria-selected={index === safeIndex}
                    aria-label={`Go to step ${index + 1}: ${step.title}`}
                    className={`${styles.progressDot} ${index === safeIndex ? styles.progressDotOn : ''} ${index < safeIndex ? styles.progressDotDone : ''}`}
                    onClick={() => setStepIndex(index)}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        <div className={`${styles.body} ${paged ? styles.bodyPaged : ''}`}>
          {paged && current ? (
            <StepBody item={current} index={safeIndex} total={steps.length} compact />
          ) : (
            <>
              {steps.map((item, index) => (
                <StepBody key={item.title} item={item} index={index} total={steps.length} />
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
            </>
          )}
        </div>

        {paged && (
          <footer className={styles.footer}>
            <button
              type="button"
              className={styles.navBtn}
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              disabled={safeIndex === 0}
            >
              <FaChevronLeft aria-hidden />
              Back
            </button>
            {isLast ? (
              <button type="button" className={styles.navBtnPrimary} onClick={onClose}>
                Got it
              </button>
            ) : (
              <button
                type="button"
                className={styles.navBtnPrimary}
                onClick={() => setStepIndex((i) => Math.min(steps.length - 1, i + 1))}
              >
                Next
                <FaChevronRight aria-hidden />
              </button>
            )}
          </footer>
        )}
      </div>
    </div>,
    document.body
  );
};

export default LearnTopicModal;
