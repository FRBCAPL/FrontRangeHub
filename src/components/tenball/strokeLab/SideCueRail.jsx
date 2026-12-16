import React, { useEffect, useRef, useState } from 'react';
import styles from './StrokeLabPage.module.css';

/**
 * Vertical cue beside the table.
 * Tip / Hit at the TOP. Pull DOWN to draw back, stroke UP through contact to shoot.
 * Aim stays on the table; this control is delivery only.
 */
export default function SideCueRail({
  enabled,
  height = 240,
  /** Canvas / hit-target width in px. */
  width = 76,
  pull = 0,
  maxPull = 120,
  lateral = 0,
  livePower = 0,
  /** Lab overall power cap — meter fills relative to this so max stroke = full bar. */
  powerScale = 0.48,
  accuracyTolerancePx = 110,
  /** Tip face coords from TipBallControl (−1…1). */
  tipX = 0,
  tipY = 0,
  /** Live delivered tip while stroking (bleed from offline); null = same as intent. */
  deliveredTip = null,
  /** Increment to play contact flash. */
  impactNonce = 0,
  showHints = true,
  gesture
}) {
  const railRef = useRef(null);
  const canvasRef = useRef(null);
  const draggingRef = useRef(false);
  const [impactAlpha, setImpactAlpha] = useState(0);

  useEffect(() => {
    if (!impactNonce) return undefined;
    setImpactAlpha(1);
    const start = performance.now();
    let raf = 0;
    const tick = (now) => {
      const a = 1 - (now - start) / 200;
      if (a <= 0) {
        setImpactAlpha(0);
        return;
      }
      setImpactAlpha(a);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [impactNonce]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#121820';
    ctx.fillRect(0, 0, w, h);

    const latNorm = Math.max(
      -1,
      Math.min(1, lateral / Math.max(40, accuracyTolerancePx))
    );
    const absLat = Math.abs(latNorm);
    // Good-stroke corridor: green when centered, warn when drifting
    const corridorW = w * 0.28;
    let corridorFill = 'rgba(110, 231, 183, 0.1)';
    let corridorStroke = 'rgba(110, 231, 183, 0.35)';
    if (absLat > 0.35) {
      corridorFill = 'rgba(248, 113, 113, 0.14)';
      corridorStroke = 'rgba(248, 113, 113, 0.55)';
    } else if (absLat > 0.12) {
      corridorFill = 'rgba(251, 191, 36, 0.12)';
      corridorStroke = 'rgba(251, 191, 36, 0.45)';
    }
    ctx.fillStyle = corridorFill;
    ctx.fillRect(w / 2 - corridorW / 2, 8, corridorW, h - 16);
    ctx.strokeStyle = corridorStroke;
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(w / 2 - corridorW / 2, 8, corridorW, h - 16);
    ctx.setLineDash([]);

    // Center path
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath();
    ctx.moveTo(w / 2, 10);
    ctx.lineTo(w / 2, h - 10);
    ctx.stroke();

    // Pull zone (bottom only — cue ball owns the hit end)
    ctx.fillStyle = 'rgba(212, 162, 76, 0.12)';
    ctx.fillRect(6, h - 40, w - 12, 32);

    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '10px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PULL', w / 2, h - 18);

    // Fixed cue ball at contact (does not move with the stick)
    const ballR = Math.min(18, w * 0.28);
    const ballX = w / 2;
    const ballY = 10 + ballR;
    const ballGrd = ctx.createRadialGradient(
      ballX - ballR * 0.35,
      ballY - ballR * 0.35,
      ballR * 0.12,
      ballX,
      ballY,
      ballR
    );
    ballGrd.addColorStop(0, '#ffffff');
    ballGrd.addColorStop(0.4, '#f0f0f0');
    ballGrd.addColorStop(1, '#9a9a9a');
    ctx.beginPath();
    ctx.arc(ballX, ballY, ballR, 0, Math.PI * 2);
    ctx.fillStyle = ballGrd;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    const pullNorm = Math.max(0, Math.min(1, pull / Math.max(20, maxPull)));
    // Intended tip (red) + delivered tip while offline (amber)
    const intentX = ballX + tipX * (ballR * 0.92);
    const intentY = ballY - tipY * (ballR * 0.92);
    const dTip = deliveredTip && Number.isFinite(deliveredTip.tipX)
      ? deliveredTip
      : null;
    if (dTip) {
      const dx = ballX + dTip.tipX * (ballR * 0.92);
      const dy = ballY - dTip.tipY * (ballR * 0.92);
      ctx.beginPath();
      ctx.arc(dx, dy, Math.max(4, ballR * 0.22), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.95)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(intentX, intentY, Math.max(3.2, ballR * 0.18), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(220, 40, 40, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Stick tip under the ball; sideways = stroke offline (aim), not english
    const contactY = ballY + ballR + 2;
    const stickTipY = contactY + pullNorm * (h - contactY - 48);
    const latPx = latNorm * (w * 0.3);
    const stickTipX = w / 2 + Math.max(-w * 0.3, Math.min(w * 0.3, latPx));

    const buttY = stickTipY + Math.min(h * 0.7, 150 + pullNorm * 30);
    ctx.strokeStyle = '#c4a574';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(stickTipX, stickTipY);
    ctx.lineTo(stickTipX, Math.min(h - 8, buttY));
    ctx.stroke();

    ctx.strokeStyle = '#8b5a2b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(stickTipX, stickTipY);
    ctx.lineTo(stickTipX, stickTipY + 14);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(stickTipX, stickTipY, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#f5e6c8';
    ctx.fill();

    // Impact tick flash at contact
    if (impactAlpha > 0.02) {
      ctx.beginPath();
      ctx.arc(ballX, ballY, ballR + 6 + (1 - impactAlpha) * 10, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 236, 180, ${0.75 * impactAlpha})`;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ballX, ballY, ballR * 0.55, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.35 * impactAlpha})`;
      ctx.fill();
    }

    // Power strip tracks backswing 1:1 (half draw = half bar = half of Overall power).
    const swingNorm = Math.max(0, Math.min(1, pull / Math.max(20, maxPull)));
    const cap = Math.max(0.2, Number(powerScale) || 0.48);
    const powerNorm = livePower > 0.005
      ? Math.max(swingNorm, Math.min(1, livePower / cap))
      : swingNorm;
    if (powerNorm > 0.01) {
      const barH = h - 24;
      const fill = barH * powerNorm;
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(w - 13, 12, 7, barH);
      const grd = ctx.createLinearGradient(0, 12 + barH, 0, 12);
      grd.addColorStop(0, '#6ee7b7');
      grd.addColorStop(0.55, '#fbbf24');
      grd.addColorStop(1, '#f87171');
      ctx.fillStyle = grd;
      ctx.fillRect(w - 13, 12 + barH - fill, 7, fill);
    }

    if (!enabled) {
      ctx.fillStyle = 'rgba(8, 10, 14, 0.55)';
      ctx.fillRect(0, 0, w, h);
    }
  }, [accuracyTolerancePx, deliveredTip, enabled, height, impactAlpha, lateral, livePower, maxPull, powerScale, pull, tipX, tipY]);

  const mapEvent = (event) => {
    const el = railRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas || !gesture?.gestureFromSideCue) return null;
    const rect = el.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width)));
    // Map pull to the same stroke span the stick uses (under the ball → near bottom).
    // Full-rail ny made a click near contact start at ~20%+ power / tip too far down.
    const cw = Math.max(1, canvas.width);
    const ch = Math.max(1, canvas.height);
    const scaleY = rect.height / ch;
    const yCanvas = (event.clientY - rect.top) / Math.max(0.001, scaleY);
    const ballR = Math.min(18, cw * 0.28);
    const contactY = 10 + ballR + ballR + 2;
    const strokeSpan = Math.max(40, ch - contactY - 48);
    const pullNorm = Math.max(0, Math.min(1, (yCanvas - contactY) / strokeSpan));
    return gesture.gestureFromSideCue(nx, pullNorm);
  };

  const handleDown = (event) => {
    if (!enabled || !gesture) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    draggingRef.current = true;
    railRef.current?.setPointerCapture?.(event.pointerId);
    const g = mapEvent(event);
    if (g) gesture.begin(g, { forceStroke: true });
  };

  const handleMove = (event) => {
    if (!enabled || !gesture || !draggingRef.current) return;
    event.preventDefault();
    const g = mapEvent(event);
    if (g) gesture.move(g);
  };

  const handleUp = (event) => {
    if (!enabled || !gesture || !draggingRef.current) return;
    event.preventDefault();
    draggingRef.current = false;
    try {
      railRef.current?.releasePointerCapture?.(event.pointerId);
    } catch {
      /* ignore */
    }
    const g = mapEvent(event);
    if (g) gesture.end(g);
    else gesture.resetGesture();
  };

  const railH = Math.max(140, Math.round(height));
  const railW = Math.max(64, Math.round(width));

  return (
    <div className={styles.sideCueWrap} data-testid="side-cue-rail">
      <div
        ref={railRef}
        className={`${styles.sideCueRail} ${enabled ? '' : styles.sideCueDisabled}`}
        style={{ height: railH, width: railW }}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={() => {
          draggingRef.current = false;
          gesture?.resetGesture?.();
        }}
      >
        <canvas
          ref={canvasRef}
          width={railW}
          height={railH}
          className={styles.sideCueCanvas}
          style={{ width: railW, height: '100%' }}
        />
      </div>
      {showHints && !enabled && (
        <p className={styles.sideCueHint}>Aim on the table first</p>
      )}
      {showHints && enabled && (
        <p className={styles.sideCueHint}>Practice OK · stroke up to shoot</p>
      )}
    </div>
  );
}
