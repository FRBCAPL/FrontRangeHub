import React, { useEffect, useRef } from 'react';
import predatorTable from '../../../PoolTableSVG/PredatorTable.png';
import ball1 from '../../../../assets/ball1.svg';
import { drawMeaslesCueBall } from '../../drawMeaslesCueBall.jsx';
import styles from './HowToFelt.module.css';

export const FELT_W = 600;
export const FELT_H = 300;
const R = 8;
const CUE = { x: 168, y: 150 };
const OBJ = { x: 372, y: 126 };

export const SAMPLE_POCKETS = [
  { id: 'top-left', label: 'top left', x: 18, y: 16 },
  { id: 'top-center', label: 'top center', x: 300, y: 11 },
  { id: 'top-right', label: 'top right', x: 582, y: 16 },
  { id: 'bottom-left', label: 'bottom left', x: 18, y: 284 },
  { id: 'bottom-center', label: 'bottom center', x: 300, y: 287 },
  { id: 'bottom-right', label: 'bottom right', x: 582, y: 284 }
];

function pointAngle(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / Math.max(1, rect.width)) * FELT_W;
  const y = ((event.clientY - rect.top) / Math.max(1, rect.height)) * FELT_H;
  const dx = x - CUE.x;
  const dy = y - CUE.y;
  if (Math.hypot(dx, dy) < 10) return null;
  return Math.atan2(dy, dx);
}

/**
 * The same table picture the game draws, with a cue ball, object ball, aim line, and ghost.
 * Aim mode follows the pointer. Pocket mode is for calling a pocket.
 */
export default function HowToFelt({
  angle,
  locked = false,
  pocketId = null,
  aimable = true,
  onAngle,
  onToggleLock,
  onPocket
}) {
  const canvasRef = useRef(null);
  const tableRef = useRef(null);
  const ballRef = useRef(null);
  const lockedRef = useRef(locked);
  const dragRef = useRef(null);
  lockedRef.current = locked;

  useEffect(() => {
    const table = new Image();
    const ball = new Image();
    table.onload = () => {
      tableRef.current = table;
      paint();
    };
    ball.onload = () => {
      ballRef.current = ball;
      paint();
    };
    table.src = predatorTable;
    ball.src = ball1;
    return undefined;
    // paint is recreated below; the first load just needs the images.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const paint = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, FELT_W, FELT_H);
    if (tableRef.current) ctx.drawImage(tableRef.current, 0, 0, FELT_W, FELT_H);

    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const along = (OBJ.x - CUE.x) * dx + (OBJ.y - CUE.y) * dy;
    const miss = Math.hypot(CUE.x + dx * along - OBJ.x, CUE.y + dy * along - OBJ.y);
    const onBall = along > 30 && miss < 22;

    ctx.save();
    ctx.strokeStyle = locked ? 'rgba(255, 213, 74, 0.95)' : 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(CUE.x + dx * (R + 3), CUE.y + dy * (R + 3));
    ctx.lineTo(CUE.x + dx * 280, CUE.y + dy * 280);
    ctx.stroke();
    ctx.restore();

    if (onBall) {
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.arc(OBJ.x - dx * (R * 2), OBJ.y - dy * (R * 2), R - 0.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (pocketId) {
      const pocket = SAMPLE_POCKETS.find((item) => item.id === pocketId);
      if (pocket) {
        ctx.beginPath();
        ctx.strokeStyle = '#ffd54a';
        ctx.lineWidth = 3;
        ctx.arc(pocket.x, pocket.y, 16, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    if (ballRef.current) {
      ctx.drawImage(ballRef.current, OBJ.x - R, OBJ.y - R, R * 2, R * 2);
    }
    drawMeaslesCueBall(ctx, CUE, R);

    ctx.strokeStyle = '#c4a574';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(CUE.x - dx * (R + 3), CUE.y - dy * (R + 3));
    ctx.lineTo(CUE.x - dx * 78, CUE.y - dy * 78);
    ctx.stroke();
  };

  useEffect(() => {
    paint();
  });

  const aimFromEvent = (event) => {
    if (!aimable || lockedRef.current) return;
    const next = pointAngle(event, event.currentTarget);
    if (next == null) return;
    onAngle?.(next);
  };

  const onDown = (event) => {
    if (!aimable) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    dragRef.current = { x: event.clientX, y: event.clientY, moved: false };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* click still counts */ }
    aimFromEvent(event);
  };

  const onMove = (event) => {
    if (!aimable) return;
    const drag = dragRef.current;
    if (drag) {
      const dist = Math.hypot(event.clientX - drag.x, event.clientY - drag.y);
      if (dist > 5) drag.moved = true;
    }
    if (!drag && event.pointerType === 'touch') return;
    aimFromEvent(event);
  };

  const onUp = () => {
    if (!aimable) return;
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag && !drag.moved) onToggleLock?.();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !aimable) return undefined;
    const onWheel = (event) => {
      event.preventDefault();
      const step = event.shiftKey ? 0.008 : 0.02;
      onAngle?.((angle) => angle + (event.deltaY > 0 ? step : -step));
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [aimable, onAngle]);

  return (
    <div className={styles.stage}>
      <canvas
        ref={canvasRef}
        width={FELT_W}
        height={FELT_H}
        className={`${styles.canvas}${locked ? ` ${styles.canvasLocked}` : ''}`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => { dragRef.current = null; }}
      />
      {onPocket && SAMPLE_POCKETS.map((pocket) => (
        <button
          key={pocket.id}
          type="button"
          className={`${styles.pocket}${pocketId === pocket.id ? ` ${styles.pocketOn}` : ''}`}
          style={{ left: `${(pocket.x / FELT_W) * 100}%`, top: `${(pocket.y / FELT_H) * 100}%` }}
          aria-label={`${pocket.label} pocket`}
          onClick={() => onPocket(pocket.id)}
        />
      ))}
    </div>
  );
}
