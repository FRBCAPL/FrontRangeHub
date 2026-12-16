/**
 * Isolated Stroke Lab — compare shooting methods. Production Play Pool untouched.
 * Open: #/play-pool/stroke-lab
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { TABLE_WIDTH } from '../constants.js';
import { createShippingLocalPolicy } from '../session/shippingLocalPolicy.js';
import {
  DEFAULT_SHOOT_MODE,
  SHOOT_MODES,
  SHOOT_MODE_OPTIONS,
  createDefaultLabConfig
} from './labConfig.js';
import { LAB_SETUPS } from './labSetups.js';
import { resolveLabStrokeStrike } from './strokeMath.js';
import useLabPhysics from './useLabPhysics.js';
import useCueStrokeGesture from './useCueStrokeGesture.js';
import LabTableCanvas from './LabTableCanvas.jsx';
import CueStrokeController from './CueStrokeController.jsx';
import SideCueRail, { strikeForCueTip } from './SideCueRail.jsx';
import TipBallControl from './TipBallControl.jsx';
import MetersMode from './MetersMode.jsx';
import {
  bleedTipFromStroke,
  formatTipCoachLabel,
  offlineAmount,
  playImpactTick
} from './tipEnglish.js';
import styles from './StrokeLabPage.module.css';

/** Side rail canvas width — keep in sync with SideCueRail. */
const SIDE_CUE_RAIL_WIDTH = 76;

