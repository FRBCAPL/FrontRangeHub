import React, { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import styles from './SimplePoolGame.module.css';

const EnhancedTableView = lazy(() => import('./enhanced/EnhancedTableView.jsx'));
const RoomTableView = lazy(() => import('./renderers/RoomTableView.jsx'));

/** HashRouter keeps query on the hash (`#/simple-pool?enhanced=1`). */
function searchFromWindow() {
  try {
    const hash = window.location.hash || '';
    const qi = hash.indexOf('?');
    if (qi >= 0) return hash.slice(qi);
    return window.location.search || '';
  } catch {
    return '';
  }
}

function readEnhancedFromSearch(search) {
  try {
    const q = new URLSearchParams(search || '').get('enhanced');
    if (q === '1' || q === 'true') return true;
    if (q === '0' || q === 'false') return false;
  } catch {
    /* ignore */
  }
  return null;
}

function readEnhancedGraphicsFlag(search) {
  const fromUrl = readEnhancedFromSearch(search ?? searchFromWindow());
  if (fromUrl != null) return fromUrl;
  try {
    const stored = localStorage.getItem('playPoolEnhanced');
    // Explicit Classic preference only — otherwise Enhanced is the default look.
    if (stored === '0') return false;
    if (stored === '1') return true;
  } catch {
    /* ignore */
  }
  return true;
}
import TableDecisionCard from './TableDecisionCard';
import PlayAgainPrompt from './PlayAgainPrompt';
import PlayerSetupModal from './PlayerSetupModal';
import ShotTimingMeter from './ShotTimingMeter';
import ShotPowerMeter from './ShotPowerMeter';
import SideCueShootPanel, {
  SIDE_CUE_AIM_PREVIEW_POWER,
  readAdminSideCuePref,
  writeAdminSideCuePref
} from './controls/SideCueShootPanel.jsx';
import { classifyAimShot } from './shotAimClassification.js';
import { paintAimTrajectories } from './aimPathPaint.js';
import { cueStickHit, drawCueStick } from './cueStickDraw.js';
import { canvasTablePoint } from './renderers/canvasTablePoint.js';
import RendererLabControls from './renderers/RendererLabControls.jsx';
import { roomTipFromEnglish } from './renderers/roomTip.js';
import { predictedContactFromTrajectories } from './renderers/roomGhost.js';
import { formatSuggestedPowerLabel, suggestShotPower } from './shotPowerSuggestion.js';
import { applyPatternHelp, patternHelpHintTitle } from './patternHelp.js';
import { readPatternHelpPref, writePatternHelpPref } from './patternHelpPref.js';
import { planCoachAdvice, tipFromCoachEnglish } from './coach/shotCoach.js';
import ShotCoachPanel from './coach/ShotCoachPanel.jsx';
import { estimateShotDifficulty } from './shotGeometryDifficulty.js';
import { readMutedTipSeats, writeMutedTipSeats } from './TipManager';
import { DEFAULT_MATCH, leadingWinner, matchLabel, matchWinLine, matchWonLabel, nextBreaker } from './matchFormat';
import { compactPlayerLabels } from './compactPlayerLabel.js';
import { nextGameAfterVotes } from './playAgain';
import { PHASES, isBreak, isPlay, canShowPushOut } from './turnStateMachine';
import {
  getDisciplineRules,
  planApplyOutcomes,
  planAuthorizedDecision,
  buildRotationEvalInput,
  isSettlementLocked,
  settlementFaultTip,
  buildFoulInstruction,
  DECISION_KINDS,
  requestChoosePocketDecision
} from './rules/index.js';
import { createRack, getGameRules, spotMoneyBall, GAME_TEN, GAME_NINE, GAME_EIGHT, GAME_ONE_POCKET, GAME_STRAIGHT } from './gameRules';
import {
  getPlayPoolAdminSettings,
  subscribePlayPoolAdminSettings
} from './admin/playPoolAdminStore';
import usePlayPoolPageVisitTracker from './visits/usePlayPoolPageVisitTracker';
import usePlayPoolPlayMonitor from './visits/usePlayPoolPlayMonitor.js';
import { recordFinishedPlayPoolMatch } from './stats/recordFinishedMatch.js';
import useShotStats from './stats/useShotStats.js';
import { HOST_DECISION_ACTION_OPTIONS } from './session/host/decisionOptionCatalog.js';
import {
  GROUP_SOLIDS,
  GROUP_STRIPES,
  groupLabel,
  isOnEight,
  legalObjectBallIds,
  liveGroupBalls,
  tableIsOpen
} from './eightBallLogic';
import OnePocketChoice from './OnePocketChoice';
import {
  FOOT_POCKET_BOTTOM,
  ONE_POCKET_RACE,
  assignTargetPockets,
  pocketLabelShort,
  spotObjectBalls as spotOnePocketBalls
} from './onePocketLogic';
  // Debug flag and logger
  const DEBUG = false;
  const debugLog = (...args) => {
    if (DEBUG) {
      // eslint-disable-next-line no-console
      console.log(...args);
    }
  };

const splashDuration = (tone) => (tone === 'win' ? 5000 : 3000);

const splashChainMs = (...tones) => tones.reduce((sum, tone) => sum + splashDuration(tone), 200);

const POCKET_LABELS = {
  'top-left': 'top left corner',
  'top-right': 'top right corner',
  'bottom-left': 'bottom left corner',
  'bottom-right': 'bottom right corner',
  'top-center': 'top side',
  'bottom-center': 'bottom side'
};

const BALLS_MOVING_HINT = 'Wait for the balls to stop before shooting.';
const TOUCH_AIM_SLOP = 12;
/** Touch drag aim follow rate (0–1). Lower = slower / less twitchy. */
const TOUCH_AIM_SMOOTH = 0.38;
/** Mouse hover aim follow rate (0–1). Lower = slower / less twitchy. */
const MOUSE_AIM_SMOOTH = 0.025;
/** Max mouse-aim turn per pointer move, in radians. */
const MOUSE_AIM_MAX_STEP = 0.008;

function wrapAimDelta(delta) {
  let angle = delta;
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}


/** Interim table while PredatorTable.png loads — avoids a flat green rectangle flash. */
function paintTableLoadingPlaceholder(ctx, width, height) {
  const rail = Math.max(18, Math.min(width, height) * 0.08);
  ctx.fillStyle = '#1a1410';
  ctx.fillRect(0, 0, width, height);
  const railGrad = ctx.createLinearGradient(0, 0, width, height);
  railGrad.addColorStop(0, '#3a2a1c');
  railGrad.addColorStop(0.45, '#5a4330');
  railGrad.addColorStop(1, '#2a1e14');
  ctx.fillStyle = railGrad;
  ctx.fillRect(0, 0, width, height);
  const felt = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    Math.min(width, height) * 0.1,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.55
  );
  felt.addColorStop(0, '#1a6b3a');
  felt.addColorStop(0.55, '#0f4a28');
  felt.addColorStop(1, '#0a2f1a');
  ctx.fillStyle = felt;
  ctx.fillRect(rail, rail, width - rail * 2, height - rail * 2);
  ctx.strokeStyle = 'rgba(255, 215, 106, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(rail + 1, rail + 1, width - rail * 2 - 2, height - rail * 2 - 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.fillRect(rail, rail, width - rail * 2, height - rail * 2);
}

const POWER_BAR_COUNT = 32;
/** Default power bar level for each new stroke (~30% line). */
const DEFAULT_SHOT_POWER = 0.3;
const POWER_BARS = Array.from({ length: POWER_BAR_COUNT }, (_, fromBottom) => {
  const t = fromBottom / (POWER_BAR_COUNT - 1);
  const color = t < 0.45 ? '#22c55e' : t < 0.72 ? '#facc15' : '#ef4444';
  return {
    fromBottom,
    color,
    width: 42 + t * 58
  };
});

// Import ball images
import cueBall from '../../assets/cueball.svg';
import { drawMeaslesCueBall } from './drawMeaslesCueBall.jsx'; // table cue measles (HMR via jsx)
import tenBall from '../../assets/tenball.svg';
import ball1 from '../../assets/ball1.svg';
import ball2 from '../../assets/ball2.svg';
import ball3 from '../../assets/ball3.svg';
import ball4 from '../../assets/ball4.svg';
import ball5 from '../../assets/ball5.svg';
import ball6 from '../../assets/ball6.svg';
import ball7 from '../../assets/ball7.svg';
import ball8 from '../../assets/ball8.svg';
import ball9 from '../../assets/ball9.svg';
import ball10Svg from '../../assets/ball10.svg';
import ball11Svg from '../../assets/ball11.svg';
import ball12Svg from '../../assets/ball12.svg';
import ball13Svg from '../../assets/ball13.svg';
import ball14Svg from '../../assets/ball14.svg';
import ball15Svg from '../../assets/ball15.svg';

// Import table image
import predatorTable from '../PoolTableSVG/PredatorTable.png';
import frbcaplLogo from '../../assets/logo.png';
import cue1Image from '../../assets/cue1.jpg';
import {
  TABLE_WIDTH,
  TABLE_HEIGHT,
  BALL_SIZE,
  BALL_RADIUS,
  PLAYFIELD_OFFSET_X,
  PLAYFIELD_OFFSET_Y,
  CORNER_MARGIN_FACTOR,
  SIDE_MARGIN_FACTOR,
  KITCHEN_LEFT,
  KITCHEN_RIGHT,
  KITCHEN_TOP,
  KITCHEN_BOTTOM,
    FOOT_SPOT_X,
    FOOT_SPOT_Y,
      POCKET_DROP_FUDGE,
      SIDE_POCKET_APPROACH_DOT,
      CORNER_POCKET_APPROACH_DOT,
      MIN_RADIAL_SPEED_TO_DROP,
      FRICTION,
      feltDragPerSubstep,
      RAIL_FRICTION,
      CUSHION_BOUNCE,
      MAX_SHOT_SPEED,
      englishFromControl,
      applyRailEnglish,
      applyHitEnglish,
      SPIN_DECAY,
      MAX_SPIN,
} from './constants.js';
import {
  resolveEqualBallHit,
  isInPocket as physicsIsInPocket,
  getPocketId as physicsGetPocketId
} from './engine/poolPhysics.js';
import { useSessionEngineHost } from './session/host/useSessionEngineHost.js';
import { mapPendingDecisionToHostFlags } from './session/host/syncHostViewFromSession.js';
import { useRemoteOnlineHost } from './online/useRemoteOnlineHost.js';
import ReplayControls from './persist/ReplayControls.jsx';
import { clearActiveMatchSaveForSession } from './session/persist/localMatchStore.js';
import { pauseAndSaveMatch, pauseBlockedMessage } from './session/persist/pauseMatch.js';
import { useTableCoach } from './coach/useTableCoach.js';
import { assessPushOutNeed } from './coach/assessPushOutNeed.js';

function lowestBallOnTable(balls) {
  const visible = (balls || []).filter((ball) => ball.visible && !ball.pocketed && typeof ball.id === 'number');
  if (visible.length === 0) return null;
  return visible.reduce((lowest, ball) => (ball.id < lowest.id ? ball : lowest)).id;
}

/** Sticky foul banner — survive reload / HMR for the same match mount only. */
const FOUL_NOTICE_STORAGE_KEY = 'frph-play-pool-foul-notice';

function readStoredFoulNotice(mountKey) {
  try {
    if (!mountKey) return null;
    const raw = sessionStorage.getItem(FOUL_NOTICE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.notice || typeof parsed.notice !== 'object') return null;
    // Never bleed a foul into a different match / remount.
    if (parsed.mountKey !== mountKey) return null;
    return parsed.notice;
  } catch {
    return null;
  }
}

function writeStoredFoulNotice(mountKey, notice) {
  try {
    if (!notice || !mountKey) {
      sessionStorage.removeItem(FOUL_NOTICE_STORAGE_KEY);
      return;
    }
    sessionStorage.setItem(
      FOUL_NOTICE_STORAGE_KEY,
      JSON.stringify({ mountKey, notice })
    );
  } catch {
    /* private mode / quota */
  }
}

function clearStoredFoulNotice() {
  try {
    sessionStorage.removeItem(FOUL_NOTICE_STORAGE_KEY);
  } catch {
    /* private mode */
  }
}

