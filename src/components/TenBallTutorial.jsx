import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
// Soft bump so Vite reloads Play Pool when cue draw changes (v7-plain-white).
import SimplePoolGame from './tenball/SimplePoolGame';
import TutorialRules from './tenball/TutorialRules';
import GameModeSelector from './tenball/GameModeSelector';
import PlayerSetupModal from './tenball/PlayerSetupModal';
import CoinFlipBreak from './tenball/CoinFlipBreak';
import { DEFAULT_MATCH } from './tenball/matchFormat';
import { nextSessionTally, readSessionScores } from './tenball/sessionTally';
import TipManager, { writeMutedTipSeats } from './tenball/TipManager';
import { EIGHTBALL_TUTORIAL_STEPS, NINEBALL_TUTORIAL_STEPS, ONE_POCKET_TUTORIAL_STEPS, STRAIGHT_POOL_TUTORIAL_STEPS, TUTORIAL_STEPS } from './tenball/tutorialGuide';
import { HOW_TO_PLAY_TOPIC } from './tenball/learnTopics';
import LearnTopicModal from './tenball/LearnTopicModal';
import { GAME_EIGHT, GAME_NINE, GAME_ONE_POCKET, GAME_STRAIGHT, GAME_TEN, getGameRules } from './tenball/gameRules';
import { getPlayPoolAdminSettings } from './tenball/admin/playPoolAdminStore';
import usePlayPoolAdminSettings from './tenball/admin/usePlayPoolAdminSettings';
import usePlayPoolPageVisitTracker from './tenball/visits/usePlayPoolPageVisitTracker';
import { playPoolSessionView } from './tenball/visits/playPoolVisitPages';
import { releaseSessionMount } from './tenball/session/host/createSessionMatchRuntime.js';
import {
  createSessionRngBundle,
  freshMatchSeed
} from './tenball/session/rng/sessionRng.js';
import {
  listActiveMatchSummariesByDiscipline,
  countActiveSavesForDiscipline,
  loadActiveMatchSave,
  clearActiveMatchSave,
  loadReplayMatchSave,
  MAX_ACTIVE_SAVES_PER_DISCIPLINE
} from './tenball/session/persist/index.js';
import ResumeMatchPanel from './tenball/persist/ResumeMatchPanel.jsx';
import OnlinePrivateLobby from './tenball/online/OnlinePrivateLobby.jsx';
import { LobbyChatProvider } from './tenball/online/chat/LobbyChatContext.jsx';
import ChatDock from './tenball/online/chat/ChatDock.jsx';
import { wakePlayPoolMpServer } from './tenball/online/mpConfig.js';
import { readActiveOnlineRoom } from './tenball/online/onlineActiveRoom.js';
import useFitToViewport from './tenball/online/useFitToViewport.js';
import PlayPoolTableErrorBoundary from './tenball/PlayPoolTableErrorBoundary.jsx';
import usePlayPoolAccount from './tenball/account/usePlayPoolAccount.js';
import usePlayPoolBackNav from './tenball/usePlayPoolBackNav.js';
import LeaveGameConfirmModal from './tenball/LeaveGameConfirmModal.jsx';
import styles from './tenball/TenBallTutorial.module.css';

const DISCIPLINE_LABEL = {
  [GAME_TEN]: '10-Ball',
  [GAME_NINE]: '9-Ball',
  [GAME_EIGHT]: '8-Ball',
  [GAME_ONE_POCKET]: 'One Pocket',
  [GAME_STRAIGHT]: 'Straight Pool'
};