export default function StrokeLabPage() {
  const [mode, setMode] = useState(DEFAULT_SHOOT_MODE);
  const [config, setConfig] = useState(createDefaultLabConfig);
  const [cuePose, setCuePose] = useState({ pull: 0, lateral: 0 });
  const [livePower, setLivePower] = useState(0);
  const [tipPos, setTipPos] = useState({ tipX: 0, tipY: 0 });
  const tipPosRef = useRef({ tipX: 0, tipY: 0 });
  tipPosRef.current = tipPos;
  const [stroking, setStroking] = useState(false);
  const [deliveredTip, setDeliveredTip] = useState(null);
  const [impactNonce, setImpactNonce] = useState(0);
  const [readout, setReadout] = useState(null);
  const fitCanvasWidth = useCallback(() => {
    if (typeof window === 'undefined') return 480;
    // Table is 2:1. Leave room for the side cue rail on the right.
    const maxTableHeight = window.innerHeight * 0.4;
    const maxByHeight = maxTableHeight * 2;
    const maxByWidth = Math.min(480, window.innerWidth - 200);
    return Math.round(Math.max(300, Math.min(maxByWidth, maxByHeight)));
  }, []);

  const [canvasWidth, setCanvasWidth] = useState(fitCanvasWidth);

  const physics = useLabPhysics('straight');
  const shippingPolicy = useMemo(() => createShippingLocalPolicy(), []);

  const cueBallRef = useRef(physics.cueBall);
  const aimAngleRef = useRef(physics.aimAngle);
  const strokingRef = useRef(false);
  cueBallRef.current = physics.cueBall;
  aimAngleRef.current = physics.aimAngle;

  useEffect(() => {
    const onResize = () => setCanvasWidth(fitCanvasWidth());
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [fitCanvasWidth]);

  const applyFire = useCallback((gesturePayload) => {
    if (physics.isAnimating) return;

    const intentBase = {
      angle: aimAngleRef.current,
      power: gesturePayload.power,
      timingOffset: gesturePayload.timingOffset ?? 0,
      powerOffset: gesturePayload.powerOffset ?? 0,
      english: gesturePayload.english ?? 0,
      englishDirection: gesturePayload.englishDirection ?? 90,
      strikeKind: 'human'
    };

    const resolved = mode === SHOOT_MODES.METERS
      ? shippingPolicy.resolveStrike(intentBase)
      : resolveLabStrokeStrike(intentBase, config);
    if (!resolved?.ok) return;

    const ok = physics.fireStrike(resolved.strike, {
      mode,
      intendedPower: gesturePayload.intendedPower ?? gesturePayload.power,
      deliveredPower: resolved.strike.resolvedPower
    });
    if (!ok) return;

    const tipIntent = tipPosRef.current;
    const deliveredFace = mode === SHOOT_MODES.SIDE_CUE
      ? bleedTipFromStroke(
        tipIntent.tipX,
        tipIntent.tipY,
        gesturePayload.lateralPx ?? 0,
        config
      )
      : tipIntent;
    const offline = offlineAmount(gesturePayload.lateralPx ?? 0, config);

    if (mode === SHOOT_MODES.SIDE_CUE) {
      setImpactNonce((n) => n + 1);
      playImpactTick();
    }

    setReadout({
      mode,
      intended: gesturePayload.intendedPower ?? gesturePayload.power,
      delivered: resolved.strike.resolvedPower,
      angleDeltaDeg: ((resolved.strike.resolvedAngle - aimAngleRef.current) * 180) / Math.PI,
      smoothness: gesturePayload.smoothness,
      tipLabel: formatTipCoachLabel(deliveredFace.tipX, deliveredFace.tipY),
      offline,
      english: gesturePayload.english ?? 0
    });
    setCuePose({ pull: 0, lateral: 0 });
    setLivePower(0);
  }, [config, mode, physics, shippingPolicy]);

  // Side Cue uses the same delivery math as Natural Stroke.
  const gestureMode = mode === SHOOT_MODES.SIDE_CUE ? SHOOT_MODES.NATURAL : mode;

  const gesture = useCueStrokeGesture({
    mode: gestureMode,
    config,
    ladderPower: config.ladderPower,
    getCueBall: () => cueBallRef.current,
    getAimAngle: () => aimAngleRef.current,
    onCuePose: setCuePose,
    onLivePower: setLivePower,
    onFire: applyFire,
    getTipIntent: () => tipPosRef.current,
    onDeliveredTip: setDeliveredTip,
    onStrokeStarted: () => {
      strokingRef.current = true;
      setStroking(true);
    },
    onStrokeEnded: () => {
      strokingRef.current = false;
      setStroking(false);
      setDeliveredTip(null);
    }
  });

  const isBehindCue = useCallback((pt) => {
    const cue = physics.cueBall;
    if (!cue) return false;
    const ux = Math.cos(physics.aimAngle);
    const uy = Math.sin(physics.aimAngle);
    const dx = pt.x - cue.x;
    const dy = pt.y - cue.y;
    const along = dx * ux + dy * uy;
    const lateral = dx * -uy + dy * ux;
    if (along > 14) return false;
    return along > -140 && Math.abs(lateral) < 56;
  }, [physics.aimAngle, physics.cueBall]);

  const handleTablePointer = useCallback((type, pt) => {
    if (physics.isAnimating) return;
    if (!physics.cueBall?.visible) return;

    const sideCue = mode === SHOOT_MODES.SIDE_CUE;

    if (type === 'down') {
      // Side Cue: table is aim-only. Other stroke modes can grab the on-table cue.
      if (
        !sideCue
        && physics.aimLocked
        && mode !== SHOOT_MODES.METERS
        && isBehindCue(pt)
      ) {
        strokingRef.current = true;
        gesture.begin(gesture.gestureFromTablePoint(pt.x, pt.y), { forceStroke: true });
        return;
      }
      strokingRef.current = false;
      physics.setAimLocked(false);
      const cue = physics.cueBall;
      physics.setAimAngle(Math.atan2(pt.y - cue.y, pt.x - cue.x));
      return;
    }

    if (type === 'move') {
      if (strokingRef.current && !sideCue) {
        gesture.move(gesture.gestureFromTablePoint(pt.x, pt.y));
        return;
      }
      if (!physics.aimLocked) {
        const cue = physics.cueBall;
        physics.setAimAngle(Math.atan2(pt.y - cue.y, pt.x - cue.x));
      }
      return;
    }

    if (type === 'up') {
      if (strokingRef.current && !sideCue) {
        gesture.end(gesture.gestureFromTablePoint(pt.x, pt.y));
        strokingRef.current = false;
        return;
      }
      physics.setAimLocked(true);
    }
  }, [gesture, isBehindCue, mode, physics]);

  const onTableStrokeModes = mode !== SHOOT_MODES.METERS && mode !== SHOOT_MODES.SIDE_CUE;
  const tableInteractive = !physics.isAnimating && !!physics.cueBall?.visible;
  const sideCueEnabled = mode === SHOOT_MODES.SIDE_CUE
    && physics.aimLocked
    && !physics.isAnimating
    && !!physics.cueBall?.visible;

  // Table cue sideways: match rail tip pixels, then tighten a bit so it stays subtle.
  const tableCueLateral = useMemo(() => {
    if (mode !== SHOOT_MODES.SIDE_CUE) return cuePose.lateral;
    const tol = Math.max(40, config.accuracyTolerancePx || 110);
    const railLatPx = (cuePose.lateral / tol) * (SIDE_CUE_RAIL_WIDTH * 0.3);
    const scale = canvasWidth / TABLE_WIDTH;
    return (railLatPx / Math.max(0.01, scale)) * 0.65;
  }, [mode, cuePose.lateral, config.accuracyTolerancePx, canvasWidth]);

  const howto = mode === SHOOT_MODES.SIDE_CUE
    ? 'Aim · set tip for spin · practice pulls freely. Commit: pull back, then stroke up through the ball to shoot. Tip locks while stroking; offline bleeds english (amber) and aim.'
    : mode === SHOOT_MODES.METERS
      ? 'Drag on the table to aim (release locks it). Then set power and Shoot.'
      : mode === SHOOT_MODES.PULL_RELEASE
        ? 'Drag on the table to aim — release locks it. Grab the gold ring, pull back, release to shoot.'
        : 'Drag on the table to aim — release locks it. Grab the gold ring, pull back, stroke forward.';

  return (
    <div className={styles.page} data-testid="stroke-lab-page">
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Play Pool · Prototype</p>
          <h1 className={styles.title}>Stroke Lab</h1>
        </div>
        <Link className={styles.back} to="/play-pool">← Play Pool</Link>
      </header>

      <p className={styles.howto} data-testid="stroke-lab-howto">{howto}</p>

      <div className={styles.controls}>
        <label className={styles.field}>
          <span>Method</span>
          <select
            value={mode}
            onChange={(e) => {
              setMode(e.target.value);
              setReadout(null);
              setCuePose({ pull: 0, lateral: 0 });
              setLivePower(0);
              setTipPos({ tipX: 0, tipY: 0 });
              gesture.resetGesture();
              physics.setAimLocked(true);
              strokingRef.current = false;
            }}
            data-testid="stroke-lab-mode"
          >
            {SHOOT_MODE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>{opt.label}</option>
            ))}
          </select>
        </label>

        <label className={styles.field}>
          <span>Setup</span>
          <select
            value={physics.setupId}
            onChange={(e) => {
              gesture.resetGesture();
              physics.reset(e.target.value);
            }}
            data-testid="stroke-lab-setup"
          >
            {LAB_SETUPS.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </label>

        <button
          type="button"
          className={styles.primaryBtn}
          onClick={() => {
            gesture.resetGesture();
            physics.reset(physics.setupId);
            setReadout(null);
            setCuePose({ pull: 0, lateral: 0 });
            setLivePower(0);
          }}
          data-testid="stroke-lab-reset"
        >
          Reset shot
        </button>
      </div>

      {mode === SHOOT_MODES.STROKE_LADDER && !physics.isAnimating && (
        <div className={styles.ladderInline}>
          <span>Intended power</span>
          <input
            type="range"
            min={0.08}
            max={1}
            step={0.02}
            value={config.ladderPower}
            onChange={(e) => setConfig((c) => ({ ...c, ladderPower: Number(e.target.value) }))}
          />
          <strong>{Math.round(config.ladderPower * 100)}%</strong>
        </div>
      )}

      <div className={styles.playRow}>
        <div className={styles.tableWrap}>
          <LabTableCanvas
            cueBall={physics.cueBall}
            balls={physics.balls}
            aimAngle={physics.aimAngle}
            showCue={!physics.isAnimating}
            showGrip={mode !== SHOOT_MODES.SIDE_CUE}
            aimLocked={physics.aimLocked}
            cuePull={cuePose.pull}
            cueLateral={tableCueLateral}
            livePower={mode === SHOOT_MODES.SIDE_CUE ? 0 : livePower}
            width={canvasWidth}
            interactive={tableInteractive}
            onPointerTable={handleTablePointer}
          />
        </div>

        {mode === SHOOT_MODES.SIDE_CUE && (
          <div className={styles.sideControls}>
            <TipBallControl
              tipX={tipPos.tipX}
              tipY={tipPos.tipY}
              enabled={sideCueEnabled && !stroking}
              size={Math.max(76, Math.round((canvasWidth / 2) * 0.42))}
              showHint={false}
              onTipChange={(x, y) => setTipPos({ tipX: x, tipY: y })}
            />
            <SideCueRail
              enabled={sideCueEnabled}
              height={canvasWidth / 2}
              tuck={4}
              shaft={8}
              ballSize={Math.max(76, Math.round((canvasWidth / 2) * 0.42))}
              strike={strikeForCueTip(Math.max(76, Math.round((canvasWidth / 2) * 0.42)), { tuck: 4, shaft: 8 })}
              pull={cuePose.pull}
              maxPull={config.maxPullPx}
              lateral={cuePose.lateral}
              livePower={livePower}
              powerScale={config.powerScale ?? 0.48}
              accuracyTolerancePx={config.accuracyTolerancePx}
              tipX={tipPos.tipX}
              tipY={tipPos.tipY}
              deliveredTip={deliveredTip}
              impactNonce={impactNonce}
              gesture={gesture}
            />
          </div>
        )}
      </div>

      {physics.isAnimating ? (
        <p className={styles.statusLine} data-testid="stroke-lab-rolling">Balls rolling…</p>
      ) : physics.cueScratched ? (
        <p className={styles.statusLine} data-testid="stroke-lab-scratch">
          Cue scratched (pocket) — hit Reset shot
        </p>
      ) : null}

      {mode === SHOOT_MODES.METERS && physics.aimLocked && !physics.isAnimating && (
        <MetersMode
          enabled={!!physics.cueBall?.visible}
          ladderPower={config.ladderPower}
          onLadderPower={(p) => setConfig((c) => ({ ...c, ladderPower: p }))}
          onFire={applyFire}
        />
      )}

      {onTableStrokeModes && physics.aimLocked && !physics.isAnimating && physics.cueBall?.visible && (
        <CueStrokeController enabled gesture={gesture} />
      )}

      {readout && (
        <div className={styles.readout} data-testid="stroke-lab-readout">
          <div className={styles.coachTitle}>Shot coach</div>
          <span>Power {Math.round((readout.delivered || 0) * 100)}%</span>
          {readout.tipLabel && <span>Tip {readout.tipLabel}</span>}
          <span>
            Offline {readout.offline != null
              ? `${Math.round(readout.offline * 100)}%`
              : '—'}
          </span>
          <span>Aim Δ {readout.angleDeltaDeg?.toFixed(2)}°</span>
          {readout.smoothness != null && (
            <span>Smooth {(readout.smoothness * 100).toFixed(0)}%</span>
          )}
        </div>
      )}

      <details className={styles.tunables}>
        <summary>Lab tunables</summary>
        <div className={styles.tunableGrid}>
          <label className={styles.tunableItem}>
            <span className={styles.tunableTitle}>Stroke speed for full power</span>
            <span className={styles.tunableHelp}>
              How fast the mouse must move for a max hit. Higher = everyday strokes feel softer.
            </span>
            <input
              type="range"
              min={1}
              max={4}
              step={0.05}
              value={config.speedFullPower}
              onChange={(e) => setConfig((c) => ({ ...c, speedFullPower: Number(e.target.value) }))}
            />
            <em>{config.speedFullPower.toFixed(2)}</em>
          </label>
          <label className={styles.tunableItem}>
            <span className={styles.tunableTitle}>Soft-shot emphasis</span>
            <span className={styles.tunableHelp}>
              Curve for delicate vs hard. Lower = more room for soft position shots.
            </span>
            <input
              type="range"
              min={0.4}
              max={1.4}
              step={0.02}
              value={config.softCurve}
              onChange={(e) => setConfig((c) => ({ ...c, softCurve: Number(e.target.value) }))}
            />
            <em>{config.softCurve.toFixed(2)}</em>
          </label>
          <label className={styles.tunableItem}>
            <span className={styles.tunableTitle}>Overall power</span>
            <span className={styles.tunableHelp}>
              Max shot strength. Side cue: full pull to the bottom hits this hard.
            </span>
            <input
              type="range"
              min={0.25}
              max={1}
              step={0.02}
              value={config.powerScale ?? 0.48}
              onChange={(e) => setConfig((c) => ({ ...c, powerScale: Number(e.target.value) }))}
            />
            <em>{(config.powerScale ?? 0.48).toFixed(2)}</em>
          </label>
          <label className={styles.tunableItem}>
            <span className={styles.tunableTitle}>Aim forgiveness (offline)</span>
            <span className={styles.tunableHelp}>
              How far the tip can drift sideways before a miss. Higher = more forgiving.
            </span>
            <input
              type="range"
              min={40}
              max={140}
              step={1}
              value={config.accuracyTolerancePx}
              onChange={(e) => setConfig((c) => ({
                ...c,
                accuracyTolerancePx: Number(e.target.value)
              }))}
            />
            <em>{config.accuracyTolerancePx}</em>
          </label>
          <label className={styles.tunableItem}>
            <span className={styles.tunableTitle}>Miss amount when offline</span>
            <span className={styles.tunableHelp}>
              How hard a bad stroke pulls the shot offline. Lower = gentler misses.
            </span>
            <input
              type="range"
              min={0.15}
              max={1.2}
              step={0.05}
              value={config.aimJitterScale}
              onChange={(e) => setConfig((c) => ({
                ...c,
                aimJitterScale: Number(e.target.value)
              }))}
            />
            <em>{config.aimJitterScale.toFixed(2)}</em>
          </label>
          <label className={styles.tunableItem}>
            <span className={styles.tunableTitle}>Minimum stroke to fire</span>
            <span className={styles.tunableHelp}>
              How firm the forward stroke must be to count as a shot (not a practice pull).
            </span>
            <input
              type="range"
              min={0.02}
              max={0.25}
              step={0.01}
              value={config.fireSpeedMin}
              onChange={(e) => setConfig((c) => ({
                ...c,
                fireSpeedMin: Number(e.target.value)
              }))}
            />
            <em>{config.fireSpeedMin.toFixed(2)}</em>
          </label>
          <button
            type="button"
            className={styles.ghostBtn}
            onClick={() => setConfig(createDefaultLabConfig())}
          >
            Reset tunables
          </button>
        </div>
      </details>
    </div>
  );
}
