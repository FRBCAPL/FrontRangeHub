import React, { useEffect, useRef, useState } from 'react';
import { TIP_MAX_RADIUS, clampTipToBall } from './tipEnglish.js';
import { CUE_BALL_URL, TIP_SPHERE_RATIO, drawSpinSphere, drawTipMark, loadCuePhoto } from './sideCueDraw.js';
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
  showHint = true,
  showMark = true,
  onTipChange
}) {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const draggingRef = useRef(false);
  const tipRef = useRef({ tipX, tipY });
  tipRef.current = { tipX, tipY };
  const onTipChangeRef = useRef(onTipChange);
  onTipChangeRef.current = onTipChange;
  const [ballPhoto, setBallPhoto] = useState(null);

  useEffect(() => {
    let live = true;
    loadCuePhoto(CUE_BALL_URL).then((img) => {
      if (live) setBallPhoto(img);
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * TIP_SPHERE_RATIO;
    const photoR = Math.min(w, h) * 0.5 - 1;

    ctx.clearRect(0, 0, w, h);
    if (ballPhoto) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, photoR, 0, Math.PI * 2);
      ctx.clip();
      const cover = Math.max((photoR * 2) / ballPhoto.width, (photoR * 2) / ballPhoto.height);
      const dw = ballPhoto.width * cover;
      const dh = ballPhoto.height * cover;
      ctx.drawImage(ballPhoto, cx - dw / 2, cy - dh / 2, dw, dh);
      ctx.restore();
    } else {
      ctx.fillStyle = '#121820';
      ctx.fillRect(0, 0, w, h);
      drawSpinSphere(ctx, cx, cy, r);
    }

    // Crosshair + miscue ring
    ctx.strokeStyle = 'rgba(0,0,0,0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.72, cy);
    ctx.lineTo(cx + r * 0.72, cy);
    ctx.moveTo(cx, cy - r * 0.72);
    ctx.lineTo(cx, cy + r * 0.72);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(180, 60, 60, 0.22)';
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, r * TIP_MAX_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(70, 70, 70, 0.45)';
    ctx.font = '8px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('F', cx, cy - r * 0.72);
    ctx.fillText('D', cx, cy + r * 0.82);
    ctx.textAlign = 'left';
    ctx.fillText('L', cx - r * 0.88, cy + 3);
    ctx.textAlign = 'right';
    ctx.fillText('R', cx + r * 0.88, cy + 3);

    if (showMark) drawTipMark(ctx, cx, cy, r, tipX, tipY);

    if (!enabled) {
      ctx.fillStyle = 'rgba(8, 10, 14, 0.5)';
      ctx.fillRect(0, 0, w, h);
    }
  }, [ballPhoto, enabled, showMark, size, tipX, tipY]);

  const mapEvent = (event) => {
    const el = wrapRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const r = Math.min(rect.width, rect.height) * TIP_SPHERE_RATIO;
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

  const dim = Math.max(64, Math.round(size));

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
      {showHint && (
        <p className={styles.sideCueHint}>
          {enabled ? 'Tip · drag / scroll' : 'Tip locked while stroking'}
        </p>
      )}
    </div>
  );
}
