import React, { useEffect, useRef } from 'react';
import { TABLE_WIDTH, TABLE_HEIGHT, BALL_RADIUS, KITCHEN_RIGHT } from '../constants.js';
import { FELT_LEFT, FELT_RIGHT, FELT_TOP, FELT_BOTTOM, getPocketCenters } from '../engine/poolPhysics.js';
import { tipPositionFromPull } from './strokeMath.js';
import styles from './StrokeLabPage.module.css';

function drawBall(ctx, ball, scale) {
  if (!ball?.visible) return;
  const x = ball.x * scale;
  const y = ball.y * scale;
  const r = BALL_RADIUS * scale;
  const grd = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.15, x, y, r);
  grd.addColorStop(0, '#ffffff');
  grd.addColorStop(0.35, ball.color || '#ddd');
  grd.addColorStop(1, '#1a1a1a');
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = grd;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/**
 * Interactive table: drag ahead to aim, grab cue behind the ball to stroke.
 */
export default function LabTableCanvas({
  cueBall,
  balls,
  aimAngle,
  showCue = true,
  showGrip = true,
  aimLocked = false,
  cuePull = 0,
  cueLateral = 0,
  livePower = 0,
  width = 600,
  interactive = false,
  onPointerTable
}) {
  const canvasRef = useRef(null);
  const scale = width / TABLE_WIDTH;
  const height = TABLE_HEIGHT * scale;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Rails fill the canvas; felt matches shipping physics bounds so balls
    // never look like they rolled onto the wood.
    ctx.fillStyle = '#3a2414';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0f6b45';
    ctx.fillRect(
      FELT_LEFT * scale,
      FELT_TOP * scale,
      (FELT_RIGHT - FELT_LEFT) * scale,
      (FELT_BOTTOM - FELT_TOP) * scale
    );

    // Pockets — cue vanishing here is a scratch, not “off the table”
    getPocketCenters().forEach((pocket) => {
      ctx.beginPath();
      ctx.arc(pocket.x * scale, pocket.y * scale, Math.max(10, pocket.margin * scale * 0.92), 0, Math.PI * 2);
      ctx.fillStyle = '#0a0a0a';
      ctx.fill();
    });

    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.setLineDash([6 * scale, 5 * scale]);
    ctx.beginPath();
    ctx.moveTo(KITCHEN_RIGHT * scale, FELT_TOP * scale);
    ctx.lineTo(KITCHEN_RIGHT * scale, FELT_BOTTOM * scale);
    ctx.stroke();
    ctx.setLineDash([]);

    // Aim + cue stay put at pre-shot pose — hide both while balls are rolling.
    if (cueBall?.visible && showCue) {
      const ux = Math.cos(aimAngle);
      const uy = Math.sin(aimAngle);
      const ax = cueBall.x * scale;
      const ay = cueBall.y * scale;

      // First object ball the cue line would meet (for ghost + object path).
      let ghost = null;
      let hitBall = null;
      let bestT = Infinity;
      (balls || []).forEach((b) => {
        if (!b?.visible) return;
        const along = (b.x - cueBall.x) * ux + (b.y - cueBall.y) * uy;
        if (along <= 0) return;
        const closestX = cueBall.x + ux * along;
        const closestY = cueBall.y + uy * along;
        const miss = Math.hypot(b.x - closestX, b.y - closestY);
        const reach = BALL_RADIUS * 2;
        if (miss > reach) return;
        const hitT = along - Math.sqrt((reach * reach) - (miss * miss));
        if (hitT > BALL_RADIUS * 0.5 && hitT < bestT) {
          bestT = hitT;
          ghost = { x: cueBall.x + ux * hitT, y: cueBall.y + uy * hitT };
          hitBall = b;
        }
      });

      let aimLen = ghost ? bestT + BALL_RADIUS : 200;
      if (!ghost) {
        (balls || []).forEach((b) => {
          if (!b?.visible) return;
          const along = (b.x - cueBall.x) * ux + (b.y - cueBall.y) * uy;
          if (along > aimLen) aimLen = along;
        });
        aimLen += BALL_RADIUS + 28;
      }

      // Cue aim line (to contact / through table)
      ctx.strokeStyle = aimLocked ? 'rgba(255, 232, 150, 0.95)' : 'rgba(255,255,255,0.45)';
      ctx.lineWidth = aimLocked ? 2.5 : 1.25;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax + ux * aimLen * scale, ay + uy * aimLen * scale);
      ctx.stroke();

      // Ghost ball + object-ball tracking line
      if (ghost && hitBall) {
        ctx.beginPath();
        ctx.arc(ghost.x * scale, ghost.y * scale, BALL_RADIUS * scale, 0, Math.PI * 2);
        ctx.strokeStyle = aimLocked ? 'rgba(120, 220, 140, 0.95)' : 'rgba(120, 220, 140, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4 * scale, 3 * scale]);
        ctx.stroke();
        ctx.setLineDash([]);

        const ox = hitBall.x - ghost.x;
        const oy = hitBall.y - ghost.y;
        const olen = Math.hypot(ox, oy) || 1;
        const oux = ox / olen;
        const ouy = oy / olen;
        const trackLen = 160;
        ctx.beginPath();
        ctx.moveTo(hitBall.x * scale, hitBall.y * scale);
        ctx.lineTo(
          (hitBall.x + oux * trackLen) * scale,
          (hitBall.y + ouy * trackLen) * scale
        );
        ctx.strokeStyle = aimLocked ? 'rgba(255, 180, 80, 0.9)' : 'rgba(255, 180, 80, 0.45)';
        ctx.lineWidth = aimLocked ? 2 : 1.25;
        ctx.setLineDash([6 * scale, 4 * scale]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      const { tipX, tipY } = tipPositionFromPull({
        cueX: cueBall.x,
        cueY: cueBall.y,
        aimAngle,
        ballRadius: BALL_RADIUS,
        pull: cuePull,
        lateral: cueLateral
      });
      const buttLen = 170;
      const bx = tipX - ux * buttLen;
      const by = tipY - uy * buttLen;

      // Gold grab zone when aiming/stroking on the table (hidden for Side Cue)
      if (showGrip && aimLocked && cuePull < 2) {
        const gripX = (cueBall.x - ux * (BALL_RADIUS + 58)) * scale;
        const gripY = (cueBall.y - uy * (BALL_RADIUS + 58)) * scale;
        ctx.beginPath();
        ctx.arc(gripX, gripY, Math.max(18, 28 * scale), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(212, 162, 76, 0.34)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 220, 140, 0.95)';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      ctx.strokeStyle = '#c4a574';
      ctx.lineWidth = Math.max(3.5, 5 * scale);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tipX * scale, tipY * scale);
      ctx.lineTo(bx * scale, by * scale);
      ctx.stroke();

      ctx.strokeStyle = '#8b5a2b';
      ctx.lineWidth = Math.max(2, 2.8 * scale);
      ctx.beginPath();
      ctx.moveTo(tipX * scale, tipY * scale);
      ctx.lineTo((tipX - ux * 20) * scale, (tipY - uy * 20) * scale);
      ctx.stroke();
    }

    (balls || []).forEach((b) => drawBall(ctx, b, scale));
    if (cueBall) drawBall(ctx, cueBall, scale);

    // Live power strip
    if (showCue && livePower > 0.01) {
      const barW = 12 * scale;
      const barH = 90 * scale;
      const bx = canvas.width - 20 * scale;
      const by = canvas.height / 2 - barH / 2;
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(bx - 2, by - 2, barW + 4, barH + 4);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(bx, by, barW, barH);
      const fill = barH * Math.max(0, Math.min(1, livePower));
      const grd = ctx.createLinearGradient(0, by + barH, 0, by);
      grd.addColorStop(0, '#6ee7b7');
      grd.addColorStop(0.55, '#fbbf24');
      grd.addColorStop(1, '#f87171');
      ctx.fillStyle = grd;
      ctx.fillRect(bx, by + barH - fill, barW, fill);
    }
  }, [cueBall, balls, aimAngle, showCue, showGrip, aimLocked, cuePull, cueLateral, livePower, scale, height]);

  const draggingRef = useRef(false);

  const toTable = (event) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / Math.max(1, rect.width)) * TABLE_WIDTH;
    const y = ((event.clientY - rect.top) / Math.max(1, rect.height)) * TABLE_HEIGHT;
    return { x, y };
  };

  const handleDown = (event) => {
    if (!interactive) return;
    // Only primary button / touch
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    draggingRef.current = true;
    canvasRef.current?.setPointerCapture?.(event.pointerId);
    const pt = toTable(event);
    if (pt) onPointerTable?.('down', pt, event);
  };

  const handleMove = (event) => {
    if (!interactive || !draggingRef.current) return;
    event.preventDefault();
    const pt = toTable(event);
    if (pt) onPointerTable?.('move', pt, event);
  };

  const handleUp = (event) => {
    if (!interactive || !draggingRef.current) return;
    event.preventDefault();
    draggingRef.current = false;
    try {
      canvasRef.current?.releasePointerCapture?.(event.pointerId);
    } catch {
      /* already released */
    }
    const pt = toTable(event);
    if (pt) onPointerTable?.('up', pt, event);
  };

  return (
    <canvas
      ref={canvasRef}
      className={`${styles.tableCanvas} ${interactive ? styles.tableInteractive : ''}`}
      width={width}
      height={height}
      style={{ width: `${width}px`, height: `${height}px` }}
      data-testid="stroke-lab-canvas"
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={handleUp}
      onPointerCancel={handleUp}
    />
  );
}
