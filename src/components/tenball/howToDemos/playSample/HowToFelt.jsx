import React, { useEffect, useRef } from 'react';
import predatorTable from '../../../PoolTableSVG/PredatorTable.png';
import ball1 from '../../../../assets/ball1.svg';
import { BALL_RADIUS, TABLE_HEIGHT, TABLE_WIDTH } from '../../constants.js';
import { cueStickHit, drawCueStick } from '../../cueStickDraw.js';
import { drawMeaslesCueBall } from '../../drawMeaslesCueBall.jsx';
import styles from './HowToFelt.module.css';

export const FELT_W = TABLE_WIDTH;
export const FELT_H = TABLE_HEIGHT;
const R = BALL_RADIUS;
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

function eventPoint(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / Math.max(1, rect.width)) * FELT_W,
    y: ((event.clientY - rect.top) / Math.max(1, rect.height)) * FELT_H
  };
}

function pointAngle(event, canvas) {
  const { x, y } = eventPoint(event, canvas);
  const dx = x - CUE.x;
  const dy = y - CUE.y;
  if (Math.hypot(dx, dy) < 10) return null;
  return Math.atan2(dy, dx);
}

function aimHit(angle) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const along = (OBJ.x - CUE.x) * dx + (OBJ.y - CUE.y) * dy;
  const miss = Math.hypot(CUE.x + dx * along - OBJ.x, CUE.y + dy * along - OBJ.y);
  const reach = R * 2;
  if (along <= R || miss > reach) return null;
  const hitT = along - Math.sqrt(Math.max(0, reach * reach - miss * miss));
  if (hitT <= R) return null;
  return {
    dx,
    dy,
    ghostX: CUE.x + dx * hitT,
    ghostY: CUE.y + dy * hitT
  };
}

/**
 * Same table picture, cue stick, aim paths, and ghost as the live game.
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

    const hit = aimHit(angle);
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);

    if (ballRef.current) {
      ctx.drawImage(ballRef.current, OBJ.x - R, OBJ.y - R, R * 2, R * 2);
    }

    if (hit) {
      const objDx = OBJ.x - hit.ghostX;
      const objDy = OBJ.y - hit.ghostY;
      const objLen = Math.hypot(objDx, objDy) || 1;
      ctx.save();
      ctx.strokeStyle = '#f0c400';
      ctx.lineWidth = 2.4;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.moveTo(OBJ.x, OBJ.y);
      ctx.lineTo(OBJ.x + (objDx / objLen) * 160, OBJ.y + (objDy / objLen) * 160);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = locked ? 3 : 2;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(CUE.x, CUE.y);
    if (hit) ctx.lineTo(hit.ghostX, hit.ghostY);
    else ctx.lineTo(CUE.x + dx * 280, CUE.y + dy * 280);
    ctx.stroke();
    ctx.restore();

    if (hit) {
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(hit.ghostX, hit.ghostY, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (locked && hit) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(hit.ghostX, hit.ghostY, R, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0, 255, 0, 0.9)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.stroke();
      ctx.restore();
    }

    if (pocketId) {
      const pocket = SAMPLE_POCKETS.find((item) => item.id === pocketId);
      if (pocket) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 0, 0.8)';
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(pocket.x, pocket.y, 25, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawCueStick(ctx, CUE, angle, locked);
    drawMeaslesCueBall(ctx, CUE, R);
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
    const canvas = event.currentTarget;
    const point = eventPoint(event, canvas);
    const onStick = !lockedRef.current && cueStickHit(point.x, point.y, CUE, angle);
    dragRef.current = {
      x: event.clientX,
      y: event.clientY,
      moved: false,
      stick: Boolean(onStick)
    };
    try { canvas.setPointerCapture(event.pointerId); } catch { /* click still counts */ }
    if (onStick || event.pointerType !== 'mouse') aimFromEvent(event);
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
      onAngle?.((current) => current + (event.deltaY > 0 ? step : -step));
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
