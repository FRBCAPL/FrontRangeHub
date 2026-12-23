import React, { useRef } from 'react';
import styles from './StrokeLabPage.module.css';

/**
 * Optional phone helper lane — primary control is the table itself.
 */
export default function CueStrokeController({
  enabled,
  gesture
}) {
  const laneRef = useRef(null);

  if (!enabled || !gesture) {
    return null;
  }

  const handleDown = (event) => {
    event.preventDefault();
    const el = laneRef.current;
    if (!el) return;
    el.setPointerCapture?.(event.pointerId);
    const rect = el.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (event.clientY - rect.top) / Math.max(1, rect.height);
    const g = gesture.gestureFromLane(nx, ny);
    gesture.begin(g, { forceStroke: true });
  };

  const handleMove = (event) => {
    event.preventDefault();
    const el = laneRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (event.clientY - rect.top) / Math.max(1, rect.height);
    gesture.move(gesture.gestureFromLane(nx, ny));
  };

  const handleUp = (event) => {
    event.preventDefault();
    const el = laneRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (event.clientY - rect.top) / Math.max(1, rect.height);
    gesture.end(gesture.gestureFromLane(nx, ny));
  };

  return (
    <div className={styles.strokeLaneWrap}>
      <p className={styles.laneHint}>Phone helper</p>
      <div
        ref={laneRef}
        className={styles.strokeLane}
        data-testid="stroke-lane"
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={() => gesture.resetGesture()}
      >
        <span className={styles.laneLabelTop}>Pull</span>
        <span className={styles.laneLabelMid}>Stroke</span>
        <span className={styles.laneLabelBot}>Hit</span>
      </div>
    </div>
  );
}