function modeToDiscipline(mode) {
  if (mode === 'tutorial' || mode === 'play') return GAME_TEN;
  if (mode === 'nine-tutorial' || mode === 'nine-play') return GAME_NINE;
  if (mode === 'eight-tutorial' || mode === 'eight-play') return GAME_EIGHT;
  if (mode === 'onepocket-tutorial' || mode === 'onepocket-play') return GAME_ONE_POCKET;
  if (mode === 'straightpool-tutorial' || mode === 'straightpool-play') return GAME_STRAIGHT;
  if (mode === `${GAME_TEN}-online-private`) return GAME_TEN;
  if (mode === `${GAME_NINE}-online-private`) return GAME_NINE;
  if (mode === `${GAME_EIGHT}-online-private`) return GAME_EIGHT;
  if (mode === `${GAME_ONE_POCKET}-online-private`) return GAME_ONE_POCKET;
  if (mode === `${GAME_STRAIGHT}-online-private`) return GAME_STRAIGHT;
  return null;
}

function sessionMountKeyFor(gameKey, discipline = '') {
  // Include discipline so an 8-Ball mount can never be reattached as 9-Ball (HMR / leave bugs).
  const d = discipline || 'unknown';
  return `pp-match-${d}-${gameKey}`;
}

function clearPlayPoolFoulBanner() {
  try {
    sessionStorage.removeItem('frph-play-pool-foul-notice');
  } catch {
    /* private mode */
  }
}

