import React, { useEffect, useRef } from 'react';
import { TIP_MAX_RADIUS, clampTipToBall } from './tipEnglish.js';
import styles from './StrokeLabPage.module.css';

/**
 * Facing cue-ball tip picker: drag for sidespin (L/R) + follow/draw (up/down).
 * Stroke delivery stays on the side cue; this sets english intent.
 * Mouse wheel matches meter-mode spin: vertical = follow/draw, horizontal = side.
 */
export default function TipBallControl({
  tipX = 0,
  tipY = 0,
  enabled = true,
  size = 88,
  onTipChange
}) {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const draggingRef = useRef(false);
  const tipRef = useRef({ tipX, tipY });
  tipRef.current = { tipX, tipY };
  const onTipChangeRef = useRef(onTipChange);
  onTipChangeRef.current = onTipChange;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.42;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#121820';
    ctx.fillRect(0, 0, w, h);

    // Soft sphere
    const grd = ctx.createRadialGradient(
      cx - r * 0.35,
      cy - r * 0.4,
      r * 0.1,
      cx,
      cy,
      r
    );
    grd.addColorStop(0, '#ffffff');
    grd.addColorStop(0.45, '#ececec');
    grd.addColorStop(1, '#8a8a8a');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = grd;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Crosshair + miscue ring
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.85, cy);
    ctx.lineTo(cx + r * 0.85, cy);
    ctx.moveTo(cx, cy - r * 0.85);
    ctx.lineTo(cx, cy + r * 0.85);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(220, 80, 80, 0.35)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, r * TIP_MAX_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = '9px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('F', cx, cy - r * 0.72);
    ctx.fillText('D', cx, cy + r * 0.82);
    ctx.textAlign = 'left';
    ctx.fillText('L', cx - r * 0.88, cy + 3);
    ctx.textAlign = 'right';
    ctx.fillText('R', cx + r * 0.88, cy + 3);

    // Tip contact
    const hx = cx + tipX * r;
    const hy = cy - tipY * r;
    ctx.beginPath();
    ctx.arc(hx, hy, Math.max(4, r * 0.14), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(220, 40, 40, 0.95)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (!enabled) {
      ctx.fillStyle = 'rgba(8, 10, 14, 0.5)';
      ctx.fillRect(0, 0, w, h);
    }
  }, [enabled, size, tipX, tipY]);

  const mapEvent = (event) => {
    const el = wrapRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const r = Math.min(rect.width, rect.height) * 0.42;
    if (r < 1) return null;
    const nx = (event.clientX - cx) / r;
    const ny = -(event.clientY - cy) / r;
    return clampTipToBall(nx, ny);
  };

  const handleDown = (event) => {
    if (!enabled || !onTipChange) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    draggingRef.current = true;
    wrapRef.current?.setPointerCapture?.(event.pointerId);
    const t = mapEvent(event);
    if (t) onTipChange(t.tipX, t.tipY);
  };

  const handleMove = (event) => {
    if (!enabled || !draggingRef.current || !onTipChange) return;
    event.preventDefault();
    const t = mapEvent(event);
    if (t) onTipChange(t.tipX, t.tipY);
  };

  const handleUp = (event) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    try {
      wrapRef.current?.releasePointerCapture?.(event.pointerId);
    } catch {
      /* ignore */
    }
  };

  // Same feel as meter-mode spin ball: wheel/trackpad fine-nudge tip.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const onWheel = (event) => {
      if (!enabled || !onTipChangeRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      let x = tipRef.current.tipX || 0;
      let y = tipRef.current.tipY || 0;
      const scale = event.shiftKey ? 0.00035 : 0.0009;
      const rawX = Number(event.deltaX) || 0;
      const rawY = Number(event.deltaY) || 0;
      // Dominate axis so a vertical mouse wheel does not jitter sideways.
      // Screen scroll-down → more draw (tipY down / negative in tip space).
      if (Math.abs(rawY) >= Math.abs(rawX)) {
        y -= rawY * scale;
      } else {
        x += rawX * scale;
      }
      const next = clampTipToBall(x, y);
      onTipChangeRef.current(next.tipX, next.tipY);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [enabled]);

  const dim = Math.max(72, Math.round(size));

  return (
    <div className={styles.tipBallWrap} data-testid="tip-ball-control">
      <div
        ref={wrapRef}
        className={`${styles.tipBallPad} ${enabled ? '' : styles.tipBallDisabled}`}
        style={{ width: dim, height: dim }}
        title={enabled ? 'Drag to set tip · scroll to fine-tune · Shift+scroll for finer' : undefined}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
      >
        <canvas
          ref={canvasRef}
          width={dim}
          height={dim}
          className={styles.tipBallCanvas}
        />
      </div>
      <p className={styles.sideCueHint}>
        {enabled ? 'Tip · drag / scroll' : 'Tip locked while stroking'}
      </p>
    </div>
  );
}
