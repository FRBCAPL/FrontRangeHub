import React, { useEffect, useRef, useState } from 'react';
import styles from './StrokeLabPage.module.css';
import { CUE_SHAFT_URL, TIP_SPHERE_RATIO, cueHeadroom, drawCueShaft, drawHorizontalCue, drawPlayerCue, loadCuePhoto } from './sideCueDraw.js';
import { SIDE_CUE_STRAIGHT_DEAD } from './strokeMath.js';

/** Tip center sits this far down the stick overlay, at a center-ball hit. */
const TIP_REST = 10;
const BOTTOM_PAD = 40;

/**
 * How far the cue overlay must rise so the leather tip just meets the
 * bottom of the spin ball. The shaft stays below the ball.
 */
export function strikeForCueTip(tipSize, { tuck = 4, shaft = 8 } = {}) {
  const tipRadius = Math.max(3.5, shaft * 0.52);
  const whiteBottom = tipSize * (0.5 + TIP_SPHERE_RATIO);
  const tipCenter = whiteBottom + tipRadius - 2;
  return Math.max(0, Math.round(tipSize - tuck + TIP_REST - tipCenter));
}

function strokeSpanFor(railHeight, strike = 0) {
  return Math.max(48, (strike - TIP_REST) + railHeight - BOTTOM_PAD);
}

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
  /** 0…1 mark on the power strip for the aimed shot. */
  suggestedPower = null,
  accuracyTolerancePx = 110,
  /** Increment to play contact flash. */
  impactNonce = 0,
  showHints = true,
  /** Pull the rail up so its top edge meets the bottom of the spin ball. */
  tuck = 0,
  /** How far the cue tip reaches above the rail, onto the spin ball. */
  strike = 0,
  /** Shaft thickness. Kept thin relative to the spin ball. */
  shaft = 8,
  /** Spin-ball pad size, so the cue tip can meet that ball. */
  ballSize = 0,
  /** Tip on the ball face. x right, y up (follow). */
  tipX = 0,
  tipY = 0,
  /** Where the hand is on the rail, −1…1. Player cue only. */
  align = 0,
  /** Backswing line, −1…1. Player cue only. */
  backAlign = 0,
  /** vertical pull rail, or a horizontal cue pointing at the ball. */
  axis = 'vertical',
  gesture
}) {
  const railRef = useRef(null);
  const canvasRef = useRef(null);
  const stickRef = useRef(null);
  const shaftPhotoRef = useRef(null);
  const [shaftReady, setShaftReady] = useState(false);
  const draggingRef = useRef(false);
  /** Player cue: click position is the stroke zero. Pull is measured from there. */
  const gripOriginRef = useRef(null);
  const strokeArmedRef = useRef(false);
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
    let live = true;
    loadCuePhoto(CUE_SHAFT_URL).then((img) => {
      if (!live || !img) return;
      shaftPhotoRef.current = img;
      setShaftReady(true);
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
    ctx.clearRect(0, 0, w, h);

    if (axis === 'vertical') {
    ctx.fillStyle = '#121820';
    ctx.fillRect(0, 0, w, h);
    const groove = ctx.createLinearGradient(0, 0, w, 0);
    groove.addColorStop(0, 'rgba(0,0,0,0.62)');
    groove.addColorStop(0.2, 'rgba(0,0,0,0.18)');
    groove.addColorStop(0.5, 'rgba(255,255,255,0.05)');
    groove.addColorStop(0.8, 'rgba(0,0,0,0.18)');
    groove.addColorStop(1, 'rgba(0,0,0,0.62)');
    ctx.fillStyle = groove;
    ctx.fillRect(0, 0, w, h);
    }

    const latNorm = Math.max(
      -1,
      Math.min(1, lateral / Math.max(40, accuracyTolerancePx))
    );
    if (showHints) {
      const absLat = Math.abs(latNorm);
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

      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.beginPath();
      ctx.moveTo(w / 2, 10);
      ctx.lineTo(w / 2, h - 10);
      ctx.stroke();

      ctx.fillStyle = 'rgba(212, 162, 76, 0.12)';
      ctx.fillRect(6, h - 40, w - 12, 32);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = '10px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PULL', w / 2, h - 18);
    }

    const pullNorm = Math.max(0, Math.min(1, pull / Math.max(20, maxPull)));
    const span = strokeSpanFor(h, strike);

    if (axis === 'vertical') {
    // Power strip tracks backswing 1:1 (half draw = half bar = half of Overall power).
    const swingNorm = Math.max(0, Math.min(1, pull / Math.max(20, maxPull)));
    const cap = Math.max(0.2, Number(powerScale) || 0.48);
    const powerNorm = livePower > 0.005
      ? Math.max(swingNorm, Math.min(1, livePower / cap))
      : swingNorm;
    const barH = h - 24;
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(w - 13, 12, 7, barH);
    if (powerNorm > 0.01) {
      const fill = barH * powerNorm;
      const grd = ctx.createLinearGradient(0, 12 + barH, 0, 12);
      grd.addColorStop(0, '#6ee7b7');
      grd.addColorStop(0.55, '#fbbf24');
      grd.addColorStop(1, '#f87171');
      ctx.fillStyle = grd;
      ctx.fillRect(w - 13, 12 + barH - fill, 7, fill);
    }
    if (Number.isFinite(suggestedPower) && suggestedPower > 0.02) {
      // Same span as the stick: 0 is just under the ball, full power is the bottom of the pull.
      const suggestPull = Math.max(0, Math.min(1, suggestedPower / cap));
      const mark = Math.max(8, TIP_REST + suggestPull * span - strike);
      const onPace = powerNorm > 0.02 && Math.abs(powerNorm - suggestPull) < 0.05;
      ctx.strokeStyle = onPace ? '#6ee7b7' : '#f8fafc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w - 14, mark);
      ctx.lineTo(w - 4, mark);
      ctx.stroke();
    }
    }

    if (!enabled && axis === 'vertical') {
      ctx.fillStyle = 'rgba(8, 10, 14, 0.55)';
      ctx.fillRect(0, 0, w, h);
    }

    if (axis === 'horizontal') {
      const aimX = Math.max(-1, Math.min(1, tipX));
      const aimY = Math.max(-1, Math.min(1, tipY));
      const pullNormH = Math.max(0, Math.min(1, pull / Math.max(20, maxPull)));
      const cueLen = Math.min(w * 0.92, 640);
      const travel = pullNormH * cueLen * 0.55;
      const tipHX = w - 1 - travel;
      const midY = h * 0.48;
      const aimLift = -aimY * 22 + aimX * 10 + latNorm * 8;
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(tipHX - cueLen * 0.45, h * 0.72, cueLen * 0.36, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      const photo = shaftPhotoRef.current;
      if (photo) {
        drawHorizontalCue(ctx, photo, tipHX, midY, cueLen, aimLift);
      } else {
        drawCueShaft(ctx, tipHX, midY + aimLift, tipHX - cueLen, midY, 16, impactAlpha);
      }
      if (Number.isFinite(suggestedPower) && suggestedPower > 0.02) {
        const cap = Math.max(0.2, Number(powerScale) || 0.48);
        const suggestPull = Math.max(0, Math.min(1, suggestedPower / cap));
        const markX = w - 1 - suggestPull * cueLen * 0.55;
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(markX, h - 10);
        ctx.lineTo(markX, h - 4);
        ctx.stroke();
      }
    }

    if (axis === 'player') {
      const pullNormP = Math.max(0, Math.min(1, pull / Math.max(20, maxPull)));
      const travel = pullNormP * h * 0.62;
      const alignN = Math.max(-1, Math.min(1, Number(align) || 0));
      const backN = Math.max(-1, Math.min(1, Number(backAlign) || 0));
      const rawDrift = alignN - backN;
      const absDrift = Math.abs(rawDrift);
      const pastDead = absDrift <= SIDE_CUE_STRAIGHT_DEAD
        ? 0
        : Math.sign(rawDrift) * (absDrift - SIDE_CUE_STRAIGHT_DEAD);
      const drift = Math.max(-1.2, Math.min(1.2, pastDead));
      const tipPX = w * 0.5 + drift * 14;
      const tipPY = 7 + travel;
      const buttX = tipPX;
      const buttY = h - 14 + travel;
      if (pullNormP > 0.02) {
        const off = absDrift;
        const guide = off <= SIDE_CUE_STRAIGHT_DEAD
          ? 'rgba(110, 231, 183, 0.7)'
          : off <= SIDE_CUE_STRAIGHT_DEAD + 0.28
            ? 'rgba(251, 191, 36, 0.95)'
            : 'rgba(248, 113, 113, 0.95)';
        ctx.save();
        ctx.strokeStyle = guide;
        ctx.lineWidth = off > SIDE_CUE_STRAIGHT_DEAD ? 2 : 1.25;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(w * 0.5, 4);
        ctx.lineTo(w * 0.5, h - 6);
        ctx.stroke();
        ctx.setLineDash([]);
        if (off > SIDE_CUE_STRAIGHT_DEAD) {
          ctx.globalAlpha = 0.45;
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tipPX, tipPY + 6);
          ctx.lineTo(buttX, buttY - 8);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.beginPath();
      ctx.ellipse(buttX + 6, buttY + 4, 16, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      drawPlayerCue(ctx, null, tipPX, tipPY, buttX, buttY);
    }

    const stick = stickRef.current;
    const sctx = stick?.getContext('2d');
    if (stick && sctx && axis === 'vertical') {
      const sw = stick.width;
      const sh = stick.height;
      sctx.clearRect(0, 0, sw, sh);
      const head = cueHeadroom(ballSize);
      const sphereR = Math.max(0, ballSize) * TIP_SPHERE_RATIO;
      const latPx = latNorm * (sw * 0.22);
      const ballCenterY = head + strike + tuck - ballSize / 2;
      const aimX = Math.max(-1, Math.min(1, tipX));
      const aimY = Math.max(-1, Math.min(1, tipY));
      const contactX = sw / 2 + aimX * 12 + latPx * 0.12;
      const contactY = sphereR > 8
        ? ballCenterY + sphereR - 4 - Math.max(0, aimY) * 8
        : head + TIP_REST;
      const buttX = contactX;
      const buttY = Math.min(sh - 10, head + strike + h - 18);
      const travel = pullNorm * span * 0.72;
      const photo = shaftPhotoRef.current;
      if (photo) {
        const drawW = 30;
        const drawH = drawW * (photo.height / photo.width);
        const tipYpx = contactY + travel - 12;
        sctx.drawImage(photo, contactX - drawW / 2, tipYpx, drawW, drawH);
      } else {
        drawCueShaft(
          sctx,
          contactX,
          contactY + travel,
          buttX,
          buttY,
          12,
          impactAlpha,
          0
        );
      }

      if (!enabled) {
        sctx.fillStyle = 'rgba(8, 10, 14, 0.45)';
        sctx.fillRect(0, head + strike, sw, sh);
      }
    }
  }, [accuracyTolerancePx, align, axis, backAlign, ballSize, enabled, height, impactAlpha, lateral, livePower, maxPull, powerScale, pull, shaft, shaftReady, showHints, strike, suggestedPower, tipX, tipY, tuck]);

  /** Ignore a few pixels of click wobble before the stroke starts. */
  const GRIP_DEAD_PX = 6;
  /** Downward drag that loads a full backswing, from any grab point on the cue. */
  const FULL_PULL_PX = 100;

  const readPlayerPointer = (event) => {
    const el = railRef.current;
    if (!el || !gesture?.gestureFromSideCue) return null;
    const rect = el.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width)));
    return {
      nx,
      y: event.clientY
    };
  };

  const pullFromGrip = (clientY) => {
    const origin = gripOriginRef.current;
    if (origin == null) return 0;
    let delta = clientY - origin;
    if (delta > GRIP_DEAD_PX) delta -= GRIP_DEAD_PX;
    else if (delta < -GRIP_DEAD_PX) delta += GRIP_DEAD_PX;
    else delta = 0;
    return Math.max(-0.16, Math.min(1, delta / FULL_PULL_PX));
  };

  const mapEvent = (event) => {
    const el = railRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas || !gesture?.gestureFromSideCue) return null;
    const rect = el.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width)));
    if (axis === 'player') {
      const spot = readPlayerPointer(event);
      if (!spot) return null;
      return gesture.gestureFromSideCue(spot.nx, pullFromGrip(spot.y));
    }
    if (axis === 'horizontal') {
      const fromTip = (rect.right - event.clientX) / Math.max(1, rect.width);
      const pullNorm = Math.max(0, Math.min(1, (fromTip - 0.04) / 0.7));
      const ny = Math.max(0, Math.min(1, (event.clientY - rect.top) / Math.max(1, rect.height)));
      return gesture.gestureFromSideCue(ny, pullNorm);
    }
    // Map pull to the same stroke span the stick uses (under the ball → near bottom).
    // Full-rail ny made a click near contact start at ~20%+ power / tip too far down.
    const ch = Math.max(1, canvas.height);
    const scaleY = rect.height / ch;
    const yCanvas = (event.clientY - rect.top) / Math.max(0.001, scaleY);
    const pullNorm = Math.max(0, Math.min(1, (yCanvas + strike - TIP_REST) / strokeSpanFor(ch, strike)));
    return gesture.gestureFromSideCue(nx, pullNorm);
  };

  const handleDown = (event) => {
    if (!enabled || !gesture) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    draggingRef.current = true;
    try {
      railRef.current?.setPointerCapture?.(event.pointerId);
    } catch {
      /* Capture can fail if the pointer is already gone; the stroke still tracks. */
    }
    if (axis === 'player') {
      const spot = readPlayerPointer(event);
      if (!spot) return;
      gripOriginRef.current = spot.y;
      strokeArmedRef.current = false;
      return;
    }
    const g = mapEvent(event);
    if (g) gesture.begin(g, { forceStroke: true });
  };

  const handleMove = (event) => {
    if (!enabled || !gesture || !draggingRef.current) return;
    event.preventDefault();
    if (axis === 'player' && !strokeArmedRef.current) {
      const spot = readPlayerPointer(event);
      if (!spot) return;
      const pullNorm = pullFromGrip(spot.y);
      if (pullNorm <= 0) return;
      strokeArmedRef.current = true;
      const address = gesture.gestureFromSideCue(spot.nx, 0);
      if (address) gesture.begin({ ...address, pull: 0, pullNorm: 0, lateral: 0 }, { forceStroke: true });
    }
    const g = mapEvent(event);
    if (g) gesture.move(g);
  };

  const handleUp = (event) => {
    if (!enabled || !gesture || !draggingRef.current) return;
    event.preventDefault();
    const armed = strokeArmedRef.current;
    const g = armed ? mapEvent(event) : null;
    draggingRef.current = false;
    gripOriginRef.current = null;
    strokeArmedRef.current = false;
    try {
      railRef.current?.releasePointerCapture?.(event.pointerId);
    } catch {
      /* ignore */
    }
    if (!armed) return;
    if (g) gesture.end(g);
    else gesture.resetGesture();
  };

  const railH = Math.max(axis === 'player' || axis === 'horizontal' ? 72 : 140, Math.round(height));
  const railW = Math.max(64, Math.round(width));
  const strikePx = Math.max(0, Math.round(strike));
  const headPx = cueHeadroom(ballSize);

  const horizontal = axis === 'horizontal';
  const player = axis === 'player';
  const bare = horizontal || player;

  return (
    <div
      className={styles.sideCueWrap}
      data-testid="side-cue-rail"
      style={bare
        ? { width: '100%', height: railH }
        : (tuck > 0 ? { marginTop: -Math.round(tuck), zIndex: 3 } : undefined)}
    >
      <div
        ref={railRef}
        className={`${styles.sideCueRail} ${tuck > 0 ? styles.sideCueRailJoined : ''} ${enabled ? '' : styles.sideCueDisabled}`}
        style={{
          height: railH,
          width: bare ? '100%' : railW,
          cursor: player ? 'ns-resize' : (horizontal ? 'ew-resize' : undefined),
          background: bare ? 'transparent' : undefined,
          border: bare ? 'none' : undefined,
          boxShadow: bare ? 'none' : undefined,
          overflow: bare ? 'visible' : undefined,
          position: player ? 'relative' : undefined,
          pointerEvents: player ? 'none' : undefined
        }}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={() => {
          const armed = strokeArmedRef.current;
          draggingRef.current = false;
          gripOriginRef.current = null;
          strokeArmedRef.current = false;
          if (armed) gesture?.resetGesture?.();
        }}
      >
        <canvas
          ref={canvasRef}
          width={railW}
          height={railH}
          className={styles.sideCueCanvas}
          style={{
            width: bare ? '100%' : railW,
            height: '100%',
            pointerEvents: 'none',
            transform: player && pull < 0
              ? `translateY(${Math.max(-22, (pull / Math.max(20, maxPull)) * 220)}px)`
              : undefined
          }}
        />
        {player && (
          <div
            role="slider"
            aria-label="Side cue"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round((pull / Math.max(20, maxPull)) * 100)}
            aria-orientation="vertical"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: 22,
              bottom: 0,
              pointerEvents: 'auto',
              cursor: enabled ? 'ns-resize' : 'default'
            }}
          />
        )}
      </div>
      {!horizontal && !player && (
      <canvas
        ref={stickRef}
        width={railW}
        height={railH + strikePx + headPx}
        className={styles.sideCueStick}
        style={{ width: railW, height: railH + strikePx + headPx, top: -(strikePx + headPx) }}
      />
      )}
      {showHints && !enabled && (
        <p className={styles.sideCueHint}>Aim on the table first</p>
      )}
      {showHints && enabled && (
        <p className={styles.sideCueHint}>Practice OK · stroke up to shoot</p>
      )}
    </div>
  );
}