const TenBallTutorial = ({ fromLogin = false, onBackToLogin, canAdmin = false, rendererLab = false }) => {
  const adminSettings = usePlayPoolAdminSettings();
  const playPoolAccount = usePlayPoolAccount();
  // menu, tutorial, game, online — a refresh while seated online goes back to that table.
  const [currentMode, setCurrentMode] = useState(() => (readActiveOnlineRoom() ? 'online' : 'menu'));
  const [gameType, setGameType] = useState(GAME_TEN);
  /** Set when the launcher's "Watch live game" opens a spectator table. */
  const [watchRoomId, setWatchRoomId] = useState(null);
  const [lessonOn, setLessonOn] = useState(true);
  usePlayPoolPageVisitTracker(
    playPoolSessionView({
      gameType,
      lessonOn,
      mode: currentMode === 'menu' ? 'menu' : 'game'
    })
  );
  const [tutorialStep, setTutorialStep] = useState(0);
  const [showHints, setShowHints] = useState(true);
  const [showRules, setShowRules] = useState(true);
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [playerNames, setPlayerNames] = useState({ 1: '', 2: '' });
  const [vsComputer, setVsComputer] = useState(() => getPlayPoolAdminSettings().defaultVsComputer !== false);
  const [match, setMatch] = useState(DEFAULT_MATCH);
  const [setupOpen, setSetupOpen] = useState(false);
  const [flipOpen, setFlipOpen] = useState(false);
  const [openingBreaker, setOpeningBreaker] = useState(1);
  const [gameKey, setGameKey] = useState(0);
  const [pendingMatchStart, setPendingMatchStart] = useState(false);
  /** Phase 5 — one seed per flip/match; coin flip + session share derived streams. */
  const [matchSeed, setMatchSeed] = useState(() => freshMatchSeed());
  const matchRng = useMemo(() => createSessionRngBundle(matchSeed), [matchSeed]);
  /** Phase 6 — resume / isolated replay. */
  const [resumeCheckpoint, setResumeCheckpoint] = useState(null);
  const [replayMode, setReplayMode] = useState(false);
  const [saveSummaries, setSaveSummaries] = useState(() => ({
    byDiscipline: listActiveMatchSummariesByDiscipline()
  }));
  const pendingMatchStartRef = useRef(false);
  pendingMatchStartRef.current = pendingMatchStart;
  /** Exact mount key last handed to SimplePoolGame — release this, not a rebuilt key. */
  const activeMountKeyRef = useRef(null);
  const releaseActiveMount = useCallback(() => {
    const key = activeMountKeyRef.current;
    if (key) {
      releaseSessionMount(key);
      activeMountKeyRef.current = null;
    }
  }, []);

  const refreshSaveSummaries = useCallback(() => {
    setSaveSummaries({
      byDiscipline: listActiveMatchSummariesByDiscipline()
    });
  }, []);

  useEffect(() => {
    if (currentMode === 'menu') refreshSaveSummaries();
  }, [currentMode, refreshSaveSummaries]);

  const openCoinFlip = useCallback(() => {
    // New match / play-again flip — never carry a foul banner into the next game.
    clearPlayPoolFoulBanner();
    setMatchSeed(freshMatchSeed());
    setFlipOpen(true);
  }, []);
  const rules = getGameRules(gameType);
  const tutorialSteps = gameType === GAME_NINE
    ? NINEBALL_TUTORIAL_STEPS
    : gameType === GAME_EIGHT
      ? EIGHTBALL_TUTORIAL_STEPS
      : gameType === GAME_ONE_POCKET
        ? ONE_POCKET_TUTORIAL_STEPS
        : gameType === GAME_STRAIGHT
          ? STRAIGHT_POOL_TUTORIAL_STEPS
          : TUTORIAL_STEPS;
  const [gameState, setGameState] = useState({
    player1Score: 0,
    player2Score: 0,
    currentPlayer: 1,
    gamePhase: 'break',
    rules: {
      callPocket: rules.callShot,
      pushOut: rules.pushOut !== false,
      threeFoulRule: rules.threeFoulRule !== false,
      jumpShots: true
    }
  });
  /** Last engine wins seen by the HUD ({ matchId, 1, 2 }) — scopes the single-game tally. */
  const matchWinsSeenRef = useRef(null);
  const sessionTallyRef = useRef(false);
  sessionTallyRef.current = (match?.type || 'single') === 'single' && !replayMode;

  const handleGameModeSelect = (mode) => {
    if (mode === 'online-private' || String(mode).endsWith('-online-private')) {
      const discipline = modeToDiscipline(mode) || gameType || GAME_TEN;
      setResumeCheckpoint(null);
      setReplayMode(false);
      setSetupOpen(false);
      setFlipOpen(false);
      setGameType(discipline);
      setWatchRoomId(null);
      setCurrentMode('online');
      return;
    }
    const discipline = modeToDiscipline(mode);
    if (!discipline) return;

    setResumeCheckpoint(null);
    setReplayMode(false);
    const savedCount = countActiveSavesForDiscipline(discipline);
    if (savedCount >= MAX_ACTIVE_SAVES_PER_DISCIPLINE) {
      const label = DISCIPLINE_LABEL[discipline] || 'this game';
      const proceed = window.confirm(
        `You already have ${MAX_ACTIVE_SAVES_PER_DISCIPLINE} saved ${label} matches. `
        + 'Starting a new match will replace the oldest save when this match is saved. Continue?'
      );
      if (!proceed) return;
    }

    setGameType(discipline);
    setLessonOn(String(mode).includes('tutorial'));
    setSetupOpen(true);
  };

  const continueSavedMatch = (summary) => {
    const selector = summary?.sessionId
      ? { sessionId: summary.sessionId, matchId: summary.matchId || undefined }
      : { discipline: summary?.discipline };
    const loaded = loadActiveMatchSave(selector);
    if (!loaded.ok) {
      window.alert(
        loaded.reason === 'storage-unavailable'
          ? 'Browser storage is unavailable, so the saved match cannot be opened.'
          : 'The saved match could not be loaded. It may be corrupt or from an incompatible version.'
      );
      if (loaded.discardSuggested && selector.sessionId) {
        clearActiveMatchSave(selector);
      }
      refreshSaveSummaries();
      return;
    }
    const cp = loaded.checkpoint;
    const a = cp.authority;
    const p = cp.presentation || {};
    releaseActiveMount();
    setResumeCheckpoint(cp);
    setReplayMode(false);
    setMatchSeed(a.matchSeed);
    setGameType(a.discipline || GAME_TEN);
    setVsComputer(p.vsComputer != null ? Boolean(p.vsComputer) : true);
    setPlayerNames(p.playerNames || { 1: '', 2: '' });
    setMatch(a.matchFormat || DEFAULT_MATCH);
    setLessonOn(Boolean(p.lessonOn));
    setOpeningBreaker(a.match?.lastBreaker || a.rules?.shooter || 1);
    const resumedWins = {
      1: Number(a.match?.wins?.[1]) || 0,
      2: Number(a.match?.wins?.[2]) || 0
    };
    matchWinsSeenRef.current = { matchId: a.match?.matchId ?? null, ...resumedWins };
    const tally = ((a.matchFormat || DEFAULT_MATCH).type || 'single') === 'single'
      ? readSessionScores(p.sessionScores, resumedWins)
      : resumedWins;
    setGameState((prev) => ({
      ...prev,
      player1Score: tally[1],
      player2Score: tally[2],
      currentPlayer: a.rules?.shooter || 1,
      gamePhase: a.rules?.phase || 'play'
    }));
    setGameKey((k) => k + 1);
    setCurrentMode(p.lessonOn ? 'tutorial' : 'game');
    setShowRules(false);
  };

  const discardSavedMatch = (summary) => {
    if (!window.confirm('Discard this unfinished saved match?')) return;
    if (summary?.sessionId) {
      clearActiveMatchSave({
        sessionId: summary.sessionId,
        matchId: summary.matchId || undefined
      });
    }
    refreshSaveSummaries();
  };

  const renderDisciplineResume = (discipline) => {
    const list = saveSummaries.byDiscipline?.[discipline] || [];
    if (!list.length) return null;
    return (
      <ResumeMatchPanel
        summaries={list}
        compact
        hideDisciplineInHeadline
        onContinue={continueSavedMatch}
        onDiscardActive={discardSavedMatch}
      />
    );
  };

  const replayLastMatch = () => {
    const loaded = loadReplayMatchSave();
    if (!loaded.ok) {
      window.alert('No completed match is available to replay.');
      refreshSaveSummaries();
      return;
    }
    const cp = loaded.checkpoint;
    const a = cp.authority;
    const p = cp.presentation || {};
    releaseActiveMount();
    setResumeCheckpoint(cp);
    setReplayMode(true);
    setMatchSeed(a.matchSeed);
    setGameType(a.discipline || GAME_TEN);
    setVsComputer(p.vsComputer != null ? Boolean(p.vsComputer) : true);
    setPlayerNames(p.playerNames || { 1: '', 2: '' });
    setMatch(a.matchFormat || DEFAULT_MATCH);
    setOpeningBreaker(a.match?.lastBreaker || 1);
    setGameState((prev) => ({
      ...prev,
      player1Score: Number(a.match?.wins?.[1]) || 0,
      player2Score: Number(a.match?.wins?.[2]) || 0,
      currentPlayer: a.rules?.shooter || 1,
      gamePhase: a.rules?.phase || 'play'
    }));
    setGameKey((k) => k + 1);
    setCurrentMode('game');
    setShowRules(false);
    setLessonOn(false);
  };

  // Prefer signed-in display name for seat 1 when opening setup (guest names unchanged).
  useEffect(() => {
    if (!playPoolAccount.signedIn || !playPoolAccount.account?.displayName) return;
    setPlayerNames((prev) => {
      if (prev?.[1]) return prev;
      return { ...prev, 1: playPoolAccount.account.displayName };
    });
  }, [playPoolAccount.signedIn, playPoolAccount.account?.displayName]);

  const confirmSetup = ({ names, vsComputer: computer, match: nextMatch, lessonOn: nextLesson }) => {
    setPlayerNames(names);
    setVsComputer(computer);
    if (nextMatch) setMatch(nextMatch);
    if (typeof nextLesson === 'boolean') {
      setLessonOn(nextLesson);
      // Mutes persist across games — "On" at setup must actually show tips again.
      if (nextLesson) {
        try { writeMutedTipSeats(new Set()); } catch { /* storage unavailable */ }
      }
    }
    setSetupOpen(false);
    if (currentMode === 'menu') {
      setPendingMatchStart(true);
      openCoinFlip();
      return;
    }
  };

  const finishFlip = (breaker) => {
    const startNew = pendingMatchStartRef.current || currentMode === 'menu';
    // Drop the previous latched session before remounting under a new gameKey.
    releaseActiveMount();
    clearPlayPoolFoulBanner();
    setResumeCheckpoint(null);
    setReplayMode(false);
    setOpeningBreaker(breaker);
    setFlipOpen(false);
    setPendingMatchStart(false);
    setGameKey((key) => key + 1);
    if (startNew) {
      setCurrentMode(lessonOn ? 'tutorial' : 'game');
      setTutorialStep(0);
      setShowHints(lessonOn);
      setShowRules(lessonOn);
      setGameState((prev) => ({
        ...prev,
        player1Score: 0,
        player2Score: 0,
        currentPlayer: breaker,
        gamePhase: 'break',
        rules: {
          ...prev.rules,
          callPocket: getGameRules(gameType).callShot,
          pushOut: getGameRules(gameType).pushOut !== false,
          threeFoulRule: getGameRules(gameType).threeFoulRule !== false
        }
      }));
      return;
    }
    // Keep session / match scores — only the opening breaker changes.
    setGameState((prev) => ({
      ...prev,
      currentPlayer: breaker,
      gamePhase: 'break'
    }));
  };

  const handleTutorialNext = () => {
    if (tutorialStep < tutorialSteps.length - 1) {
      setTutorialStep(tutorialStep + 1);
    } else {
      setShowRules(false);
    }
  };

  const handleTutorialBack = () => {
    if (tutorialStep > 0) {
      setTutorialStep(tutorialStep - 1);
    }
  };

  /**
   * Project absolute GameSession.match.wins into the parent HUD.
   * Never independently awards a win (safe under remount / duplicate terminal events).
   * Single-game sessions start a fresh engine match per game, so the HUD adds each
   * match's wins once (keyed by matchId) to keep a running session tally.
   */
  const handleMatchWins = useCallback((wins, _winner = null, matchId = null) => {
    const p1 = Number(wins?.[1]) || 0;
    const p2 = Number(wins?.[2]) || 0;
    const { seen, delta } = nextSessionTally(matchWinsSeenRef.current, wins, matchId);
    matchWinsSeenRef.current = seen;
    if (sessionTallyRef.current) {
      if (!delta[1] && !delta[2]) return;
      setGameState((prev) => ({
        ...prev,
        player1Score: (prev.player1Score || 0) + delta[1],
        player2Score: (prev.player2Score || 0) + delta[2]
      }));
      return;
    }
    setGameState((prev) => {
      if (prev.player1Score === p1 && prev.player2Score === p2) return prev;
      return {
        ...prev,
        player1Score: p1,
        player2Score: p2
      };
    });
  }, []);

  const resetGame = () => {
    const nextRules = getGameRules(gameType);
    setGameState({
      player1Score: 0,
      player2Score: 0,
      currentPlayer: 1,
      gamePhase: 'break',
      rules: {
        callPocket: nextRules.callShot,
        pushOut: nextRules.pushOut !== false,
        threeFoulRule: nextRules.threeFoulRule !== false,
        jumpShots: true
      }
    });
  };

  const cancelMatch = () => {
    releaseActiveMount();
    clearPlayPoolFoulBanner();
    setSetupOpen(false);
    setFlipOpen(false);
    setPendingMatchStart(false);
    setShowRules(false);
    setCurrentMode('menu');
    setPlayerNames({ 1: '', 2: '' });
    setVsComputer(getPlayPoolAdminSettings().defaultVsComputer !== false);
    setMatch(DEFAULT_MATCH);
    setOpeningBreaker(1);
    resetGame();
  };

  const leaveToMenu = useCallback(() => {
    releaseActiveMount();
    clearPlayPoolFoulBanner();
    setResumeCheckpoint(null);
    setReplayMode(false);
    setCurrentMode('menu');
    setShowRules(false);
    setSetupOpen(false);
    setFlipOpen(false);
    setPendingMatchStart(false);
    refreshSaveSummaries();
  }, [releaseActiveMount, refreshSaveSummaries]);

  const { setOnlineLive, leaveConfirmProps } = usePlayPoolBackNav({
    currentMode,
    replayMode,
    onLeaveToMenu: leaveToMenu
  });

  const [gameMenuSlot, setGameMenuSlot] = useState(null);
  const [gameChatOpen, setGameChatOpen] = useState(false);
  const playing = currentMode === 'tutorial' || currentMode === 'game';
  // Portrait phones: hug the play stack (table → cue → aim → balls → nav).
  // useFitToViewport would force a full-viewport shell and leave a canyon of empty space.
  const [portraitHugLayout, setPortraitHugLayout] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(max-width: 520px) and (orientation: portrait)').matches;
  });
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 520px) and (orientation: portrait)');
    const sync = () => setPortraitHugLayout(mq.matches);
    sync();
    if (mq.addEventListener) mq.addEventListener('change', sync);
    else mq.addListener(sync);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', sync);
      else mq.removeListener(sync);
    };
  }, []);
  // Offline live table: give the shell a definite height so the flex felt cannot
  // collapse to 0 after a desktop→phone resize (online already fits its own layout).
  const offlineLiveRef = useRef(null);
  useFitToViewport(offlineLiveRef, {
    enabled: playing && !portraitHugLayout,
    bottomGap: portraitHugLayout ? 8 : 40,
    minHeight: 280
  });
  const liveMountKey = playing ? sessionMountKeyFor(gameKey, gameType) : null;
  if (liveMountKey) activeMountKeyRef.current = liveMountKey;
  const rulesOpen = currentMode === 'tutorial' && showRules;
  // Pro tips wait until the rules tutorial is dismissed and the table is live.
  const tipsReady = lessonOn && playing && !rulesOpen && adminSettings.tipsEnabled !== false;
  // Online mounts its own TipManager (room discipline). Allow tips there even when
  // the local table TipManager is not mounted — otherwise shoot failures are silent.
  window.__tenballTipAllow = tipsReady
    || (currentMode === 'online' && adminSettings.tipsEnabled !== false);

  useEffect(() => {
    if (!tipsReady) {
      window.tipManager = null;
      window.dispatchEvent(new CustomEvent('tableTipVisibility', { detail: { open: false } }));
      return undefined;
    }
    window.dispatchEvent(new CustomEvent('tableTipAudience'));
    return undefined;
  }, [tipsReady]);

  const watchLiveGame = (game) => {
    if (!game?.roomId) return;
    void wakePlayPoolMpServer();
    setResumeCheckpoint(null);
    setReplayMode(false);
    setSetupOpen(false);
    setFlipOpen(false);
    if (game.discipline) setGameType(game.discipline);
    setWatchRoomId(game.roomId);
    setCurrentMode('online');
  };

  const renderLauncherMenu = () => (
    <GameModeSelector
      onModeSelect={handleGameModeSelect}
      onWatchLive={watchLiveGame}
      fromLogin={fromLogin}
      canAdmin={canAdmin}
      rendererLab={rendererLab}
      renderDisciplineResume={renderDisciplineResume}
      accountBarProps={{
        account: playPoolAccount.account,
        ready: playPoolAccount.ready,
        busy: playPoolAccount.busy,
        error: playPoolAccount.error,
        onSignIn: playPoolAccount.signIn,
        onSignOut: playPoolAccount.signOut,
        onClearError: playPoolAccount.clearError
      }}
    />
  );

  const renderContent = () => {
    switch (currentMode) {
      case 'menu':
        return renderLauncherMenu();

      case 'online':
        return (
          <OnlinePrivateLobby
            key={watchRoomId ? `watch-${watchRoomId}` : 'lobby'}
            watchRoomId={watchRoomId}
            onBack={() => {
              setWatchRoomId(null);
              setCurrentMode('menu');
            }}
            initialDiscipline={gameType}
            preferredDisplayName={playPoolAccount.account?.displayName || ''}
            statsAccount={playPoolAccount.account}
            backdrop={renderLauncherMenu()}
            onLiveChange={setOnlineLive}
          />
        );

      case 'tutorial':
      case 'game':
        return (
          <div className={`${styles.tutorialContainer} pool-game-live`} ref={offlineLiveRef}>
            <PlayPoolTableErrorBoundary
              label="offline"
              onRetry={() => setGameKey((k) => k + 1)}
            >
              <SimplePoolGame
                key={`${gameType}-${gameKey}`}
                gameType={gameType}
                initialBreaker={openingBreaker}
                sessionEngine
                sessionMountKey={liveMountKey}
                matchSeed={matchSeed}
                resumeCheckpoint={resumeCheckpoint}
                onResumeHydrated={() => setResumeCheckpoint(null)}
                replayMode={replayMode}
                getPresentationMeta={() => ({
                  playerNames,
                  vsComputer,
                  lessonOn,
                  sessionScores: { 1: gameState.player1Score, 2: gameState.player2Score }
                })}
                lessonOn={lessonOn}
                onMatchWins={handleMatchWins}
                playerNames={playerNames}
                vsComputer={vsComputer}
                matchScores={{ 1: gameState.player1Score, 2: gameState.player2Score }}
                matchFormat={match}
                onRestartMatch={() => setGameState((prev) => ({
                  ...prev,
                  player1Score: 0,
                  player2Score: 0
                }))}
                onRequestFirstBreak={() => {
                  // Never hydrate a finished/paused checkpoint into play-again.
                  setResumeCheckpoint(null);
                  setReplayMode(false);
                  setPendingMatchStart(false);
                  openCoinFlip();
                }}
                coinFlipOpen={flipOpen}
                onEditPlayers={() => setSetupOpen(true)}
                onContinue={({ names, vsComputer: computer }) => {
                  setPlayerNames(names);
                  setVsComputer(computer);
                }}
                onLeaveMatch={() => {
                  releaseActiveMount();
                  clearPlayPoolFoulBanner();
                  setResumeCheckpoint(null);
                  setReplayMode(false);
                  setCurrentMode('menu');
                  setShowRules(false);
                  setSetupOpen(false);
                  setFlipOpen(false);
                  setPendingMatchStart(false);
                  refreshSaveSummaries();
                }}
                menuSlot={gameMenuSlot}
                statsAccount={playPoolAccount.account}
                canAdmin={canAdmin}
                allowRoomRenderer={rendererLab || canAdmin}
                startInRoom={rendererLab}
              />
            </PlayPoolTableErrorBoundary>
          </div>
        );

      default:
        return (
          <GameModeSelector
            onModeSelect={handleGameModeSelect}
            canAdmin={canAdmin}
            rendererLab={rendererLab}
            renderDisciplineResume={renderDisciplineResume}
            accountBarProps={{
              account: playPoolAccount.account,
              ready: playPoolAccount.ready,
              busy: playPoolAccount.busy,
              error: playPoolAccount.error,
              onSignIn: playPoolAccount.signIn,
              onSignOut: playPoolAccount.signOut,
              onClearError: playPoolAccount.clearError
            }}
          />
        );
    }
  };

  return (
    <LobbyChatProvider accountName={playPoolAccount.account?.displayName || ''}>
    <div className={`${styles.container}${playing ? '' : ` ${styles.menuMode}`}`}>
      {renderContent()}

      {tipsReady && (
        <TipManager
          gameType={gameType}
          onTipShown={(tipKey) => console.log(`Tip shown: ${tipKey}`)}
          ref={(tipManagerRef) => {
            if (tipManagerRef) {
              window.tipManager = tipManagerRef;
            }
          }}
        />
      )}

      {playing && (
        <div className={styles.navigation}>
          {!fromLogin && (
            <button
              className={styles.backButton}
              onClick={() => {
                releaseActiveMount();
                setCurrentMode('menu');
              }}
            >
              ← Back to Menu
            </button>
          )}
          {!rulesOpen && (
            <button
              className={styles.backButton}
              onClick={() => {
                setCurrentMode('tutorial');
                setShowRules(true);
                setTutorialStep(0);
              }}
            >
              Game Tutorial
            </button>
          )}
          <button
            type="button"
            className={styles.backButton}
            onClick={() => setShowHowToPlay(true)}
          >
            How to Play
          </button>
          <ChatDock popUp open={gameChatOpen} onOpenChange={setGameChatOpen} tab="lobby" />
          <div ref={setGameMenuSlot} className={styles.gameMenuSlot} />
        </div>
      )}

      <LearnTopicModal
        topic={showHowToPlay ? HOW_TO_PLAY_TOPIC : null}
        onClose={() => setShowHowToPlay(false)}
      />

      <LeaveGameConfirmModal {...leaveConfirmProps} />

      {rulesOpen && (
        <TutorialRules
          step={tutorialSteps[tutorialStep]}
          currentStep={tutorialStep}
          totalSteps={tutorialSteps.length}
          onNext={handleTutorialNext}
          onBack={handleTutorialBack}
          onSkip={() => setShowRules(false)}
          title={
            gameType === GAME_NINE
              ? '9-Ball Rules Tutorial'
              : gameType === GAME_EIGHT
                ? '8-Ball Rules Tutorial'
                : gameType === GAME_ONE_POCKET
                  ? 'One Pocket Rules Tutorial'
                  : gameType === GAME_STRAIGHT
                    ? 'Straight Pool (14.1) Rules Tutorial'
                    : '10-Ball Rules Tutorial'
          }
          quickRules={
            gameType === GAME_NINE
              ? [
                  'Hit lowest ball first',
                  'No call shot required',
                  '9-ball wins the game',
                  'Push out after break'
                ]
              : gameType === GAME_EIGHT
                ? [
                    'Solids vs stripes',
                    'Call ball & pocket',
                    'Clear your group, then the 8',
                    'Foul = ball in hand anywhere'
                  ]
                : gameType === GAME_ONE_POCKET
                  ? [
                      'Choose a foot corner',
                      'Score only in your pocket',
                      'Race to 8 balls',
                      'Foul = spot one / owe one'
                    ]
                  : gameType === GAME_STRAIGHT
                    ? [
                        'Any object ball is legal',
                        'Call ball & pocket to score',
                        'Opening break: called ball or cue + 2 object balls to cushions',
                        'Play to a point total (not rotation)'
                      ]
                    : [
                        'Hit lowest ball first',
                        'Call ball & pocket (except obvious shots)',
                        '10-ball wins the game',
                        'Push out after break'
                      ]
          }
        />
      )}

      {setupOpen && (
        <PlayerSetupModal
          initialNames={playerNames}
          initialVsComputer={vsComputer}
          initialMatch={match}
          discipline={gameType}
          initialLessonOn={currentMode === 'menu' ? lessonOn : null}
          title={currentMode === 'menu' ? `New ${rules.label} match` : 'Edit match'}
          confirmLabel={currentMode === 'menu' ? 'Start' : 'Save'}
          onConfirm={confirmSetup}
          onCancel={() => {
            setSetupOpen(false);
            setPendingMatchStart(false);
          }}
          onCancelMatch={currentMode === 'menu' ? undefined : cancelMatch}
        />
      )}

      {flipOpen && (
        <CoinFlipBreak
          name1={playerNames[1]}
          name2={playerNames[2]}
          vsComputer={vsComputer}
          random={matchRng.streams.match}
          onDone={finishFlip}
        />
      )}
    </div>
    </LobbyChatProvider>
  );
};

export default TenBallTutorial;
