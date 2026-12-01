/**
 * One-shot 4F.5 step 2 helper: remove legacy gameplay authority from SimplePoolGame.jsx.
 * Run from FrontEnd: node scripts/strip-legacy-engine.cjs
 */
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'src', 'components', 'tenball', 'SimplePoolGame.jsx');
let s = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const before = s.length;

function mustFind(idx, label) {
  if (idx < 0) throw new Error(`Missing marker: ${label}`);
  return idx;
}

// 1) Force session-only host
s = s.replace(
  /  \/\*\* Phase 4F\.3 — latched at match start; default false preserves legacy\. \*\/\r?\n  sessionEngine = false,/,
  '  /** Session is the sole gameplay engine (4F.5 step 2). */\n  sessionEngine = true,'
);
s = s.replace(
  /  const sessionMode = Boolean\(sessionEngine\);/,
  '  const sessionMode = true; // GameSession sole authority (4F.5 step 2)\n  void sessionEngine;'
);

// 2) Remove animateBalls
{
  const start = mustFind(
    s.indexOf('  // Main animation loop — physics via headless engine'),
    'animateBalls start'
  );
  const end = mustFind(s.indexOf('  const handleShoot = useCallback'), 'handleShoot start');
  s =
    s.slice(0, start) +
    '  // Legacy animateBalls / host settle removed (4F.5 step 2) — session bridge owns physics.\n\n' +
    s.slice(end);
}

// 3) Truncate handleShoot after session return
{
  const marker = '      setGameState((prev) => ({ ...prev, isAnimating: true }));\n      return;\n    }';
  const hsIdx = mustFind(s.indexOf(marker), 'handleShoot session return');
  const afterSession = hsIdx + marker.length;
  const hsEnd = mustFind(
    s.indexOf('  }, [callShot, gameState.isAnimating, aimLocked, showPushOutOffer', afterSession),
    'handleShoot deps'
  );
  const lineEnd = s.indexOf('\n', hsEnd);
  s =
    s.slice(0, afterSession) +
    '\n  }, [callShot, gameState.isAnimating, aimLocked, showPushOutOffer, gameState.cueBall, power, aimAngle, english, englishDirection, isPushOut, calledBall, calledPocket, gameState.gamePhase, pushOutAvailable, firstShotAfterBreak, vsComputer, gameState.currentPlayer, isEight, confirmEightCallFromAim, peekEightCallFromAim, settlementFault, sessionMode, sessionRuntimeRef]);\n' +
    s.slice(lineEnd + 1);
}

// 4) Decision handlers — session only
function replaceCallback(name, nextName, body) {
  const start = mustFind(s.indexOf(`  const ${name} = useCallback`), name);
  const end = mustFind(s.indexOf(`  const ${nextName} = useCallback`), nextName);
  s = s.slice(0, start) + body + s.slice(end);
}

replaceCallback(
  'acceptPushOut',
  'declinePushOut',
  `  const acceptPushOut = useCallback(() => {
    pushOutPendingRef.current = false;
    setPushOutResult(null);
    setShowPushOutDecision(false);
    setAimLocked(false);
    setShowAimLine(true);
    setTurnCue((cue) => cue + 1);
    const runtime = sessionRuntimeRef.current;
    const adapter = runtime?.humanForSeat?.(gameState.currentPlayer);
    adapter?.resolveDecision?.(HOST_DECISION_ACTION_OPTIONS.acceptPushOut);
  }, [sessionRuntimeRef, gameState.currentPlayer]);

`
);

replaceCallback(
  'declinePushOut',
  'acceptIllegalTable',
  `  const declinePushOut = useCallback(() => {
    pushOutPendingRef.current = false;
    setPushOutResult(null);
    setShowPushOutDecision(false);
    setAimLocked(false);
    setShowAimLine(true);
    setTurnCue((cue) => cue + 1);
    const runtime = sessionRuntimeRef.current;
    const adapter = runtime?.humanForSeat?.(gameState.currentPlayer);
    adapter?.resolveDecision?.(HOST_DECISION_ACTION_OPTIONS.declinePushOut);
  }, [sessionRuntimeRef, gameState.currentPlayer]);

`
);