const SimplePoolGame = ({
  onGameEnd,
  /** Session mode: absolute GameSession.match.wins → parent HUD (no independent increment). */
  onMatchWins = null,
  playerNames: playerNamesProp,
  vsComputer: vsComputerProp,
  onEditPlayers,
  matchScores,
  matchFormat,
  onRestartMatch,
  onRequestFirstBreak,
  /** Parent coin-flip overlay is up — freeze computer until flip remounts. */
  coinFlipOpen = false,
  onContinue,
  onLeaveMatch = null,
  menuSlot = null,
  gameType = GAME_TEN,
  initialBreaker = 1,
  /** Session is the sole gameplay engine (4F.5 step 2). */
  sessionEngine = true,
  /** Stable key so Vite HMR remounts reattach the same GameSession. */
  sessionMountKey = null,
  /** Phase 5 — authoritative match seed (shared with coin-flip match stream). */
  matchSeed = null,
  /** Phase 6 — resume from local authority checkpoint (skips coin flip / START_MATCH). */
  resumeCheckpoint = null,
  /** Called once after a resume checkpoint has been hydrated into the live session. */
  onResumeHydrated = null,
  /** Phase 6 — isolated replay session (no AI / no autosave). */
  replayMode = false,
  /** Phase 6 — presentation metadata for autosave. */
  getPresentationMeta = null,
  /** Tutorial / lesson mode — enables situational coach tips. */
  lessonOn = false,
  /**
   * Online multiplayer: mount presentation-only against play-pool-mp.
   * When set, local GameSession host is disabled; aim/UI chrome stays identical.
   * Shape: { client, seat, initialSnapshot, initialTable, room }
   */
  onlineRemote = null,
  /** Optional signed-in hub account for stats only — never changes gameplay. */
  statsAccount = null,
  /** Hub admin — enables optional Side Cue shoot experiment (default meters unchanged). */
  canAdmin = false,
  /** Admin-only 3D room. Public Play Pool never enables it. */
  allowRoomRenderer = false,
  /** Play 3D lab starts in the room. Admin Play Pool starts in Enhanced. */
  startInRoom = false
}) => {
  const location = useLocation();
  // Only the standalone /simple-pool route; TenBallTutorial tracks its own sessions.
  usePlayPoolPageVisitTracker(location.pathname === '/simple-pool' ? 'simple' : false);
  /** G2 — Enhanced is the player default; Classic only when admin allows. */
  const [allowClassicGraphics, setAllowClassicGraphics] = useState(
    () => getPlayPoolAdminSettings().allowClassicGraphics === true
  );
  // Online keeps Enhanced too — Classic canvas stays underneath until WebGL is ready,
  // and webglcontextlost / init failure silently falls back (dual-tab safe).
  const [enhancedGraphics, setEnhancedGraphics] = useState(() => {
    if (getPlayPoolAdminSettings().allowClassicGraphics !== true) return true;
    return readEnhancedGraphicsFlag(location.search);
  });
  /** True only after EnhancedTableView WebGL is mounted — avoid blank hole while chunk loads. */
  const [enhancedReady, setEnhancedReady] = useState(false);
  /** Side Cue is the normal way to shoot. Meters stay in the code and can be shown again. */
  const [adminSideCue, setAdminSideCue] = useState(() => readAdminSideCuePref());
  /**
   * Narrow phones / short landscape: keep Side Cue, but use a slim rail so the
   * desktop 200px+230px columns do not crush the felt.
   */
  const [sideCueCompact, setSideCueCompact] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia(
      '(max-width: 719px), (orientation: landscape) and (max-height: 520px)'
    ).matches;
  });
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia(
      '(max-width: 719px), (orientation: landscape) and (max-height: 520px)'
    );
    const sync = () => setSideCueCompact(mq.matches);
    sync();
    if (mq.addEventListener) mq.addEventListener('change', sync);
    else mq.addListener(sync);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', sync);
      else mq.removeListener(sync);
    };
  }, []);
  const [sideCueAimEnglish, setSideCueAimEnglish] = useState({
    english: 0,
    englishDirection: 90
  });
  const [patternHelpOn, setPatternHelpOn] = useState(() => readPatternHelpPref());
  const togglePatternHelp = useCallback(() => {
    setPatternHelpOn((on) => {
      const next = !on;
      writePatternHelpPref(next);
      return next;
    });
  }, []);
  const sideCueActive = Boolean(adminSideCue);
  const toggleSideCue = useCallback(() => {
    setAdminSideCue((prev) => {
      const next = !prev;
      writeAdminSideCuePref(next);
      setPowerMeterOpen(false);
      setTimingMeterOpen(false);
      return next;
    });
  }, []);
  useEffect(() => {
    if (!sideCueActive) {
      setSideCueAimEnglish({ english: 0, englishDirection: 90 });
    }
  }, [sideCueActive]);
  useEffect(() => {
    if (sideCueCompact) setEnhancedReady(false);
  }, [sideCueCompact]);
  const onSideCueTipPreview = useCallback((tip) => {
    setSideCueAimEnglish({
      english: tip?.english ?? 0,
      englishDirection: tip?.englishDirection ?? 90
    });
  }, []);
  /**
   * Compact Side Cue phones: Classic 2D owns the felt. Enhanced leaves a transparent
   * canvas until WebGL is ready, which on small stages looked like a hole in the table.
   */
  const enhancedViewRef = useRef(null);
  const roomViewRef = useRef(null);
  const roomOrbitRef = useRef(null);
  const [roomReady, setRoomReady] = useState(false);
  const [roomError, setRoomError] = useState('');
  const [roomMountKey, setRoomMountKey] = useState(0);
  const [roomMounted, setRoomMounted] = useState(Boolean(allowRoomRenderer && startInRoom));
  const roomRetryRef = useRef(false);
  const [rendererChoice, setRendererChoice] = useState(allowRoomRenderer && startInRoom ? 'room' : 'enhanced');
  const [roomView, setRoomView] = useState('high');
  const [roomQuality, setRoomQuality] = useState('Balanced');
  const roomChosen = Boolean(allowRoomRenderer && rendererChoice === 'room');
  const classicChosen = Boolean(allowRoomRenderer && allowClassicGraphics && rendererChoice === 'classic');
  const enhancedActive = !roomChosen && !classicChosen && enhancedGraphics && enhancedReady && !sideCueCompact;
  const roomActive = Boolean(allowRoomRenderer && rendererChoice === 'room' && roomReady);
  useEffect(() => subscribePlayPoolAdminSettings((next) => {
    const allow = next?.allowClassicGraphics === true;
    setAllowClassicGraphics(allow);
    if (!allow && !allowRoomRenderer) setEnhancedGraphics(true);
    if (!allow) {
      setRendererChoice((current) => (current === 'classic' ? 'enhanced' : current));
    }
  }), [allowRoomRenderer]);
  useEffect(() => {
    if (!allowRoomRenderer && !allowClassicGraphics) {
      setEnhancedGraphics(true);
      return;
    }
    const fromUrl = readEnhancedFromSearch(location.search);
    if (fromUrl == null) return;
    setEnhancedGraphics(fromUrl);
    try {
      localStorage.setItem('playPoolEnhanced', fromUrl ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, [location.search, allowClassicGraphics, allowRoomRenderer]);
  useEffect(() => {
    if (!enhancedGraphics) setEnhancedReady(false);
  }, [enhancedGraphics]);
  const toggleEnhancedGraphics = useCallback(() => {
    if (!allowClassicGraphics) return;
    setEnhancedGraphics((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('playPoolEnhanced', next ? '1' : '0');
      } catch {
        /* ignore */
      }
      return next;
    });
  }, [allowClassicGraphics]);
  const handleEnhancedReady = useCallback(() => {
    setEnhancedReady(true);
    fitTableStageRef.current?.();
    const base = gameStateRef.current;
    if (base) {
      enhancedViewRef.current?.sync({
        cueBall: base.cueBall,
        balls: base.balls
      });
    }
    drawRef.current?.();
  }, []);
  const handleEnhancedError = useCallback(() => {
    // Silent Classic fallback if WebGL fails — players must still be able to shoot.
    setEnhancedReady(false);
    setEnhancedGraphics(false);
    try {
      localStorage.setItem('playPoolEnhanced', '0');
    } catch {
      /* ignore */
    }
  }, []);
  const sessionMode = true; // GameSession sole authority (4F.5 step 2)
  void sessionEngine;
  const rules = getGameRules(gameType);
  const moneyBall = rules.moneyBall;
  const callShot = rules.callShot;
  const callEight = rules.callEight;
  const winOnBreak = rules.winOnBreak;
  const allowPushOut = rules.pushOut !== false;
  const threeFoulRule = rules.threeFoulRule !== false;
  const isStraightPool = gameType === GAME_STRAIGHT || rules.id === 'straightpool';
  // Discipline follows gameType only — never infer 8-Ball from rules.groups (wrong rack).
  const isEight = gameType === GAME_EIGHT;
  const isOnePocket = gameType === GAME_ONE_POCKET || !!rules.onePocket;
  const isRotation = !isEight && !isOnePocket && !isStraightPool;
  const isRulesDriven = isRotation || isEight || isOnePocket || isStraightPool;
  const rulesDisciplineId = gameType === GAME_EIGHT
    ? 'eightball'
    : gameType === GAME_ONE_POCKET
      ? 'onepocket'
      : gameType === GAME_STRAIGHT
        ? 'straightpool'
        : (gameType === GAME_NINE ? 'nineball' : 'tenball');
  const rotationDisciplineId = rulesDisciplineId;
  const sessionPresentationHostRef = useRef({});
  /** Session flight paint — canvas updates without React setState per rAF. */
  const flightPaintRef = useRef(null);
  /** Sync hide for aim/ghost — React isAnimating lags the first flight frames. */
  const strokeActiveRef = useRef(false);
  /** Survives clearFlightRender so missed-call chrome still clears after settle. */
  const callClearPendingRef = useRef(false);
  /** Turn / handoff splash held until local balls stop (online settle-before-began). */
  const pendingTurnSplashRef = useRef(null);
  const flushPendingTurnSplashRef = useRef(() => {});
  /** Decision card held while local flight is still painting. */
  const pendingDecisionWhileMovingRef = useRef(null);
  /** Online: unlock if shot.began / reject never arrives after commitAndBeginShot. */
  const onlineShotWatchdogRef = useRef(null);
  const gameStateRef = useRef(null);
  const drawRef = useRef(null);
  const getSessionPresentationHost = useCallback(
    () => sessionPresentationHostRef.current || {},
    []
  );
  const rulesStateRef = useRef(null);
  const [settlementFault, setSettlementFault] = useState(null);
  if (isRulesDriven && !rulesStateRef.current) {
    rulesStateRef.current = getDisciplineRules(rulesDisciplineId).createInitialState({
      shooter: 1,
      phase: 'break'
    });
  }
  const ballIds = rules.ballIds;
  // Remove the console.log that's causing spam
  const canvasRef = useRef(null);
  const tableRowRef = useRef(null);
  const tableContainerRef = useRef(null);
  const tableStageRef = useRef(null);
  const fitTableStageRef = useRef(() => {});
  const lastBreakerRef = useRef(initialBreaker === 2 ? 2 : 1);
  const resumedShooter = Number(resumeCheckpoint?.authority?.rules?.shooter);
  const startSeat = (resumedShooter === 1 || resumedShooter === 2)
    ? resumedShooter
    : (initialBreaker === 2 ? 2 : 1);
  const [gameState, setGameState] = useState({
    balls: [],
    cueBall: { x: 100, y: 150, originalX: 100, originalY: 150, vx: 0, vy: 0, visible: true, isMoving: false, rotation: 0, spinSpeed: 0, spinX: 0, spinY: 0 },
    isAnimating: false,
    currentPlayer: startSeat,
    gamePhase: resumeCheckpoint?.authority?.rules?.phase === 'play' ? PHASES.PLAY : PHASES.BREAK,
    ballInHand: false,
    scratchOccurred: false
  });
  gameStateRef.current = gameState;
  
  // Ball-in-hand dragging state
  const [isDraggingCueBall, setIsDraggingCueBall] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  
  // Beginner-friendly mouse aiming system
  const [aimAngle, setAimAngle] = useState(0);
  const aimAngleRef = useRef(0);
  aimAngleRef.current = aimAngle;
  const draggingCueStick = useRef(false);
  const touchAimRef = useRef(null);
  const obviousAimRef = useRef(null);
  const aimedBallRef = useRef(null); // first object ball on the current aim line
  const aimedPocketRef = useRef(null); // nearest pocket to that ball's predicted path end
  const pocketLockRef = useRef(false);
  const ballLockRef = useRef(false); // user picked a ball in the tracker — don't overwrite from aim
  const holdEmptyCallRef = useRef(false);
  const lockedAimRef = useRef(null);
  // True after Clear call / Escape until the player picks a ball, pocket, or re-locks aim.
  const [callCleared, setCallCleared] = useState(false);
  const [obviousCall, setObviousCall] = useState(false);
  const [power, setPower] = useState(DEFAULT_SHOT_POWER);
  const [english, setEnglish] = useState(0); // English (spin) control -1 to 1
  const [englishDirection, setEnglishDirection] = useState(0); // 0-360 degrees
  /** Bumps so Side Cue tip ball clears after each shot / stroke reset. */
  const [sideCueTipResetKey, setSideCueTipResetKey] = useState(0);
  const [coachTipSeed, setCoachTipSeed] = useState(null);
  const [coachPickId, setCoachPickId] = useState(null);
  const resetStrokeControls = useCallback(() => {
    setPower(DEFAULT_SHOT_POWER);
    setEnglish(0);
    setEnglishDirection(0);
    setSideCueAimEnglish({ english: 0, englishDirection: 90 });
    setSideCueTipResetKey((n) => n + 1);
  }, []);
  const [showAimLine, setShowAimLine] = useState(true);
  const [highlightedPocket, setHighlightedPocket] = useState(null); // Pocket being aimed at
  const [aimLocked, setAimLocked] = useState(false); // Lock aim when ready to shoot
  /** Angle frozen at Lock Aim / meter open — shoot must use this, not a retargeted line. */
  const lockedShotAimRef = useRef(null);
  const [lastAimAngle, setLastAimAngle] = useState(0); // For smoothing aim changes
  // Human strike timing meter (−1…1 offset captured on commit).
  const [powerMeterOpen, setPowerMeterOpen] = useState(false);
  const [timingMeterOpen, setTimingMeterOpen] = useState(false);
  /** Always-visible shoot feedback (online has no TipManager unless parent mounts one). */
  const [strokeHint, setStrokeHint] = useState(null);
  const powerMeterRef = useRef(null);
  const timingMeterRef = useRef(null);
  const pendingPowerOffsetRef = useRef(0);
  /** Ignore Shoot briefly after meter Cancel so pointerup/click cannot reopen it. */
  const suppressShootUntilRef = useRef(0);
  const kickRailsBeforeObjectRef = useRef(0);
  const aimTrajectoriesRef = useRef(null);
  const [kickRailsBeforeObject, setKickRailsBeforeObject] = useState(0);
  /** Geometry difficulty (0…1) captured at Lock Aim — paces both meters. */
  const [lockedShotDifficulty, setLockedShotDifficulty] = useState(null);
  const meterOpen = powerMeterOpen || timingMeterOpen;
  
  // CSI 10-Ball Rules - Call Shot System
  const [calledBall, setCalledBall] = useState(null); // Ball player is calling
  const [calledPocket, setCalledPocket] = useState(null); // Pocket player is calling
  const [localNames, setLocalNames] = useState({ 1: '', 2: '' });
  const [localVsComputer, setLocalVsComputer] = useState(false);
  const [localSetupOpen, setLocalSetupOpen] = useState(false);
  const [localScores, setLocalScores] = useState({ 1: 0, 2: 0 });
  const [localMatch, setLocalMatch] = useState(DEFAULT_MATCH);
  const [turnSplash, setTurnSplash] = useState(null);
  const [turnCue, setTurnCue] = useState(0);
  const splashTimer = useRef(null);
  const splashOpenRef = useRef(false);
  const suppressTurnSplash = useRef(false);
  // Declared early — splash hooks below must not touch later useState (TDZ black screen).
  const gameOverRef = useRef(false);
  const playAgainOpenRef = useRef(false);
  const awaitingPlayAgainRef = useRef(false);
  const sessionOverRef = useRef(false);
  const externalScoresRef = useRef(matchScores);
  externalScoresRef.current = matchScores;
  const scores = matchScores ?? localScores;
  const localScoresRef = useRef(scores);
  localScoresRef.current = scores;
  const match = matchFormat ?? localMatch;
  const matchRef = useRef(match);
  matchRef.current = match;
  const recordWinRef = useRef(() => ({ clinched: false, format: DEFAULT_MATCH }));
  /** Last absolute wins applied from session — prevents remount/duplicate divergence. */
  const authoritativeWinsRef = useRef({ 1: 0, 2: 0 });
  recordWinRef.current = (winner) => {
    // Legacy authority path only. Session mode must use applyAuthoritativeWins.
    const format = matchRef.current || DEFAULT_MATCH;
    const before = externalScoresRef.current ?? localScoresRef.current ?? { 1: 0, 2: 0 };
    const already = leadingWinner(before, format);
    const next = { 1: before[1] || 0, 2: before[2] || 0 };
    next[winner] = (next[winner] || 0) + 1;
    if (!externalScoresRef.current) {
      localScoresRef.current = next;
      setLocalScores(next);
    }
    if (onGameEnd) onGameEnd(winner);
    // Single-game mode is a session tally — every finished game "clinches" that game only.
    const clinched = (format.type || 'single') === 'single'
      ? true
      : (!already && !!leadingWinner(next, format));
    return { clinched, format };
  };
  const applyAuthoritativeWinsRef = useRef(() => ({ clinched: false, format: DEFAULT_MATCH }));
  applyAuthoritativeWinsRef.current = (wins, winner = null) => {
    const format = matchRef.current || DEFAULT_MATCH;
    const before = {
      1: authoritativeWinsRef.current[1] || 0,
      2: authoritativeWinsRef.current[2] || 0
    };
    const next = {
      1: Number(wins?.[1]) || 0,
      2: Number(wins?.[2]) || 0
    };
    const already = leadingWinner(before, format);
    authoritativeWinsRef.current = next;
    if (typeof onMatchWins === 'function') {
      let matchId = null;
      try {
        matchId = sessionRuntimeRef.current?.getSnapshot?.()?.match?.matchId ?? null;
      } catch { /* isolate */ }
      onMatchWins(next, winner, matchId);
    } else if (!externalScoresRef.current) {
      localScoresRef.current = next;
      setLocalScores(next);
    }
    const clinched = (format.type || 'single') === 'single'
      ? true
      : (!already && !!leadingWinner(next, format));
    return { clinched, format, wins: next };
  };
  const playerNames = playerNamesProp ?? localNames;
  const onlineRemoteActive = Boolean(onlineRemote?.client);
  const onlineSpectator = onlineRemoteActive && Boolean(onlineRemote.spectator);
  // Public challenge tables rotate the next challenger in — no rematch vote.
  const onlineNoRematch = onlineSpectator
    || (onlineRemoteActive && onlineRemote.room?.mode === 'public');
  // Spectators get seat 0: never the shooter, never the decision owner.
  const myOnlineSeat = onlineSpectator
    ? 0
    : (onlineRemoteActive && onlineRemote.seat != null ? Number(onlineRemote.seat) : null);
  const statsAccountRef = useRef(statsAccount);
  statsAccountRef.current = statsAccount;
  const statsRecordedMatchRef = useRef(null);
  const shotStats = useShotStats({
    gameType: rulesDisciplineId || gameType,
    enabled: !replayMode && !onlineSpectator,
    onlineClient: onlineRemoteActive ? onlineRemote?.client : null
  });
  // Online never runs local AI — opponent turn blocks human controls separately.
  const vsComputer = onlineRemoteActive
    ? false
    : (vsComputerProp !== undefined ? vsComputerProp : localVsComputer);
  const playMonitor = usePlayPoolPlayMonitor({
    enabled: !onlineSpectator,
    replayMode,
    gameType: rulesDisciplineId || gameType,
    vsComputer,
    online: onlineRemoteActive,
    lessonOn,
    getMatch: () => matchRef.current,
    statsAccount
  });
  const playMonitorRef = useRef(playMonitor);
  playMonitorRef.current = playMonitor;
  const humanControlsBlocked = (vsComputer && Number(gameState.currentPlayer) === 2)
    || (onlineRemoteActive
      && myOnlineSeat != null
      && Number(gameState.currentPlayer) !== myOnlineSeat);
  const [mutedTipSeats, setMutedTipSeats] = useState(() => readMutedTipSeats());
  const playerNamesRef = useRef(playerNames);
  const vsComputerRef = useRef(vsComputer);
  const remoteRejectRef = useRef(null);
  const myOnlineSeatRef = useRef(myOnlineSeat);
  myOnlineSeatRef.current = myOnlineSeat;
  playerNamesRef.current = playerNames;
  vsComputerRef.current = vsComputer;
  const nameFor = (id) => {
    const n = Number(id);
    if (n !== 1 && n !== 2) return 'Your opponent';
    if (vsComputerRef.current && n === 2) return 'Computer';
    return (playerNamesRef.current[n] || '').trim() || `Player ${n}`;
  };
  const otherName = (id) => nameFor(id === 1 ? 2 : 1);
  // Phone compact scoreboard: short labels that stay distinct (Host vs Guest, not "Phone Test…").
  const compactLabels = compactPlayerLabels(nameFor(1), nameFor(2));
  // Online: tips/mute belong to THIS client's seat — never the current shooter.
  // Using currentPlayer made one seat's tip dismiss / mute wipe the other's tips.
  const tipSeat = onlineRemoteActive && myOnlineSeat != null
    ? myOnlineSeat
    : ((vsComputer && gameState.currentPlayer === 2) ? 1 : gameState.currentPlayer);
  window.__tenballTipSeat = tipSeat;
  window.__tenballTipAllow = !mutedTipSeats.has(tipSeat);

  const localSessionRuntimeRef = useSessionEngineHost({
    enabled: !onlineRemoteActive,
    mountKey: onlineRemoteActive ? null : (sessionMountKey || null),
    discipline: rulesDisciplineId,
    vsComputer,
    matchFormat: match,
    breakerSeat: initialBreaker === 2 ? 2 : 1,
    matchSeed,
    resumeCheckpoint: onlineRemoteActive ? null : resumeCheckpoint,
    onResumeHydrated: onlineRemoteActive ? null : onResumeHydrated,
    replayMode: onlineRemoteActive ? false : replayMode,
    getPresentationMeta,
    names: {
      1: (playerNames[1] || '').trim() || 'Player 1',
      2: vsComputer ? 'Computer' : ((playerNames[2] || '').trim() || 'Player 2')
    },
    setGameState,
    getPresentationHost: getSessionPresentationHost,
    onSessionEvent: shotStats.onSessionEvent
  });

  const remoteSessionRuntimeRef = useRemoteOnlineHost({
    enabled: onlineRemoteActive,
    onlineRemote,
    setGameState,
    getPresentationHost: getSessionPresentationHost,
    onCommandRejected: (result) => {
      if (typeof remoteRejectRef.current === 'function') remoteRejectRef.current(result);
    }
  });

  const sessionRuntimeRef = onlineRemoteActive ? remoteSessionRuntimeRef : localSessionRuntimeRef;

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    window.__playPoolEngineMode = 'session';
    window.__playPoolSessionRuntime = () => sessionRuntimeRef.current;
    /** Measurement-only Phase A busy probe (integration benchmark). Not authority. */
    window.__playPoolIsPhysicsActive = () => {
      if (sessionMode) {
        const rt = sessionRuntimeRef.current;
        const life = rt?.session?.getLifecycle?.() ?? rt?.getLifecycle?.();
        if (life === 'shot_in_flight') return true;
        if (rt?.bridge?.isAnimating?.()) return true;
      }
      return Boolean(gameStateRef.current?.isAnimating);
    };
    return () => {
      if (window.__playPoolEngineMode === 'session') {
        window.__playPoolEngineMode = null;
        window.__playPoolSessionRuntime = null;
      }
      if (typeof window.__playPoolIsPhysicsActive === 'function') {
        window.__playPoolIsPhysicsActive = null;
      }
    };
  }, [sessionMode, sessionRuntimeRef]);

  const ballsMovingOnClient = useCallback(
    () => Boolean(
      gameStateRef.current?.isAnimating
      || strokeActiveRef.current
      || callClearPendingRef.current
      || flightPaintRef.current
    ),
    []
  );

  const showSplash = useCallback((text, tone, next) => {
    // Never show handoff / turn chrome while this client is still painting a stroke.
    if (tone === 'turn' && ballsMovingOnClient()) {
      pendingTurnSplashRef.current = { text, tone, next: next || null };
      return;
    }
    // Win / foul announcements own the table — drop any queued "X's turn".
    if (tone === 'win' || tone === 'foul' || tone === 'foulReason') {
      pendingTurnSplashRef.current = null;
    }
    if (tone === 'turn') pendingTurnSplashRef.current = null;
    const splashMs = (stepTone) => splashDuration(stepTone);
    splashOpenRef.current = true;
    setTurnSplash({ text, tone });
    if (splashTimer.current) clearTimeout(splashTimer.current);
    splashTimer.current = setTimeout(() => {
      const advance = (step) => {
        if (!step) {
          splashOpenRef.current = false;
          setTurnSplash(null);
          return;
        }
        setTurnSplash(step);
        splashTimer.current = setTimeout(() => advance(step.next), splashMs(step.tone));
      };
      advance(next);
    }, splashMs(tone));
  }, [ballsMovingOnClient]);

  const flushPendingTurnSplash = useCallback(() => {
    const pending = pendingTurnSplashRef.current;
    if (!pending) return;
    // Never replace a win notice / play-again with a deferred turn splash.
    if (
      gameOverRef.current
      || awaitingPlayAgainRef.current
      || playAgainOpenRef.current
      || sessionOverRef.current
    ) {
      pendingTurnSplashRef.current = null;
      return;
    }
    if (ballsMovingOnClient()) return;
    pendingTurnSplashRef.current = null;
    showSplash(pending.text, pending.tone || 'turn', pending.next || undefined);
  }, [ballsMovingOnClient, showSplash]);

  useEffect(() => {
    if (suppressTurnSplash.current) {
      suppressTurnSplash.current = false;
      // Drop stale turn handoffs when a win/foul path asked to suppress.
      // (Previously we kept pendingTurnSplashRef and it overwrote the win splash.)
      pendingTurnSplashRef.current = null;
      return undefined;
    }
    // Finished racks / play-again: do not announce a new shooter's turn.
    if (
      gameOverRef.current
      || awaitingPlayAgainRef.current
      || playAgainOpenRef.current
      || sessionOverRef.current
    ) {
      pendingTurnSplashRef.current = null;
      return undefined;
    }
    // Online spectators often get shooter/phase before local flight ends (settle-before-began).
    // Never announce the turn while balls are still moving on this client.
    if (ballsMovingOnClient()) {
      pendingTurnSplashRef.current = {
        text: `${nameFor(gameState.currentPlayer)}'s turn`,
        tone: 'turn',
        next: null
      };
      return undefined;
    }
    showSplash(`${nameFor(gameState.currentPlayer)}'s turn`, 'turn');
    return undefined;
  }, [gameState.currentPlayer, turnCue, showSplash, gameState.isAnimating, ballsMovingOnClient]);

  flushPendingTurnSplashRef.current = flushPendingTurnSplash;

  // When local flight ends, release any turn splash that arrived early.
  useEffect(() => {
    if (gameState.isAnimating) return undefined;
    const id = requestAnimationFrame(() => {
      flushPendingTurnSplashRef.current?.();
    });
    return () => cancelAnimationFrame(id);
  }, [gameState.isAnimating]);
  useEffect(() => {
    if (gameState.isAnimating) return;
    setStrokeHint((hint) => (hint === BALLS_MOVING_HINT ? null : hint));
  }, [gameState.isAnimating]);
  const [computerArmed, setComputerArmed] = useState(false);
  const computerBusy = useRef(false);
  /** True after AI onAiTelegraph — hide stale human aim during computer think/splash. */
  const [computerAimReady, setComputerAimReady] = useState(false);
  const tipOpenRef = useRef(false);
  const [tipBlockingComputer, setTipBlockingComputer] = useState(false);
  const tipBlockingComputerRef = useRef(false);
  tipBlockingComputerRef.current = tipBlockingComputer;
  const coinFlipOpenRef = useRef(false);
  coinFlipOpenRef.current = Boolean(coinFlipOpen);
  const [showCallShotModal, setShowCallShotModal] = useState(false); // Show call shot interface
  const [isPushOut, setIsPushOut] = useState(false); // Push out after break
  const [playerGroups, setPlayerGroups] = useState({ 1: null, 2: null });
  const playerGroupsRef = useRef(playerGroups);
  playerGroupsRef.current = playerGroups;
  // One Pocket rack score (balls), owes, scored ball ids, and foot-corner targets.
  const [targetPockets, setTargetPockets] = useState({ 1: null, 2: null });
  const targetPocketsRef = useRef(targetPockets);
  targetPocketsRef.current = targetPockets;
  const [pocketScores, setPocketScores] = useState({ 1: 0, 2: 0 });
  const pocketScoresRef = useRef(pocketScores);
  pocketScoresRef.current = pocketScores;
  const [owedBalls, setOwedBalls] = useState({ 1: 0, 2: 0 });
  const owedBallsRef = useRef(owedBalls);
  owedBallsRef.current = owedBalls;
  const [scoredBallIds, setScoredBallIds] = useState({ 1: [], 2: [] });
  const scoredBallIdsRef = useRef(scoredBallIds);
  scoredBallIdsRef.current = scoredBallIds;
  const [heldIllegalIds, setHeldIllegalIds] = useState([]);
  const heldIllegalIdsRef = useRef(heldIllegalIds);
  heldIllegalIdsRef.current = heldIllegalIds;
  const [showPocketChoice, setShowPocketChoice] = useState(false);
  // Snapshot at shoot time — after a make the object ball is pocketed and must not
  // drop out of the "legal first ball" list during foul checks.
  const legalIdsAtShotStartRef = useRef([]);
  const [pushOutAvailable, setPushOutAvailable] = useState(false); // Push out available after break
  const [showPushOutOffer, setShowPushOutOffer] = useState(false); // Choose push out vs normal shot
  /** Chose Shoot Normally while push window still open — coach may recommend push from layout. */
  const [pushDeclined, setPushDeclined] = useState(false);
  /** Online spectator: opponent declared push-out before stroking. */
  const [remotePushOutNotice, setRemotePushOutNotice] = useState(false);
  const pushOutOfferShown = useRef(false);
  useEffect(() => {
    // Push-out is 9/10-Ball only (gameRules.pushOut).
    if (!allowPushOut || !pushOutAvailable) {
      pushOutOfferShown.current = false;
      setShowPushOutOffer(false);
      setPushDeclined(false);
      if (!allowPushOut && pushOutAvailable) setPushOutAvailable(false);
      return;
    }
    // Online spectator / computer turn: never show the offer card.
    if (humanControlsBlocked) {
      setShowPushOutOffer(false);
      return;
    }
    if (isBreak(gameState.gamePhase) || pushOutOfferShown.current) return;
    // Pro tip / turn splash first — don't cover them with the Push Out? card.
    if (tipBlockingComputer || tipOpenRef.current || turnSplash || splashOpenRef.current) return;
    pushOutOfferShown.current = true;
    setShowPushOutOffer(true);
  }, [allowPushOut, pushOutAvailable, gameState.gamePhase, gameState.currentPlayer, vsComputer, humanControlsBlocked, tipBlockingComputer, turnSplash]);

  // Straight Pool: drop the "break from the kitchen" tip once opening is done (phase → play).
  useEffect(() => {
    if (!isStraightPool) return;
    if (!isPlay(gameState.gamePhase)) return;
    window.dispatchEvent(new CustomEvent('tableTipDismiss', { detail: { key: 'break-open' } }));
  }, [isStraightPool, gameState.gamePhase]);

  const [firstShotAfterBreak, setFirstShotAfterBreak] = useState(false); // Track if first shot after break has been taken
  const [isBreakShot, setIsBreakShot] = useState(false); // Track if current shot is a break shot
  const [pushOutResult, setPushOutResult] = useState(null); // Track push out result for opponent decision
  const [showPushOutDecision, setShowPushOutDecision] = useState(false); // Show push out accept/decline UI
  /** Seat that must answer the active pending decision (session authority). */
  const [pendingDecisionToPlayer, setPendingDecisionToPlayer] = useState(null);
  // Survives animation-callback identity changes so the accept/return card always opens.
  const pushOutPendingRef = useRef(false);
  // Removed foulCount - only tracking consecutive fouls for 3-foul rule
  const [consecutiveFouls, setConsecutiveFouls] = useState({ 1: 0, 2: 0 }); // Consecutive fouls per player
  // CSI three-foul: player must be warned after two before a third can lose the game.
  const threeFoulWarnedRef = useRef({ 1: false, 2: false });
  // Straight Pool (14.1) session HUD state
  const [straightPoolScores, setStraightPoolScores] = useState({ 1: 0, 2: 0 });
  const [straightCurrentRun, setStraightCurrentRun] = useState(0);
  const [straightHighRun, setStraightHighRun] = useState({ 1: 0, 2: 0 });
  const [straightPointsToWin, setStraightPointsToWin] = useState(
    isStraightPool ? (matchFormat?.pointsToWin ?? 25) : null
  );
  // Explicit safety intent (Straight Pool CSI 6-11 / 8-Ball pocket safety)
  const [safetyIntent, setSafetyIntent] = useState(false);
  const safetyIntentRef = useRef(false);
  safetyIntentRef.current = safetyIntent;
  const [foulType, setFoulType] = useState(null); // Type of foul committed
  // Sticky foul reason — restored after reload until OK / next shot / re-rack.
  const [lastFoulNotice, setLastFoulNotice] = useState(
    () => readStoredFoulNotice(sessionMountKey)
  );
  const publishFoulNotice = useCallback((notice) => {
    setLastFoulNotice(notice);
    writeStoredFoulNotice(sessionMountKey, notice);
  }, [sessionMountKey]);
  const clearFoulNotice = useCallback(() => {
    setLastFoulNotice(null);
    clearStoredFoulNotice();
  }, []);

  // Drop orphaned foul storage from a previous match mount (play-again / new game).
  useEffect(() => {
    if (!sessionMountKey) {
      clearFoulNotice();
      return;
    }
    try {
      const raw = sessionStorage.getItem(FOUL_NOTICE_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed?.mountKey && parsed.mountKey !== sessionMountKey) {
        clearStoredFoulNotice();
        setLastFoulNotice(null);
      }
    } catch {
      clearStoredFoulNotice();
    }
  }, [sessionMountKey, clearFoulNotice]);
  const [firstBallHit, setFirstBallHit] = useState(null); // First ball hit in shot
  const [railContact, setRailContact] = useState(false); // Whether any ball hit a rail after contact
  const [lowestNumberedBall, setLowestNumberedBall] = useState(null); // Lowest numbered ball on table
  const [foulHandled, setFoulHandled] = useState(false); // Prevent multiple foul handling
  const [contactMade, setContactMade] = useState(false); // Whether any contact was made
  const [firstContactDetected, setFirstContactDetected] = useState(false); // Prevent multiple first contact detections
  const [shotProcessed, setShotProcessed] = useState(false); // Prevent processing the same shot multiple times
  const [shotPlayer, setShotPlayer] = useState(null); // Track which player took the current shot
  const shotCallRef = useRef({ ball: null, pocket: null });
  const resetCallAfterStrokeRef = useRef(() => {});
  const [objectBallsHitCushions, setObjectBallsHitCushions] = useState(0); // Distinct object balls that reached a cushion on the break
  const breakCushionBallsRef = useRef(new Set());
  const cueRailBeforeContactRef = useRef(false);
  const contactMadeRef = useRef(false);
  // Prevents the settle-frame win path from recording the same rack hundreds of times
  // when a score update recreates the animation callback while balls are still "animating".
  const rackWinRecordedRef = useRef(false);
  const [playAgainOpen, setPlayAgainOpen] = useState(false);
  playAgainOpenRef.current = playAgainOpen;
  // Survives score-update re-renders that can cancel a lone timeout.
  const [awaitingPlayAgain, setAwaitingPlayAgain] = useState(false);
  awaitingPlayAgainRef.current = awaitingPlayAgain;
  // Declining "another game" keeps the table finished (no live call/shoot UI).
  const [sessionOver, setSessionOver] = useState(false);
  sessionOverRef.current = sessionOver;
  const [lastRackWinner, setLastRackWinner] = useState(null);
  const [lastWinReason, setLastWinReason] = useState(null);
  /** Online rematch votes mirrored from play-pool-mp ({1,2} → true|false|null). */
  const [rematchVotes, setRematchVotes] = useState({ 1: null, 2: null });
  const playAgainTimer = useRef(null);
  const queuePlayAgain = (delay) => {
    setAwaitingPlayAgain(true);
    setRematchVotes({ 1: null, 2: null });
    if (playAgainTimer.current) clearTimeout(playAgainTimer.current);
    playAgainTimer.current = setTimeout(() => {
      setPlayAgainOpen(true);
    }, Math.max(0, delay || 0));
  };
  useEffect(() => () => {
    if (playAgainTimer.current) clearTimeout(playAgainTimer.current);
  }, []);
  // Backup: if the delayed open was lost, reopen after the win splash.
  useEffect(() => {
    if (!awaitingPlayAgain || playAgainOpen) return undefined;
    const timer = setTimeout(() => {
      setPlayAgainOpen(true);
    }, splashDuration('win') + 400);
    return () => clearTimeout(timer);
  }, [awaitingPlayAgain, playAgainOpen, scores]);

  // Online rematch: sync votes + accept/decline from the MP server.
  useEffect(() => {
    if (!onlineRemoteActive || !onlineRemote?.client?.subscribe) return undefined;
    return onlineRemote.client.subscribe((msg) => {
      if (msg?.type === 'rematch.votes' && msg.votes) {
        setRematchVotes({
          1: msg.votes[1] === true ? true : msg.votes[1] === false ? false : null,
          2: msg.votes[2] === true ? true : msg.votes[2] === false ? false : null
        });
        return;
      }
      if (msg?.type === 'rematch.accepted') {
        setPlayAgainOpen(false);
        setAwaitingPlayAgain(false);
        setRematchVotes({ 1: null, 2: null });
        // Lobby switches to coin flip via room.state — keep table locked until unmount.
        gameOverRef.current = true;
        return;
      }
      if (msg?.type === 'rematch.declined') {
        setPlayAgainOpen(false);
        setAwaitingPlayAgain(false);
        setRematchVotes({ 1: null, 2: null });
        try {
          clearActiveMatchSaveForSession(sessionRuntimeRef.current?.getSnapshot?.());
        } catch { /* isolate */ }
        clearFoulNotice();
        gameOverRef.current = true;
        rackWinRecordedRef.current = true;
        setComputerArmed(false);
        computerBusy.current = false;
        setSessionOver(true);
      }
    });
  }, [onlineRemoteActive, onlineRemote?.client, sessionRuntimeRef, clearFoulNotice]);
  useEffect(() => {
    // Session scores in single-game mode must not freeze the table.
    if ((match?.type || 'single') === 'single') return;
    gameOverRef.current = !!leadingWinner(scores, match);
  }, [scores, match]);

  const [illegallyPocketedBalls, setIllegallyPocketedBalls] = useState([]); // Track illegally pocketed balls
  const [showIllegalPocketOption, setShowIllegalPocketOption] = useState(false); // Show opponent option modal
  const [showIllegalBreakOption, setShowIllegalBreakOption] = useState(false); // CSI 8-ball illegal break re-rack choice
  const [showOpeningBreakViolation, setShowOpeningBreakViolation] = useState(false); // Straight Pool CSI 6-4/6-6
  const [showDeliberateFoulChoice, setShowDeliberateFoulChoice] = useState(false); // Straight Pool CSI 6-17
  const tableTipForShot = useRef(null);

  const offerTableTip = useCallback((key, text, options = {}) => {
    if (!key || !text) return;
    // repeat: true must always surface (e.g. need-call / shot-rejected), even if a
    // prior tip already filled tableTipForShot for this stroke.
    if (tableTipForShot.current && !options.repeat) return;
    tableTipForShot.current = key;
    const sticky = Boolean(options.sticky) || String(key).startsWith('coach-');
    window.dispatchEvent(new CustomEvent('tableTip', {
      detail: { key, text, repeat: Boolean(options.repeat), sticky }
    }));
  }, []);

  const clearOnlineShotWatchdog = useCallback(() => {
    if (onlineShotWatchdogRef.current != null) {
      clearTimeout(onlineShotWatchdogRef.current);
      onlineShotWatchdogRef.current = null;
    }
    if (typeof onlineShotWatchdogRef.visCleanup === 'function') {
      try {
        onlineShotWatchdogRef.visCleanup();
      } catch {
        /* isolate */
      }
      onlineShotWatchdogRef.visCleanup = null;
    }
  }, []);

  const unlockStuckOnlineShot = useCallback((reason) => {
    clearOnlineShotWatchdog();
    strokeActiveRef.current = false;
    const msg = reason
      || 'Shot did not start — try Lock Aim and Shoot again.';
    setStrokeHint(msg);
    setShowAimLine(true);
    setGameState((prev) => (prev.isAnimating ? { ...prev, isAnimating: false } : prev));
    offerTableTip('shot-watchdog', msg, { repeat: true });
  }, [clearOnlineShotWatchdog, offerTableTip]);

  const armOnlineShotWatchdog = useCallback(() => {
    clearOnlineShotWatchdog();
    // Hidden tabs freeze timers — don't count background time against the shot.
    const BUDGET_MS = 12000;
    let remaining = BUDGET_MS;
    let sliceStart = Date.now();

    const tick = () => {
      onlineShotWatchdogRef.current = null;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (strokeActiveRef.current && !gameStateRef.current?.isAnimating) {
        unlockStuckOnlineShot(
          'Shot timed out waiting for the server. Check the online connection, then Lock Aim and Shoot again.'
        );
      }
    };

    const arm = () => {
      clearOnlineShotWatchdog();
      if (typeof document !== 'undefined' && document.hidden) return;
      sliceStart = Date.now();
      onlineShotWatchdogRef.current = setTimeout(tick, Math.max(remaining, 0));
    };

    const onVis = () => {
      if (typeof document === 'undefined') return;
      if (document.hidden) {
        remaining -= Date.now() - sliceStart;
        clearOnlineShotWatchdog();
        return;
      }
      remaining = Math.max(remaining, 8000);
      if (strokeActiveRef.current && !gameStateRef.current?.isAnimating) {
        arm();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVis);
      // Stash remover on the timer id holder via a paired cleanup ref.
      onlineShotWatchdogRef.visCleanup = () => {
        document.removeEventListener('visibilitychange', onVis);
      };
    }
    arm();
  }, [clearOnlineShotWatchdog, unlockStuckOnlineShot]);

  remoteRejectRef.current = (result) => {
    clearOnlineShotWatchdog();
    const reason = result?.errors?.join?.(', ') || result?.reason || 'unknown';
    const isDecision = String(reason).includes('decision')
      || String(reason).includes('lifecycle-awaiting')
      || reason === 'not-your-decision';
    const isConn = String(reason).includes('connection-reset')
      || String(reason).includes('ws-')
      || String(reason).includes('not-connected');
    const msg = isDecision
      ? `Decision did not apply (${reason}). Try again.`
      : isConn
        ? 'Connection was interrupted (tab was away). Wait a second, then Lock Aim and Shoot again.'
        : `Shot did not start (${reason}). Try Lock Aim and Shoot again.`;
    setStrokeHint(msg);
    strokeActiveRef.current = false;
    setShowAimLine(true);
    setGameState((prev) => (prev.isAnimating ? { ...prev, isAnimating: false } : prev));
    offerTableTip(
      isDecision ? 'decision-rejected' : (isConn ? 'connection-reset' : 'shot-rejected'),
      msg,
      { repeat: true }
    );
  };

  // Keep session presentation host late-bound so tips/splash work after mount.
  sessionPresentationHostRef.current = {
    offerTableTip,
    playerNames,
    showSplash: (lines, tone, next) => {
      const text = Array.isArray(lines) ? lines.filter(Boolean).join(' ') : String(lines || '');
      if (text) showSplash(text, tone || 'foul', next);
    },
    /** Online push-out return/accept: keep "Shot returned" from being replaced by "X's turn". */
    suppressNextTurnSplash: () => {
      suppressTurnSplash.current = true;
    },
    // Block AI stroke/telegraph while splash, tip, or coin-flip owns the table.
    canAiAct: () => !(
      splashOpenRef.current
      || tipOpenRef.current
      || tipBlockingComputerRef.current
      || coinFlipOpenRef.current
    ),
    setFoulNotice: (notice) => {
      // Foul splash owns the table — don't let the seat-change effect replace it with "X's turn".
      if (notice) suppressTurnSplash.current = true;
      publishFoulNotice(notice || null);
    },
    /**
     * High-frequency flight frames: paint canvas from projection without React setState.
     * @returns {true} when handled (skip React ball patch)
     */
    onFlightRender: (proj) => {
      if (!sessionMode || !proj) return false;
      // Reattach / resume pushes a settled table through onRender. That is not a stroke:
      // treating it as flight sets call-clear and hides the real shooter's turn splash.
      let life = null;
      try {
        life = sessionRuntimeRef.current?.getLifecycle?.()
          ?? sessionRuntimeRef.current?.session?.getLifecycle?.()
          ?? null;
      } catch {
        life = null;
      }
      if (life && life !== 'shot_in_flight') return false;
      strokeActiveRef.current = true;
      // Both seats: mark call chrome to drop when balls stop (missed call highlight).
      callClearPendingRef.current = true;
      const prevCue = gameStateRef.current?.cueBall || {};
      flightPaintRef.current = {
        cueBall: proj.cueBall
          ? {
            ...prevCue,
            ...proj.cueBall,
            vx: proj.cueBall.vx ?? 0,
            vy: proj.cueBall.vy ?? 0,
            visible: proj.cueBall.visible !== false,
            isMoving: Boolean(proj.cueBall.isMoving)
          }
          : prevCue,
        balls: Array.isArray(proj.balls) ? proj.balls.map((b) => ({ ...b })) : (gameStateRef.current?.balls || [])
      };
      drawRef.current?.();
      return true;
    },
    clearFlightRender: () => {
      flightPaintRef.current = null;
      strokeActiveRef.current = false;
    },
    /** Online spectator: mirror the shooter's aim chrome (presentation only). */
    onRemoteAim: (preview) => {
      if (!preview || gameStateRef.current?.isAnimating) return;
      const mySeat = myOnlineSeatRef.current;
      const shooter = Number(gameStateRef.current?.currentPlayer);
      if (mySeat != null && shooter === mySeat) return;
      if (typeof preview.angle === 'number' && Number.isFinite(preview.angle)) {
        aimAngleRef.current = preview.angle;
        setAimAngle(preview.angle);
        setLastAimAngle(preview.angle);
      }
      if (preview.aimLocked != null) setAimLocked(Boolean(preview.aimLocked));
      if (typeof preview.power === 'number' && Number.isFinite(preview.power)) {
        setPower(preview.power);
      }
      if (typeof preview.english === 'number' && Number.isFinite(preview.english)) {
        setEnglish(preview.english);
      }
      if (typeof preview.englishDirection === 'number' && Number.isFinite(preview.englishDirection)) {
        setEnglishDirection(preview.englishDirection);
      }
      // Mirror call chrome so both seats agree on ball + pocket.
      if ('calledBall' in preview) {
        setCalledBall(preview.calledBall == null ? null : Number(preview.calledBall));
      }
      if ('calledPocket' in preview) {
        setCalledPocket(preview.calledPocket ?? null);
      }
      if (preview.callCleared != null) setCallCleared(Boolean(preview.callCleared));
      if ('isPushOut' in preview) {
        const declared = Boolean(preview.isPushOut);
        setRemotePushOutNotice((prev) => {
          if (declared && !prev) {
            queueMicrotask(() => {
              suppressTurnSplash.current = true;
              showSplash('Opponent called a push out', 'turn');
            });
          }
          return declared;
        });
      }
      if (preview.showAimLine !== false) setShowAimLine(true);
      drawRef.current?.();
    },
    onRemotePushOutDeclare: (active) => {
      if (active) {
        suppressTurnSplash.current = true;
        showSplash('Opponent called a push out', 'turn');
        setRemotePushOutNotice(true);
      } else {
        setRemotePushOutNotice(false);
      }
    },
    onDecision: (decision) => {
      // Never open illegal-pocket / push-out cards while this client is still painting a stroke
      // (authority settles early — resolving mid-flight caused place-cue finite-x-y errors).
      const moving = Boolean(
        gameStateRef.current?.isAnimating
        || strokeActiveRef.current
        || callClearPendingRef.current
        || flightPaintRef.current
      );
      if (decision && moving) {
        pendingDecisionWhileMovingRef.current = decision;
        return;
      }
      pendingDecisionWhileMovingRef.current = null;
      const flags = mapPendingDecisionToHostFlags(decision);
      setShowPushOutDecision(flags.showPushOutDecision);
      setShowIllegalPocketOption(flags.showIllegalPocketOption);
      setShowIllegalBreakOption(flags.showIllegalBreakOption && isEight);
      const toSeat = Number(decision?.toPlayer);
      setPendingDecisionToPlayer(toSeat === 1 || toSeat === 2 ? toSeat : null);
      setShowPocketChoice(Boolean(flags.showPocketChoice));
      setShowOpeningBreakViolation(Boolean(flags.showOpeningBreakViolation) && isStraightPool);
      setShowDeliberateFoulChoice(Boolean(flags.showDeliberateFoulChoice) && isStraightPool);
      if (flags.showIllegalPocketOption) {
        const ids = decision?.payload?.balls || decision?.balls || [];
        const idList = Array.isArray(ids) ? ids.map((id) => Number(id)).filter((n) => Number.isFinite(n)) : [];
        setIllegallyPocketedBalls(idList.map((id) => ({ id })));
      } else if (!decision) {
        setIllegallyPocketedBalls([]);
      }
      // Online: authority cleared the pending card — unlock stroke chrome.
      if (!decision || (!flags.showPushOutDecision
        && !flags.showIllegalPocketOption
        && !flags.showIllegalBreakOption
        && !flags.showPocketChoice
        && !flags.showOpeningBreakViolation
        && !flags.showDeliberateFoulChoice)) {
        pushOutPendingRef.current = false;
        setPushOutResult(null);
        setIsPushOut(false);
        setRemotePushOutNotice(false);
        setShowPocketChoice(false);
        setAimLocked(false);
        setShowAimLine(true);
      }
    },
    onGameTerminal: (plan) => {
      const winner = Number(
        plan?.winner
        ?? plan?.terminal?.winner
        ?? null
      );
      // Absolute wins from session — never increment a parallel tally in session mode.
      let wins = plan?.wins
        ? { 1: plan.wins[1] || 0, 2: plan.wins[2] || 0 }
        : null;
      if (!wins) {
        try {
          const snapWins = sessionRuntimeRef.current?.getSnapshot?.()?.match?.wins;
          if (snapWins) wins = { 1: snapWins[1] || 0, 2: snapWins[2] || 0 };
        } catch {
          /* isolate */
        }
      }
      if (wins) {
        applyAuthoritativeWinsRef.current(wins, winner);
      }
      if ((winner === 1 || winner === 2) && !rackWinRecordedRef.current) {
        rackWinRecordedRef.current = true;
        shotStats.noteRackEnd();
        suppressTurnSplash.current = true;
        pendingTurnSplashRef.current = null;
        const format = matchRef.current || DEFAULT_MATCH;
        const scoresNow = wins || authoritativeWinsRef.current;
        const clinched = (format.type || 'single') === 'single'
          ? true
          : Boolean(leadingWinner(scoresNow, format));
        gameOverRef.current = true;
        const winTip = plan?.tip || `${nameFor(winner)} wins`;
        setLastRackWinner(winner);
        setLastWinReason(winTip);
        setSessionOver(false);
        setComputerArmed(false);
        computerBusy.current = false;
        tableTipForShot.current = null;
        offerTableTip('game-won', winTip);
        // Ensure the win splash lands even if a later projection flush races.
        showSplash(winTip, 'win');
        try {
          playMonitorRef.current?.noteRack?.();
          if (clinched || (format.type || 'single') === 'single') {
            playMonitorRef.current?.noteMatchClinched?.();
          }
        } catch {
          /* isolate monitor */
        }
        if (clinched || (format.type || 'single') === 'single') {
          // Optional signed-in stats only — never blocks play-again / rematch.
          try {
            const account = statsAccountRef.current;
            const snap = sessionRuntimeRef.current?.getSnapshot?.() || {};
            const sessionKey = snap.sessionId || snap.match?.matchId || 'local';
            const w1 = Number(scoresNow?.[1]) || 0;
            const w2 = Number(scoresNow?.[2]) || 0;
            // Include wins so rematches in the same session still record once each.
            const matchId = `${sessionKey}:${w1}-${w2}:w${winner}`;
            if (
              account?.userId
              && myOnlineSeatRef.current !== 0
              && statsRecordedMatchRef.current !== matchId
            ) {
              statsRecordedMatchRef.current = matchId;
              const mySeat = onlineRemoteActive && myOnlineSeatRef.current != null
                ? Number(myOnlineSeatRef.current)
                : 1;
              const recordArgs = {
                account,
                clientEventId: matchId,
                gameType: rulesDisciplineId || gameType,
                vsComputer: Boolean(vsComputerRef.current),
                online: Boolean(onlineRemoteActive),
                mySeat,
                winnerSeat: winner,
                wins: scoresNow,
                matchFormat: format,
                playerNames: playerNamesRef.current || {}
              };
              void shotStats.takeDetails(mySeat)
                .catch(() => null)
                .then((details) => recordFinishedPlayPoolMatch({ ...recordArgs, details }));
            } else {
              // Guests / duplicates: still start the next match's stats fresh.
              void shotStats.takeDetails(1).catch(() => null);
            }
          } catch {
            /* isolate stats */
          }
          queuePlayAgain(splashChainMs(
            'win',
            ...(format.type !== 'single' && clinched ? ['win'] : [])
          ));
          return;
        }
        // Race / best-of: announce the rack, then start the next game (parity with legacy).
        setTimeout(() => {
          const breaker = nextBreaker({
            breakRule: matchRef.current?.breakRule || 'alternate',
            lastBreaker: lastBreakerRef.current,
            winner
          });
          lastBreakerRef.current = breaker;
          const runtime = sessionRuntimeRef.current;
          const started = runtime?.bridge?.requestPlayAgainNextGame?.({ breakerSeat: breaker })
            || runtime?.bridge?.applyCoinFlipBreaker?.(breaker);
          // Online may return pending/already while the peer/server racks; only bail when
          // authority is still stuck on a finished rack.
          if (!started?.ok) {
            const life = runtime?.getLifecycle?.();
            if (life === 'game_complete' || life === 'match_complete' || !life) {
              // eslint-disable-next-line no-console
              console.warn('[play-pool][session-engine] START_NEXT_GAME failed', started);
              return;
            }
          }
          rackWinRecordedRef.current = false;
          gameOverRef.current = false;
          setSettlementFault(null);
          setShowAimLine(true);
          setAimLocked(false);
          setPowerMeterOpen(false);
          setTimingMeterOpen(false);
          pendingPowerOffsetRef.current = 0;
          resetStrokeControls();
          setCalledBall(null);
          setCalledPocket(null);
          setCallCleared(false);
          setPushOutAvailable(false);
          setIsPushOut(false);
          setFirstShotAfterBreak(false);
          setPlayerGroups({ 1: null, 2: null });
          playerGroupsRef.current = { 1: null, 2: null };
          setConsecutiveFouls({ 1: 0, 2: 0 });
          threeFoulWarnedRef.current = { 1: false, 2: false };
          if (isOnePocket) {
            resetOnePocketRackStats();
            setShowPocketChoice(true);
          }
          tableTipForShot.current = null;
          setComputerArmed(false);
          computerBusy.current = false;
          setTurnCue((cue) => cue + 1);
        }, splashChainMs('win'));
        return;
      }
      // Already recorded from game-terminal; game-complete only refreshes play-again for single.
      if (
        !awaitingPlayAgain
        && !playAgainOpen
        && (plan?.kind === 'game-complete' || plan?.kind === 'match-complete')
        && (matchRef.current?.type || 'single') === 'single'
      ) {
        queuePlayAgain(splashChainMs('win'));
      }
    },
    onGameplayProjection: (proj) => {
      const flags = mapPendingDecisionToHostFlags(proj?.pendingDecision);
      setShowPushOutDecision(flags.showPushOutDecision);
      setShowIllegalPocketOption(flags.showIllegalPocketOption);
      setShowIllegalBreakOption(flags.showIllegalBreakOption && isEight);
      setShowOpeningBreakViolation(Boolean(flags.showOpeningBreakViolation) && isStraightPool);
      setShowDeliberateFoulChoice(Boolean(flags.showDeliberateFoulChoice) && isStraightPool);
      const toSeat = Number(proj?.pendingDecision?.toPlayer);
      setPendingDecisionToPlayer(toSeat === 1 || toSeat === 2 ? toSeat : null);
      if (flags.showIllegalPocketOption) {
        const ids = proj?.pendingDecision?.payload?.balls || proj?.pendingDecision?.balls || [];
        const idList = Array.isArray(ids) ? ids.map((id) => Number(id)).filter((n) => Number.isFinite(n)) : [];
        setIllegallyPocketedBalls(idList.map((id) => ({ id })));
      } else if (!proj?.pendingDecision) {
        setIllegallyPocketedBalls([]);
      }
      setShowPocketChoice(Boolean(flags.showPocketChoice));
      // After a shot settles, restore aim chrome (session shoot path skips legacy reset).
      if (proj?.lifecycle && proj.lifecycle !== 'shot_in_flight') {
        strokeActiveRef.current = false;
        setShowAimLine(true);
        // clearFlightRender may already have cleared strokeActiveRef — use pending flag.
        if (callClearPendingRef.current) resetCallAfterStrokeRef.current?.();
        // Release any "X's turn" that arrived while balls were still moving.
        flushPendingTurnSplashRef.current?.();
        // Release illegal-pocket / push-out card held during flight.
        const heldDecision = pendingDecisionWhileMovingRef.current;
        if (heldDecision) {
          pendingDecisionWhileMovingRef.current = null;
          try {
            sessionPresentationHostRef.current?.onDecision?.(heldDecision);
          } catch {
            /* isolate */
          }
        }
      }
      // 8-ball / One Pocket never offer push-out — ignore stray session flags.
      // Also clear the push-out chip when the post-break window closes (return/accept/consume).
      if (proj?.pushOutAvailable != null) {
        const nextAvail = Boolean(allowPushOut) && Boolean(proj.pushOutAvailable);
        setPushOutAvailable(nextAvail);
        if (!nextAvail) {
          setIsPushOut(false);
          setRemotePushOutNotice(false);
        }
      }
      if (proj?.lifecycle === 'shot_in_flight' || proj?.lifecycle === 'awaiting_decision') {
        // Stroke started or push-out result pending — declare banner is done.
        if (proj.lifecycle === 'shot_in_flight') setRemotePushOutNotice(false);
      }
      if (isEight && proj?.eightGroups) {
        const nextGroups = {
          1: proj.eightGroups[1] ?? null,
          2: proj.eightGroups[2] ?? null
        };
        setPlayerGroups(nextGroups);
        playerGroupsRef.current = nextGroups;
      }
      // Project absolute session match.wins into HUD (parent or local) — no increment.
      if (proj?.match?.wins) {
        const synced = {
          1: proj.match.wins[1] || 0,
          2: proj.match.wins[2] || 0
        };
        if (
          synced[1] !== (authoritativeWinsRef.current[1] || 0)
          || synced[2] !== (authoritativeWinsRef.current[2] || 0)
        ) {
          applyAuthoritativeWinsRef.current(synced);
        }
      }
      // One Pocket ball tally / targets live in rules — keep seat HUD in sync.
      if (isOnePocket) {
        if (proj?.scores) {
          const nextPocket = {
            1: proj.scores[1] || 0,
            2: proj.scores[2] || 0
          };
          if (
            nextPocket[1] !== (pocketScoresRef.current[1] || 0)
            || nextPocket[2] !== (pocketScoresRef.current[2] || 0)
          ) {
            pocketScoresRef.current = nextPocket;
            setPocketScores(nextPocket);
          }
        }
        const op = proj?.onePocket;
        if (op) {
          if (op.targets) {
            const nextTargets = {
              1: op.targets[1] ?? null,
              2: op.targets[2] ?? null
            };
            targetPocketsRef.current = nextTargets;
            setTargetPockets(nextTargets);
            // Once both targets exist, pocket choice is done — never leave the card stuck.
            if (nextTargets[1] && nextTargets[2]) setShowPocketChoice(false);
          }
          if (op.owed) {
            const nextOwed = { 1: op.owed[1] || 0, 2: op.owed[2] || 0 };
            owedBallsRef.current = nextOwed;
            setOwedBalls(nextOwed);
          }
          if (op.scoredIds) {
            const nextIds = {
              1: [...(op.scoredIds[1] || [])],
              2: [...(op.scoredIds[2] || [])]
            };
            scoredBallIdsRef.current = nextIds;
            setScoredBallIds(nextIds);
          }
          if (Array.isArray(op.heldIllegalIds)) {
            const held = [...op.heldIllegalIds];
            heldIllegalIdsRef.current = held;
            setHeldIllegalIds(held);
          }
          onePocketInningScoredRef.current = Boolean(op.inningScored);
        }
      }
      // 9/10-Ball + Straight Pool: keep seat foul badges in sync with rules.
      if (proj?.consecutiveFouls) {
        const cf = proj.consecutiveFouls;
        setConsecutiveFouls({ 1: cf[1] || 0, 2: cf[2] || 0 });
      }
      // Straight Pool scoring HUD (live from gameplay projection)
      if (isStraightPool) {
        // Rules-level scores are the authoritative points (can be negative)
        if (proj?.scores) {
          setStraightPoolScores({ 1: proj.scores[1] ?? 0, 2: proj.scores[2] ?? 0 });
        }
        // straight bag for run / highRun / pointsToWin
        if (proj?.straight) {
          const sp = proj.straight;
          setStraightCurrentRun(sp.currentRun ?? 0);
          setStraightHighRun({ 1: sp.highRun?.[1] ?? 0, 2: sp.highRun?.[2] ?? 0 });
          if (sp.pointsToWin != null) setStraightPointsToWin(sp.pointsToWin);
        }
      }
    },
    // Session AI plans in the adapter — mirror shipping computer telegraph onto aim lines.
    onAiTelegraph: (plan) => {
      if (!plan || typeof plan.aimAngle !== 'number') return;
      if (plan.cue && Number.isFinite(plan.cue.x) && Number.isFinite(plan.cue.y)) {
        setGameState((prev) => ({
          ...prev,
          cueBall: {
            ...prev.cueBall,
            x: plan.cue.x,
            y: plan.cue.y,
            vx: 0,
            vy: 0
          }
        }));
      }
      aimAngleRef.current = plan.aimAngle;
      setAimAngle(plan.aimAngle);
      setLastAimAngle(plan.aimAngle);
      setPower(typeof plan.power === 'number' ? plan.power : 0.5);
      setEnglish(plan.english || 0);
      setEnglishDirection(plan.englishDirection || 0);
      holdEmptyCallRef.current = false;
      setCallCleared(false);
      // 9-Ball / One Pocket never call ball or pocket — ignore planner targets.
      if (callShot) {
        setCalledBall(plan.calledBall ?? null);
        setCalledPocket(plan.calledPocket ?? null);
      } else {
        setCalledBall(null);
        setCalledPocket(null);
      }
      setIsPushOut(Boolean(plan.pushOut));
      setShotPlayer(2);
      setComputerAimReady(true);
      setAimLocked(true);
      setShowAimLine(true);
    }
  };

  /** Pending decisions are always for pending.toPlayer — never stale shotPlayer. */
  const seatForPendingDecision = useCallback(() => {
    try {
      const pending = sessionRuntimeRef.current?.getSnapshot?.()?.pendingDecision;
      const to = Number(pending?.toPlayer);
      if (to === 1 || to === 2) return to;
    } catch {
      /* isolate */
    }
    if (pendingDecisionToPlayer === 1 || pendingDecisionToPlayer === 2) {
      return pendingDecisionToPlayer;
    }
    return Number(gameState.currentPlayer) === 2 ? 2 : 1;
  }, [sessionRuntimeRef, pendingDecisionToPlayer, gameState.currentPlayer]);

  const onePocketInningScoredRef = useRef(false);

  const resetOnePocketRackStats = useCallback(() => {
    const clearedScores = { 1: 0, 2: 0 };
    const clearedOwed = { 1: 0, 2: 0 };
    const clearedIds = { 1: [], 2: [] };
    pocketScoresRef.current = clearedScores;
    owedBallsRef.current = clearedOwed;
    scoredBallIdsRef.current = clearedIds;
    heldIllegalIdsRef.current = [];
    onePocketInningScoredRef.current = false;
    setPocketScores(clearedScores);
    setOwedBalls(clearedOwed);
    setScoredBallIds(clearedIds);
    setHeldIllegalIds([]);
  }, []);

  const chooseOnePocket = useCallback((pocketId) => {
    const breaker = lastBreakerRef.current === 2 ? 2 : 1;
    // Session mode: clear CHOOSE_POCKET on the authoritative session.
    // Local-only target updates left pendingDecision live → projection reopened the dialog.
    if (sessionMode) {
      const runtime = sessionRuntimeRef.current;
      const seat = seatForPendingDecision();
      // Online: only the flip-winner seat (pending.toPlayer) may resolve.
      if (onlineRemoteActive && myOnlineSeat != null && Number(seat) !== Number(myOnlineSeat)) {
        return;
      }
      const adapter = runtime?.humanForSeat?.(seat) || runtime?.human;
      const result = adapter?.resolveDecision?.(pocketId);
      if (!result?.ok) {
        // eslint-disable-next-line no-console
        console.warn('[play-pool][one-pocket] choose-pocket resolve failed', result);
        return;
      }
      const next = assignTargetPockets(pocketId, breaker);
      targetPocketsRef.current = next;
      setTargetPockets(next);
      setShowPocketChoice(false);
      offerTableTip(
        'pocket-chosen',
        `${nameFor(breaker)} takes the ${pocketLabelShort(next[breaker]).toLowerCase()}. ${otherName(breaker)} takes the ${pocketLabelShort(next[breaker === 1 ? 2 : 1]).toLowerCase()}.`
      );
      return;
    }
    if (isRulesDriven && rulesDisciplineId === 'onepocket' && rulesStateRef.current) {
      let state = rulesStateRef.current;
      if (!state.pendingDecision || state.pendingDecision.kind !== DECISION_KINDS.CHOOSE_POCKET) {
        const offer = planApplyOutcomes(state, [
          requestChoosePocketDecision(breaker, state, { breaker })
        ]);
        if (offer.ok) {
          state = offer.nextRulesState;
          rulesStateRef.current = state;
        }
      }
      const pending = rulesStateRef.current?.pendingDecision;
      if (pending?.kind === DECISION_KINDS.CHOOSE_POCKET) {
        const mod = getDisciplineRules('onepocket');
        const plan = planAuthorizedDecision(
          rulesStateRef.current,
          {
            type: 'resolveDecision',
            decisionId: pending.id,
            actorId: pending.toPlayer,
            option: pocketId,
            expectedStateVersion: rulesStateRef.current.stateVersion
          },
          (decision) => mod.applyDecision(rulesStateRef.current, {
            ...decision,
            payload: { breaker, ...(pending.payload || {}) }
          })
        );
        if (plan.ok) {
          rulesStateRef.current = plan.nextRulesState;
          const next = plan.nextRulesState.onePocket?.targets || assignTargetPockets(pocketId, breaker);
          targetPocketsRef.current = next;
          setTargetPockets(next);
          setShowPocketChoice(false);
          offerTableTip(
            'pocket-chosen',
            `${nameFor(breaker)} takes the ${pocketLabelShort(next[breaker]).toLowerCase()}. ${otherName(breaker)} takes the ${pocketLabelShort(next[breaker === 1 ? 2 : 1]).toLowerCase()}.`
          );
          return;
        }
      }
    }
    const next = assignTargetPockets(pocketId, breaker);
    targetPocketsRef.current = next;
    setTargetPockets(next);
    setShowPocketChoice(false);
    offerTableTip(
      'pocket-chosen',
      `${nameFor(breaker)} takes the ${pocketLabelShort(next[breaker]).toLowerCase()}. ${otherName(breaker)} takes the ${pocketLabelShort(next[breaker === 1 ? 2 : 1]).toLowerCase()}.`
    );
  }, [
    offerTableTip,
    isRulesDriven,
    rulesDisciplineId,
    nameFor,
    otherName,
    sessionMode,
    sessionRuntimeRef,
    seatForPendingDecision,
    onlineRemoteActive,
    myOnlineSeat
  ]);

  useEffect(() => {
    // Session mode: showPocketChoice is owned by pendingDecision projection.
    if (sessionMode) return undefined;
    if (!isOnePocket) {
      setShowPocketChoice(false);
      return undefined;
    }
    if (!targetPockets[1] && !targetPockets[2]) {
      setShowPocketChoice(true);
    }
    return undefined;
  }, [isOnePocket, targetPockets, sessionMode]);

  // Online/session: if authority already assigned both pockets, never leave the wait card up
  // (missed session.update while WS was down used to soft-lock the non-chooser).
  useEffect(() => {
    if (!isOnePocket) return undefined;
    if (targetPockets[1] && targetPockets[2] && showPocketChoice) {
      setShowPocketChoice(false);
    }
    return undefined;
  }, [isOnePocket, targetPockets, showPocketChoice]);

  // Computer breaker auto-picks a foot pocket (legacy path only — session AI resolves choose-pocket).
  useEffect(() => {
    if (sessionMode) return undefined;
    if (!isOnePocket || !showPocketChoice || !vsComputer) return undefined;
    const breaker = lastBreakerRef.current === 2 ? 2 : 1;
    if (breaker !== 2) return undefined;
    const timer = setTimeout(() => {
      chooseOnePocket(FOOT_POCKET_BOTTOM);
    }, 600);
    return () => clearTimeout(timer);
  }, [isOnePocket, showPocketChoice, vsComputer, chooseOnePocket, sessionMode]);

  // Phase 3E: One Pocket pocket settle lives in rules/onePocket.js (legacy applyOnePocketPocketed removed).

  // Table/physics constants moved to constants.js
  
  // Animation refs
  const animationFrame = useRef(null);
  
  // Ball images mapping (SVG stripes 9–15 for 8-ball; 10-ball keeps tenBall art)
  const ballImages = {
    cue: cueBall,
    1: ball1, 2: ball2, 3: ball3, 4: ball4, 5: ball5,
    6: ball6, 7: ball7, 8: ball8, 9: ball9,
    10: isEight ? ball10Svg : tenBall,
    11: ball11Svg,
    12: ball12Svg,
    13: ball13Svg,
    14: ball14Svg,
    15: ball15Svg
  };
  
     // Image cache
   const imageCache = useRef({});
   const tableImageCache = useRef(null);
   const logoImageCache = useRef(null);
  
  // Pocket positions for targeting (aligned to felt/playable area)
  const pocketPositions = (() => {
    const FELT_LEFT = 30.0;
    const FELT_RIGHT = 570.77;
    const FELT_TOP = 24.5;
    const FELT_BOTTOM = 270.18;
    const midX = (FELT_LEFT + FELT_RIGHT) / 2;
    return [
      { x: FELT_LEFT, y: FELT_TOP, callX: 18, callY: 16, callR: 20, id: 'top-left' },
      { x: FELT_RIGHT, y: FELT_TOP, callX: 582, callY: 16, callR: 20, id: 'top-right' },
      { x: FELT_LEFT, y: FELT_BOTTOM, callX: 18, callY: 284, callR: 20, id: 'bottom-left' },
      { x: FELT_RIGHT, y: FELT_BOTTOM, callX: 582, callY: 284, callR: 20, id: 'bottom-right' },
      { x: midX, y: FELT_TOP, callX: midX, callY: 11, callR: 18, id: 'top-center' },
      { x: midX, y: FELT_BOTTOM, callX: midX, callY: 287, callR: 18, id: 'bottom-center' }
    ];
  })();

  const callActive = useCallback(() => {
    if (callShot) return true;
    if (!isEight || !callEight) return false;
    return isOnEight(gameState.balls, playerGroupsRef.current, gameState.currentPlayer);
  }, [callShot, isEight, callEight, gameState.balls, gameState.currentPlayer]);

  const clearCalledShot = useCallback(() => {
    pocketLockRef.current = false;
    ballLockRef.current = false;
    holdEmptyCallRef.current = true;
    lockedAimRef.current = aimAngleRef.current;
    setObviousCall(false);
    setCalledBall(null);
    setCalledPocket(null);
    setCallCleared(true);
    setHighlightedPocket(null);
  }, []);

  /** After each stroke: drop the old call highlight so a miss cannot stick on the next turn. */
  const resetCallAfterStroke = useCallback(() => {
    callClearPendingRef.current = false;
    if (!callShot && !(isEight && callEight)) return;
    pocketLockRef.current = false;
    ballLockRef.current = false;
    holdEmptyCallRef.current = false;
    setObviousCall(false);
    setCalledBall(null);
    setCalledPocket(null);
    setCallCleared(false);
    setHighlightedPocket(null);
    shotCallRef.current = { ball: null, pocket: null };
  }, [callShot, isEight, callEight]);
  resetCallAfterStrokeRef.current = resetCallAfterStroke;

  const resumeCalledShot = useCallback(() => {
    holdEmptyCallRef.current = false;
    setCallCleared(false);
  }, []);

  const isTenBallCall = Boolean(callShot && !isEight && !isStraightPool);

  /** Peek 8-ball call from current aim refs (sync — safe to use inside shoot). */
  const peekEightCallFromAim = useCallback(() => {
    const onEight = isOnEight(gameState.balls, playerGroupsRef.current, gameState.currentPlayer);
    const legal = onEight
      ? [8]
      : legalObjectBallIds(gameState.balls, playerGroupsRef.current, gameState.currentPlayer);
    const aimedId = aimedBallRef.current;
    const obvious = obviousAimRef.current;
    const aimedPocket = aimedPocketRef.current;

    let ball = null;
    if (onEight) ball = 8;
    else if (aimedId && legal.includes(aimedId)) ball = aimedId;
    else if (obvious?.ballId && legal.includes(obvious.ballId)) ball = obvious.ballId;

    let pocket = null;
    let fromObvious = false;
    if (ball && obvious?.pocketId && obvious.ballId === ball) {
      pocket = obvious.pocketId;
      fromObvious = true;
    } else if (ball && aimedPocket) {
      pocket = aimedPocket;
    }

    return { ball, pocket, fromObvious, legal };
  }, [gameState.balls, gameState.currentPlayer]);

  /** Straight Pool: any object ball + aimed/obvious pocket (not lowest-only). */
  const peekStraightCallFromAim = useCallback(() => {
    const legal = gameState.balls
      .filter((b) => b.visible && !b.pocketed && typeof b.id === 'number')
      .map((b) => b.id);
    const aimedId = aimedBallRef.current;
    const obvious = obviousAimRef.current;
    const aimedPocket = aimedPocketRef.current;

    let ball = null;
    if (aimedId != null && legal.includes(aimedId)) ball = aimedId;
    else if (obvious?.ballId != null && legal.includes(obvious.ballId)) ball = obvious.ballId;

    let pocket = null;
    let fromObvious = false;
    if (ball != null && obvious?.pocketId && obvious.ballId === ball) {
      pocket = obvious.pocketId;
      fromObvious = true;
    } else if (ball != null && aimedPocket) {
      pocket = aimedPocket;
    }

    return { ball, pocket, fromObvious, legal };
  }, [gameState.balls]);

  /** 8-Ball: when aim is locked, confirm call from the aimed ball / pocket. */
  const confirmEightCallFromAim = useCallback(() => {
    if (!isEight || !callShot) return null;
    if (gameState.isAnimating || !isPlay(gameState.gamePhase) || isPushOut) return null;
    if (humanControlsBlocked) return null;
    if (safetyIntentRef.current) return null;
    // Cleared call stays empty until the player picks a ball/pocket or re-locks aim.
    if (callCleared || holdEmptyCallRef.current) return null;

    const peeked = peekEightCallFromAim();
    let ball = ballLockRef.current && peeked.legal.includes(calledBall) ? calledBall : peeked.ball;
    let pocket = pocketLockRef.current ? calledPocket : peeked.pocket;

    if (!ballLockRef.current && peeked.ball) {
      ball = peeked.ball;
      setCalledBall(peeked.ball);
    }
    if (!pocketLockRef.current && peeked.pocket) {
      pocket = peeked.pocket;
      setCalledPocket(peeked.pocket);
      setObviousCall(Boolean(peeked.fromObvious || peeked.pocket));
    } else if (!pocketLockRef.current && peeked.ball && !peeked.pocket) {
      setObviousCall(false);
    }

    return { ball, pocket };
  }, [
    isEight,
    callShot,
    gameState.isAnimating,
    gameState.gamePhase,
    isPushOut,
    vsComputer,
    humanControlsBlocked,
    callCleared,
    calledBall,
    calledPocket,
    peekEightCallFromAim
  ]);

  /** Straight Pool: Lock Aim fills ball+pocket from aim (obvious or aimed path). */
  const confirmStraightCallFromAim = useCallback(() => {
    if (!isStraightPool || !callShot) return null;
    if (gameState.isAnimating || isPushOut) return null;
    // Opening break also needs a call to score a pocket (CSI 6-3 / 6-12).
    if (!isPlay(gameState.gamePhase) && !isBreak(gameState.gamePhase)) return null;
    if (humanControlsBlocked) return null;
    if (callCleared || holdEmptyCallRef.current) return null;
    if (safetyIntentRef.current) return null;

    const peeked = peekStraightCallFromAim();
    let ball = ballLockRef.current && peeked.legal.includes(calledBall) ? calledBall : peeked.ball;
    let pocket = pocketLockRef.current ? calledPocket : peeked.pocket;

    if (!ballLockRef.current && peeked.ball != null) {
      ball = peeked.ball;
      setCalledBall(peeked.ball);
    }
    if (!pocketLockRef.current && peeked.pocket) {
      pocket = peeked.pocket;
      setCalledPocket(peeked.pocket);
      setObviousCall(Boolean(peeked.fromObvious || peeked.pocket));
    } else if (!pocketLockRef.current && peeked.ball != null && !peeked.pocket) {
      setObviousCall(false);
    }

    return { ball, pocket };
  }, [
    isStraightPool,
    callShot,
    gameState.isAnimating,
    gameState.gamePhase,
    isPushOut,
    vsComputer,
    humanControlsBlocked,
    callCleared,
    calledBall,
    calledPocket,
    peekStraightCallFromAim
  ]);
  
  // Pocket helpers — Phase 2A headless engine (same math as before).
  const getPocketId = useCallback((x, y) => physicsGetPocketId(x, y), []);
  const isInPocket = useCallback((ball) => physicsIsInPocket(ball), []);
   
   // Check if position is in kitchen (behind head string)
   const isInKitchen = useCallback((x, y) => {
     return x >= KITCHEN_LEFT && x <= KITCHEN_RIGHT && y >= KITCHEN_TOP && y <= KITCHEN_BOTTOM;
   }, []);
   
     // Get lowest numbered ball on table (CSI rule requirement)
  const getLowestNumberedBall = useCallback(() => {
    const visibleBalls = gameState.balls.filter(ball => ball.visible && !ball.pocketed);
    debugLog('Visible balls on table:', visibleBalls.map(b => b.id).sort((a, b) => a - b));
    if (visibleBalls.length === 0) return null;
    const lowest = visibleBalls.reduce((lowest, ball) => ball.id < lowest.id ? ball : lowest);
    debugLog('Lowest numbered ball:', lowest.id);
    return lowest;
  }, [gameState.balls]);

  /** 10-Ball: legal object is always the lowest — keep calledBall filled unless cleared/locked otherwise. */
  const ensureTenBallCalledBall = useCallback(() => {
    if (!isTenBallCall || callCleared || holdEmptyCallRef.current) return null;
    if (ballLockRef.current && calledBall != null) return calledBall;
    const lowest = getLowestNumberedBall();
    if (!lowest) return null;
    if (calledBall !== lowest.id) setCalledBall(lowest.id);
    return lowest.id;
  }, [isTenBallCall, callCleared, calledBall, getLowestNumberedBall]);

  /**
   * 10-Ball Lock Aim / meter: fill lowest + obvious/aimed pocket so Shoot is not stuck on Call shot.
   * Banks/kicks: player still clicks the pocket; this only fills what aim already implies.
   */
  const confirmTenBallCallFromAim = useCallback(() => {
    if (!isTenBallCall) return null;
    if (gameState.isAnimating || !isPlay(gameState.gamePhase) || isPushOut) return null;
    if (callCleared || holdEmptyCallRef.current) return null;
    const ballId = ensureTenBallCalledBall();
    if (ballId == null) return null;
    if (pocketLockRef.current && calledPocket) {
      return { ball: ballId, pocket: calledPocket, fromObvious: false };
    }
    const obvious = obviousAimRef.current;
    const aimedPocket = aimedPocketRef.current;
    let pocket = null;
    let fromObvious = false;
    if (obvious?.pocketId && Number(obvious.ballId) === Number(ballId)) {
      pocket = obvious.pocketId;
      fromObvious = true;
    } else if (aimedPocket) {
      pocket = aimedPocket;
    }
    if (pocket && calledPocket !== pocket) {
      setCalledPocket(pocket);
      setObviousCall(fromObvious);
    }
    return { ball: ballId, pocket: pocket || calledPocket || null, fromObvious };
  }, [
    isTenBallCall,
    gameState.isAnimating,
    gameState.gamePhase,
    isPushOut,
    callCleared,
    ensureTenBallCalledBall,
    calledPocket
  ]);

  const handleTrackerBallClick = useCallback((id) => {
    if (!callActive() || gameState.isAnimating || isPushOut) return;
    // Straight Pool opening break still needs a called ball; other games call after the break.
    if (isBreak(gameState.gamePhase) && !isStraightPool) return;
    if (humanControlsBlocked) return;
    if (isEight) {
      if (isOnEight(gameState.balls, playerGroupsRef.current, gameState.currentPlayer)) {
        if (id !== 8) return;
      } else {
        const legal = legalObjectBallIds(gameState.balls, playerGroupsRef.current, gameState.currentPlayer);
        if (!legal.includes(id)) return;
      }
    }
    // 10-Ball: any remaining object ball (combos / banks); first contact must still be the lowest.
    const ball = gameState.balls.find((entry) => entry.id === id);
    if (!ball?.visible || ball.pocketed) return;
    ballLockRef.current = true;
    resumeCalledShot();
    setCalledBall(id);
  }, [
    callActive,
    gameState.isAnimating,
    gameState.gamePhase,
    gameState.balls,
    isPushOut,
    isEight,
    isStraightPool,
    gameState.currentPlayer,
    humanControlsBlocked,
    resumeCalledShot
  ]);

  useEffect(() => {
    // 10-Ball only — not 8-Ball (groups) and not Straight Pool (any object ball is legal).
    if (!isTenBallCall || gameState.isAnimating || !isPlay(gameState.gamePhase) || isPushOut) return;
    if (callCleared || holdEmptyCallRef.current) return;
    ensureTenBallCalledBall();
  }, [
    isTenBallCall,
    gameState.isAnimating,
    gameState.gamePhase,
    gameState.balls,
    isPushOut,
    calledBall,
    calledPocket,
    callCleared,
    ensureTenBallCalledBall
  ]);

  // 8-ball: only force the 8 when on it. Other calls come from aim-lock / tracker.
  useEffect(() => {
    if (!isEight || !callShot || gameState.isAnimating || !isPlay(gameState.gamePhase) || isPushOut) return;
    if (callCleared) return;
    if (!isOnEight(gameState.balls, playerGroups, gameState.currentPlayer)) return;
    if (!ballLockRef.current && calledBall !== 8) setCalledBall(8);
  }, [isEight, callShot, gameState.isAnimating, gameState.gamePhase, gameState.balls, gameState.currentPlayer, playerGroups, isPushOut, calledBall, callCleared]);

  // Only drop a tracker ball pick when the player unlocks aim — not on every aim nudge
  // while unlocked (that was wiping ballLockRef and making tracker clicks feel dead).
  useEffect(() => {
    if (!aimLocked) ballLockRef.current = false;
  }, [aimLocked]);

  // While aim is locked, keep the call matched to what you're aiming at (unless tracker-locked).
  useEffect(() => {
    if (!aimLocked) return;
    if (isEight) confirmEightCallFromAim();
    else if (isStraightPool) confirmStraightCallFromAim();
    else if (isTenBallCall) confirmTenBallCallFromAim();
  }, [
    aimLocked,
    aimAngle,
    power,
    english,
    englishDirection,
    gameState.cueBall,
    gameState.balls,
    gameState.currentPlayer,
    playerGroups,
    isEight,
    isStraightPool,
    isTenBallCall,
    confirmEightCallFromAim,
    confirmStraightCallFromAim,
    confirmTenBallCallFromAim
  ]);

  // Phase 3E: foul / illegal-call / break settle owned by discipline rules.evaluateShot
  // (detectFouls / detectIllegallyPocketedBalls / handleFoul legacy host path removed).

  // Check if click is on cue ball
  const isClickOnCueBall = useCallback((x, y) => {
    const cueBall = gameState.cueBall;
    const distance = Math.hypot(x - cueBall.x, y - cueBall.y);
    return distance <= (roomActive ? BALL_RADIUS * 1.85 : BALL_RADIUS);
  }, [gameState.cueBall, roomActive]);
   
   // Start dragging cue ball
   const startDraggingCueBall = useCallback((x, y) => {
     if ((gameState.ballInHand || gameState.gamePhase === 'break') && isClickOnCueBall(x, y)) {
       setIsDraggingCueBall(true);
       setDragOffset({
         x: x - gameState.cueBall.x,
         y: y - gameState.cueBall.y
       });
     }
   }, [gameState.ballInHand, gameState.gamePhase, gameState.cueBall, isClickOnCueBall]);
   
   // Update cue ball position while dragging
   const updateCueBallPosition = useCallback((x, y) => {
     if (isDraggingCueBall) {
       const newX = x - dragOffset.x;
       const newY = y - dragOffset.y;
       
       let constrainedX, constrainedY;
       
       // Kitchen: opening break placement, or 8-Ball / One Pocket scratch BIH.
       const kitchenHand = (
         (isBreak(gameState.gamePhase) && !gameState.ballInHand)
         || gameState.scratchOccurred
       );
       if (kitchenHand) {
         constrainedX = Math.max(KITCHEN_LEFT + BALL_RADIUS, Math.min(KITCHEN_RIGHT - BALL_RADIUS, newX));
         constrainedY = Math.max(KITCHEN_TOP + BALL_RADIUS, Math.min(KITCHEN_BOTTOM - BALL_RADIUS, newY));
       } else {
         // Regular ball-in-hand: anywhere on the felt
     const FELT_LEFT = 30.0;
     const FELT_RIGHT = 570.77;
     const FELT_TOP = 24.5;
     const FELT_BOTTOM = 270.18;
     
         constrainedX = Math.max(FELT_LEFT + BALL_RADIUS, Math.min(FELT_RIGHT - BALL_RADIUS, newX));
         constrainedY = Math.max(FELT_TOP + BALL_RADIUS, Math.min(FELT_BOTTOM - BALL_RADIUS, newY));
       }
       
       setGameState(prev => ({
         ...prev,
         cueBall: {
           ...prev.cueBall,
           x: constrainedX,
           y: constrainedY
         }
       }));
     }
   }, [isDraggingCueBall, dragOffset, gameState.gamePhase, gameState.scratchOccurred, gameState.ballInHand]);
   
   // Stop dragging and place cue ball
   const stopDraggingCueBall = useCallback(() => {
     if (!isDraggingCueBall) return;
     setIsDraggingCueBall(false);
     // Phase 4F.3 — commit placement through session (strict overlap rules).
     if (sessionMode) {
       const runtime = sessionRuntimeRef.current;
       const adapter = runtime?.humanForSeat?.(gameState.currentPlayer);
       if (adapter && typeof adapter.placeCue === 'function') {
         const cue = gameState.cueBall;
         if (!Number.isFinite(cue?.x) || !Number.isFinite(cue?.y)) {
           // eslint-disable-next-line no-console
           console.warn('[play-pool][session-engine] cue placement skipped — non-finite x/y', cue);
         } else {
           const kitchenHand = (
             (isBreak(gameState.gamePhase) && !gameState.ballInHand)
             || gameState.scratchOccurred
           );
           const result = adapter.placeCue(cue.x, cue.y, {
             region: kitchenHand ? 'kitchen' : 'anywhere',
             requireBallInHand: true
           });
           if (!result?.ok) {
             // eslint-disable-next-line no-console
             console.warn('[play-pool][session-engine] cue placement rejected', result);
           }
         }
       }
     }
     // Don't set ballInHand to false - keep it true so user can reposition again
   }, [isDraggingCueBall, sessionMode, sessionRuntimeRef, gameState.currentPlayer, gameState.cueBall, gameState.gamePhase, gameState.ballInHand, gameState.scratchOccurred]);
   
   // Place cue ball in kitchen (for break shots or ball-in-hand)
   const placeCueBallInKitchen = useCallback((x, y) => {
     if (isInKitchen(x, y)) {
       setGameState(prev => ({
         ...prev,
         cueBall: {
           ...prev.cueBall,
           x: x,
           y: y,
           vx: 0,
           vy: 0,
           visible: true,
           isMoving: false
         },
         ballInHand: false
       }));
     }
   }, [isInKitchen]);
   
   // Find nearest pocket for targeting
   const findNearestPocket = useCallback((x, y) => {
     let nearest = null;
     let minDist = Infinity;
     
     pocketPositions.forEach(pocket => {
       const dist = Math.hypot(x - pocket.x, y - pocket.y);
       if (dist < minDist) {
         minDist = dist;
         nearest = pocket;
       }
     });
     
     return nearest;
   }, []);
   
  // UI hit-test helper for push out checkbox (canvas overlay)
  function isPushOutCheckboxClick(x, y) {
    return x >= 15 && x <= 30 && y >= TABLE_HEIGHT - 75 && y <= TABLE_HEIGHT - 60;
  }

  // Render helper for push out overlay
  function renderPushOutOverlay(ctx, tableHeight, isPushOutFlag, pushOutAvail, phase) {
    if (!canShowPushOut(phase, pushOutAvail)) return;
    ctx.fillStyle = 'rgba(255, 215, 0, 0.2)';
    ctx.fillRect(10, tableHeight - 80, 200, 25);
    ctx.strokeStyle = 'rgba(255, 215, 0, 0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(10, tableHeight - 80, 200, 25);
    
    ctx.fillStyle = 'rgba(255, 215, 0, 0.9)';
    ctx.font = '12px Arial';
    ctx.textAlign = 'left';
    ctx.fillText('Push Out Available', 15, tableHeight - 65);
    
    // Checkbox
    ctx.fillStyle = isPushOutFlag ? 'rgba(255, 215, 0, 0.9)' : 'rgba(255, 255, 255, 0.3)';
    ctx.fillRect(15, tableHeight - 75, 15, 15);
    ctx.strokeStyle = 'rgba(255, 215, 0, 0.8)';
    ctx.lineWidth = 2;
    ctx.strokeRect(15, tableHeight - 75, 15, 15);
    
    if (isPushOutFlag) {
      ctx.fillStyle = 'rgba(255, 215, 0, 0.9)';
      ctx.font = 'bold 16px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('✓', 22, tableHeight - 65);
    }
  }

  // Estimate a good visible aim length when trajectory is too short (e.g., inside pocket zone)
  function computeFallbackAimLength(currentPower) {
    // Scale with table width so it feels consistent across sizes
    const base = TABLE_WIDTH * 0.3; // 30% of table width
    const variable = TABLE_WIDTH * 0.5 * currentPower; // up to +50% with power
    return base + variable; // 180px..480px @ 600px table
  }

   // Pocket assistance system for easier pocket aiming
  const getPocketAssistedAim = useCallback((rawAimX, rawAimY) => {
    // Check if we're aiming near a pocket (felt-aligned)
    const FELT_LEFT = 30.0;
    const FELT_RIGHT = 570.77;
    const FELT_TOP = 24.5;
    const FELT_BOTTOM = 270.18;
    const midX = (FELT_LEFT + FELT_RIGHT) / 2;
    const pockets = [
      { x: FELT_LEFT, y: FELT_TOP, id: 'top-left' },
      { x: FELT_RIGHT, y: FELT_TOP, id: 'top-right' },
      { x: FELT_LEFT, y: FELT_BOTTOM, id: 'bottom-left' },
      { x: FELT_RIGHT, y: FELT_BOTTOM, id: 'bottom-right' },
      { x: midX, y: FELT_TOP, id: 'top-center' },
      { x: midX, y: FELT_BOTTOM, id: 'bottom-center' }
    ];
     
     let nearestPocket = null;
     let minDistance = Infinity;
     
     pockets.forEach(pocket => {
       const distance = Math.hypot(rawAimX - pocket.x, rawAimY - pocket.y);
       if (distance < minDistance) {
         minDistance = distance;
         nearestPocket = pocket;
       }
     });
     
     // If aiming within 80 pixels of a pocket, provide assistance
     if (nearestPocket && minDistance < 80) {
       const assistanceStrength = Math.max(0, (80 - minDistance) / 80); // 0 to 1
       const assistedX = rawAimX + (nearestPocket.x - rawAimX) * assistanceStrength * 0.3;
       const assistedY = rawAimY + (nearestPocket.y - rawAimY) * assistanceStrength * 0.3;
       
       return {
         x: assistedX,
         y: assistedY,
         assisted: true
       };
     }
     
     return {
       x: rawAimX,
       y: rawAimY,
       assisted: false
     };
   }, []);
   
   // Simplified and more accurate trajectory prediction system
  const predictAllBallTrajectories = useCallback((cueBallVx, cueBallVy, cueBallPos = null, options = {}) => {
    const { ignoreCuePocket = true } = options;
     const trajectories = {};
    const subSteps = 16;     // Match exact runtime sub-steps
     
     // Use the exact same felt bounds as the actual game
     const FELT_LEFT = 30.0;
     const FELT_RIGHT = 570.77;
     const FELT_TOP = 24.5;
     const FELT_BOTTOM = 270.18;
     
     // Ball colors for trajectory lines (stripes 9–15 share solid family colors;
     // draw path uses dashed stroke so they don't look like solids).
     const fullRackStripes = isEight || isOnePocket;
     const ballColors = {
       1: '#ffff00', // Yellow
       2: '#0000ff', // Blue
       3: '#ff0000', // Red
       4: '#800080', // Purple
       5: '#ffa500', // Orange
       6: '#008000', // Green
       7: '#8b4513', // Brown / maroon
       8: '#000000', // Black
       9: '#ffff00', // Yellow stripe
       // 10-ball money ball stays red; 8-Ball / One Pocket 10 is blue stripe.
       10: fullRackStripes ? '#0000ff' : '#ff0000',
       11: '#ff0000', // Red stripe
       12: '#800080', // Purple stripe
       13: '#ffa500', // Orange stripe
       14: '#008000', // Green stripe
       15: '#8b4513' // Maroon stripe
     };
     
     // Simplified simulation for better performance and accuracy
     let obviousPocket = null;
     let firstObjectId = null;
     let cueRailsBeforeObject = 0;
     const simulateShot = () => {
       const ballStates = new Map();
       let cueRailedBeforeHit = false;
       cueRailsBeforeObject = 0;
       const notStraight = new Set();
       
       // Initialize all balls with current positions
        gameState.balls.forEach(ball => {
         if (ball.visible && !ball.pocketed) {
           ballStates.set(ball.id, {
              id: ball.id,
             x: ball.x,
             y: ball.y,
             vx: 0,
             vy: 0,
             visible: true,
             isMoving: false,
             trajectory: [{ x: ball.x, y: ball.y }]
           });
         }
       });
       
       // Add cue ball using exact position
       const cueBallPosition = cueBallPos || gameState.cueBall;
        ballStates.set('cue', {
          id: 'cue',
         x: cueBallPosition.x,
         y: cueBallPosition.y,
         vx: cueBallVx,
         vy: cueBallVy,
         spinFollow: options.spinFollow || 0,
         spinSide: options.spinSide || 0,
         visible: true,
         isMoving: true,
         trajectory: [{ x: cueBallPosition.x, y: cueBallPosition.y }]
       });
       
       // Same step size, rails, drag, and hit as the live shot.
       for (let step = 0; step < 300; step++) {
          const activeBalls = Array.from(ballStates.values()).filter(ball => ball.visible);

         for (let s = 0; s < subSteps; s++) {
           activeBalls.forEach(ball => {
             if (!ball.visible) return;
             if (Math.abs(ball.vx) < 0.03 && Math.abs(ball.vy) < 0.03) {
               ball.vx = 0;
               ball.vy = 0;
               ball.isMoving = false;
               return;
             }

             let nextX = ball.x + ball.vx / subSteps;
             let nextY = ball.y + ball.vy / subSteps;
             let bounced = false;

             if (nextX < FELT_LEFT + BALL_RADIUS) {
               const incoming = ball.vx;
               ball.x = FELT_LEFT + BALL_RADIUS;
               ball.vx = Math.abs(ball.vx) * RAIL_FRICTION * CUSHION_BOUNCE;
               if (ball.id === 'cue') applyRailEnglish(ball, 'x', incoming);
               bounced = true;
             } else if (nextX > FELT_RIGHT - BALL_RADIUS) {
               const incoming = ball.vx;
               ball.x = FELT_RIGHT - BALL_RADIUS;
               ball.vx = -Math.abs(ball.vx) * RAIL_FRICTION * CUSHION_BOUNCE;
               if (ball.id === 'cue') applyRailEnglish(ball, 'x', incoming);
               bounced = true;
             } else {
               ball.x = nextX;
             }

             if (nextY < FELT_TOP + BALL_RADIUS) {
               const incoming = ball.vy;
               ball.y = FELT_TOP + BALL_RADIUS;
               ball.vy = Math.abs(ball.vy) * RAIL_FRICTION * CUSHION_BOUNCE;
               if (ball.id === 'cue') applyRailEnglish(ball, 'y', incoming);
               bounced = true;
             } else if (nextY > FELT_BOTTOM - BALL_RADIUS) {
               const incoming = ball.vy;
               ball.y = FELT_BOTTOM - BALL_RADIUS;
               ball.vy = -Math.abs(ball.vy) * RAIL_FRICTION * CUSHION_BOUNCE;
               if (ball.id === 'cue') applyRailEnglish(ball, 'y', incoming);
               bounced = true;
             } else {
               ball.y = nextY;
             }

             const predictedDrag = feltDragPerSubstep(Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy), subSteps);
             ball.vx *= predictedDrag;
             ball.vy *= predictedDrag;

             const pocketed = !(ignoreCuePocket && ball.id === 'cue') && isInPocket(ball);
             if (ball.id === 'cue' && bounced && firstObjectId == null) {
               cueRailedBeforeHit = true;
               cueRailsBeforeObject += 1;
             }
             const nearPocket = ball.id !== 'cue' && pocketPositions.some((pocket) => (
               Math.hypot(ball.x - pocket.x, ball.y - pocket.y) < BALL_SIZE * 3
             ));
             if (ball.id !== 'cue' && bounced && !pocketed && !nearPocket) notStraight.add(ball.id);
             if (
               pocketed
               && ball.id === firstObjectId
               && !cueRailedBeforeHit
               && !notStraight.has(ball.id)
               && !obviousPocket
             ) {
               obviousPocket = { ballId: ball.id, pocketId: getPocketId(ball.x, ball.y) };
             }
             if (pocketed) {
               ball.visible = false;
               ball.vx = 0;
               ball.vy = 0;
               ball.isMoving = false;
               ball.trajectory.push({ x: ball.x, y: ball.y, pocketed: true, bounced });
               return;
             }

             if (ball.isMoving && Math.abs(ball.vx) < 0.03 && Math.abs(ball.vy) < 0.03) {
               ball.vx = 0;
               ball.vy = 0;
               ball.isMoving = false;
             }

             ball._bounced = bounced;
           });

           const cueBall = ballStates.get('cue');
           if (cueBall && cueBall.visible) {
             ballStates.forEach((ball, ballId) => {
               if (ballId !== 'cue' && ball.visible && resolveEqualBallHit(cueBall, ball)) {
                 if (firstObjectId == null) firstObjectId = ball.id;
                 cueBall._hit = true;
                 ball._hit = true;
               }
             });
           }

           const ballArray = Array.from(ballStates.values()).filter(ball => ball.id !== 'cue' && ball.visible);
           for (let i = 0; i < ballArray.length; i++) {
             for (let j = i + 1; j < ballArray.length; j++) {
               const ballA = ballArray[i];
               const ballB = ballArray[j];
               if (resolveEqualBallHit(ballA, ballB)) {
                 notStraight.add(ballA.id);
                 notStraight.add(ballB.id);
                 ballA._hit = true;
                 ballB._hit = true;
               }
             }
           }

           activeBalls.forEach((ball) => {
             if (!ball.visible) return;
             const last = ball.trajectory[ball.trajectory.length - 1];
             if (last && last.x === ball.x && last.y === ball.y && !ball._bounced && !ball._hit) return;
             ball.trajectory.push({
               x: ball.x,
               y: ball.y,
               bounced: Boolean(ball._bounced),
               collision: Boolean(ball._hit)
             });
             ball._bounced = false;
             ball._hit = false;
           });
         }

                 // Stop if all balls are stationary (matching actual game)
        const allStopped = activeBalls.every(ball => 
          Math.abs(ball.vx) < 0.028 && Math.abs(ball.vy) < 0.028
        );
       
       if (allStopped) break;
     }
     
     // Convert to trajectories object
     ballStates.forEach((ball, id) => {
       if (ball.trajectory.length > 1) {
         const numId = typeof id === 'number' ? id : Number(id);
         const isStripePath = Number.isFinite(numId) && numId >= 9 && numId <= 15
           && (fullRackStripes || numId !== 10);
         trajectories[id] = {
           points: ball.trajectory,
           color: ballColors[id] || ballColors[numId] || '#ffffff',
           // Stripes: dashed colored path (solids stay solid).
           dashed: isStripePath
         };
       }
     });
   };
   
   simulateShot();
   Object.defineProperty(trajectories, 'obvious', {
     value: obviousPocket && obviousPocket.pocketId ? obviousPocket : null,
     enumerable: false
   });
   Object.defineProperty(trajectories, 'firstObjectId', {
     value: firstObjectId,
     enumerable: false
   });
   Object.defineProperty(trajectories, 'cueRailsBeforeObject', {
     value: cueRailsBeforeObject,
     enumerable: false
   });
   return trajectories;
 }, [gameState.balls, gameState.cueBall, isInPocket, getPocketId, pocketPositions, isEight, isOnePocket]);
  
  // Enhanced ball collision resolution with spin transfer
  const resolveBallCollision = useCallback((a, b) => resolveEqualBallHit(a, b), []);
  
  const initializeBalls = useCallback(() => createRack(gameType), [gameType]);
  
  // Legacy animateBalls / host settle removed (4F.5 step 2) — session bridge owns physics.

  const handleShoot = useCallback((timingOffset = null, powerOffset = null, strokeOverride = null) => {
    if (gameOverRef.current || isSettlementLocked(settlementFault)) {
      setStrokeHint('Table is locked — finish the prompt or start a new rack.');
      return;
    }
    if (gameState.isAnimating) {
      setStrokeHint(BALLS_MOVING_HINT);
      return;
    }
    if (!aimLocked) {
      setStrokeHint(sideCueActive
        ? 'Lock aim first, then use Side Cue to shoot.'
        : 'Lock aim first, then tap Shoot for the stroke meter.');
      return;
    }
    if (showPushOutOffer) {
      setStrokeHint('Choose Push Out or Shoot Normally first.');
      return;
    }
    tableTipForShot.current = null;
    setStrokeHint(null);
    setPowerMeterOpen(false);
    setTimingMeterOpen(false);

    const shotPower = Number.isFinite(strokeOverride?.power) ? strokeOverride.power : power;
    const shotEnglish = Number.isFinite(strokeOverride?.english) ? strokeOverride.english : english;
    const shotEnglishDirection = Number.isFinite(strokeOverride?.englishDirection)
      ? strokeOverride.englishDirection
      : englishDirection;

    const safetyOn = (isStraightPool || isEight) && safetyIntentRef.current;
    // Call shot only while the rack is in play — never on break, and never when
    // phase is unknown/end ( !isBreak was too broad and silently blocked 8-Ball).
    const mustCall = callShot
      && isPlay(gameState.gamePhase)
      && !isPushOut
      && !safetyOn;

    // Prefer the call snapped when the timing meter opened (survives mid-meter sync).
    const snapped = shotCallRef.current || {};
    let shootBall = snapped.ball ?? calledBall;
    let shootPocket = snapped.pocket ?? calledPocket;
    const wantAimCall = (mustCall || isBreak(gameState.gamePhase)) && !safetyOn;
    if (isEight && mustCall) {
      const resolved = confirmEightCallFromAim() || peekEightCallFromAim();
      if (!ballLockRef.current && resolved?.ball) shootBall = resolved.ball;
      if (!pocketLockRef.current && resolved?.pocket) shootPocket = resolved.pocket;
      if (ballLockRef.current && calledBall) shootBall = calledBall;
      if (pocketLockRef.current && calledPocket) shootPocket = calledPocket;
    } else if (isStraightPool && wantAimCall) {
      // Fill gaps from aim if meter snap / state missed the auto-call.
      const resolved = confirmStraightCallFromAim() || peekStraightCallFromAim();
      if (shootBall == null && !ballLockRef.current && resolved?.ball != null) {
        shootBall = resolved.ball;
      }
      if (shootPocket == null && !pocketLockRef.current && resolved?.pocket) {
        shootPocket = resolved.pocket;
      }
      if (ballLockRef.current && calledBall) shootBall = calledBall;
      if (pocketLockRef.current && calledPocket) shootPocket = calledPocket;
    } else if (isTenBallCall && mustCall) {
      const resolved = confirmTenBallCallFromAim();
      if (shootBall == null) shootBall = resolved?.ball ?? ensureTenBallCalledBall();
      if (shootPocket == null && resolved?.pocket) shootPocket = resolved.pocket;
      if (pocketLockRef.current && calledPocket) shootPocket = calledPocket;
    }
    if (mustCall && (!shootBall || !shootPocket)) {
      // eslint-disable-next-line no-console
      console.warn('[play-pool] shot blocked — missing call', { shootBall, shootPocket });
      const needCallMsg = shootBall == null
        ? 'Aim at an object ball (or pick one in the tracker), then Lock Aim and Shoot.'
        : 'Click the pocket you’re shooting at, or line up the straight-in and Lock Aim again.';
      setStrokeHint(needCallMsg);
      offerTableTip('need-call', needCallMsg, { repeat: true });
      return;
    }

    // Phase 4F.3 — session authority: intent → shipping-local policy → BEGIN_SHOT.
    // Do not apply host-side jitter/strike (policy owns that once).
    if (sessionMode) {
      if (humanControlsBlocked) {
        setStrokeHint('Wait for your turn to shoot.');
        offerTableTip('not-your-turn', 'Wait for your turn to shoot.', { repeat: true });
        return;
      }
      const runtime = sessionRuntimeRef.current;
      if (!runtime || runtime.isDisposed()) {
        setStrokeHint('Match connection is not ready — wait a second and try Shoot again.');
        offerTableTip(
          'session-missing',
          'Match connection is not ready — wait a second and try Shoot again.',
          { repeat: true }
        );
        return;
      }
      try {
        const adapter = runtime.humanForSeat(gameState.currentPlayer);
        // Break / kitchen BIH: commit cue pose if the player never dragged (default spot).
        const snap = runtime.getSnapshot?.();
        const cue = snap?.table?.cueBall;
        const needsPlace = Boolean(cue?.ballInHand) && !cue?.placementCommitted;
        const breakKitchen = snap?.rules?.phase === 'break' && !cue?.placementCommitted;
        if ((needsPlace || breakKitchen) && typeof adapter.placeCue === 'function') {
          const kitchen = needsPlace
            ? (cue?.region === 'kitchen' || snap?.rules?.phase === 'break')
            : true;
          const placeX = Number(gameState.cueBall?.x ?? cue?.x);
          const placeY = Number(gameState.cueBall?.y ?? cue?.y);
          if (Number.isFinite(placeX) && Number.isFinite(placeY)) {
            adapter.placeCue(placeX, placeY, {
              region: kitchen ? 'kitchen' : (cue?.region || 'anywhere')
            });
          } else {
            // eslint-disable-next-line no-console
            console.warn('[play-pool][session-engine] skip PLACE_CUE — non-finite cue', {
              placeX,
              placeY
            });
          }
        }
        const shotCall = (shootBall != null && shootPocket)
          ? { ballId: shootBall, pocketId: shootPocket }
          : null;
        // Scoring strokes and Straight Pool opening pockets need the call on the rules state.
        if (shotCall && (mustCall || isBreak(gameState.gamePhase)) && typeof adapter.setCall === 'function') {
          adapter.setCall(shotCall.ballId, shotCall.pocketId);
        }
        const pushOutStroke = Boolean(isPushOut) && Boolean(pushOutAvailable) && Boolean(allowPushOut);
        const result = adapter.commitAndBeginShot({
          angle: lockedShotAimRef.current ?? aimAngleRef.current ?? aimAngle,
          power: shotPower,
          timingOffset: typeof timingOffset === 'number' ? timingOffset : 0,
          powerOffset: typeof powerOffset === 'number'
            ? powerOffset
            : (typeof pendingPowerOffsetRef.current === 'number' ? pendingPowerOffsetRef.current : 0),
          english: shotEnglish,
          englishDirection: shotEnglishDirection,
          call: shotCall && (mustCall || isBreak(gameState.gamePhase))
            ? shotCall
            : ((callCleared || holdEmptyCallRef.current) ? null : undefined),
          isPushOut: pushOutStroke,
          ...(safetyOn ? { safetyCalled: true } : {})
        });
        if (!result?.ok) {
          // eslint-disable-next-line no-console
          console.warn('[play-pool][session-engine] shot rejected', result);
          const rejectMsg = `Shot did not start (${result?.errors?.join?.(', ') || result?.reason || 'unknown'}). Try Lock Aim and Shoot again.`;
          setStrokeHint(rejectMsg);
          offerTableTip('shot-rejected', rejectMsg, { repeat: true });
          return;
        }
        try {
          playMonitorRef.current?.noteShot?.();
        } catch {
          /* isolate monitor */
        }
      } catch (err) {
        // Never let a disposed bridge / adapter throw blank the whole hub.
        // eslint-disable-next-line no-console
        console.error('[play-pool][session-engine] shot failed', err);
        setStrokeHint(`Shot failed (${err?.message || 'error'}). Try Lock Aim and Shoot again.`);
        offerTableTip(
          'shot-failed',
          `Shot failed (${err?.message || 'error'}). Try Lock Aim and Shoot again.`,
          { repeat: true }
        );
        return;
      }
      shotCallRef.current = { ball: null, pocket: null };
      setFirstBallHit(null);
      setRailContact(false);
      setFoulType(null);
      clearFoulNotice();
      setFoulHandled(false);
      setContactMade(false);
      setFirstContactDetected(false);
      setShotProcessed(false);
      setShotPlayer(gameState.currentPlayer);
      // Push-out is one stroke — never leave the chip latched for the returned shot.
      setIsPushOut(false);
      // Reset safety intent after each shot (Straight Pool / 8-Ball)
      if (isStraightPool || isEight) {
        setSafetyIntent(false);
        safetyIntentRef.current = false;
      }
      // Intent already captured — reset power/spin for the next stroke.
      resetStrokeControls();
      // Hide aim/ghost immediately (sync ref + state). Unlock turns the ghost white —
      // must not leave paintAimChrome on or a white ring stays at the contact spot.
      strokeActiveRef.current = true;
      callClearPendingRef.current = true;
      lockedShotAimRef.current = null;
      setAimLocked(false);
      setShowAimLine(false);
      setHighlightedPocket(null);
      // Online: authority sets isAnimating on shot.began. Keep a watchdog so a hung
      // PLACE/SUBMIT/BEGIN cannot leave Shoot stuck on "Sending shot…".
      if (!onlineRemoteActive) {
        setGameState((prev) => ({ ...prev, isAnimating: true }));
      } else {
        setStrokeHint('Sending shot…');
        armOnlineShotWatchdog();
      }
      return;
    }
  }, [callShot, gameState.isAnimating, aimLocked, showPushOutOffer, gameState.cueBall, power, aimAngle, english, englishDirection, isPushOut, calledBall, calledPocket, gameState.gamePhase, pushOutAvailable, firstShotAfterBreak, vsComputer, humanControlsBlocked, gameState.currentPlayer, isEight, isStraightPool, isTenBallCall, confirmEightCallFromAim, peekEightCallFromAim, confirmStraightCallFromAim, peekStraightCallFromAim, confirmTenBallCallFromAim, ensureTenBallCalledBall, settlementFault, sessionMode, sessionRuntimeRef, offerTableTip, clearFoulNotice, resetStrokeControls, onlineRemoteActive, armOnlineShotWatchdog, sideCueActive]);

  const decisionLock = useRef(false);
  const takeDecision = useCallback((action) => {
    if (decisionLock.current) return;
    decisionLock.current = true;
    action();
  }, []);
  useEffect(() => {
    if (showPushOutDecision || showIllegalPocketOption || showIllegalBreakOption
      || showOpeningBreakViolation || showDeliberateFoulChoice) {
      decisionLock.current = false;
    }
  }, [showPushOutDecision, showIllegalPocketOption, showIllegalBreakOption,
    showOpeningBreakViolation, showDeliberateFoulChoice]);

  const applyLocalPushOutDecisionClear = useCallback(() => {
    pushOutPendingRef.current = false;
    setPushOutResult(null);
    setShowPushOutDecision(false);
    setIsPushOut(false);
    setPushOutAvailable(false);
    setRemotePushOutNotice(false);
    setAimLocked(false);
    setShowAimLine(true);
    setTurnCue((cue) => cue + 1);
  }, []);

  const acceptPushOut = useCallback(() => {
    // Online: keep the card until authority session.update clears pendingDecision.
    if (!onlineRemoteActive) applyLocalPushOutDecisionClear();
    const runtime = sessionRuntimeRef.current;
    const seat = seatForPendingDecision();
    const adapter = runtime?.humanForSeat?.(seat) || runtime?.human;
    adapter?.resolveDecision?.(HOST_DECISION_ACTION_OPTIONS.acceptPushOut);
  }, [sessionRuntimeRef, seatForPendingDecision, onlineRemoteActive, applyLocalPushOutDecisionClear]);

  const declinePushOut = useCallback(() => {
    if (!onlineRemoteActive) applyLocalPushOutDecisionClear();
    const runtime = sessionRuntimeRef.current;
    const seat = seatForPendingDecision();
    const adapter = runtime?.humanForSeat?.(seat) || runtime?.human;
    adapter?.resolveDecision?.(HOST_DECISION_ACTION_OPTIONS.declinePushOut);
  }, [sessionRuntimeRef, seatForPendingDecision, onlineRemoteActive, applyLocalPushOutDecisionClear]);

  const setPushOutDeclared = useCallback((active) => {
    const next = Boolean(active);
    setIsPushOut(next);
    if (next) setPushDeclined(false);
    setRemotePushOutNotice(false);
    if (onlineRemoteActive) {
      try {
        sessionRuntimeRef.current?.publishPushOutDeclare?.(next);
      } catch {
        /* isolate */
      }
    }
  }, [onlineRemoteActive, sessionRuntimeRef]);

  const acceptIllegalTable = useCallback(() => {
    setShowIllegalPocketOption(false);
    setIllegallyPocketedBalls([]);
    const runtime = sessionRuntimeRef.current;
    const seat = seatForPendingDecision();
    const adapter = runtime?.humanForSeat?.(seat) || runtime?.human;
    adapter?.resolveDecision?.(HOST_DECISION_ACTION_OPTIONS.acceptIllegalTable);
  }, [sessionRuntimeRef, seatForPendingDecision]);

  const requireReshot = useCallback(() => {
    setShowIllegalPocketOption(false);
    setIllegallyPocketedBalls([]);
    const runtime = sessionRuntimeRef.current;
    const seat = seatForPendingDecision();
    const adapter = runtime?.humanForSeat?.(seat) || runtime?.human;
    adapter?.resolveDecision?.(HOST_DECISION_ACTION_OPTIONS.requireReshot);
  }, [sessionRuntimeRef, seatForPendingDecision]);

  const resolveIllegalBreak = useCallback((choice) => {
    setShowIllegalBreakOption(false);
    const runtime = sessionRuntimeRef.current;
    // Decision is always for pending.toPlayer (incoming) — not the previous breaker.
    let seat = 2;
    try {
      const pending = runtime?.getSnapshot?.()?.pendingDecision;
      if (pending?.toPlayer === 1 || pending?.toPlayer === 2) seat = pending.toPlayer;
      else seat = gameState.currentPlayer === 1 ? 2 : 1;
    } catch {
      seat = gameState.currentPlayer === 1 ? 2 : 1;
    }
    const adapter = runtime?.humanForSeat?.(seat) || runtime?.human;
    adapter?.resolveDecision?.(choice);
  }, [sessionRuntimeRef, gameState.currentPlayer]);

  const takeIllegalBreakMyself = useCallback(() => {
    resolveIllegalBreak(HOST_DECISION_ACTION_OPTIONS.takeIllegalBreakMyself);
  }, [resolveIllegalBreak]);

  const forceOriginalBreakAgain = useCallback(() => {
    resolveIllegalBreak(HOST_DECISION_ACTION_OPTIONS.forceOriginalBreakAgain);
  }, [resolveIllegalBreak]);

  useEffect(() => {
    if (gameState.isAnimating) computerBusy.current = false;
  }, [gameState.isAnimating]);

  // Coin flip covers the table — cancel any AI think so a provisional rack cannot break under it.
  useEffect(() => {
    if (!coinFlipOpen) return;
    setComputerArmed(false);
    computerBusy.current = false;
    try { sessionRuntimeRef.current?.ai?.cancelPending?.(); } catch { /* isolate */ }
  }, [coinFlipOpen, sessionRuntimeRef]);

  // Computer turn: paint gate uses computerAimReady (set only by onAiTelegraph).
  // Clear on leave-seat / stroke start — never fight telegraph with setShowAimLine(false).
  const wasComputerTurnRef = useRef(false);
  useEffect(() => {
    const computerTurn = vsComputer && Number(gameState.currentPlayer) === 2;
    const leftComputerSeat = wasComputerTurnRef.current && !computerTurn;
    wasComputerTurnRef.current = computerTurn;
    if (!computerTurn || gameState.isAnimating) {
      setComputerAimReady(false);
      if (!computerTurn) setShowAimLine(true);
      // Hand back a clean human stroke — don't keep AI lock / tip english after a foul.
      if (leftComputerSeat) {
        setAimLocked(false);
        resetStrokeControls();
      }
      return;
    }
    setAimLocked(false);
  }, [vsComputer, gameState.currentPlayer, gameState.isAnimating, resetStrokeControls]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('tableTipAudience'));
  }, [tipSeat, mutedTipSeats]);

  useEffect(() => {
    const onMute = (event) => {
      const fromDetail = Number(event?.detail?.seat);
      const seat = (fromDetail === 1 || fromDetail === 2)
        ? fromDetail
        : (myOnlineSeatRef.current || window.__tenballTipSeat || 1);
      setMutedTipSeats((prev) => {
        const next = new Set(prev);
        next.add(Number(seat) === 2 ? 2 : 1);
        writeMutedTipSeats(next);
        return next;
      });
    };
    window.addEventListener('tableTipMute', onMute);
    return () => window.removeEventListener('tableTipMute', onMute);
  }, []);

  useEffect(() => {
    const onTipVisibility = (event) => {
      const open = Boolean(event.detail?.open);
      tipOpenRef.current = open;
      setTipBlockingComputer(open);
    };
    window.addEventListener('tableTipVisibility', onTipVisibility);
    return () => window.removeEventListener('tableTipVisibility', onTipVisibility);
  }, []);

  // Legacy computer arming / host AI planning / auto-decision timers removed (4F.5 step 2).
  // Session AI adapter owns computer strokes and decisions.

  const handlePointerDown = useCallback((e) => {
    if (humanControlsBlocked) return;
    if (roomActive && e.button === 2) {
      roomOrbitRef.current = { x: e.clientX, y: e.clientY };
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* orbit stays local */ }
      return;
    }
    if (meterOpen || gameState.isAnimating || e.button === 2) return;
    if (roomChosen && !roomActive) return;
    const point = roomActive
      ? roomViewRef.current?.projectPointer(e.clientX, e.clientY)
      : canvasTablePoint(e, canvasRef.current);
    if (!point) return;
    const x = point.x;
    const y = point.y;
    if (roomActive && point.kind === 'felt' && point.onTable === false) return;
    if (!roomActive && (x < 0 || x > TABLE_WIDTH || y < 0 || y > TABLE_HEIGHT)) return;

    const cueGrab = roomActive
      ? (
        (point.kind === 'ball' && (point.ballId === 'cue' || point.ballId === 0))
        || Math.hypot(x - gameState.cueBall.x, y - gameState.cueBall.y) <= BALL_RADIUS * 1.85
      )
      : isClickOnCueBall(x, y);
    if ((gameState.ballInHand || isBreak(gameState.gamePhase)) && cueGrab) {
      startDraggingCueBall(x, y);
      return;
    }

    const clickedPocket = (isPlay(gameState.gamePhase) && !isPushOut)
      ? pocketPositions.find((pocket) => Math.hypot(pocket.callX - x, pocket.callY - y) < pocket.callR)
      : null;

    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      const cue = gameState.cueBall;
      touchAimRef.current = {
        pointerId: e.pointerId,
        originX: x,
        originY: y,
        moved: false,
        aim: aimAngleRef.current,
        lastPointerAngle: Math.atan2(y - cue.y, x - cue.x),
        samples: [{ t: performance.now(), aim: aimAngleRef.current }],
        pocketId: clickedPocket ? clickedPocket.id : null
      };
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* drag stays on the canvas */ }
      return;
    }

    const stickHit = gameState.cueBall.visible
      ? cueStickHit(x, y, gameState.cueBall, aimAngleRef.current)
      : null;
    const aimWithStick = () => {
      draggingCueStick.current = true;
      // Re-aim from the butt / shaft — unlock until pointer up locks again.
      lockedShotAimRef.current = null;
      setAimLocked(false);
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* keep the drag local */ }
      const angle = Math.atan2(gameState.cueBall.y - y, gameState.cueBall.x - x);
      aimAngleRef.current = angle;
      setAimAngle(angle);
      setLastAimAngle(angle);
    };
    if (stickHit === 'butt') {
      aimWithStick();
      return;
    }

    if (callActive() && clickedPocket) {
      if (humanControlsBlocked) return;
      pocketLockRef.current = true;
      resumeCalledShot();
      setObviousCall(false);
      setCalledPocket(clickedPocket.id);
      // 10-Ball: calling a pocket always includes the lowest ball.
      if (isTenBallCall) ensureTenBallCalledBall();
      return;
    }

    if (stickHit) {
      aimWithStick();
      return;
    }

    setAimLocked((locked) => {
      const next = !locked;
      if (next) {
        holdEmptyCallRef.current = false;
        setCallCleared(false);
        lockedShotAimRef.current = aimAngleRef.current;
      } else {
        lockedShotAimRef.current = null;
      }
      return next;
    });
  }, [
    callActive,
    vsComputer,
    gameState.currentPlayer,
    gameState.isAnimating,
    meterOpen,
    gameState.ballInHand,
    gameState.gamePhase,
    gameState.cueBall,
    isClickOnCueBall,
    startDraggingCueBall,
    isPushOut,
    pocketPositions,
    resumeCalledShot,
    humanControlsBlocked,
    isTenBallCall,
    ensureTenBallCalledBall,
    roomActive,
    roomChosen
  ]);

  const handlePointerUp = useCallback((e) => {
    roomOrbitRef.current = null;
    const wasDraggingStick = draggingCueStick.current;
    const touch = touchAimRef.current;
    if (touch && (!e || e.pointerId == null || e.pointerId === touch.pointerId)) {
      touchAimRef.current = null;
      if (touch.moved) {
        const now = performance.now();
        let settled = touch.aim;
        for (let i = touch.samples.length - 1; i >= 0; i -= 1) {
          if (now - touch.samples[i].t >= 90) {
            settled = touch.samples[i].aim;
            break;
          }
        }
        aimAngleRef.current = settled;
        setAimAngle(settled);
        setLastAimAngle(settled);
      } else if (callActive() && touch.pocketId) {
        if (!humanControlsBlocked) {
          pocketLockRef.current = true;
          resumeCalledShot();
          setObviousCall(false);
          setCalledPocket(touch.pocketId);
          if (isTenBallCall) ensureTenBallCalledBall();
        }
      } else {
        setAimLocked((locked) => {
          const next = !locked;
          if (next) {
            holdEmptyCallRef.current = false;
            setCallCleared(false);
            lockedShotAimRef.current = aimAngleRef.current;
          } else {
            lockedShotAimRef.current = null;
          }
          return next;
        });
      }
    }
    draggingCueStick.current = false;
    // Dragging the cue butt/shaft: release locks aim (same as Lock Aim).
    if (
      wasDraggingStick
      && !humanControlsBlocked
      && !meterOpen
      && !gameState.isAnimating
    ) {
      holdEmptyCallRef.current = false;
      setCallCleared(false);
      lockedShotAimRef.current = aimAngleRef.current;
      setAimLocked(true);
    }
    if (isDraggingCueBall) stopDraggingCueBall();
  }, [
    callActive,
    isDraggingCueBall,
    stopDraggingCueBall,
    resumeCalledShot,
    humanControlsBlocked,
    isTenBallCall,
    ensureTenBallCalledBall,
    meterOpen,
    gameState.isAnimating
  ]);
  
  const handlePointerMove = useCallback((e) => {
    if (humanControlsBlocked) return;
    if (gameState.isAnimating) return;
    
    if (roomOrbitRef.current) {
      const dx = e.clientX - roomOrbitRef.current.x;
      const dy = e.clientY - roomOrbitRef.current.y;
      roomOrbitRef.current = { x: e.clientX, y: e.clientY };
      roomViewRef.current?.orbitBy(dx, dy);
      return;
    }
    if (roomChosen && !roomActive) return;
    const point = roomActive
      ? roomViewRef.current?.projectPointer(e.clientX, e.clientY)
      : canvasTablePoint(e, canvasRef.current);
    if (!point) return;
    const x = point.x;
    const y = point.y;
    
    // Update cue ball position if dragging
    if (isDraggingCueBall) {
      updateCueBallPosition(x, y);
      return;
    }
    if (roomActive && point.kind === 'felt' && point.onTable === false) return;

    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      const touch = touchAimRef.current;
      if (!touch || touch.pointerId !== e.pointerId) return;
      if (!touch.moved) {
        if (Math.hypot(x - touch.originX, y - touch.originY) <= TOUCH_AIM_SLOP) return;
        touch.moved = true;
        touch.lastPointerAngle = Math.atan2(y - gameState.cueBall.y, x - gameState.cueBall.x);
        return;
      }
      const pointerAngle = Math.atan2(y - gameState.cueBall.y, x - gameState.cueBall.x);
      const step = wrapAimDelta(pointerAngle - touch.lastPointerAngle);
      touch.lastPointerAngle = pointerAngle;
      if (Math.abs(step) > 0.22) return;
      touch.aim = wrapAimDelta(touch.aim + step * TOUCH_AIM_SMOOTH);
      touch.samples.push({ t: performance.now(), aim: touch.aim });
      if (touch.samples.length > 24) touch.samples.shift();
      aimAngleRef.current = touch.aim;
      setAimAngle(touch.aim);
      setLastAimAngle(touch.aim);
      return;
    }

    if (draggingCueStick.current) {
      const angle = Math.atan2(gameState.cueBall.y - y, gameState.cueBall.x - x);
      aimAngleRef.current = angle;
      setAimAngle(angle);
      setLastAimAngle(angle);
      return;
    }

    if (aimLocked || lockedShotAimRef.current != null) return;

    const cue = gameState.cueBall;
    const toPointerX = x - cue.x;
    const toPointerY = y - cue.y;
    const forward = toPointerX * Math.cos(aimAngleRef.current) + toPointerY * Math.sin(aimAngleRef.current);
    if (forward < BALL_RADIUS) return;

    // Ease toward the pointer so the aim line doesn't snap with every mouse pixel.
    // Close to the cue ball, the same mouse move swings the angle more, so follow slower.
    const target = Math.atan2(toPointerY, toPointerX);
    const delta = wrapAimDelta(target - aimAngleRef.current);
    const dist = Math.hypot(toPointerX, toPointerY);
    const near = Math.max(0.4, Math.min(1, dist / 110));
    let step = delta * MOUSE_AIM_SMOOTH * near;
    if (step > MOUSE_AIM_MAX_STEP) step = MOUSE_AIM_MAX_STEP;
    else if (step < -MOUSE_AIM_MAX_STEP) step = -MOUSE_AIM_MAX_STEP;
    const angle = wrapAimDelta(aimAngleRef.current + step);
    aimAngleRef.current = angle;
    setAimAngle(angle);
    setLastAimAngle(angle);
  }, [vsComputer, gameState.currentPlayer, gameState.isAnimating, gameState.cueBall, isDraggingCueBall, updateCueBallPosition, aimLocked, roomActive, roomChosen]);

  const nudgeAim = useCallback((notches, fine) => {
    if (gameState.isAnimating || !aimLocked || !notches) return;
    const degrees = (fine ? 0.012 : 0.03) * notches;
    const next = aimAngleRef.current + (degrees * Math.PI) / 180;
    aimAngleRef.current = next;
    lockedShotAimRef.current = next;
    setAimAngle(next);
    setLastAimAngle(next);
  }, [gameState.isAnimating, aimLocked]);

  const fineAimTimer = useRef(null);
  const stopFineAim = useCallback(() => {
    if (fineAimTimer.current == null) return;
    clearTimeout(fineAimTimer.current);
    clearInterval(fineAimTimer.current);
    fineAimTimer.current = null;
  }, []);
  const startFineAim = useCallback((direction) => {
    if (gameState.isAnimating || humanControlsBlocked) return;
    stopFineAim();
    const step = direction * (0.03 * Math.PI) / 180;
    const apply = () => {
      const next = wrapAimDelta(aimAngleRef.current + step);
      aimAngleRef.current = next;
      lockedShotAimRef.current = next;
      setAimAngle(next);
      setLastAimAngle(next);
    };
    apply();
    const delay = setTimeout(() => {
      fineAimTimer.current = setInterval(apply, 70);
    }, 260);
    fineAimTimer.current = delay;
  }, [gameState.isAnimating, gameState.currentPlayer, vsComputer, stopFineAim]);

  const handlePointerLeave = useCallback(() => {
    // Keep aim locked when pointer leaves table
  }, []);

  
  // Default aim: rotation → lowest ball; Straight Pool → called ball or nearest object ball.
  const getDefaultAimAngle = useCallback(() => {
    const cueBall = gameState.cueBall;
    let target = null;

    if (isStraightPool) {
      if (calledBall != null) {
        target = gameState.balls.find((b) => b.id === calledBall && b.visible && !b.pocketed) || null;
      }
      if (!target) {
        let best = Infinity;
        gameState.balls.forEach((ball) => {
          if (!ball.visible || ball.pocketed) return;
          const d = (ball.x - cueBall.x) ** 2 + (ball.y - cueBall.y) ** 2;
          if (d < best) {
            best = d;
            target = ball;
          }
        });
      }
    } else {
      let lowestNumber = Infinity;
      gameState.balls.forEach((ball) => {
        if (ball.visible && !ball.pocketed && ball.id < lowestNumber) {
          lowestNumber = ball.id;
          target = ball;
        }
      });
    }

    if (target) {
      return Math.atan2(target.y - cueBall.y, target.x - cueBall.x);
    }

    return Math.atan2(TABLE_HEIGHT / 2 - cueBall.y, TABLE_WIDTH / 2 - cueBall.x);
  }, [gameState.cueBall, gameState.balls, isStraightPool, calledBall]);

  const autoAimRef = useRef(null);
  const wasAnimatingRef = useRef(false);
  const wasDraggingCueRef = useRef(false);
  const rackCueRef = useRef(null);

  // Point the cue at the lowest ball after a shot, a cue-ball placement, or a new rack.
  // Leave the aim alone once the player has moved it — and never while Lock Aim / meters own the shot.
  useEffect(() => {
    const shotJustEnded = wasAnimatingRef.current && !gameState.isAnimating;
    const placeJustEnded = wasDraggingCueRef.current && !isDraggingCueBall;
    const rackChanged = rackCueRef.current !== turnCue;
    wasAnimatingRef.current = gameState.isAnimating;
    wasDraggingCueRef.current = isDraggingCueBall;
    rackCueRef.current = turnCue;

    // After any stroke settles, start the next at 30% / no spin (AI telegraph overwrites if needed).
    if (shotJustEnded) {
      resetStrokeControls();
      // Session/online shoot path used to leave the prior call ball/pocket glowing
      // after a miss — clear it for both seats when local flight ends.
      resetCallAfterStroke();
    }

    if (gameState.isAnimating || isDraggingCueBall) return;
    // Locked aim / open meters: the stroke angle is committed — do not retarget.
    if (aimLocked || meterOpen) return;
    if (humanControlsBlocked) return;
    if (!gameState.cueBall.visible) return;
    if (!gameState.balls.some((ball) => ball.visible && !ball.pocketed)) return;

    const untouched = autoAimRef.current == null || aimAngleRef.current === autoAimRef.current;
    // Cue drag must not wipe a manual aim (common on the break: aim, then nudge the cue).
    if (placeJustEnded && !untouched) return;
    if (!shotJustEnded && !placeJustEnded && !rackChanged && !untouched) return;

    const angle = getDefaultAimAngle();
    if (autoAimRef.current === angle && aimAngleRef.current === angle) return;
    autoAimRef.current = angle;
    aimAngleRef.current = angle;
    setAimAngle(angle);
    setLastAimAngle(angle);
  }, [
    gameState.isAnimating,
    isDraggingCueBall,
    gameState.currentPlayer,
    gameState.cueBall,
    gameState.balls,
    vsComputer,
    turnCue,
    aimLocked,
    meterOpen,
    getDefaultAimAngle,
    resetStrokeControls,
    resetCallAfterStroke
  ]);
  
  // Legacy rack seed + host rAF physics loop removed (4F.5 step 2).

  useEffect(() => {
    const onKey = (event) => {
      if (humanControlsBlocked) return;
      if (event.key === 'Escape') {
        if (meterOpen) return;
        if (calledBall || calledPocket || callCleared) {
          clearCalledShot();
        }
        return;
      }
      const tag = event.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        nudgeAim(event.key === 'ArrowRight' ? 1 : -1, event.shiftKey);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [vsComputer, gameState.currentPlayer, calledBall, calledPocket, callCleared, clearCalledShot, nudgeAim, meterOpen]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const onWheel = (event) => {
      if (humanControlsBlocked) return;
      if (gameState.isAnimating) return;
      if (roomActive && !aimLocked) {
        event.preventDefault();
        roomViewRef.current?.zoomBy(event.deltaY);
        return;
      }
      if (!aimLocked) return;
      event.preventDefault();
      const pixels = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
      nudgeAim(pixels / 100, event.shiftKey);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [vsComputer, gameState.currentPlayer, aimLocked, gameState.isAnimating, nudgeAim, roomActive]);

  // Keep the felt stage at true TABLE_WIDTH:TABLE_HEIGHT so Enhanced + Classic never stretch.
  // Measure the flex ROW (bounded), never the stage's own fit-content box — that caused a
  // grow loop (table ballooned until only the kitchen was on screen during tutorials).
  useEffect(() => {
    const container = tableContainerRef.current;
    const stage = tableStageRef.current;
    const row = tableRowRef.current;
    if (!container || !stage) return undefined;
    const tableAr = roomActive ? 1.45 : TABLE_WIDTH / TABLE_HEIGHT;
    let lastKey = '';
    const fit = () => {
      const rowEl = tableRowRef.current;
      const cluster = container.parentElement;
      const rowW = rowEl?.clientWidth || cluster?.clientWidth || 0;
      let rowH = rowEl?.clientHeight || 0;
      if (rowEl && rowH) {
        // clientHeight includes the row's own padding — Lock Aim must clear the ball tracker.
        const rowCs = window.getComputedStyle(rowEl);
        rowH = Math.max(0, rowH - (parseFloat(rowCs.paddingTop) || 0) - (parseFloat(rowCs.paddingBottom) || 0));
      }

      // Side rails (aim/power/spin) + shoot row — keep felt inside the visible play area.
      const narrow = typeof window !== 'undefined' && window.matchMedia('(max-width: 960px)').matches;
      const landscapeShort =
        typeof window !== 'undefined' &&
        window.matchMedia('(orientation: landscape) and (max-height: 520px)').matches;
      // Portrait phones: power/spin sit beside the felt (see CSS) so the table stays playable.
      const portraitCompact =
        typeof window !== 'undefined'
        && window.matchMedia('(max-width: 520px) and (orientation: portrait)').matches;
      const sideBySide = landscapeShort || portraitCompact;
      // Landscape Side Cue overlays; portrait docks tip+cue under the table.
      const sidePad = landscapeShort
        ? (sideCueActive ? 4 : 120)
        : portraitCompact
          ? (sideCueActive ? 0 : 112)
          : narrow ? 24 : 260;
      const bottomPad = landscapeShort ? 36 : portraitCompact ? 40 : narrow ? 100 : 56;
      const containerPadY = (() => {
        const cs = window.getComputedStyle(container);
        return (
          (parseFloat(cs.paddingTop) || 0)
          + (parseFloat(cs.paddingBottom) || 0)
          + (parseFloat(cs.borderTopWidth) || 0)
          + (parseFloat(cs.borderBottomWidth) || 0)
        );
      })();

      let availW = Math.max(0, rowW - sidePad);
      let railsW = 0;
      // Landscape compact: size from the grid table cell (already minus Lock Aim).
      const tableCellH = landscapeShort
        ? Math.max(0, container.clientHeight || 0)
        : 0;
      // Side Cue keeps its 200px + 230px side columns beside the felt at narrow
      // widths too, except in portrait-phone and short-landscape layouts, where
      // the cue moves below or over the table. The stage must leave room for
      // those columns or the container clips both ends of the table.
      const sideCueColumnsBeside = sideCueActive && !landscapeShort && !portraitCompact;
      // Desktop: measure the real power/spin/aim rails so they sit beside the felt, never on it.
      if ((!narrow || sideCueColumnsBeside) && !landscapeShort && cluster) {
        const rails = [
          styles.powerControl,
          styles.sideCuePowerSpacer,
          styles.englishControl,
          styles.fineAimLeft,
          styles.fineAimRight
        ]
          .map((cls) => cluster.querySelector(`:scope > .${cls}`))
          .filter(Boolean);
        if (rails.length) {
          const gap = parseFloat(window.getComputedStyle(cluster).columnGap) || 0;
          railsW = rails.reduce((sum, el) => sum + Math.max(el.offsetWidth, el.getBoundingClientRect().width || 0), 0)
            + gap * Math.max(0, rails.length - 1) + 16;
          // Side Cue is overlaid on the felt. Keep the empty spin column so the table stays centered.
          const sideCueSlot = cluster.querySelector(`:scope > .${styles.sideCueSlot}`);
          if (sideCueSlot) {
            const spacer = cluster.querySelector(`:scope > .${styles.sideCuePowerSpacer}`);
            const leftColumnRemoved = spacer && window.getComputedStyle(spacer).display === 'none';
            // Narrow windows remove the empty left column, leaving only the cue column beside the felt.
            railsW = leftColumnRemoved
              ? Math.max(railsW, sideCueSlot.offsetWidth + gap + 28)
              : Math.max(railsW, 200 + 230 + gap * 2 + 28);
          }
          availW = Math.min(availW, Math.max(0, cluster.clientWidth - railsW));
        }
      }

      // Size the felt from leftover height after chrome under the table.
      // Side-by-side layouts (landscape short + portrait compact): only the shoot row
      // is below the felt — do not count power/spin height (they sit beside the stage).
      let belowTable = bottomPad + containerPadY;
      if (cluster && (narrow || sideBySide)) {
        const gcs = window.getComputedStyle(cluster);
        const rowGap = parseFloat(gcs.rowGap) || 0;
        const shootH = cluster.querySelector(`:scope > .${styles.clusterShoot}`)?.offsetHeight || 0;
        if (sideBySide) {
          // Portrait docks Side Cue under the felt — count that row too.
          const cueH = portraitCompact && sideCueActive
            ? (cluster.querySelector(`:scope > .${styles.sideCueSlot}`)?.offsetHeight || 0)
            : 0;
          const measured = shootH + cueH
            + ((shootH > 0 ? 1 : 0) + (cueH > 0 ? 1 : 0)) * rowGap
            + containerPadY;
          belowTable = measured > 28 ? measured : bottomPad + containerPadY;
        } else {
          const controlH = Math.max(
            0,
            ...[
              styles.powerControl,
              styles.englishControl,
              styles.fineAimLeft,
              styles.fineAimRight
            ]
              .map((cls) => cluster.querySelector(`:scope > .${cls}`)?.offsetHeight || 0)
          );
          const extraRows = (controlH > 0 ? 1 : 0) + (shootH > 0 ? 1 : 0);
          const measured = controlH + shootH + rowGap * extraRows + containerPadY;
          belowTable = measured > 48 ? measured : 168;
        }
      }

      let availH = rowH > 0 ? Math.max(0, rowH - belowTable) : 0;
      if (rowH > 0) {
        availH = Math.min(availH, Math.max(0, rowH - containerPadY));
      }
      if (tableCellH > 80) {
        // Prefer the laid-out grid cell over row-minus-guess (avoids short-changing landscape).
        availH = Math.max(0, tableCellH - containerPadY);
      }
      // Portrait: hug-layout rowH includes the stage — subtracting docked cue made a
      // feedback loop that shrank the felt. Size from viewport width; chrome is below.
      if (portraitCompact) {
        const chromeBudget = (sideCueActive ? 236 : 0) + 56 + 36 + 44;
        availH = Math.max(
          140,
          Math.floor((typeof window !== 'undefined' ? window.innerHeight : 800) - chromeBudget - 24)
        );
      }
      // Tiny/collapsed row (phone resize) or first paint: size from the viewport, not 0.
      if (availH < 80) {
        availH = Math.max(
          140,
          Math.floor((typeof window !== 'undefined' ? window.innerHeight : 600) * (sideBySide ? 0.7 : 0.42))
        );
      }

      // Compact phones: use nearly the full viewport — the old 0.72 cap left huge gutters.
      const maxWInset = sideBySide ? 8 : 48;
      const maxHFrac = sideBySide ? 0.92 : 0.72;
      availW = Math.min(
        availW,
        960,
        Math.max(160, Math.floor((typeof window !== 'undefined' ? window.innerWidth : 960) - maxWInset))
      );
      availH = Math.min(
        availH,
        Math.floor((typeof window !== 'undefined' ? window.innerHeight : 800) * maxHFrac)
      );
      // Portrait hug-layout: do not re-cap with rowH−chrome (that shrinks the 2:1 felt).
      if (rowH > 0 && tableCellH <= 80 && !portraitCompact) {
        availH = Math.min(availH, Math.max(0, rowH - belowTable));
      }
      if (railsW && cluster) {
        // Width the cluster needs for a height-limited felt — hosts can trim spare side space.
        const needW = Math.ceil(Math.min(960, availH * tableAr) + railsW);
        cluster.style.setProperty('--spg-need-w', `${needW}px`);
      }

      if (availW < 2 || availH < 2) return;

      let w = availW;
      let h = w / tableAr;
      if (h > availH) {
        h = availH;
        w = h * tableAr;
      }
      const pxW = Math.max(1, Math.floor(w));
      const pxH = Math.max(1, Math.floor(h));
      const key = `${pxW}x${pxH}`;
      if (key === lastKey) return;
      lastKey = key;
      stage.style.width = `${pxW}px`;
      stage.style.height = `${pxH}px`;
      cluster?.style.setProperty('--spg-table-h', `${pxH}px`);
      enhancedViewRef.current?.resize?.();
      roomViewRef.current?.resize?.();
    };
    fitTableStageRef.current = fit;
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    if (row) ro?.observe(row);
    else ro?.observe(container);
    const cluster = container.parentElement;
    if (cluster) ro?.observe(cluster);
    fit();
    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', fit);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', fit);
      window.removeEventListener('orientationchange', fit);
      fitTableStageRef.current = () => {};
    };
  }, [sideCueActive, roomActive]);

  // Re-fit when compact overlay mode toggles (orientation / width breakpoints).
  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      fitTableStageRef.current?.();
    });
    return () => window.cancelAnimationFrame(id);
  }, [sideCueCompact]);

  // Online: share shooter aim chrome with the other seat (presentation only).
  useEffect(() => {
    if (!onlineRemoteActive || humanControlsBlocked || gameState.isAnimating) return;
    const rt = sessionRuntimeRef.current;
    if (!rt || typeof rt.publishAimPreview !== 'function') return;
    rt.publishAimPreview({
      angle: aimAngle,
      aimLocked,
      power,
      english,
      englishDirection,
      showAimLine,
      calledBall,
      calledPocket,
      callCleared,
      isPushOut
    });
  }, [
    onlineRemoteActive,
    humanControlsBlocked,
    gameState.isAnimating,
    aimAngle,
    aimLocked,
    power,
    english,
    englishDirection,
    showAimLine,
    calledBall,
    calledPocket,
    callCleared,
    isPushOut,
    sessionRuntimeRef
  ]);

  // Spectator push-out banner: clear once the stroke starts or it becomes our shot.
  useEffect(() => {
    if (!remotePushOutNotice) return;
    if (gameState.isAnimating || !humanControlsBlocked) {
      setRemotePushOutNotice(false);
    }
  }, [remotePushOutNotice, gameState.isAnimating, humanControlsBlocked]);
  
  // Draw function
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Session flight paint overlays ball positions without waiting on React state.
    const baseState = gameStateRef.current || gameState;
    let authorityInFlight = false;
    try {
      authorityInFlight = sessionRuntimeRef.current?.getLifecycle?.() === 'shot_in_flight';
    } catch {
      authorityInFlight = false;
    }
    // Drop stale flight overlay once the shot is no longer in authority — a leftover
    // flight ref was forcing isAnimating and hiding human aim lines after settle.
    if (!authorityInFlight && !baseState.isAnimating) {
      flightPaintRef.current = null;
      strokeActiveRef.current = false;
    }
    // Online remote: server settle can flip lifecycle before local rAF flight ends.
    // Keep painting flight frames while isAnimating / strokeActive even if lifecycle lagged.
    const flight = (authorityInFlight || Boolean(baseState.isAnimating) || strokeActiveRef.current)
      ? flightPaintRef.current
      : null;
    const hideAimChrome = Boolean(baseState.isAnimating)
      || authorityInFlight
      || strokeActiveRef.current
      || Boolean(flight);
    const gameState = flight
      ? {
        ...baseState,
        cueBall: flight.cueBall || baseState.cueBall,
        balls: flight.balls || baseState.balls,
        isAnimating: true
      }
      : {
        ...baseState,
        isAnimating: hideAimChrome
      };
    
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);

    // G2 Enhanced: Three.js owns table + balls only after WebGL is ready.
    // Until then keep Classic paint so the table never goes blank while three.js loads.
    const roomMarkers = roomActive ? (() => {
      const rings = [];
      const showTableMarks = !gameState.isAnimating;
      if (showTableMarks && highlightedPocket) {
        rings.push({ x: highlightedPocket.x, y: highlightedPocket.y, r: 25, color: 0xffee55, dashed: true });
      }
      if (showTableMarks && isOnePocket) {
        const ownId = targetPockets[gameState.currentPlayer];
        const ownPocket = ownId
          ? pocketPositions.find((pocket) => pocket.id === ownId) || null
          : null;
        if (ownPocket) rings.push({ x: ownPocket.x, y: ownPocket.y, r: 30, color: 0x5ae68c });
      }
      if (
        showTableMarks
        && (isPlay(gameState.gamePhase) || isBreak(gameState.gamePhase))
      ) {
        let highlightBall = null;
        if (callShot && calledBall != null) {
          highlightBall = gameState.balls.find(
            (ball) => ball.id === calledBall && ball.visible && !ball.pocketed
          ) || null;
        }
        if (!highlightBall && isRotation) {
          const live = (gameState.balls || []).filter(
            (ball) => ball.visible && !ball.pocketed && typeof ball.id === 'number'
          );
          highlightBall = live.length
            ? live.reduce((lowest, ball) => (ball.id < lowest.id ? ball : lowest))
            : null;
        }
        if (highlightBall) {
          rings.push({ x: highlightBall.x, y: highlightBall.y, r: BALL_RADIUS + 1.5, color: 0x33ff66 });
        }
        if (callShot && calledPocket) {
          const selectedPocket = pocketPositions.find((pocket) => pocket.id === calledPocket);
          if (selectedPocket) {
            rings.push({
              x: selectedPocket.callX,
              y: selectedPocket.callY,
              r: selectedPocket.callR,
              color: 0x33ff66
            });
          }
        }
      }
      if (
        showTableMarks
        && patternHelpOn
        && powerSuggestion?.nextBallId != null
        && isPlay(gameState.gamePhase)
      ) {
        const nextBall = (gameState.balls || []).find(
          (ball) => ball.id === powerSuggestion.nextBallId && ball.visible && !ball.pocketed
        );
        if (nextBall) {
          rings.push({ x: nextBall.x, y: nextBall.y, r: BALL_RADIUS + 3.2, color: 0x50dcff, dashed: true });
        }
      }
      if (showTableMarks && english !== 0 && gameState.cueBall.visible) {
        rings.push({
          x: gameState.cueBall.x,
          y: gameState.cueBall.y,
          r: BALL_RADIUS + 5,
          color: english > 0 ? 0x4caf50 : 0xf44336,
          dashed: true
        });
      }
      return {
        kitchen: showTableMarks && (isBreak(gameState.gamePhase) || gameState.scratchOccurred)
          ? { left: KITCHEN_LEFT, right: KITCHEN_RIGHT, top: KITCHEN_TOP, bottom: KITCHEN_BOTTOM }
          : null,
        rings
      };
    })() : null;
    if (roomActive) {
      roomViewRef.current?.sync({
        cueBall: gameState.cueBall,
        balls: gameState.balls,
        aimAngle,
        moving: Boolean(gameState.isAnimating),
        placing: Boolean(gameState.ballInHand),
        showGuides: false,
        trajectories: null,
        markers: roomMarkers,
        tip: roomTipFromEnglish(
          sideCueActive ? sideCueAimEnglish.english : english,
          sideCueActive ? sideCueAimEnglish.englishDirection : englishDirection
        )
      });
    } else if (roomChosen) {
      // Keep the overlay clear while the 3D room loads or shows a load error.
    } else if (enhancedActive) {
      enhancedViewRef.current?.sync({
        cueBall: gameState.cueBall,
        balls: gameState.balls
      });
    } else {
      // Draw table background
      if (tableImageCache.current) {
        ctx.drawImage(tableImageCache.current, 0, 0, TABLE_WIDTH, TABLE_HEIGHT);
      } else {
        paintTableLoadingPlaceholder(ctx, TABLE_WIDTH, TABLE_HEIGHT);
      }

      // Draw Front Range Pool League logo on table (matching simulation style)
      if (logoImageCache.current) {
        ctx.save();
        ctx.globalAlpha = 0.25; // Match simulation opacity

        // Position logo in center of table (30.5% width like simulation)
        const logoWidth = TABLE_WIDTH * 0.305;
        const logoHeight = logoWidth * (logoImageCache.current.height / logoImageCache.current.width);
        const logoX = (TABLE_WIDTH - logoWidth) / 2;
        const logoY = (TABLE_HEIGHT - logoHeight) / 2;

        // Add drop shadow effect like simulation
        ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
        ctx.shadowBlur = 4;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 1;

        ctx.drawImage(logoImageCache.current, logoX, logoY, logoWidth, logoHeight);
        ctx.restore();
      }
    }
    
    // Draw kitchen for break shots and One Pocket scratch ball-in-hand
    if (!roomChosen && (isBreak(gameState.gamePhase) || gameState.scratchOccurred) && !gameState.isAnimating) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 0, 0, 0.5)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 5]);
      
      // Draw kitchen boundary
      ctx.strokeRect(KITCHEN_LEFT, KITCHEN_TOP, KITCHEN_RIGHT - KITCHEN_LEFT, KITCHEN_BOTTOM - KITCHEN_TOP);
      
      // Add text label
      ctx.fillStyle = 'rgba(255, 0, 0, 0.8)';
      ctx.font = '12px Arial';
      ctx.fillText('KITCHEN', KITCHEN_LEFT + 10, KITCHEN_TOP + 20);
      
      ctx.restore();
    }
    

    
   // Do not draw overlay pocket circles; the table image already has pockets
   // (pocket visuals were removed to restore original pool table look)
    
    // Draw balls with enhanced visual effects
    const drawBall = (ball, imageSrc) => {
      if (!imageCache.current[imageSrc]) {
        const img = new Image();
        img.onload = () => {
          imageCache.current[imageSrc] = img;
          drawBall(ball, imageSrc);
        };
        img.src = imageSrc;
      } else {
        const img = imageCache.current[imageSrc];
        ctx.save();
        
        // Apply rotation transformation
        ctx.translate(ball.x, ball.y);
        ctx.rotate(ball.rotation || 0);
        
        // Add shadow for depth
        ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
        ctx.shadowBlur = 3;
        ctx.shadowOffsetX = 1;
        ctx.shadowOffsetY = 1;
        
        // Draw the ball with rotation
        ctx.beginPath();
        ctx.arc(0, 0, BALL_RADIUS, 0, 2 * Math.PI);
        ctx.clip();
        ctx.drawImage(img, -BALL_RADIUS, -BALL_RADIUS, BALL_SIZE, BALL_SIZE);
        
        // Add highlight for realism
        ctx.shadowColor = 'transparent';
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.beginPath();
        ctx.arc(-BALL_RADIUS * 0.3, -BALL_RADIUS * 0.3, BALL_RADIUS * 0.4, 0, 2 * Math.PI);
        ctx.fill();
        
        ctx.restore();
      }
    };
    
    // Draw other balls (Classic only — Enhanced renders meshes in Three.js)
    if (!enhancedActive && !roomChosen) {
      gameState.balls.forEach(ball => {
        if (ball.visible && !ball.pocketed) {
          drawBall(ball, ballImages[ball.id]);
        }
      });
    }

    // Ghost ball drawing completely removed
    
    // Draw simple aim line that follows mouse exactly - DISABLED
    if (false && showAimLine && !gameState.isAnimating) {
       const cueBall = gameState.cueBall;
      const currentAngle = aimAngle;
      

      
      // Draw simple aim line from cue ball in direction of mouse
          ctx.save();
      let lineColor = 'rgba(255, 255, 255, 0.95)'; // Bright white
      if (aimLocked) {
        lineColor = 'rgba(0, 255, 0, 0.95)'; // Bright green when locked
      }
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = aimLocked ? 4 : 3;
      ctx.setLineDash([]); // Solid line
      
      // Draw aim line from cue ball with length based on power
      const baseSpeed = power * MAX_SHOT_SPEED;
      const friction = FRICTION; // sync with the live shot
      const subSteps = 20;
      
      // Calculate how far the cue ball will travel before stopping
      let distance = 0;
      let currentSpeed = baseSpeed;
      let currentX = cueBall.x;
      let currentY = cueBall.y;
      
      // Simulate cue ball travel until it hits a ball or stops (including rail bounces)
      let travelAngle = aimAngle;
      while (currentSpeed > 0.03) {
        const stepDistance = currentSpeed / subSteps;
        distance += stepDistance;
        let nextX = currentX + Math.cos(travelAngle) * stepDistance;
        let nextY = currentY + Math.sin(travelAngle) * stepDistance;
        currentSpeed *= Math.pow(friction, 1 / subSteps);
        
        // Check for rail bounces
        let bounced = false;
        if (nextX < 30) {
          nextX = 30;
          travelAngle = Math.PI - travelAngle; // Reflect off left rail
          currentSpeed *= 0.85; // Rail absorbs some energy
          bounced = true;
        } else if (nextX > 570) {
          nextX = 570;
          travelAngle = Math.PI - travelAngle; // Reflect off right rail
          currentSpeed *= 0.85;
          bounced = true;
        }
        
        if (nextY < 24) {
          nextY = 24;
          travelAngle = -travelAngle; // Reflect off top rail
          currentSpeed *= 0.85;
          bounced = true;
        } else if (nextY > 270) {
          nextY = 270;
          travelAngle = -travelAngle; // Reflect off bottom rail
          currentSpeed *= 0.85;
          bounced = true;
        }
        
        currentX = nextX;
        currentY = nextY;
        
        // Stop if we hit a ball
        const hitBall = gameState.balls.find(ball => {
          if (!ball.visible || ball.pocketed) return false;
          const ballDist = Math.hypot(currentX - ball.x, currentY - ball.y);
          return ballDist < BALL_SIZE;
        });
        
        if (hitBall) {
          break;
        }
      }
      
      // Calculate end point based on travel distance
      const endX = currentX;
      const endY = currentY;
      
              ctx.beginPath();
      ctx.moveTo(cueBall.x, cueBall.y);
      ctx.lineTo(endX, endY);
      ctx.stroke();
              ctx.restore();
            }
            
    // Draw multi-ball trajectory predictions (separate from aim line)
    obviousAimRef.current = null;
    aimedBallRef.current = null;
    aimedPocketRef.current = null;
    const computerAimLive = !(vsComputer && Number(gameState.currentPlayer) === 2)
      || computerAimReady;
    const paintAimChrome = showAimLine
      && computerAimLive
      && !gameState.isAnimating
      && !strokeActiveRef.current;
    if (paintAimChrome) {
      // Use current cue ball position, but ensure it's within table boundaries
      const currentCueBall = {
        x: Math.max(30, Math.min(570, gameState.cueBall.x)),
        y: Math.max(24, Math.min(270, gameState.cueBall.y))
      };
      const currentAngle = aimAngle;
      
      // Debug: Log the positions being used (commented out to reduce console clutter)
      // console.log(`Trajectory - Mouse angle: ${currentAngle} | Cue ball: ${currentCueBall.x}, ${currentCueBall.y} | Game state cue ball: ${gameState.cueBall.x}, ${gameState.cueBall.y}`);
       
       // Calculate initial velocity based on power and English.
      // Side Cue draws at the suggested pace (Try N%). The pull still sets the real shot.
      const suggestedPace = Number(powerSuggestion?.power);
      const aimPower = sideCueActive
        ? (suggestedPace > 0 ? suggestedPace : SIDE_CUE_AIM_PREVIEW_POWER)
        : power;
      const aimEngAmount = sideCueActive ? sideCueAimEnglish.english : english;
      const aimEngDir = sideCueActive ? sideCueAimEnglish.englishDirection : englishDirection;
      const baseSpeed = aimPower * MAX_SHOT_SPEED;
      const startVx = Math.cos(currentAngle) * baseSpeed;
      const startVy = Math.sin(currentAngle) * baseSpeed;
      const aimEnglish = englishFromControl(aimEngAmount, aimEngDir);
      const allTrajectories = predictAllBallTrajectories(startVx, startVy, currentCueBall, {
        ignoreCuePocket: true,
        spinFollow: aimEnglish.follow,
        spinSide: aimEnglish.side
      });
      kickRailsBeforeObjectRef.current = Number(allTrajectories.cueRailsBeforeObject) || 0;
      aimTrajectoriesRef.current = allTrajectories;
      if (roomActive) {
        const predicted = aimLocked ? predictedContactFromTrajectories(allTrajectories) : null;
        const aimMarkers = predicted
          ? {
            ...(roomMarkers || { kitchen: null, rings: [] }),
            rings: [
              ...((roomMarkers && roomMarkers.rings) || []),
              { x: predicted.x, y: predicted.y, r: BALL_RADIUS, color: 0x33ff66, dashed: true }
            ]
          }
          : roomMarkers;
        roomViewRef.current?.sync({
          cueBall: gameState.cueBall,
          balls: gameState.balls,
          aimAngle,
          moving: Boolean(gameState.isAnimating),
          placing: Boolean(gameState.ballInHand),
          showGuides: true,
          trajectories: allTrajectories,
          markers: aimMarkers,
          guidePaint: {
            breaking: isBreak(gameState.gamePhase),
            calledBall,
            ownPocket: isOnePocket
              ? pocketPositions.find((pocket) => pocket.id === targetPockets[gameState.currentPlayer]) || null
              : null,
            pockets: pocketPositions
          },
          tip: roomTipFromEnglish(aimEngAmount, aimEngDir)
        });
      }
      obviousAimRef.current = allTrajectories.obvious || null;
      aimedBallRef.current = allTrajectories.firstObjectId ?? null;
      if (allTrajectories.firstObjectId != null) {
        const objectPath = allTrajectories[allTrajectories.firstObjectId];
        const end = objectPath?.points?.[objectPath.points.length - 1];
        if (end) {
          let nearest = null;
          let nearestDist = BALL_SIZE * 3.5;
          pocketPositions.forEach((pocket) => {
            const dist = Math.hypot(end.x - pocket.x, end.y - pocket.y);
            if (dist < nearestDist) {
              nearestDist = dist;
              nearest = pocket.id;
            }
          });
          aimedPocketRef.current = nearest;
        }
      }
      
      // Debug: Log positions to check for discrepancies
      if (allTrajectories['cue'] && allTrajectories['cue'].points.length > 1) {
        const firstCollision = allTrajectories['cue'].points.find(p => p.collision);
        if (firstCollision) {
          debugLog('Trajectory collision at:', firstCollision.x.toFixed(2), firstCollision.y.toFixed(2));
          const lowestBall = gameState.balls.find(ball => ball.visible && !ball.pocketed && ball.id === 1);
          if (lowestBall) {
            debugLog('Actual ball 1 position:', lowestBall.x.toFixed(2), lowestBall.y.toFixed(2));
          }
        }
      }
       
      const ownPocketId = isOnePocket ? targetPockets[gameState.currentPlayer] : null;
      if (!roomChosen) paintAimTrajectories(ctx, allTrajectories, {
        aimLocked,
        breaking: isBreak(gameState.gamePhase),
        calledBall,
        ownPocket: ownPocketId
          ? pocketPositions.find((pocket) => pocket.id === ownPocketId) || null
          : null,
        pockets: pocketPositions,
        angle: currentAngle,
        fallbackLength: computeFallbackAimLength(aimPower)
      });
     }
      
      // Note: the cue aim line is drawn via the cue trajectory above.
      // We no longer force a global top-layer line to avoid doubling/mismatch.
          
     // Removed static aim line - using dynamic trajectory prediction instead

    // Ghost ball (contact ring) — aiming only. Never during a stroke.
    if (!roomChosen && paintAimChrome && aimLocked && gameState.cueBall.visible) {
      const cue = gameState.cueBall;
      const dirX = Math.cos(aimAngle);
      const dirY = Math.sin(aimAngle);
      let ghost = null;
      let bestT = Infinity;
      gameState.balls.forEach((ball) => {
        if (!ball.visible || ball.pocketed) return;
        const along = (ball.x - cue.x) * dirX + (ball.y - cue.y) * dirY;
        if (along <= 0) return;
        const miss = Math.hypot(ball.x - (cue.x + dirX * along), ball.y - (cue.y + dirY * along));
        const reach = BALL_RADIUS * 2;
        if (miss > reach) return;
        const hitT = along - Math.sqrt((reach * reach) - (miss * miss));
        if (hitT > BALL_RADIUS && hitT < bestT) {
          bestT = hitT;
          ghost = { x: cue.x + dirX * hitT, y: cue.y + dirY * hitT };
        }
      });
      if (ghost) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(ghost.x, ghost.y, BALL_RADIUS, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(0, 255, 0, 0.9)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 3]);
        ctx.stroke();
        ctx.restore();
      }
    }
    // Draw highlighted pocket (aim / call)
    if (!roomChosen && highlightedPocket && !gameState.isAnimating) {
          ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 0, 0.8)';
      ctx.lineWidth = 3;
      ctx.setLineDash([5, 5]);
          
      // Draw highlighted pocket outline
            ctx.beginPath();
      ctx.arc(highlightedPocket.x, highlightedPocket.y, 25, 0, 2 * Math.PI);
               ctx.stroke();
      
          ctx.restore();
        }

    // One Pocket: highlight the current shooter's scoring pocket
    if (!roomChosen && isOnePocket && !gameState.isAnimating) {
      const ownId = targetPockets[gameState.currentPlayer];
      const ownPocket = ownId
        ? pocketPositions.find((pocket) => pocket.id === ownId)
        : null;
      if (ownPocket) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(ownPocket.x, ownPocket.y, 30, 0, 2 * Math.PI);
        ctx.fillStyle = 'rgba(70, 190, 110, 0.2)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(90, 230, 140, 0.95)';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([]);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(ownPocket.x, ownPocket.y, 20, 0, 2 * Math.PI);
        ctx.strokeStyle = 'rgba(200, 255, 210, 0.75)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }
    }

    // Draw pocket drop-radius ring (nearest pocket only) that matches real physics
    if (!roomChosen && !gameState.isAnimating) {
      const FELT_LEFT = 30.0;
      const FELT_RIGHT = 570.77;
      const FELT_TOP = 24.5;
      const FELT_BOTTOM = 270.18;
      const midX = (FELT_LEFT + FELT_RIGHT) / 2;
      const pockets = [
        { x: FELT_LEFT, y: FELT_TOP, margin: BALL_SIZE * CORNER_MARGIN_FACTOR },
        { x: FELT_RIGHT, y: FELT_TOP, margin: BALL_SIZE * CORNER_MARGIN_FACTOR },
        { x: FELT_LEFT, y: FELT_BOTTOM, margin: BALL_SIZE * CORNER_MARGIN_FACTOR },
        { x: FELT_RIGHT, y: FELT_BOTTOM, margin: BALL_SIZE * CORNER_MARGIN_FACTOR },
        { x: midX, y: FELT_TOP, margin: BALL_SIZE * SIDE_MARGIN_FACTOR },
        { x: midX, y: FELT_BOTTOM, margin: BALL_SIZE * SIDE_MARGIN_FACTOR }
      ];

      // Aim point 100px along current angle from cue ball
      const aimX = gameState.cueBall.x + Math.cos(aimAngle) * 100;
      const aimY = gameState.cueBall.y + Math.sin(aimAngle) * 100;

      // Find nearest pocket to aim point
      let nearest = null;
      let minDist = Infinity;
      pockets.forEach(p => {
        const d = Math.hypot(aimX - p.x, aimY - p.y);
        if (d < minDist) {
          minDist = d;
          nearest = p;
        }
      });

      if (nearest && minDist < 120) { // proximity gate
        const dropRadius = nearest.margin + POCKET_DROP_FUDGE; // physics threshold
         ctx.save();
        ctx.strokeStyle = 'rgba(0, 255, 0, 0.18)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([]); // solid ring for clarity
         ctx.beginPath();
        ctx.arc(nearest.x, nearest.y, dropRadius, 0, 2 * Math.PI);
        ctx.stroke();

        // subtle center dot
        ctx.fillStyle = 'rgba(0, 255, 0, 0.15)';
        ctx.beginPath();
        ctx.arc(nearest.x, nearest.y, 2, 0, 2 * Math.PI);
         ctx.fill();
                   ctx.restore();
        }
    }

    // Object / call highlight on the 2D overlay (Classic + Enhanced).
    // 9/10-Ball: lowest ball (must hit first). Call-shot games: called ball + pocket.
    if (
      !roomChosen
      && !gameState.isAnimating
      && (isPlay(gameState.gamePhase) || isBreak(gameState.gamePhase))
    ) {
      let highlightBall = null;
      if (callShot && calledBall != null) {
        highlightBall = gameState.balls.find(
          (ball) => ball.id === calledBall && ball.visible && !ball.pocketed
        ) || null;
      }
      // 9-Ball (and 10-Ball before a call is set): same green ring as a called ball.
      if (!highlightBall && isRotation) {
        const live = (gameState.balls || []).filter(
          (ball) => ball.visible && !ball.pocketed && typeof ball.id === 'number'
        );
        highlightBall = live.length
          ? live.reduce((lowest, ball) => (ball.id < lowest.id ? ball : lowest))
          : null;
      }
      if (highlightBall || (callShot && calledPocket)) {
        ctx.save();
        ctx.strokeStyle = 'rgba(0, 255, 0, 0.9)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([]);
        if (highlightBall && Number.isFinite(highlightBall.x) && Number.isFinite(highlightBall.y)) {
          ctx.beginPath();
          ctx.arc(highlightBall.x, highlightBall.y, BALL_RADIUS + 1.5, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (callShot && calledPocket) {
          const selectedPocket = pocketPositions.find((pocket) => pocket.id === calledPocket);
          if (selectedPocket) {
            ctx.beginPath();
            ctx.arc(selectedPocket.callX, selectedPocket.callY, selectedPocket.callR, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    // Pattern help: cyan ring on the suggested next ball.
    if (
      !roomChosen
      && patternHelpOn
      && powerSuggestion?.nextBallId != null
      && !gameState.isAnimating
      && isPlay(gameState.gamePhase)
    ) {
      const nextBall = (gameState.balls || []).find(
        (ball) => ball.id === powerSuggestion.nextBallId && ball.visible && !ball.pocketed
      );
      if (nextBall && Number.isFinite(nextBall.x) && Number.isFinite(nextBall.y)) {
        ctx.save();
        ctx.strokeStyle = 'rgba(80, 220, 255, 0.95)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(nextBall.x, nextBall.y, BALL_RADIUS + 3.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
      
      // Draw cue stick on 2D overlay (Classic + Enhanced).
      if (!roomChosen && paintAimChrome && gameState.cueBall.visible) {
        drawCueStick(ctx, gameState.cueBall, aimAngle, aimLocked);
      }
      if (gameState.cueBall.visible) {
        const ball = gameState.cueBall;
        // Classic: measles cue on canvas. Enhanced: Three.js mesh owns the cue ball.
        if (!enhancedActive && !roomChosen) {
          drawMeaslesCueBall(ctx, ball, BALL_RADIUS);
        }

        // Draw English indicator if spin is applied
        if (!roomChosen && english !== 0 && !gameState.isAnimating) {
          ctx.save();
          ctx.strokeStyle = english > 0 ? 'rgba(76, 175, 80, 0.8)' : 'rgba(244, 67, 54, 0.8)';
          ctx.lineWidth = 3;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.arc(ball.x, ball.y, BALL_RADIUS + 5, 0, 2 * Math.PI);
          ctx.stroke();

          ctx.strokeStyle = english > 0 ? 'rgba(76, 175, 80, 0.9)' : 'rgba(244, 67, 54, 0.9)';
          ctx.lineWidth = 2;
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(ball.x, ball.y);
          ctx.lineTo(
            ball.x + Math.cos(englishDirection * Math.PI / 180) * (BALL_RADIUS + 10),
            ball.y + Math.sin(englishDirection * Math.PI / 180) * (BALL_RADIUS + 10)
          );
          ctx.stroke();
          ctx.restore();
        }
      }
      
      // Ensure globalAlpha is reset to full opacity at the end of drawing
      ctx.globalAlpha = 1.0;
     }, [gameState, showAimLine, aimAngle, ballImages, power, highlightedPocket, aimLocked, predictAllBallTrajectories, calledBall, calledPocket, callShot, pocketPositions, pushOutAvailable, isPushOut, getLowestNumberedBall, isRotation, isOnePocket, targetPockets, enhancedActive, roomActive, roomChosen, classicChosen, english, englishDirection, vsComputer, computerAimReady, sideCueActive, sideCueAimEnglish, safetyIntent, isStraightPool, patternHelpOn]);

  drawRef.current = draw;
  
  // Redraw whenever the draw closure changes (includes full gameState for session
  // projection updates). Flight frames also paint via drawRef; draw() clears a
  // stale flight overlay so aim chrome can return after settle.
  useEffect(() => {
    draw();
    return undefined;
  }, [draw]);

  // 9-Ball / One Pocket: never keep call chrome around.
  useEffect(() => {
    if (callShot) return;
    if (calledBall != null || calledPocket != null || callCleared) {
      pocketLockRef.current = false;
      ballLockRef.current = false;
      holdEmptyCallRef.current = false;
      setCalledBall(null);
      setCalledPocket(null);
      setCallCleared(false);
      setObviousCall(false);
    }
  }, [callShot, calledBall, calledPocket, callCleared]);

  useEffect(() => {
    if (!callActive() || gameState.isAnimating || !isPlay(gameState.gamePhase) || isPushOut) return;
    if (humanControlsBlocked) return;
    // Freeze call while a meter is open — clearing pocket here aborted Strike.
    if (meterOpen) return;
    // Cleared call stays empty until the player chooses again.
    if (callCleared) return;
    // Aim-lock call sync for 8-Ball / Straight Pool.
    if (isEight) {
      if (aimLocked) confirmEightCallFromAim();
      return;
    }
    if (isStraightPool) {
      if (aimLocked) confirmStraightCallFromAim();
      return;
    }
    // 10-Ball only past here (callShot rotation) — never 9-Ball.
    if (!isTenBallCall) return;
    ensureTenBallCalledBall();
    if (!calledPocket && pocketLockRef.current && !holdEmptyCallRef.current) {
      pocketLockRef.current = false;
    }
    if (holdEmptyCallRef.current) return;
    if (pocketLockRef.current) return;
    const obvious = obviousAimRef.current;
    // Rotation: obvious straight-in is on the lowest ball only.
    const targetId = getLowestNumberedBall()?.id;
    const straightIn = Boolean(
      obvious
      && obvious.pocketId
      && targetId
      && Number(obvious.ballId) === Number(targetId)
      && (!calledBall || Number(calledBall) === Number(targetId))
    );
    if (straightIn) {
      if (calledBall !== targetId) setCalledBall(targetId);
      setCalledPocket((current) => (current === obvious.pocketId ? current : obvious.pocketId));
      setObviousCall(true);
      return;
    }
    setObviousCall(false);
    setCalledPocket((current) => (current == null ? current : null));
  }, [
    callActive,
    isTenBallCall,
    gameState.isAnimating,
    gameState.gamePhase,
    gameState.currentPlayer,
    gameState.balls,
    isPushOut,
    vsComputer,
    aimAngle,
    power,
    english,
    englishDirection,
    calledBall,
    calledPocket,
    callCleared,
    getLowestNumberedBall,
    ensureTenBallCalledBall,
    isEight,
    isStraightPool,
    aimLocked,
    confirmEightCallFromAim,
    confirmStraightCallFromAim,
    meterOpen
  ]);
  
  const [tableReady, setTableReady] = useState(Boolean(tableImageCache.current));
  const [tableReveal, setTableReveal] = useState(Boolean(tableImageCache.current));

  // Load table image
  useEffect(() => {
    let cancelled = false;
    let revealTimer = 0;
    if (tableImageCache.current) {
      setTableReady(true);
      setTableReveal(true);
      return undefined;
    }
    const tableImg = new Image();
    const finish = () => {
      if (cancelled) return;
      tableImageCache.current = tableImg;
      setTableReady(true);
      draw();
      // Match .tableLoadingFade duration so the veil eases out before unmount.
      revealTimer = window.setTimeout(() => {
        if (!cancelled) setTableReveal(true);
      }, 480);
    };
    tableImg.onload = () => {
      if (typeof tableImg.decode === 'function') {
        tableImg.decode().then(finish).catch(finish);
      } else {
        finish();
      }
    };
    tableImg.onerror = () => {
      if (cancelled) return;
      setTableReady(true);
      setTableReveal(true);
      draw();
    };
    tableImg.src = predatorTable;
    return () => {
      cancelled = true;
      if (revealTimer) window.clearTimeout(revealTimer);
    };
  }, [draw]);
  
  // Load logo image
  useEffect(() => {
    const logoImg = new Image();
    logoImg.onload = () => {
      logoImageCache.current = logoImg;
      draw();
    };
    logoImg.src = frbcaplLogo;
  }, [draw]);
  
  // English control drag handlers for UI button
  const [isDraggingEnglish, setIsDraggingEnglish] = useState(false);
  const spinBallRef = useRef(null);
  const englishRef = useRef(english);
  const englishDirectionRef = useRef(englishDirection);
  englishRef.current = english;
  englishDirectionRef.current = englishDirection;

  const applyEnglishOffset = useCallback((offsetX, offsetY) => {
    const distance = Math.sqrt(offsetX * offsetX + offsetY * offsetY);
    if (distance < 0.02) {
      setEnglish(0);
      setEnglishDirection(0);
      return;
    }
    const intensity = Math.min(distance, 1);
    const degrees = (Math.atan2(offsetY, offsetX) * 180 / Math.PI + 360) % 360;
    setEnglish(intensity);
    setEnglishDirection(degrees);
  }, []);
  
  const applyEnglishFromPointer = useCallback((event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const relX = (event.clientX - rect.left) / rect.width;
    const relY = (event.clientY - rect.top) / rect.height;
    const distance = Math.sqrt((relX - 0.5) ** 2 + (relY - 0.5) ** 2);
    const clampedDistance = Math.min(distance, 0.4);
    const intensity = Math.min(clampedDistance / 0.4, 1);
    const angle = Math.atan2(relY - 0.5, relX - 0.5);
    const degrees = (angle * 180 / Math.PI + 360) % 360;
    setEnglish(intensity);
    setEnglishDirection(degrees);
  }, []);

  const handleEnglishMouseDown = useCallback((event) => {
    event.preventDefault();
    setIsDraggingEnglish(true);
    applyEnglishFromPointer(event);
  }, [applyEnglishFromPointer]);

  const handleEnglishMouseMove = useCallback((event) => {
    if (!isDraggingEnglish) return;
    applyEnglishFromPointer(event);
  }, [isDraggingEnglish, applyEnglishFromPointer]);
  
  const handleEnglishMouseUp = useCallback(() => {
    setIsDraggingEnglish(false);
  }, []);

  // Mouse wheel / trackpad: fine-nudge the tip (Y = follow/draw, X = side english).
  useEffect(() => {
    const el = spinBallRef.current;
    if (!el) return undefined;
    const onWheel = (event) => {
      if (humanControlsBlocked) return;
      if (gameState.isAnimating || meterOpen || sessionOver || playAgainOpen || awaitingPlayAgain) return;
      event.preventDefault();
      event.stopPropagation();
      const amount = englishRef.current || 0;
      const degrees = englishDirectionRef.current || 0;
      const rad = degrees * Math.PI / 180;
      let x = Math.cos(rad) * amount;
      let y = Math.sin(rad) * amount;
      // Pixel deltas → small tip moves; shift = finer.
      const scale = event.shiftKey ? 0.00035 : 0.0009;
      const rawX = Number(event.deltaX) || 0;
      const rawY = Number(event.deltaY) || 0;
      // Dominate axis so a vertical mouse wheel does not jitter sideways.
      if (Math.abs(rawY) >= Math.abs(rawX)) {
        y += rawY * scale;
      } else {
        x += rawX * scale;
      }
      applyEnglishOffset(x, y);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [
    applyEnglishOffset,
    vsComputer,
    gameState.currentPlayer,
    gameState.isAnimating,
    meterOpen,
    sessionOver,
    playAgainOpen,
    awaitingPlayAgain
  ]);
  
  // Helper function to determine spin color based on direction
  const getSpinColor = useCallback((direction) => {
    // Convert direction to degrees and normalize
    const degrees = direction % 360;
    
    // Top spin: 247.5-292.5 degrees (green)
    if (degrees >= 247.5 && degrees <= 292.5) {
      return '#4CAF50';
    }
    // Back spin: 67.5-112.5 degrees (red)
    else if (degrees >= 67.5 && degrees <= 112.5) {
      return '#F44336';
    }
    // Left spin: 157.5-202.5 degrees (purple)
    else if (degrees >= 157.5 && degrees <= 202.5) {
      return '#9C27B0';
    }
    // Right spin: 337.5-22.5 degrees (orange)
    else if (degrees >= 337.5 || degrees <= 22.5) {
      return '#FF9800';
    }
    // Top-Right spin: 292.5-337.5 degrees (teal)
    else if (degrees > 292.5 && degrees < 337.5) {
      return '#00BCD4';
    }
    // Top-Left spin: 202.5-247.5 degrees (lime)
    else if (degrees > 202.5 && degrees < 247.5) {
      return '#CDDC39';
    }
    // Bottom-Right spin: 22.5-67.5 degrees (pink)
    else if (degrees > 22.5 && degrees < 67.5) {
      return '#E91E63';
    }
    // Bottom-Left spin: 112.5-157.5 degrees (amber)
    else {
      return '#FFC107';
    }
  }, []);
  
  // Helper function to get spin type text
  const getSpinType = useCallback((direction) => {
    const degrees = direction % 360;
    
    if (degrees >= 247.5 && degrees <= 292.5) {
      return 'Top Spin';
    } else if (degrees >= 67.5 && degrees <= 112.5) {
      return 'Back Spin';
    } else if (degrees >= 157.5 && degrees <= 202.5) {
      return 'Left Spin';
    } else if (degrees >= 337.5 || degrees <= 22.5) {
      return 'Right Spin';
    } else if (degrees > 292.5 && degrees < 337.5) {
      return 'Top-Right Spin';
    } else if (degrees > 202.5 && degrees < 247.5) {
      return 'Top-Left Spin';
    } else if (degrees > 22.5 && degrees < 67.5) {
      return 'Bottom-Right Spin';
    } else {
      return 'Bottom-Left Spin';
    }
  }, []);

  const setPowerFromPointer = (event) => {
    if (humanControlsBlocked) return;
    const bars = event.currentTarget.querySelectorAll('[data-from-bottom]');
    const y = event.clientY;
    let closest = 0;
    let closestDist = Infinity;
    bars.forEach((bar) => {
      const rect = bar.getBoundingClientRect();
      const mid = (rect.top + rect.bottom) / 2;
      const dist = Math.abs(y - mid);
      if (dist < closestDist) {
        closestDist = dist;
        closest = Number(bar.dataset.fromBottom);
      }
    });
    setPower((closest + 1) / POWER_BAR_COUNT);
  };

  const powerTrackRef = useRef(null);
  // Mouse wheel / trackpad on the Power ladder: scroll up = harder, down = softer.
  useEffect(() => {
    const el = powerTrackRef.current;
    if (!el) return undefined;
    const onWheel = (event) => {
      if (humanControlsBlocked) return;
      if (gameState.isAnimating || meterOpen || sessionOver || playAgainOpen || awaitingPlayAgain) return;
      event.preventDefault();
      event.stopPropagation();
      const rawY = Number(event.deltaY) || 0;
      if (!rawY) return;
      // One notch ≈ one bar; Shift ≈ half bar. Invert so wheel-up raises power.
      const step = (event.shiftKey ? 0.5 : 1) / POWER_BAR_COUNT;
      const dir = rawY < 0 ? 1 : -1;
      setPower((prev) => Math.max(1 / POWER_BAR_COUNT, Math.min(1, (Number(prev) || 0) + dir * step)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [
    humanControlsBlocked,
    gameState.isAnimating,
    meterOpen,
    sessionOver,
    playAgainOpen,
    awaitingPlayAgain
  ]);

  const [matchMenuOpen, setMatchMenuOpen] = useState(false);
  const [pauseConfirmOpen, setPauseConfirmOpen] = useState(false);
  const matchMenuRef = useRef(null);
  useEffect(() => {
    if (!matchMenuOpen) return undefined;
    const close = (event) => {
      if (matchMenuRef.current?.contains(event.target)) return;
      setMatchMenuOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setMatchMenuOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [matchMenuOpen]);

  const startFreshRack = (options = false) => {
    const opts = typeof options === 'boolean'
      ? { clearScores: options, requestFlip: options }
      : {
        clearScores: !!options.clearScores,
        requestFlip: !!options.requestFlip,
        breakerSeat: options.breakerSeat
      };
    setSettlementFault(null);
    setPlayAgainOpen(false);
    setAwaitingPlayAgain(false);
    setPauseConfirmOpen(false);
    setSessionOver(false);
    setLastWinReason(null);
    if (playAgainTimer.current) {
      clearTimeout(playAgainTimer.current);
      playAgainTimer.current = null;
    }
    setMatchMenuOpen(false);
    gameOverRef.current = false;
    rackWinRecordedRef.current = false;
    setComputerArmed(false);
    computerBusy.current = false;
    if (opts.clearScores) {
      authoritativeWinsRef.current = { 1: 0, 2: 0 };
      if (onRestartMatch) onRestartMatch();
      else {
        const cleared = { 1: 0, 2: 0 };
        localScoresRef.current = cleared;
        setLocalScores(cleared);
      }
    }
    // Prefer explicit seat (break-rule rematch). Else: clearScores → opening seat;
    // reset-game keeps the same breaker; flip path remounts after the coin toss.
    const explicit = Number(opts.breakerSeat);
    const breaker = (explicit === 1 || explicit === 2)
      ? explicit
      : opts.clearScores
        ? (initialBreaker === 2 ? 2 : 1)
        : lastBreakerRef.current;
    lastBreakerRef.current = breaker;

    const syncHostFromSessionRack = (runtime) => {
      try {
        const snap = runtime?.getSnapshot?.();
        if (!snap?.table || !snap?.rules) return;
        const seat = Number(snap.rules.shooter) === 2 ? 2 : 1;
        setGameState((prev) => ({
          ...prev,
          balls: Array.isArray(snap.table.balls) ? snap.table.balls.map((b) => ({ ...b })) : prev.balls,
          cueBall: {
            ...(prev.cueBall || {}),
            ...(snap.table.cueBall || {}),
            vx: 0,
            vy: 0,
            visible: snap.table.cueBall?.visible !== false,
            isMoving: false
          },
          isAnimating: false,
          currentPlayer: seat,
          gamePhase: snap.rules.phase === 'play' ? 'play' : 'break',
          ballInHand: Boolean(snap.table.cueBall?.ballInHand),
          scratchOccurred: false
        }));
      } catch { /* isolate */ }
    };

    // Session owns the table — host-only initializeBalls() is overwritten by projections.
    if (sessionMode) {
      const runtime = sessionRuntimeRef.current;
      try { runtime?.ai?.cancelPending?.(); } catch { /* isolate */ }
      flightPaintRef.current = null;
      setComputerArmed(false);
      computerBusy.current = false;
      // Play-again with coin flip: do NOT START_MATCH yet. A provisional rack arms the
      // computer under the flip overlay; finishFlip remounts with the chosen breaker.
      if (opts.requestFlip && onRequestFirstBreak) {
        // Leave lifecycle at MATCH_COMPLETE / GAME_COMPLETE so canAiAct stays false.
      } else {
        const rematch = runtime?.bridge?.requestPlayAgainNextGame?.({ breakerSeat: breaker })
          || runtime?.bridge?.applyCoinFlipBreaker?.(breaker);
        const restarted = rematch?.ok
          ? rematch
          : runtime?.bridge?.requestLocalRestart?.({
            resetScores: opts.clearScores,
            breakerSeat: breaker,
            reason: opts.clearScores ? 'reset-match' : 'reset-game'
          });
        if (!restarted?.ok) {
          // eslint-disable-next-line no-console
          console.warn('[play-pool] Reset game / local restart failed', restarted);
          window.alert('Could not re-rack the table. Try Reset match, or leave and start a new game.');
          return;
        }
        syncHostFromSessionRack(runtime);
      }
    } else if (!(opts.requestFlip && onRequestFirstBreak)) {
      if (isRulesDriven) {
        rulesStateRef.current = getDisciplineRules(rulesDisciplineId).createInitialState({
          shooter: breaker,
          phase: 'break'
        });
      }
      setGameState((prev) => ({
        ...prev,
        balls: initializeBalls(),
        cueBall: {
          x: 100,
          y: 150,
          originalX: 100,
          originalY: 150,
          vx: 0,
          vy: 0,
          visible: true,
          isMoving: false,
          rotation: 0,
          spinSpeed: 0
        },
        isAnimating: false,
        gamePhase: 'break',
        ballInHand: false,
        scratchOccurred: false,
        currentPlayer: breaker
      }));
    }
    setShowAimLine(true);
    setIsDraggingCueBall(false);
    setTurnCue((cue) => cue + 1);
    setHighlightedPocket(null);
    setAimLocked(false);
    setPowerMeterOpen(false);
    setTimingMeterOpen(false);
    pendingPowerOffsetRef.current = 0;
    holdEmptyCallRef.current = false;
    setCallCleared(false);
    setCalledBall(null);
    setCalledPocket(null);
    resetStrokeControls();
    setPushOutAvailable(false);
    setFirstShotAfterBreak(false);
    setIsPushOut(false);
    pushOutPendingRef.current = false;
    setPushOutResult(null);
    setShowPushOutDecision(false);
    setShowIllegalBreakOption(false);
    setShowOpeningBreakViolation(false);
    setShowDeliberateFoulChoice(false);
    setLowestNumberedBall(null);
    setConsecutiveFouls({ 1: 0, 2: 0 });
    threeFoulWarnedRef.current = { 1: false, 2: false };
    setFoulType(null);
    clearFoulNotice();
    setFoulHandled(false);
    setShotProcessed(false);
    setShotPlayer(null);
    setPlayerGroups({ 1: null, 2: null });
    playerGroupsRef.current = { 1: null, 2: null };
    if (isOnePocket) {
      resetOnePocketRackStats();
      targetPocketsRef.current = { 1: null, 2: null };
      setTargetPockets({ 1: null, 2: null });
      setShowPocketChoice(true);
    }
    breakCushionBallsRef.current = new Set();
    cueRailBeforeContactRef.current = false;
    contactMadeRef.current = false;
    gameOverRef.current = false;
    rackWinRecordedRef.current = false;
    setObjectBallsHitCushions(0);
    setIllegallyPocketedBalls([]);
    setShowIllegalPocketOption(false);
    if (window.tipManager && window.tipManager.resetTips) {
      window.tipManager.resetTips();
    }
    // Coin flip remounts with the new breaker after the table is already re-racked.
    if (opts.requestFlip && onRequestFirstBreak) {
      onRequestFirstBreak();
    }
  };

  const answerPlayAgain = (votes) => {
    // Online rematch is server-driven (rematch.accepted / rematch.declined).
    if (onlineRemoteActive) return;
    setPlayAgainOpen(false);
    setAwaitingPlayAgain(false);
    const next = nextGameAfterVotes({ votes, vsComputer, names: playerNames });
    if (!next.play) {
      // Keep the finished rack locked — do not revive call/shoot UI.
      // Declining ends the session: never leave a completed single as "saved match".
      try {
        clearActiveMatchSaveForSession(sessionRuntimeRef.current?.getSnapshot?.());
      } catch { /* isolate */ }
      try {
        const formatType = (matchRef.current?.type || match?.type || 'single');
        playMonitorRef.current?.endSession?.(
          formatType === 'single' ? 'completed' : 'decline'
        );
      } catch { /* isolate monitor */ }
      clearFoulNotice();
      gameOverRef.current = true;
      rackWinRecordedRef.current = true;
      setComputerArmed(false);
      computerBusy.current = false;
      setSessionOver(true);
      return;
    }
    gameOverRef.current = false;
    rackWinRecordedRef.current = false;
    if (next.vsComputer !== vsComputer || next.names[1] !== (playerNames[1] || '')) {
      if (onContinue) onContinue({ names: next.names, vsComputer: next.vsComputer });
      else {
        setLocalNames(next.names);
        setLocalVsComputer(next.vsComputer);
      }
      setComputerArmed(false);
      computerBusy.current = false;
    }
    const singleSession = (match?.type || 'single') === 'single';
    // Single-game session: use setup break rule (winner / loser / alternate), not coin flip.
    // Race/best-of rematch after a clinch still flips for a fresh match.
    if (singleSession) {
      const format = matchRef.current || match || DEFAULT_MATCH;
      const winner = (lastRackWinner === 1 || lastRackWinner === 2)
        ? lastRackWinner
        : null;
      const rule = format.breakRule || 'alternate';
      const effectiveRule = (winner == null && (rule === 'winner' || rule === 'loser'))
        ? 'alternate'
        : rule;
      const breaker = nextBreaker({
        breakRule: effectiveRule,
        lastBreaker: lastBreakerRef.current,
        winner: winner ?? 1
      });
      startFreshRack({
        clearScores: false,
        requestFlip: false,
        breakerSeat: breaker
      });
      return;
    }
    startFreshRack({
      clearScores: true,
      requestFlip: true
    });
  };

  const sendOnlineRematchVote = useCallback((seat, yes) => {
    if (!onlineRemoteActive || !onlineRemote?.client) return;
    try {
      onlineRemote.client.send({
        type: 'rematch.vote',
        yes: Boolean(yes),
        seat: Number(seat) === 2 ? 2 : 1
      });
    } catch (err) {
      offerTableTip(
        'rematch-vote-failed',
        `Could not send rematch vote (${err?.message || 'error'}).`,
        { repeat: true }
      );
    }
  }, [onlineRemoteActive, onlineRemote?.client, offerTableTip]);

  // Race/best-of can be decided; single-game mode keeps a running session score.
  const matchDecided = (match?.type || 'single') === 'single' ? null : leadingWinner(scores, match);
  const gameTypeLabel = rules.id === GAME_STRAIGHT
    ? 'Straight Pool'
    : (rules.label || 'Pool');
  const boardLabel = (match?.type || 'single') === 'single'
    ? (onlineRemoteActive ? 'Online' : (vsComputer ? 'vs Computer' : 'Local'))
    : matchLabel(match);
  const computerTurn = vsComputer && gameState.currentPlayer === 2;
  // Online: only the pending.toPlayer seat may act on decision cards (accept/return, etc.).
  const waitingOnOpponentDecision = onlineRemoteActive
    && myOnlineSeat != null
    && (pendingDecisionToPlayer === 1 || pendingDecisionToPlayer === 2)
    && Number(pendingDecisionToPlayer) !== myOnlineSeat;
  const decisionActorIsComputer = vsComputer && pendingDecisionToPlayer === 2;
  const showDecisionActions = !decisionActorIsComputer && !waitingOnOpponentDecision;

  // One Pocket choose-pocket tips: once per open card. Waiter uses the dialog only
  // (repeat tips were stacking every render because nameFor is not referentially stable).
  useEffect(() => {
    if (!isOnePocket || !showPocketChoice) {
      window.dispatchEvent(new CustomEvent('tableTipDismiss', { detail: { key: 'choose-pocket-you' } }));
      window.dispatchEvent(new CustomEvent('tableTipDismiss', { detail: { key: 'choose-pocket-wait' } }));
      return undefined;
    }
    window.dispatchEvent(new CustomEvent('tableTipDismiss', { detail: { key: 'break-open' } }));
    if (showDecisionActions) {
      offerTableTip(
        'choose-pocket-you',
        'Pick one foot-corner pocket for this game. Your opponent takes the other.'
      );
    }
    return undefined;
  }, [isOnePocket, showPocketChoice, showDecisionActions, offerTableTip]);

  const tableLocked = sessionOver
    || playAgainOpen
    || awaitingPlayAgain
    || meterOpen
    || pauseConfirmOpen
    || showIllegalBreakOption
    || showIllegalPocketOption
    || showPushOutDecision
    || showOpeningBreakViolation
    || showDeliberateFoulChoice;

  const coachLowestId = getLowestNumberedBall()?.id ?? lowestBallOnTable(gameState.balls);
  const pushNeed = (allowPushOut && pushOutAvailable && isPlay(gameState.gamePhase))
    ? assessPushOutNeed({
      cueBall: gameState.cueBall,
      balls: gameState.balls,
      lowestId: coachLowestId,
      pockets: pocketPositions
    })
    : { recommend: false, difficulty: null, blocked: false, reason: null };

  // Situational coach (tutorial/lesson only) — push-out, BIH, safety, shape.
  useTableCoach({
    lessonOn: Boolean(lessonOn) && !replayMode && !onlineRemoteActive,
    offerTableTip,
    ctx: {
      currentPlayer: gameState.currentPlayer,
      phase: gameState.gamePhase,
      ballInHand: Boolean(gameState.ballInHand),
      allowPushOut: Boolean(allowPushOut),
      pushOutAvailable: Boolean(pushOutAvailable),
      isPushOut: Boolean(isPushOut),
      aimLocked: Boolean(aimLocked),
      shotDifficulty: lockedShotDifficulty,
      safetyIntent: Boolean(safetyIntent),
      isAnimating: Boolean(gameState.isAnimating),
      humanControlsBlocked: Boolean(humanControlsBlocked),
      // Do not block on open tips — TipManager queues; that lets coach-push-out
      // teach before the Push Out? card (which waits for tips to clear).
      blocked: Boolean(tableLocked || coinFlipOpen || showPocketChoice || turnSplash),
      pushOutOfferVisible: Boolean(showPushOutOffer),
      pushDeclined: Boolean(pushDeclined),
      pushRecommended: Boolean(pushNeed.recommend),
      pushReason: pushNeed.reason,
      isEight: Boolean(isEight),
      isStraightPool: Boolean(isStraightPool),
      isOnePocket: Boolean(isOnePocket),
      isRotation: Boolean(isRotation),
      // Scratch BIH (One Pocket / Straight Pool) is kitchen even when phase is play.
      cueRegion: gameState.scratchOccurred || gameState.cueBall?.region === 'kitchen'
        ? 'kitchen'
        : (gameState.cueBall?.region || null),
      eightTableOpen: Boolean(isEight && tableIsOpen(playerGroups)),
      lowestId: coachLowestId,
      gameLabel: gameTypeLabel
    }
  });

  // 10-Ball: lowest is always the called object once a pocket is chosen (or auto-filled).
  const effectiveCalledBall = isTenBallCall
    ? (calledBall ?? getLowestNumberedBall()?.id ?? null)
    : calledBall;
  const needsCall = !tableLocked
    && callActive()
    && isPlay(gameState.gamePhase)
    && !isPushOut
    && !((isStraightPool || isEight) && safetyIntent)
    && !(effectiveCalledBall && calledPocket);
  const sessionLeader = scores[1] === scores[2]
    ? null
    : ((scores[1] || 0) > (scores[2] || 0) ? 1 : 2);
  const finishedWinner = matchDecided || lastRackWinner || sessionLeader;
  const rackFinished = Boolean(sessionOver || playAgainOpen || awaitingPlayAgain);
  // 8-Ball / Straight Pool: Lock aim → Shoot (call filled from aim). 10-Ball still uses Call shot.
  const shootLabel = computerTurn
    ? 'Computer'
    : humanControlsBlocked
      ? 'Their turn'
      : timingMeterOpen
        ? 'Aim!'
        : powerMeterOpen
          ? 'Stroke!'
          : !aimLocked
            ? 'Lock aim'
            : sideCueActive
              ? 'Side Cue'
              : (isEight || isStraightPool || !needsCall)
                ? 'Shoot!'
                : 'Call shot';
  const powerSuggestion = useMemo(() => {
    const base = suggestShotPower({
      cue: gameState.cueBall,
      balls: gameState.balls,
      aimAngle,
      pockets: pocketPositions,
      calledPocketId: calledPocket,
      ownPocketId: isOnePocket ? (targetPockets?.[gameState.currentPlayer] || null) : null,
      ballRadius: BALL_RADIUS,
      isBreak: isBreak(gameState.gamePhase),
      isOnePocket,
      isPushOut,
      safety: safetyIntent,
      straightPool: isStraightPool
    });
    if (!patternHelpOn) return base;
    const aimEngAmount = sideCueActive ? sideCueAimEnglish.english : english;
    const aimEngDir = sideCueActive ? sideCueAimEnglish.englishDirection : englishDirection;
    return applyPatternHelp(base, {
      balls: gameState.balls,
      ballRadius: BALL_RADIUS,
      rotation: isRotation,
      eightBall: isEight,
      groups: playerGroups,
      currentPlayer: gameState.currentPlayer,
      calledBall: calledBall ?? (isRotation ? getLowestNumberedBall()?.id : null),
      follow: englishFromControl(aimEngAmount, aimEngDir).follow
    });
  }, [
    aimAngle,
    gameState.cueBall,
    gameState.balls,
    gameState.gamePhase,
    gameState.currentPlayer,
    pocketPositions,
    calledPocket,
    calledBall,
    targetPockets,
    isOnePocket,
    isPushOut,
    safetyIntent,
    isStraightPool,
    patternHelpOn,
    isRotation,
    isEight,
    playerGroups,
    sideCueActive,
    sideCueAimEnglish,
    english,
    englishDirection,
    getLowestNumberedBall
  ]);

  const coachAdvice = useMemo(() => {
    if (!patternHelpOn) return null;
    if (!isPlay(gameState.gamePhase) && !isBreak(gameState.gamePhase)) return null;
    return planCoachAdvice({
      cue: gameState.cueBall,
      balls: gameState.balls,
      pockets: pocketPositions,
      rotation: isRotation,
      eightBall: isEight,
      groups: playerGroups,
      currentPlayer: gameState.currentPlayer,
      calledBall,
      ballRadius: BALL_RADIUS,
      isBreak: isBreak(gameState.gamePhase)
    });
  }, [
    patternHelpOn,
    gameState.gamePhase,
    gameState.cueBall,
    gameState.balls,
    gameState.currentPlayer,
    pocketPositions,
    isRotation,
    isEight,
    playerGroups,
    calledBall
  ]);

  const applyCoachOption = useCallback((option) => {
    if (!option || humanControlsBlocked || gameState.isAnimating) return;
    if (!Number.isFinite(option.aimAngle)) return;
    setCoachPickId(option.id);
    setAimAngle(option.aimAngle);
    aimAngleRef.current = option.aimAngle;
    setLastAimAngle(option.aimAngle);
    lockedShotAimRef.current = option.aimAngle;
    holdEmptyCallRef.current = false;
    setCallCleared(false);
    setAimLocked(true);
    if (Number.isFinite(option.power)) setPower(option.power);
    setEnglish(Number(option.english) || 0);
    setEnglishDirection(Number.isFinite(option.englishDirection) ? option.englishDirection : 90);
    const tip = tipFromCoachEnglish(option.english, option.englishDirection);
    setCoachTipSeed({ key: Date.now(), tipX: tip.tipX, tipY: tip.tipY });
    setSideCueAimEnglish({
      english: Number(option.english) || 0,
      englishDirection: Number.isFinite(option.englishDirection) ? option.englishDirection : 90
    });
    if ((isEight || isStraightPool) && option.safety) {
      setSafetyIntent(true);
      setCalledBall(null);
      setCalledPocket(null);
    } else {
      if (isEight || isStraightPool) setSafetyIntent(false);
      if (option.ballId != null) {
        ballLockRef.current = true;
        resumeCalledShot();
        setCalledBall(option.ballId);
      }
      if (option.pocketId) setCalledPocket(option.pocketId);
    }
  }, [
    humanControlsBlocked,
    gameState.isAnimating,
    isEight,
    isStraightPool,
    resumeCalledShot
  ]);

  const scoreLockedShotDifficulty = useCallback((ballId = null, pocketId = null) => {
    const shooter = gameState.currentPlayer;
    const ownPocketId = isOnePocket
      ? (targetPocketsRef.current?.[shooter] || targetPockets?.[shooter] || null)
      : null;
    const resolvedBallId = ballId ?? calledBall ?? aimedBallRef.current;
    const resolvedPocketId = pocketId ?? calledPocket ?? aimedPocketRef.current;
    const aimClass = classifyAimShot({
      trajectories: aimTrajectoriesRef.current,
      ballId: resolvedBallId,
      cueRailsBeforeObject: kickRailsBeforeObjectRef.current || 0
    });
    const leaveIntent = Boolean(safetyIntentRef.current) || Boolean(isPushOut);
    const difficulty = estimateShotDifficulty({
      cueBall: gameState.cueBall,
      balls: gameState.balls,
      aimAngle: aimAngleRef.current,
      ballId: resolvedBallId,
      pocketId: resolvedPocketId,
      pockets: pocketPositions,
      railsBeforeObject: aimClass.kickRails || kickRailsBeforeObjectRef.current || 0,
      isBreak: isBreak(gameState.gamePhase),
      isOnePocket,
      ownPocketId,
      safetyIntent: Boolean(safetyIntentRef.current),
      isPushOut: Boolean(isPushOut),
      // No invented make when declaring a leave, or when nothing is aimed/called at a pocket.
      allowNearestPocketFallback: !leaveIntent && Boolean(resolvedPocketId || resolvedBallId),
      shotKind: aimClass.kind,
      objectRailsBeforePocket: aimClass.objectRails,
      isCombo: aimClass.isCombo,
      english
    });
    setLockedShotDifficulty(difficulty);
    return difficulty;
  }, [
    gameState.cueBall,
    gameState.balls,
    gameState.gamePhase,
    gameState.currentPlayer,
    calledBall,
    calledPocket,
    pocketPositions,
    isOnePocket,
    targetPockets,
    isPushOut,
    english
  ]);

  useEffect(() => {
    if (!aimLocked) setLockedShotDifficulty(null);
  }, [aimLocked]);

  // Tip english after Lock Aim must re-score meters (max draw should not stay "Easy").
  useEffect(() => {
    if (!aimLocked || gameState.isAnimating) return;
    scoreLockedShotDifficulty();
  }, [english, aimLocked, gameState.isAnimating, scoreLockedShotDifficulty]);

  useEffect(() => {
    if (gameState.isAnimating) {
      clearOnlineShotWatchdog();
      setStrokeHint(null);
    }
  }, [gameState.isAnimating, clearOnlineShotWatchdog]);

  useEffect(() => () => clearOnlineShotWatchdog(), [clearOnlineShotWatchdog]);

  const openPowerMeter = () => {
    if (humanControlsBlocked) {
      setStrokeHint('Wait for your turn to shoot.');
      offerTableTip('not-your-turn', 'Wait for your turn to shoot.', { repeat: true });
      return;
    }
    if (sessionOver || playAgainOpen || awaitingPlayAgain) {
      setStrokeHint('This rack is finished.');
      return;
    }
    if (computerTurn) {
      setStrokeHint('Computer is shooting.');
      return;
    }
    if (gameState.isAnimating || strokeActiveRef.current) {
      setStrokeHint(strokeActiveRef.current && !gameState.isAnimating
        ? 'Sending shot…'
        : BALLS_MOVING_HINT);
      return;
    }
    if (meterOpen) return;
    if (!aimLocked) {
      if (isEight) confirmEightCallFromAim();
      else if (isStraightPool) confirmStraightCallFromAim();
      else if (isTenBallCall) confirmTenBallCallFromAim();
      scoreLockedShotDifficulty();
      lockedShotAimRef.current = aimAngleRef.current;
      setAimLocked(true);
      setStrokeHint('Aim locked — tap Shoot again for the stroke meter.');
      return;
    }
    // Validate call before opening the meter so Cancel isn't stuck on a bad shot.
    // Use isPlay (not !isBreak) so break / unknown phase never demands a call for 8-Ball.
    const safetyOn = (isStraightPool || isEight) && safetyIntent;
    const mustCall = callShot && isPlay(gameState.gamePhase) && !isPushOut && !safetyOn;
    let shootBall = calledBall;
    let shootPocket = calledPocket;
    if (isEight && !safetyOn && isPlay(gameState.gamePhase)) {
      const resolved = confirmEightCallFromAim() || peekEightCallFromAim();
      if (!ballLockRef.current && resolved?.ball) shootBall = resolved.ball;
      if (!pocketLockRef.current && resolved?.pocket) shootPocket = resolved.pocket;
    } else if (isStraightPool && !safetyOn) {
      const resolved = confirmStraightCallFromAim() || peekStraightCallFromAim();
      if (!ballLockRef.current && resolved?.ball != null) shootBall = resolved.ball;
      if (!pocketLockRef.current && resolved?.pocket) shootPocket = resolved.pocket;
    } else if (isTenBallCall && mustCall) {
      const resolved = confirmTenBallCallFromAim();
      shootBall = resolved?.ball ?? ensureTenBallCalledBall() ?? shootBall;
      if (!pocketLockRef.current && resolved?.pocket) shootPocket = resolved.pocket;
      if (pocketLockRef.current && calledPocket) shootPocket = calledPocket;
    } else if (mustCall && !(calledBall && calledPocket)) {
      const msg = 'Aim at an object ball (or pick one in the tracker), then Lock Aim and Shoot.';
      setStrokeHint(msg);
      offerTableTip('need-call', msg, { repeat: true });
      return;
    }
    if (mustCall && (shootBall == null || !shootPocket)) {
      const msg = shootBall == null
        ? (isTenBallCall
          ? 'The lowest ball is your call — click the pocket you’re shooting at, then Shoot.'
          : 'Aim at an object ball (or pick one in the tracker), then Lock Aim and Shoot.')
        : 'Click the pocket you’re shooting at, or line up the straight-in and Lock Aim again.';
      setStrokeHint(msg);
      offerTableTip('need-call', msg, { repeat: true });
      return;
    }
    // Freeze the call for Strike — mid-meter aim sync must not wipe it.
    // Also snap on break so a lined-up opening pocket can score (CSI 6-3).
    shotCallRef.current = { ball: shootBall ?? null, pocket: shootPocket ?? null };
    // Freeze aim again at meter open (fine-aim after lock still counts).
    lockedShotAimRef.current = aimAngleRef.current;
    pendingPowerOffsetRef.current = 0;
    setKickRailsBeforeObject(kickRailsBeforeObjectRef.current || 0);
    // Refresh difficulty with the final call (fine-aim after lock still counts).
    scoreLockedShotDifficulty(shootBall ?? null, shootPocket ?? null);
    setStrokeHint(null);
    setPowerMeterOpen(true);
  };

  /** Shared call/aim arming for Side Cue fire (no meters). Returns false if blocked. */
  const armShotCallForSideCue = () => {
    if (humanControlsBlocked || sessionOver || playAgainOpen || awaitingPlayAgain || computerTurn) {
      return false;
    }
    if (gameState.isAnimating || strokeActiveRef.current) return false;
    if (!aimLocked) {
      setStrokeHint('Lock aim first, then use Side Cue to shoot.');
      return false;
    }
    if (showPushOutOffer) {
      setStrokeHint('Choose Push Out or Shoot Normally first.');
      return false;
    }
    const safetyOn = (isStraightPool || isEight) && safetyIntent;
    const mustCall = callShot && isPlay(gameState.gamePhase) && !isPushOut && !safetyOn;
    let shootBall = calledBall;
    let shootPocket = calledPocket;
    if (isEight && !safetyOn && isPlay(gameState.gamePhase)) {
      const resolved = confirmEightCallFromAim() || peekEightCallFromAim();
      if (!ballLockRef.current && resolved?.ball) shootBall = resolved.ball;
      if (!pocketLockRef.current && resolved?.pocket) shootPocket = resolved.pocket;
    } else if (isStraightPool && !safetyOn) {
      const resolved = confirmStraightCallFromAim() || peekStraightCallFromAim();
      if (!ballLockRef.current && resolved?.ball != null) shootBall = resolved.ball;
      if (!pocketLockRef.current && resolved?.pocket) shootPocket = resolved.pocket;
    } else if (isTenBallCall && mustCall) {
      const resolved = confirmTenBallCallFromAim();
      shootBall = resolved?.ball ?? ensureTenBallCalledBall() ?? shootBall;
      if (!pocketLockRef.current && resolved?.pocket) shootPocket = resolved.pocket;
      if (pocketLockRef.current && calledPocket) shootPocket = calledPocket;
    } else if (mustCall && !(calledBall && calledPocket)) {
      const msg = 'Aim at an object ball (or pick one in the tracker), then Lock Aim and shoot with Side Cue.';
      setStrokeHint(msg);
      offerTableTip('need-call', msg, { repeat: true });
      return false;
    }
    if (mustCall && (shootBall == null || !shootPocket)) {
      const msg = shootBall == null
        ? (isTenBallCall
          ? 'The lowest ball is your call — click the pocket you’re shooting at, then shoot.'
          : 'Aim at an object ball (or pick one in the tracker), then Lock Aim.')
        : 'Click the pocket you’re shooting at, or line up the straight-in and Lock Aim again.';
      setStrokeHint(msg);
      offerTableTip('need-call', msg, { repeat: true });
      return false;
    }
    shotCallRef.current = { ball: shootBall ?? null, pocket: shootPocket ?? null };
    lockedShotAimRef.current = aimAngleRef.current;
    setKickRailsBeforeObject(kickRailsBeforeObjectRef.current || 0);
    scoreLockedShotDifficulty(shootBall ?? null, shootPocket ?? null);
    return true;
  };

  const onSideCueFire = (payload) => {
    if (!sideCueActive) return;
    if (!armShotCallForSideCue()) return;
    handleShoot(
      typeof payload?.timingOffset === 'number' ? payload.timingOffset : 0,
      typeof payload?.powerOffset === 'number' ? payload.powerOffset : 0,
      {
        power: Math.max(0, Math.min(1, Number(payload?.power) || 0)),
        english: Number.isFinite(payload?.english) ? payload.english : 0,
        englishDirection: Number.isFinite(payload?.englishDirection) ? payload.englishDirection : 90
      }
    );
  };

  const pressShoot = () => {
    if (humanControlsBlocked) {
      setStrokeHint('Wait for your turn to shoot.');
      offerTableTip('not-your-turn', 'Wait for your turn to shoot.', { repeat: true });
      return;
    }
    if (sessionOver || playAgainOpen || awaitingPlayAgain) {
      setStrokeHint('This rack is finished.');
      return;
    }
    if (computerTurn) {
      setStrokeHint('Computer is shooting.');
      return;
    }
    if (gameState.isAnimating || strokeActiveRef.current) {
      setStrokeHint(strokeActiveRef.current && !gameState.isAnimating
        ? 'Sending shot…'
        : BALLS_MOVING_HINT);
      return;
    }
    if (performance.now() < suppressShootUntilRef.current) return;
    // Same button stops the active meter at the current marker position.
    if (timingMeterOpen) {
      if (typeof timingMeterRef.current?.commit === 'function') {
        timingMeterRef.current.commit();
      } else {
        setStrokeHint('Timing meter did not load — Cancel and try Shoot again.');
        offerTableTip('meter-missing', 'Timing meter did not load — Cancel and try Shoot again.', { repeat: true });
        setTimingMeterOpen(false);
      }
      return;
    }
    if (powerMeterOpen) {
      if (typeof powerMeterRef.current?.commit === 'function') {
        powerMeterRef.current.commit();
      } else {
        setStrokeHint('Stroke meter did not load — Cancel and try Shoot again.');
        offerTableTip('meter-missing', 'Stroke meter did not load — Cancel and try Shoot again.', { repeat: true });
        setPowerMeterOpen(false);
      }
      return;
    }
    if (sideCueActive) {
      // Lock aim with Shoot; delivery is the Side Cue rail (no meters).
      if (!aimLocked) {
        if (isEight) confirmEightCallFromAim();
        else if (isStraightPool) confirmStraightCallFromAim();
        else if (isTenBallCall) confirmTenBallCallFromAim();
        scoreLockedShotDifficulty();
        lockedShotAimRef.current = aimAngleRef.current;
        setAimLocked(true);
        setStrokeHint('Aim locked — pull back on Side Cue, stroke up to shoot.');
        return;
      }
      setStrokeHint('Use Side Cue: pull down for power, stroke up through the ball to shoot.');
      return;
    }
    openPowerMeter();
  };
  const commitPowerMeter = (powerOffset) => {
    pendingPowerOffsetRef.current = typeof powerOffset === 'number' ? powerOffset : 0;
    setPowerMeterOpen(false);
    setTimingMeterOpen(true);
  };
  const cancelPowerMeter = () => {
    pendingPowerOffsetRef.current = 0;
    suppressShootUntilRef.current = performance.now() + 450;
    setPowerMeterOpen(false);
  };
  const commitTimingShot = (offset) => {
    setTimingMeterOpen(false);
    handleShoot(offset, pendingPowerOffsetRef.current);
  };
  const cancelTimingShot = () => {
    setTimingMeterOpen(false);
    pendingPowerOffsetRef.current = 0;
    suppressShootUntilRef.current = performance.now() + 450;
  };

  const canPauseSave = !replayMode
    && !sessionOver
    && !playAgainOpen
    && !awaitingPlayAgain
    && !pauseConfirmOpen
    && !gameState.isAnimating;

  const openPauseConfirm = () => {
    setMatchMenuOpen(false);
    if (replayMode || sessionOver || playAgainOpen || awaitingPlayAgain) {
      window.alert(pauseBlockedMessage({ ok: false, reason: 'not-resumable' }));
      return;
    }
    if (gameState.isAnimating) {
      window.alert(pauseBlockedMessage({ ok: false, reason: 'unstable-lifecycle' }));
      return;
    }
    setComputerArmed(false);
    computerBusy.current = false;
    if (onlineRemoteActive) {
      // Online matches follow the server rules: public tables forfeit on leaving,
      // private matches need both players to agree before saving.
      onlineRemote?.onSavePause?.();
      return;
    }
    setPauseConfirmOpen(true);
  };

  const cancelPauseConfirm = () => {
    setPauseConfirmOpen(false);
  };

  const confirmSaveAndPause = () => {
    if (gameState.isAnimating) {
      window.alert(pauseBlockedMessage({ ok: false, reason: 'unstable-lifecycle' }));
      return;
    }
    setComputerArmed(false);
    computerBusy.current = false;
    const result = pauseAndSaveMatch(sessionRuntimeRef.current);
    if (!result.ok) {
      window.alert(pauseBlockedMessage(result));
      return;
    }
    setPauseConfirmOpen(false);
    if (typeof onLeaveMatch === 'function') onLeaveMatch();
    else if (typeof onEditPlayers === 'function') onEditPlayers();
  };

  const gameMenu = (
    <div className={styles.matchMenuWrap} ref={matchMenuRef}>
      <button
        type="button"
        className={styles.matchMenuButton}
        aria-expanded={matchMenuOpen}
        aria-haspopup="menu"
        onClick={() => setMatchMenuOpen((open) => !open)}
      >
        Game menu
      </button>
      {matchMenuOpen && (
        <div className={styles.matchMenu} role="menu">
          {!onlineSpectator && (
            <button
              type="button"
              role="menuitem"
              className={styles.matchMenuPrimary}
              disabled={!canPauseSave || (onlineRemoteActive && typeof onlineRemote?.onSavePause !== 'function')}
              onClick={openPauseConfirm}
            >
              {onlineNoRematch && onlineRemoteActive ? 'Leave match' : 'Save & pause'}
            </button>
          )}
          {!onlineRemoteActive && (
            <>
              <button type="button" role="menuitem" onClick={() => startFreshRack({ clearScores: false, requestFlip: false })}>
                Reset game
              </button>
              <button type="button" role="menuitem" onClick={() => startFreshRack({ clearScores: true, requestFlip: true })}>
                Reset match
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMatchMenuOpen(false);
                  if (onEditPlayers) onEditPlayers();
                  else setLocalSetupOpen(true);
                }}
              >
                Edit match
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className={styles.simplePoolGame} data-engine="session">
      {replayMode && (
        <ReplayControls
          getRuntime={() => sessionRuntimeRef.current}
          onHud={({ balls, cueBall, wins, shooter }) => {
            setGameState((prev) => ({
              ...prev,
              balls: Array.isArray(balls) ? balls.map((b) => ({ ...b })) : prev.balls,
              cueBall: cueBall
                ? {
                  ...(prev.cueBall || {}),
                  ...cueBall,
                  vx: 0,
                  vy: 0,
                  isMoving: false
                }
                : prev.cueBall,
              currentPlayer: shooter || prev.currentPlayer,
              isAnimating: false
            }));
            if (wins && typeof onMatchWins === 'function') {
              try { onMatchWins(wins); } catch { /* isolate */ }
            }
          }}
        />
      )}
      {/* Compact aim tip — full detail lives in How to Play. */}
      <div className={styles.aimingInstructions}>
        <div className={styles.instructions}>
          <div className={styles.aimDesktop}>
            <strong>Aim:</strong>
            {' '}
            {isStraightPool
              ? 'Drag the table cue to any ball, Lock Aim, then stroke the side cue. Banks / kicks / combos: pick ball + pocket in the tracker first.'
              : 'Drag the table cue to aim. ‹ › or the wheel fine-tune. Lock Aim, then pull the side cue back and stroke through the ball. Banks / kicks / combos: tap ball + pocket first.'}
          </div>
          <div className={styles.aimPhone}>
            <strong>Aim:</strong> Drag the table cue to aim, Lock Aim, then stroke the cue beside the table. Tap a pocket for banks or kicks.
          </div>
        </div>
      </div>

      <div className={styles.tableNotices}>
        {!tableLocked && (isPlay(gameState.gamePhase) || isBreak(gameState.gamePhase) || calledBall || calledPocket || callCleared || canShowPushOut(gameState.gamePhase, pushOutAvailable)) && (
          <>
          {callActive()
            && (isPlay(gameState.gamePhase) || calledBall || calledPocket || callCleared)
            && !isPushOut
            && !((isEight || isStraightPool) && safetyIntent)
            && (
            <div className={styles.callShotNotice}>
              {effectiveCalledBall && (
                <img src={ballImages[effectiveCalledBall]} alt="" className={styles.callBadgeBall} />
              )}
              <strong>
                {callCleared && !effectiveCalledBall && !calledPocket
                  ? 'Call cleared'
                  : (effectiveCalledBall ? `${effectiveCalledBall}-ball` : 'Call your shot')}
              </strong>
              <span className={styles.callDetail}>
                {callCleared && !effectiveCalledBall && !calledPocket
                  ? (isEight || isStraightPool
                    ? 'pick a ball, click a pocket, or lock aim to call again'
                    : 'click the pocket you’re shooting at (lowest ball is automatic)')
                  : effectiveCalledBall && calledPocket
                    ? `in the ${POCKET_LABELS[calledPocket] || calledPocket}${obviousCall ? ' — aimed / obvious' : ''}${(isEight || isStraightPool) ? ' — clear call to change ball or pocket' : ''}`
                    : effectiveCalledBall
                      ? (isEight || isStraightPool
                        ? (aimLocked
                          ? 'aimed ball locked — click a pocket, or pick another ball'
                          : 'lock aim to confirm the pocket, or click a pocket')
                        : 'is called — click a pocket for a bank, kick, or combination')
                      : calledPocket
                        ? `${POCKET_LABELS[calledPocket] || calledPocket} — lowest ball is your call`
                        : (isEight || isStraightPool
                          ? 'Lock aim to call what you’re aiming at, or pick a ball'
                          : 'Click the pocket you’re shooting at (lowest ball is automatic)')}
              </span>
              <span className={styles.callDetailShort}>
                {callCleared && !effectiveCalledBall && !calledPocket
                  ? 'pick ball & pocket'
                  : effectiveCalledBall && calledPocket
                    ? `${POCKET_LABELS[calledPocket] || calledPocket}${obviousCall ? ' · aimed' : ''}`
                    : effectiveCalledBall
                      ? 'call a pocket'
                      : calledPocket
                        ? (POCKET_LABELS[calledPocket] || calledPocket)
                        : (isEight ? 'lock aim to call' : 'call the shot')}
              </span>
              {(calledBall || calledPocket) && (
                <button
                  type="button"
                  className={styles.callClear}
                  onClick={clearCalledShot}
                >
                  Clear call
                </button>
              )}
            </div>
          )}
          {canShowPushOut(gameState.gamePhase, pushOutAvailable)
            && !showPushOutOffer
            && !humanControlsBlocked && (
            <button
              type="button"
              className={isPushOut ? styles.pushOutChipOn : styles.pushOutChip}
              onClick={() => setPushOutDeclared(!isPushOut)}
              title={isPushOut
                ? 'Push out is on — click to shoot normally'
                : 'Change your mind — take the push out'}
            >
              {isPushOut ? 'Push out on' : 'Push out?'}
            </button>
          )}
          {remotePushOutNotice && humanControlsBlocked && !gameState.isAnimating && (
            <span
              className={styles.remotePushOutNotice}
              title="Opponent declared a push out on this shot"
            >
              Opponent called a <strong>push out</strong>
            </span>
          )}
          {(isStraightPool || isEight) && isPlay(gameState.gamePhase) && !tableLocked && !computerTurn && (
            <button
              type="button"
              className={safetyIntent ? styles.pushOutChipOn : styles.pushOutChip}
              onClick={() => {
                setSafetyIntent((on) => {
                  const next = !on;
                  if (next && isEight) {
                    // Pocket safety is not a called make — drop any scoring call.
                    setCalledBall(null);
                    setCalledPocket(null);
                    setObviousCall(false);
                    setCallCleared(true);
                    holdEmptyCallRef.current = true;
                    ballLockRef.current = false;
                    pocketLockRef.current = false;
                  }
                  return next;
                });
              }}
              title={safetyIntent
                ? 'Safety declared — click to cancel'
                : (isEight
                  ? 'Declare a pocket safety — you can make a ball and still give up the table'
                  : 'Declare a safety on this shot (CSI 6-11)')}
            >
              {safetyIntent ? 'Safety on' : 'Safety?'}
            </button>
          )}
          {(isRotation || isEight) && (isPlay(gameState.gamePhase) || isBreak(gameState.gamePhase)) && !tableLocked && !computerTurn && (
            <button
              type="button"
              className={patternHelpOn ? styles.patternHelpChipOn : styles.patternHelpChip}
              onClick={togglePatternHelp}
              title={patternHelpOn
                ? 'Coach is on — click to hide shot advice'
                : 'Turn on the coach: next ball, shot options, tip, and pace'}
            >
              {patternHelpOn ? 'Coach on' : 'Coach'}
            </button>
          )}
          {isStraightPool && straightCurrentRun > 0 && (
            <span className={styles.pushOutChip} style={{ cursor: 'default', background: 'rgba(140,80,220,0.18)', borderColor: 'rgba(140,80,220,0.5)', color: '#c084fc' }}>
              Run: {straightCurrentRun}
            </span>
          )}
          </>
        )}
      </div>

      <div className={styles.sessionBoard} aria-label="Scoreboard">
        {[1, 2].map((id, index) => {
          const shooting = gameState.currentPlayer === id;
          const computerSeat = vsComputer && id === 2;
          const won = matchDecided === id;
          const featured = won || (!matchDecided && shooting);
          const group = isEight ? playerGroups[id] : null;
          const openTable = isEight && tableIsOpen(playerGroups);
          const onEight = isEight && !openTable && isOnEight(gameState.balls, playerGroups, id);
          const groupBallsLeft = group
            ? liveGroupBalls(gameState.balls, group).map((ball) => ball.id)
            : [];
          const seatClass = [
            featured ? styles.sessionSeatOn : styles.sessionSeat,
            group === GROUP_SOLIDS ? styles.seatSolids : '',
            group === GROUP_STRIPES ? styles.seatStripes : '',
            openTable ? styles.seatOpen : ''
          ].filter(Boolean).join(' ');
          return (
            <React.Fragment key={id}>
              {index === 1 && (
                <div className={styles.sessionMid} aria-label={`${gameTypeLabel} match`}>
                  <span className={styles.sessionGameType}>{gameTypeLabel}</span>
                  <span className={styles.sessionLabel}>{boardLabel}</span>
                  <span className={styles.sessionScoreLine}>
                    {scores[1] ?? 0} – {scores[2] ?? 0}
                  </span>
                </div>
              )}
              <div className={seatClass}>
                <div className={styles.sessionSeatTop}>
                  <span className={styles.seatName}>{nameFor(id)}</span>
                  <span className={styles.sessionGames}>{scores[id] ?? 0}</span>
                </div>
                {isOnePocket && (
                  <div className={styles.groupRow}>
                    <span className={`${styles.groupBadge} ${styles.groupBadgeOpen}`}>
                      {targetPockets[id]
                        ? pocketLabelShort(targetPockets[id])
                        : 'Choose pocket'}
                    </span>
                    <span className={styles.sessionGames} title="Balls scored this game">
                      {pocketScores[id] || 0}/{ONE_POCKET_RACE}
                      {(owedBalls[id] || 0) > 0 ? ` (−${owedBalls[id]} owed)` : ''}
                    </span>
                  </div>
                )}
                {isStraightPool && (
                  <div className={styles.groupRow}>
                    <span className={`${styles.groupBadge} ${styles.groupBadgeOpen}`}>
                      {straightPoolScores[id] ?? 0} pts
                      {straightPointsToWin != null
                        ? ` / ${straightPointsToWin}`
                        : ''}
                    </span>
                    <span className={styles.sessionGames} title="High run this session">
                      HR: {straightHighRun[id] ?? 0}
                    </span>
                  </div>
                )}
                {isEight && (
                  <div className={styles.groupRow}>
                    <span
                      className={[
                        styles.groupBadge,
                        openTable ? styles.groupBadgeOpen : '',
                        group === GROUP_SOLIDS ? styles.groupBadgeSolids : '',
                        group === GROUP_STRIPES ? styles.groupBadgeStripes : '',
                        onEight ? styles.groupBadgeEight : ''
                      ].filter(Boolean).join(' ')}
                    >
                      {openTable ? 'Open table' : onEight ? 'On the 8' : groupLabel(group)}
                    </span>
                    {!openTable && group && (
                      <div className={styles.groupBalls} aria-label={`${groupLabel(group)} remaining`}>
                        {(onEight ? [8] : groupBallsLeft).map((ballId) => (
                          <img
                            key={ballId}
                            src={ballImages[ballId]}
                            alt=""
                            className={styles.groupBallThumb}
                            draggable={false}
                          />
                        ))}
                        {!onEight && groupBallsLeft.length === 0 && (
                          <span className={styles.groupCleared}>cleared</span>
                        )}
                      </div>
                    )}
                  </div>
                )}
                <div className={styles.sessionSeatMeta}>
                  {won && <span className={styles.sessionWon}>{matchWonLabel(match)}</span>}
                  {!won && !rackFinished && shooting && <em>to shoot</em>}
                  {sessionOver && finishedWinner === id && <span className={styles.sessionWon}>winner</span>}
                  {threeFoulRule && consecutiveFouls[id] > 0 && (
                    <span
                      className={styles.foulCount}
                      title={
                        isStraightPool && consecutiveFouls[id] >= 2
                          ? 'Warning: a third successive foul costs foul points + extra −15 and a full re-rack (CSI 6-18).'
                          : (lastFoulNotice?.player === id ? lastFoulNotice.detail : undefined)
                      }
                    >
                      {consecutiveFouls[id]} foul{consecutiveFouls[id] === 1 ? '' : 's'}
                      {!isStraightPool && consecutiveFouls[id] >= 3
                        ? ' — loss of game'
                        : consecutiveFouls[id] >= 2 && !rackFinished
                          ? (isStraightPool ? ' — warning (−15 on 3rd)' : ' — warning')
                          : ''}
                      {lastFoulNotice?.player === id && lastFoulNotice.short && !rackFinished
                        ? ` — ${lastFoulNotice.short}`
                        : ''}
                    </span>
                  )}
                  {!threeFoulRule && lastFoulNotice?.player === id && (
                    <span className={styles.foulCount} title={lastFoulNotice.detail}>
                      {(lastFoulNotice.headline || 'Foul')} — {lastFoulNotice.short}
                    </span>
                  )}
                  {!computerSeat && mutedTipSeats.has(id) && (
                    <button
                      type="button"
                      className={styles.tipsOff}
                      onClick={() => {
                        setMutedTipSeats((prev) => {
                          const next = new Set(prev);
                          next.delete(id);
                          writeMutedTipSeats(next);
                          return next;
                        });
                      }}
                    >
                      Tips off
                    </button>
                  )}
                </div>
              </div>
            </React.Fragment>
          );
        })}
      </div>

      {/* Phone compact HUD — short distinct labels; full names stay in title for reveal. */}
      <div className={styles.sessionBoardCompact} aria-label="Scoreboard">
        <span
          className={`${styles.compactSeat}${gameState.currentPlayer === 1 ? ` ${styles.compactSeatOn}` : ''}`}
          title={nameFor(1)}
        >
          {compactLabels[0]}
        </span>
        <span className={styles.compactScore}>
          {isStraightPool
            ? `${straightPoolScores[1] ?? 0}–${straightPoolScores[2] ?? 0}`
            : isOnePocket
              ? `${pocketScores[1] || 0}–${pocketScores[2] || 0}`
              : `${scores[1] ?? 0}–${scores[2] ?? 0}`}
        </span>
        <span className={styles.compactMid}>
          {gameTypeLabel}
          {boardLabel ? ` · ${boardLabel}` : ''}
        </span>
        <span
          className={`${styles.compactSeat}${gameState.currentPlayer === 2 ? ` ${styles.compactSeatOn}` : ''}`}
          title={nameFor(2)}
        >
          {compactLabels[1]}
        </span>
        <span
          className={styles.compactHint}
          title={
            sessionOver && finishedWinner
              ? `${nameFor(finishedWinner)} wins`
              : `${nameFor(gameState.currentPlayer)} to shoot`
          }
        >
          {sessionOver && finishedWinner
            ? `${compactLabels[(Number(finishedWinner) === 2 ? 1 : 0)]} wins`
            : `${compactLabels[(Number(gameState.currentPlayer) === 2 ? 1 : 0)]} to shoot`}
        </span>
      </div>

      {coachAdvice && !gameState.isAnimating && !computerTurn && !tableLocked && (
        <ShotCoachPanel
          card={coachAdvice.card}
          options={coachAdvice.options}
          activeId={coachPickId}
          suggestedId={coachAdvice.recommendedId}
          onPick={applyCoachOption}
        />
      )}

      {allowRoomRenderer && (
        <RendererLabControls
          mode={rendererChoice}
          view={roomView}
          quality={roomQuality}
          allowClassic={allowClassicGraphics}
          status={roomChosen ? (roomError || (!roomReady ? 'Loading 3D table…' : '')) : ''}
          onMode={(next) => {
            setRendererChoice(next);
            if (next === 'enhanced') setEnhancedGraphics(true);
            if (next === 'classic') setEnhancedGraphics(false);
            if (next === 'room') {
              setRoomMounted(true);
              setRoomError('');
              if (!roomReady) {
                roomRetryRef.current = false;
                setRoomMountKey((key) => key + 1);
              } else {
                roomRetryRef.current = false;
              }
            }
          }}
          onView={(next) => {
            setRoomView(next);
            roomViewRef.current?.setView(next);
          }}
          onQuality={(next) => {
            setRoomQuality(next);
            roomViewRef.current?.setQuality(next);
          }}
          onRetry={roomError ? () => {
            setRoomError('');
            setRoomReady(false);
            roomRetryRef.current = false;
            setRoomMountKey((key) => key + 1);
          } : undefined}
        />
      )}

      <div className={styles.tableRow} ref={tableRowRef}>
        <div className={`${styles.playCluster}${sideCueActive ? ` ${styles.playClusterSideCue}` : ''}`}>
        {sideCueActive ? (
          <div className={styles.sideCuePowerSpacer} aria-hidden />
        ) : (
        <div className={styles.powerControl}>
          <span className={styles.powerHeading}>Power</span>
          <div
            ref={powerTrackRef}
            className={styles.powerTrack}
            title="Scroll to adjust power"
            onPointerDown={(event) => {
              event.preventDefault();
              window.getSelection()?.removeAllRanges();
              setPowerFromPointer(event);
              try {
                event.currentTarget.setPointerCapture(event.pointerId);
              } catch {
                // Capture is only needed while dragging.
              }
            }}
            onPointerMove={(event) => {
              if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
              setPowerFromPointer(event);
            }}
          >
            {[...POWER_BARS].reverse().map((bar) => {
              const lit = bar.fromBottom < Math.round(power * POWER_BAR_COUNT);
              return (
                <div
                  key={bar.fromBottom}
                  data-from-bottom={bar.fromBottom}
                  className={styles.powerBar}
                  style={{
                    background: lit ? bar.color : '#2a2a2a',
                    boxShadow: lit ? `0 0 6px ${bar.color}` : 'none',
                    width: `${bar.width}%`
                  }}
                />
              );
            })}
            {powerSuggestion && !gameState.isAnimating && !computerTurn && (
              <span
                className={styles.powerSuggestMark}
                style={{ bottom: `${Math.round(powerSuggestion.power * 100)}%` }}
                title={`Suggested ${Math.round(powerSuggestion.power * 100)}%`}
              />
            )}
          </div>
          <span className={styles.powerValue}>{Math.round(power * 100)}%</span>
          {powerSuggestion && !gameState.isAnimating && !computerTurn && (
            <button
              type="button"
              className={
                Math.abs(power - powerSuggestion.power) < 0.04
                  ? `${styles.powerSuggest} ${styles.powerSuggestOn}`
                  : styles.powerSuggest
              }
              title={patternHelpHintTitle(powerSuggestion, patternHelpOn)}
              onClick={() => setPower(powerSuggestion.power)}
            >
              {formatSuggestedPowerLabel(powerSuggestion)}
            </button>
          )}
        </div>
        )}

        <div className={styles.tableContainer} ref={tableContainerRef}>
          <div className={`${styles.tableStage}${roomActive ? ` ${styles.tableStageRoom}` : ''}`} ref={tableStageRef}>
          {roomMounted && (
            <Suspense fallback={null}>
              <RoomTableView
                key={roomMountKey}
                ref={roomViewRef}
                active={roomChosen}
                onReady={() => {
                  setRoomError('');
                  setRoomReady(true);
                  roomRetryRef.current = false;
                  roomViewRef.current?.setView(roomView);
                  roomViewRef.current?.setQuality(roomQuality);
                  fitTableStageRef.current?.();
                  drawRef.current?.();
                }}
                onError={() => {
                  setRoomReady(false);
                  if (!roomRetryRef.current) {
                    roomRetryRef.current = true;
                    setRoomMountKey((key) => key + 1);
                    return;
                  }
                  setRoomError('3D table failed to load.');
                }}
              />
            </Suspense>
          )}
          {enhancedGraphics && !sideCueCompact && !classicChosen && (
            <Suspense fallback={null}>
              <EnhancedTableView
                ref={enhancedViewRef}
                hidden={roomActive}
                onReady={handleEnhancedReady}
                onError={handleEnhancedError}
              />
            </Suspense>
          )}
          <canvas
            ref={canvasRef}
            width={TABLE_WIDTH}
            height={TABLE_HEIGHT}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            onContextMenu={(e) => e.preventDefault()}
            className={`${styles.tableCanvas}${(enhancedActive || roomChosen) && !classicChosen ? ` ${styles.tableCanvasEnhanced}` : ''}`}
          />
          {!tableReveal && (
            <div
              className={`${styles.tableLoading}${tableReady ? ` ${styles.tableLoadingFade}` : ''}`}
              aria-busy={!tableReady}
              aria-label="Loading table"
            >
              <span className={styles.tableLoadingPulse} aria-hidden />
              <span className={styles.tableLoadingCopy}>Setting the table…</span>
            </div>
          )}
          {roomChosen && !roomReady && (
            <div className={styles.roomStatus} role="status">
              {roomError || 'Loading 3D table…'}
            </div>
          )}
          {!allowRoomRenderer && allowClassicGraphics && !sideCueCompact && (
            <button
              type="button"
              className={styles.enhancedToggle}
              onClick={toggleEnhancedGraphics}
              title={enhancedActive ? 'Switch to Classic graphics' : 'Switch to Enhanced graphics'}
            >
              {enhancedActive ? 'Classic' : (enhancedGraphics ? 'Loading…' : 'Enhanced')}
            </button>
          )}
          {turnSplash && (
            <div className={styles.turnSplash}>
              <span
                key={turnSplash.text}
                className={
                  turnSplash.tone === 'foul' ? styles.splashFoul
                  : turnSplash.tone === 'foulReason' ? styles.splashReason
                  : turnSplash.tone === 'win' ? styles.splashWin
                  : undefined
                }
              >
                {turnSplash.text}
              </span>
            </div>
          )}
          {!sideCueActive && powerMeterOpen && (
            <ShotPowerMeter
              ref={powerMeterRef}
              power={power}
              english={english}
              railsBeforeObject={kickRailsBeforeObject}
              shotDifficulty={lockedShotDifficulty}
              skillLevel={getPlayPoolAdminSettings().skillLevel}
              onCommit={commitPowerMeter}
              onCancel={cancelPowerMeter}
            />
          )}
          {!sideCueActive && timingMeterOpen && (
            <ShotTimingMeter
              ref={timingMeterRef}
              power={power}
              english={english}
              shotDifficulty={lockedShotDifficulty}
              skillLevel={getPlayPoolAdminSettings().skillLevel}
              onCommit={commitTimingShot}
              onCancel={cancelTimingShot}
            />
          )}
          {settlementFault && (
            <TableDecisionCard>
              <h3 className={styles.foulDialogTitle}>Settlement locked</h3>
              <p>{settlementFaultTip(settlementFault)}</p>
              <div className={styles.pushOutButtons}>
                <button
                  type="button"
                  className={styles.acceptButton}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                  }}
                  onPointerUp={(event) => {
                    if (event.button > 0) return;
                    event.preventDefault();
                    event.stopPropagation();
                    startFreshRack(false);
                  }}
                >
                  Restart rack
                </button>
              </div>
            </TableDecisionCard>
          )}
          {lastFoulNotice && !settlementFault && (
            <TableDecisionCard>
              <h3 className={styles.foulDialogTitle}>{lastFoulNotice.headline || 'Foul'}</h3>
              <p>
                {[
                  lastFoulNotice.foulReason || lastFoulNotice.detail || lastFoulNotice.short,
                  // Game over: the result replaces "ball in hand" / options — play does not continue.
                  sessionOver
                    ? (!isStraightPool && threeFoulRule && consecutiveFouls[lastFoulNotice.player] >= 3
                      ? `Three fouls in a row — ${nameFor(finishedWinner)} wins the game.`
                      : (finishedWinner === 1 || finishedWinner === 2 ? `${nameFor(finishedWinner)} wins the game.` : null))
                    : (lastFoulNotice.handLine || lastFoulNotice.optionsLine)
                ].filter(Boolean).join(' — ')}
              </p>
              <div className={styles.pushOutButtons}>
                <button
                  type="button"
                  className={styles.acceptButton}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                  }}
                  onPointerUp={(event) => {
                    if (event.button > 0) return;
                    event.preventDefault();
                    event.stopPropagation();
                    clearFoulNotice();
                  }}
                >
                  OK
                </button>
              </div>
            </TableDecisionCard>
          )}
          {playAgainOpen && !onlineNoRematch && !(lastFoulNotice && !settlementFault) && (
            <PlayAgainPrompt
              playerOne={nameFor(1)}
              playerTwo={nameFor(2)}
              vsComputer={vsComputer}
              keepSessionScores={(match?.type || 'single') === 'single'}
              onDone={answerPlayAgain}
              voteSeat={onlineRemoteActive ? myOnlineSeat : null}
              externalVotes={onlineRemoteActive ? rematchVotes : null}
              onVote={onlineRemoteActive ? sendOnlineRematchVote : null}
            />
          )}
          {pauseConfirmOpen && !sessionOver && !playAgainOpen && (
            <TableDecisionCard>
              <h3>Save & pause?</h3>
              <p>
                Save this match and return to the menu. You can continue it later from
                {' '}
                <strong>Paused match ready</strong>
                .
              </p>
              <div className={styles.pushOutButtons}>
                <button
                  type="button"
                  className={styles.acceptButton}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                  }}
                  onPointerUp={(event) => {
                    if (event.button > 0) return;
                    event.preventDefault();
                    event.stopPropagation();
                    confirmSaveAndPause();
                  }}
                >
                  Save & leave
                </button>
                <button
                  type="button"
                  className={styles.declineButton}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                  }}
                  onPointerUp={(event) => {
                    if (event.button > 0) return;
                    event.preventDefault();
                    event.stopPropagation();
                    cancelPauseConfirm();
                  }}
                >
                  Keep playing
                </button>
              </div>
            </TableDecisionCard>
          )}
          {sessionOver && !playAgainOpen && (
            <TableDecisionCard>
              <h3>Game finished</h3>
              <p>
                {finishedWinner
                  ? `${nameFor(finishedWinner)} wins`
                  : 'Session complete'}
                {' — '}
                {scores[1] ?? 0} – {scores[2] ?? 0}
              </p>
              {lastWinReason && (
                <p className={styles.sessionWinReason}>{lastWinReason}</p>
              )}
              <div className={styles.pushOutButtons}>
                {!onlineNoRematch && (
                <button
                  type="button"
                  className={styles.acceptButton}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                  }}
                  onPointerUp={(event) => {
                    if (event.button > 0) return;
                    event.preventDefault();
                    event.stopPropagation();
                    // Online: re-open the rematch vote card (server owns the rematch).
                    if (onlineRemoteActive) {
                      setRematchVotes({ 1: null, 2: null });
                      setSessionOver(false);
                      setPlayAgainOpen(true);
                      return;
                    }
                    const singleSession = (match?.type || 'single') === 'single';
                    if (singleSession) {
                      const format = matchRef.current || match || DEFAULT_MATCH;
                      const winner = (lastRackWinner === 1 || lastRackWinner === 2)
                        ? lastRackWinner
                        : null;
                      const rule = format.breakRule || 'alternate';
                      const effectiveRule = (winner == null && (rule === 'winner' || rule === 'loser'))
                        ? 'alternate'
                        : rule;
                      const breaker = nextBreaker({
                        breakRule: effectiveRule,
                        lastBreaker: lastBreakerRef.current,
                        winner: winner ?? 1
                      });
                      startFreshRack({
                        clearScores: false,
                        requestFlip: false,
                        breakerSeat: breaker
                      });
                      return;
                    }
                    startFreshRack({
                      clearScores: true,
                      requestFlip: true
                    });
                  }}
                >
                  Play again
                </button>
                )}
                <button
                  type="button"
                  className={styles.declineButton}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                  }}
                  onPointerUp={(event) => {
                    if (event.button > 0) return;
                    event.preventDefault();
                    event.stopPropagation();
                    try {
                      clearActiveMatchSaveForSession(sessionRuntimeRef.current?.getSnapshot?.());
                    } catch { /* isolate */ }
                    if (onLeaveMatch) {
                      onLeaveMatch();
                      return;
                    }
                    // Offline only — never open Edit match as a fake "menu" online.
                    if (onlineRemoteActive) return;
                    if (onEditPlayers) onEditPlayers();
                    else setLocalSetupOpen(true);
                  }}
                >
                  Back to menu
                </button>
              </div>
            </TableDecisionCard>
          )}
          {showPocketChoice && (
            <OnePocketChoice
              breakerName={nameFor(
                (pendingDecisionToPlayer === 1 || pendingDecisionToPlayer === 2)
                  ? pendingDecisionToPlayer
                  : (lastBreakerRef.current === 2 ? 2 : 1)
              )}
              onChoose={chooseOnePocket}
              canChoose={showDecisionActions}
            />
          )}
          {showPushOutOffer && !humanControlsBlocked && (
            <TableDecisionCard>
              <h3>Push Out?</h3>
              <p>
                {nameFor(gameState.currentPlayer)}, you can push out on this first shot after a legal break.
                The cue ball does not have to hit a ball or a rail. After a push out,
                your opponent chooses whether to take the table or give the shot back.
              </p>
              <div className={styles.pushOutButtons}>
                <button
                  type="button"
                  className={styles.pushOutChoiceButton}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                  }}
                  onPointerUp={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    setPushOutDeclared(true);
                    setPushDeclined(false);
                    setShowPushOutOffer(false);
                  }}
                >
                  Push Out
                </button>
                <button
                  type="button"
                  className={styles.shootNormalButton}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                  }}
                  onPointerUp={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    setPushOutDeclared(false);
                    setPushDeclined(true);
                    setShowPushOutOffer(false);
                  }}
                >
                  Shoot Normally
                </button>
              </div>
            </TableDecisionCard>
          )}
          {showPushOutDecision && (
            <TableDecisionCard>
                <h3>Push Out Result</h3>
                {!showDecisionActions ? (
                  <p>
                    {decisionActorIsComputer
                      ? 'Computer is deciding whether to take this leave or give the shot back.'
                      : `${nameFor(pendingDecisionToPlayer)} is deciding whether to take this leave or give the shot back.`}
                  </p>
                ) : (
                  <>
                    <p>
                      {nameFor(pendingDecisionToPlayer === 1 || pendingDecisionToPlayer === 2
                        ? pendingDecisionToPlayer
                        : (shotPlayer === 1 ? 2 : 1))}, the push out is done.
                      Take this leave, or give the shot back to {nameFor(
                        pendingDecisionToPlayer === 1
                          ? 2
                          : pendingDecisionToPlayer === 2
                            ? 1
                            : shotPlayer
                      )}.
                    </p>
                    <div className={styles.pushOutButtons}>
                      <button
                        type="button"
                        className={styles.acceptButton}
                        onPointerDown={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                        }}
                        onPointerUp={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          takeDecision(acceptPushOut);
                        }}
                      >
                        Take the table
                      </button>
                      <button
                        type="button"
                        className={styles.declineButton}
                        onPointerDown={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                        }}
                        onPointerUp={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          takeDecision(declinePushOut);
                        }}
                      >
                        Give shot back
                      </button>
                    </div>
                  </>
                )}
            </TableDecisionCard>
          )}
          {showIllegalPocketOption && (
            <TableDecisionCard>
                <h3>Illegally Pocketed Balls</h3>
                {!showDecisionActions ? (
                  <p>
                    {decisionActorIsComputer
                      ? 'Computer is deciding whether to accept the table or require a re-shot.'
                      : `${nameFor(pendingDecisionToPlayer)} is deciding whether to accept the table or require a re-shot.`}
                  </p>
                ) : (
                  <>
                    <p>{nameFor(pendingDecisionToPlayer === 1 || pendingDecisionToPlayer === 2
                      ? pendingDecisionToPlayer
                      : (shotPlayer === 1 ? 2 : 1))}, balls were illegally pocketed:</p>
                    <ul>
                      {illegallyPocketedBalls.map(ball => (
                        <li key={ball.id}>
                          Ball {ball.id} {ball.id === moneyBall ? '(will be spotted)' : '(remains pocketed)'}
                        </li>
                      ))}
                    </ul>
                    <p>Do you want to:</p>
                    <div className={styles.pushOutButtons}>
                      <button
                        type="button"
                        className={styles.acceptButton}
                        onPointerDown={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                        }}
                        onPointerUp={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          takeDecision(acceptIllegalTable);
                        }}
                      >
                        Accept Table
                      </button>
                      <button
                        type="button"
                        className={styles.declineButton}
                        onPointerDown={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                        }}
                        onPointerUp={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          takeDecision(requireReshot);
                        }}
                      >
                        Require Re-Shot
                      </button>
                    </div>
                  </>
                )}
            </TableDecisionCard>
          )}
          {showOpeningBreakViolation && (
            <TableDecisionCard>
              <h3>Opening Break Violation</h3>
              {!showDecisionActions ? (
                <p>
                  {decisionActorIsComputer
                    ? 'Computer is deciding…'
                    : `${nameFor(pendingDecisionToPlayer)} is deciding…`}
                </p>
              ) : (
                <>
                  <p>
                    Opening break foul: no called ball was pocketed, and the cue plus two object
                    balls did not all hit a cushion (−2). Accept the table, or require a full
                    re-rack and a new opening break.
                  </p>
                  <div className={styles.pushOutButtons}>
                    <button
                      type="button"
                      className={styles.acceptButton}
                      onPointerUp={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        takeDecision(() => {
                          const runtime = sessionRuntimeRef.current;
                          const adapter = runtime?.humanForSeat?.(seatForPendingDecision())
                            || runtime?.human;
                          adapter?.resolveDecision?.(HOST_DECISION_ACTION_OPTIONS.acceptOpeningBreakTable);
                          setShowOpeningBreakViolation(false);
                        });
                      }}
                    >
                      Accept table
                    </button>
                    <button
                      type="button"
                      className={styles.declineButton}
                      onPointerUp={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        takeDecision(() => {
                          const runtime = sessionRuntimeRef.current;
                          const adapter = runtime?.humanForSeat?.(seatForPendingDecision())
                            || runtime?.human;
                          adapter?.resolveDecision?.(HOST_DECISION_ACTION_OPTIONS.requireOpeningBreakRerack);
                          setShowOpeningBreakViolation(false);
                        });
                      }}
                    >
                      Require re-rack
                    </button>
                  </div>
                </>
              )}
            </TableDecisionCard>
          )}
          {showDeliberateFoulChoice && (
            <TableDecisionCard>
              <h3>Deliberate Foul — Your Choice</h3>
              {!showDecisionActions ? (
                <p>
                  {decisionActorIsComputer
                    ? 'Computer is deciding…'
                    : `${nameFor(pendingDecisionToPlayer)} is deciding…`}
                </p>
              ) : (
                <>
                  <p>
                    Deliberate foul committed (CSI 6-17). −16 points. Choose how to continue:
                  </p>
                  <div className={styles.pushOutButtons}>
                    <button
                      type="button"
                      className={styles.acceptButton}
                      onPointerUp={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        takeDecision(() => {
                          const runtime = sessionRuntimeRef.current;
                          const adapter = runtime?.humanForSeat?.(seatForPendingDecision())
                            || runtime?.human;
                          adapter?.resolveDecision?.(HOST_DECISION_ACTION_OPTIONS.acceptDeliberateFoulTable);
                          setShowDeliberateFoulChoice(false);
                        });
                      }}
                    >
                      Accept table
                    </button>
                    <button
                      type="button"
                      className={styles.declineButton}
                      onPointerUp={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        takeDecision(() => {
                          const runtime = sessionRuntimeRef.current;
                          const adapter = runtime?.humanForSeat?.(seatForPendingDecision())
                            || runtime?.human;
                          adapter?.resolveDecision?.(HOST_DECISION_ACTION_OPTIONS.deliberateFoulKitchenBIH);
                          setShowDeliberateFoulChoice(false);
                        });
                      }}
                    >
                      Kitchen ball in hand
                    </button>
                    <button
                      type="button"
                      className={styles.declineButton}
                      onPointerUp={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        takeDecision(() => {
                          const runtime = sessionRuntimeRef.current;
                          const adapter = runtime?.humanForSeat?.(seatForPendingDecision())
                            || runtime?.human;
                          adapter?.resolveDecision?.(HOST_DECISION_ACTION_OPTIONS.deliberateFoulRerack);
                          setShowDeliberateFoulChoice(false);
                        });
                      }}
                    >
                      Require re-rack
                    </button>
                  </div>
                </>
              )}
            </TableDecisionCard>
          )}
          {showIllegalBreakOption && (
            <TableDecisionCard>
              <h3>Illegal Break</h3>
              {!showDecisionActions ? (
                <p>
                  {decisionActorIsComputer
                    ? 'Computer is choosing who breaks the re-rack.'
                    : `${nameFor(pendingDecisionToPlayer)} is choosing who breaks the re-rack.`}
                </p>
              ) : (
                <>
                  <p>
                    {nameFor(
                      (() => {
                        try {
                          const to = sessionRuntimeRef.current?.getSnapshot?.()?.pendingDecision?.toPlayer;
                          if (to === 1 || to === 2) return to;
                        } catch { /* isolate */ }
                        return shotPlayer === 1 ? 2 : 1;
                      })()
                    )}
                    , the break was illegal
                    (need a pocketed ball or four object balls to a rail). No ball in hand.
                  </p>
                  <p>Choose who breaks the re-rack:</p>
                  <div className={styles.pushOutButtons}>
                    <button
                      type="button"
                      className={styles.acceptButton}
                      onPointerDown={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                      }}
                      onPointerUp={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        takeDecision(takeIllegalBreakMyself);
                      }}
                    >
                      I&apos;ll break
                    </button>
                    <button
                      type="button"
                      className={styles.declineButton}
                      onPointerDown={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                      }}
                      onPointerUp={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        takeDecision(forceOriginalBreakAgain);
                      }}
                    >
                      {nameFor(
                        (() => {
                          if (shotPlayer === 1 || shotPlayer === 2) return shotPlayer;
                          // Online: only the shooter's client set shotPlayer — the breaker is the other seat.
                          const to = Number(pendingDecisionToPlayer);
                          return to === 1 ? 2 : to === 2 ? 1 : null;
                        })()
                      )} breaks again
                    </button>
                  </div>
                </>
              )}
            </TableDecisionCard>
          )}
          </div>
        </div>

        {sideCueActive ? (
          <div className={styles.sideCueSlot}>
            {canAdmin && (
              <button
                type="button"
                className={styles.sideCueModeToggle}
                onClick={toggleSideCue}
                title="Show the Power / Spin meters"
              >
                Meters
              </button>
            )}
            <SideCueShootPanel
              enabled={
                aimLocked
                && !humanControlsBlocked
                && !gameState.isAnimating
                && !sessionOver
                && !playAgainOpen
                && !awaitingPlayAgain
                && !computerTurn
                && !isSettlementLocked(settlementFault)
                && !showPushOutOffer
                && !!gameState.cueBall?.visible
              }
              cueBall={gameState.cueBall}
              aimAngle={aimAngle}
              onFire={onSideCueFire}
              onTipPreview={onSideCueTipPreview}
              tipResetKey={sideCueTipResetKey}
              tipSeed={coachTipSeed}
              compact={sideCueCompact}
              suggestedPower={
                powerSuggestion && !gameState.isAnimating && !computerTurn
                  ? powerSuggestion.power
                  : null
              }
              suggestedLabel={
                powerSuggestion && !gameState.isAnimating && !computerTurn
                  ? formatSuggestedPowerLabel(powerSuggestion)
                  : ''
              }
              suggestedTitle={patternHelpHintTitle(powerSuggestion, patternHelpOn)}
              height={
                sideCueCompact
                  ? (
                    // Portrait docks a short cue strip under the table; landscape overlays the felt height.
                    typeof window !== 'undefined'
                    && window.matchMedia('(max-width: 520px) and (orientation: portrait)').matches
                      ? 148
                      : Math.max(
                        120,
                        Math.min(
                          280,
                          Math.round((tableStageRef.current?.clientHeight || tableContainerRef.current?.clientHeight || 180) - 40)
                        )
                      )
                  )
                  : Math.max(
                    200,
                    Math.min(
                      248,
                      Math.round((tableStageRef.current?.clientHeight || tableContainerRef.current?.clientHeight || 280) - 148)
                    )
                  )
              }
            />
          </div>
        ) : (
        <div className={styles.englishControl}>
          {canAdmin && (
            <button
              type="button"
              className={styles.sideCueModeToggle}
              onClick={toggleSideCue}
              title="Use Side Cue"
            >
              Side Cue
            </button>
          )}
          <label>Spin</label>
          <div className={styles.englishBody}>
             <div
               ref={spinBallRef}
               className={styles.spinBall}
               title="Drag to set spin · scroll to fine-tune · Shift+scroll for finer"
               onPointerDown={(event) => {
                 event.currentTarget.setPointerCapture(event.pointerId);
                 handleEnglishMouseDown(event);
               }}
               onPointerMove={(event) => {
                 if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                 handleEnglishMouseMove(event);
               }}
               onPointerUp={handleEnglishMouseUp}
               onPointerCancel={handleEnglishMouseUp}
             >
               <div
                 className={styles.cueTip}
                 style={{
                   left: `calc(50% + ${Math.cos(englishDirection * Math.PI / 180) * english * 38}%)`,
                   top: `calc(50% + ${Math.sin(englishDirection * Math.PI / 180) * english * 38}%)`
                 }}
               />
               </div>
             
             {english === 0 ? (
              <div className={styles.spinReadout}>No Spin</div>
            ) : (
              <div className={styles.spinReadout} style={{ color: getSpinColor(englishDirection) }}>
                {getSpinType(englishDirection)}
              </div>
            )}
            <button
              type="button"
              className={styles.spinReset}
              style={{ visibility: english === 0 ? 'hidden' : 'visible' }}
              onClick={() => {
                setEnglish(0);
                setEnglishDirection(0);
              }}
            >
              Reset
            </button>
          </div>
        </div>
        )}
        <div className={styles.clusterShoot}>
          <div className={styles.shootRow}>
            <div className={styles.nudgeControl}>
              <button
                type="button"
                className={`${styles.fineAimButton} ${styles.fineAimLeft}`}
                aria-label="Nudge aim left"
                disabled={tableLocked || gameState.isAnimating || humanControlsBlocked}
                onPointerDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* hold stays on the button */ }
                  startFineAim(-1);
                }}
                onPointerUp={stopFineAim}
                onPointerCancel={stopFineAim}
              >
                ‹
              </button>
              <span className={styles.nudgeLabel} aria-hidden="true">Nudge</span>
            </div>
            <button
              type="button"
              className={styles.shootButton}
              disabled={sessionOver || playAgainOpen || awaitingPlayAgain || computerTurn || humanControlsBlocked || gameState.isAnimating || isSettlementLocked(settlementFault) || (!meterOpen && !isEight && aimLocked && needsCall)}
              onPointerDown={(event) => event.preventDefault()}
              onPointerUp={(event) => {
                if (event.button > 0) return;
                if (sessionOver || playAgainOpen || awaitingPlayAgain || humanControlsBlocked || isSettlementLocked(settlementFault)) return;
                pressShoot();
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                if (sessionOver || playAgainOpen || awaitingPlayAgain || humanControlsBlocked || isSettlementLocked(settlementFault)) return;
                pressShoot();
              }}
            >
              {isSettlementLocked(settlementFault)
                ? 'Locked'
                : (sessionOver || playAgainOpen || awaitingPlayAgain ? 'Finished' : shootLabel)}
            </button>
            <div className={styles.nudgeControl}>
              <button
                type="button"
                className={`${styles.fineAimButton} ${styles.fineAimRight}`}
                aria-label="Nudge aim right"
                disabled={tableLocked || gameState.isAnimating || humanControlsBlocked}
                onPointerDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* hold stays on the button */ }
                  startFineAim(1);
                }}
                onPointerUp={stopFineAim}
                onPointerCancel={stopFineAim}
              >
                ›
              </button>
              <span className={styles.nudgeLabel} aria-hidden="true">Nudge</span>
            </div>
          </div>
          {strokeHint && !rackFinished && (
            <p className={styles.strokeHint} role="status">{strokeHint}</p>
          )}
        </div>
        </div>

      </div>

      <div
        className={`${styles.ballTracker}${isEight ? ` ${styles.ballTrackerEight}` : ''}`}
        aria-label="Balls remaining"
      >
        {ballIds.map((id) => {
          const ball = gameState.balls.find((entry) => entry.id === id);
          const made = Boolean(ball?.pocketed);
          const lowest = isPlay(gameState.gamePhase) && isRotation ? getLowestNumberedBall() : null;
          const legalNow = isEight
            ? legalObjectBallIds(gameState.balls, playerGroups, gameState.currentPlayer, {
                isBreak: isBreak(gameState.gamePhase)
              })
            : null;
          // Straight Pool: highlight called ball only (every object is legal — no "next" ball).
          const isNext = !made && (isStraightPool
            ? calledBall === id
            : isEight
              ? legalNow?.includes(id)
              : lowest?.id === id);
          const canCall = !tableLocked
            && callShot
            && (isPlay(gameState.gamePhase) || (isStraightPool && isBreak(gameState.gamePhase)))
            && !isPushOut
            && !gameState.isAnimating
            && !made
            && !humanControlsBlocked
            && (isStraightPool || !isEight || legalNow?.includes(id));
          const isStripeBall = isEight && id >= 9 && id <= 15;
          const isSolidBall = isEight && id >= 1 && id <= 7;
          const isCalledLook = !made && (
            calledBall === id
            || (isRotation && lowest?.id === id)
          );
          const className = [
            styles.trackerBall,
            made ? styles.trackerBallMade : '',
            isNext ? styles.trackerBallNext : '',
            canCall ? styles.trackerBallCallable : '',
            isCalledLook ? styles.trackerBallCalled : '',
            isStripeBall ? styles.trackerBallStripe : '',
            isSolidBall ? styles.trackerBallSolid : ''
          ].filter(Boolean).join(' ');
          return (
            <img
              key={id}
              src={ballImages[id]}
              alt={made ? `${id}-ball pocketed` : `${id}-ball`}
              className={className}
              draggable={false}
              onClick={canCall ? () => handleTrackerBallClick(id) : undefined}
            />
          );
        })}
      </div>

      {menuSlot ? createPortal(gameMenu, menuSlot) : gameMenu}
      {!onlineRemoteActive && !onEditPlayers && localSetupOpen && (
        <PlayerSetupModal
          initialNames={playerNames}
          initialVsComputer={vsComputer}
          initialMatch={match}
          title="Edit match"
          confirmLabel="Save"
          onConfirm={({ names, vsComputer: computer, match: nextMatch }) => {
            setLocalNames(names);
            setLocalVsComputer(computer);
            if (nextMatch) setLocalMatch(nextMatch);
            setComputerArmed(false);
            computerBusy.current = false;
            setLocalSetupOpen(false);
          }}
          onCancel={() => setLocalSetupOpen(false)}
          onCancelMatch={() => {
            setLocalSetupOpen(false);
            setLocalNames({ 1: '', 2: '' });
            setLocalVsComputer(false);
            setLocalMatch(DEFAULT_MATCH);
            const cleared = { 1: 0, 2: 0 };
            localScoresRef.current = cleared;
            setLocalScores(cleared);
            gameOverRef.current = false;
            rackWinRecordedRef.current = false;
            setSessionOver(false);
            setLastRackWinner(null);
            setLastWinReason(null);
            setComputerArmed(false);
            computerBusy.current = false;
            lastBreakerRef.current = 1;
            setGameState((prev) => ({
              ...prev,
              balls: initializeBalls(),
              cueBall: { x: 100, y: 150, originalX: 100, originalY: 150, vx: 0, vy: 0, visible: true, isMoving: false, rotation: 0, rotationSpeed: 0 },
              isAnimating: false,
              gamePhase: 'break',
              ballInHand: false,
              scratchOccurred: false,
              currentPlayer: 1
            }));
            setConsecutiveFouls({ 1: 0, 2: 0 });
            threeFoulWarnedRef.current = { 1: false, 2: false };
            setCalledBall(null);
            setCalledPocket(null);
            setCallCleared(false);
            setAimLocked(false);
            setTurnCue((cue) => cue + 1);
          }}
        />
      )}
    </div>
  );
};

export default SimplePoolGame;
 