replaceCallback(
  'acceptIllegalTable',
  'requireReshot',
  `  const acceptIllegalTable = useCallback(() => {
    setShowIllegalPocketOption(false);
    setIllegallyPocketedBalls([]);
    const runtime = sessionRuntimeRef.current;
    const adapter = runtime?.humanForSeat?.(gameState.currentPlayer);
    adapter?.resolveDecision?.(HOST_DECISION_ACTION_OPTIONS.acceptIllegalTable);
  }, [sessionRuntimeRef, gameState.currentPlayer]);

`
);

replaceCallback(
  'requireReshot',
  'resolveIllegalBreak',
  `  const requireReshot = useCallback(() => {
    setShowIllegalPocketOption(false);
    setIllegallyPocketedBalls([]);
    const runtime = sessionRuntimeRef.current;
    const adapter = runtime?.humanForSeat?.(gameState.currentPlayer);
    adapter?.resolveDecision?.(HOST_DECISION_ACTION_OPTIONS.requireReshot);
  }, [sessionRuntimeRef, gameState.currentPlayer]);

`
);

replaceCallback(
  'resolveIllegalBreak',
  'takeIllegalBreakMyself',
  `  const resolveIllegalBreak = useCallback((choice) => {
    setShowIllegalBreakOption(false);
    const runtime = sessionRuntimeRef.current;
    const adapter = runtime?.humanForSeat?.(gameState.currentPlayer === 1 ? 2 : 1)
      || runtime?.human;
    adapter?.resolveDecision?.(choice);
  }, [sessionRuntimeRef, gameState.currentPlayer]);

`
);

// 5) Remove legacy computer arming / planning / auto-decision effects
{
  const start = mustFind(
    s.indexOf('  useEffect(() => {\n    // Session mode: AI adapter owns computer strokes'),
    'legacy AI arming'
  );
  const end = mustFind(s.indexOf('  const handlePointerDown = useCallback'), 'handlePointerDown');
  s =
    s.slice(0, start) +
    '  // Legacy computer arming / host AI planning / auto-decision timers removed (4F.5 step 2).\n' +
    '  // Session AI adapter owns computer strokes and decisions.\n\n' +
    s.slice(end);
}

// 6) Remove legacy rack init + rAF physics owner
{
  const start = mustFind(s.indexOf('  // Initialize game (legacy rack only'), 'legacy rack init');
  const end = mustFind(s.indexOf('  useEffect(() => {\n    const onKey = (event) => {'), 'onKey');
  s =
    s.slice(0, start) +
    '  // Legacy rack seed + host rAF physics loop removed (4F.5 step 2).\n\n' +
    s.slice(end);
}

// 7) Debug globals / DOM always session
s = s.replace(
  /window\.__playPoolEngineMode = sessionMode \? 'session' : 'legacy';/,
  "window.__playPoolEngineMode = 'session';"
);
s = s.replace(
  /window\.__playPoolSessionRuntime = sessionMode \? \(\) => sessionRuntimeRef\.current : null;/,
  'window.__playPoolSessionRuntime = () => sessionRuntimeRef.current;'
);
s = s.replace(
  /if \(window\.__playPoolEngineMode === \(sessionMode \? 'session' : 'legacy'\)\) \{/,
  "if (window.__playPoolEngineMode === 'session') {"
);
s = s.replace(
  /data-engine=\{sessionMode \? 'session' : 'legacy'\}/,
  'data-engine="session"'
);
s = s.replace(
  /engineMode=\{sessionMode \? 'session' : 'legacy'\}/,
  'engineMode="session"'
);

// 8) Session host always enabled
s = s.replace(
  /enabled: sessionMode,\n    mountKey: sessionMode \? \(sessionMountKey \|\| null\) : null,/,
  'enabled: true,\n    mountKey: sessionMountKey || null,'
);

fs.writeFileSync(file, s);
console.log(
  JSON.stringify(
    {
      before,
      after: s.length,
      removedChars: before - s.length,
      approxRemovedLines: Math.round((before - s.length) / 45)
    },
    null,
    2
  )
);
