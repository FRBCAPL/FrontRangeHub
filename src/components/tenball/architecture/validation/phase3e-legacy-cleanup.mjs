/**
 * One-shot Phase 3E editor: remove obsolete SimplePoolGame legacy settle.
 * Handles CRLF. Idempotent enough to re-run after partial apply.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const tenball = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const file = path.join(tenball, 'SimplePoolGame.jsx');
const raw = fs.readFileSync(file, 'utf8');
const eol = raw.includes('\r\n') ? '\r\n' : '\n';
let src = raw.replace(/\r\n/g, '\n');
const before = src.length;

function replaceOnce(label, from, to) {
  if (!src.includes(from)) {
    console.log(`skip (missing): ${label}`);
    return;
  }
  src = src.replace(from, to);
  console.log(`ok: ${label}`);
}

replaceOnce(
  'turnState import',
  `import { PHASES, isBreak, isPlay, nextPhaseAfterShot, shouldEnablePushOut, canShowPushOut } from './turnStateMachine';\nimport { classifyFoul } from './rules/common/fouls.js';\n`,
  `import { PHASES, isBreak, isPlay, nextPhaseAfterShot, canShowPushOut } from './turnStateMachine';\n`
);

replaceOnce(
  'eightBall imports',
  `import {
  GROUP_SOLIDS,
  GROUP_STRIPES,
  assignGroupsFromShot,
  eightPocketOutcome,
  groupForBall,
  groupLabel,
  isOnEight,
  legalObjectBallIds,
  liveGroupBalls,
  shotContinuesInEight,
  tableIsOpen
} from './eightBallLogic';`,
  `import {
  GROUP_SOLIDS,
  GROUP_STRIPES,
  groupLabel,
  isOnEight,
  legalObjectBallIds,
  liveGroupBalls,
  tableIsOpen
} from './eightBallLogic';`
);

replaceOnce(
  'onePocket imports',
  `import {
  FOOT_POCKET_BOTTOM,
  ONE_POCKET_RACE,
  applyFoulBallPenalty,
  assignTargetPockets,
  classifyOnePocketPocketed,
  clearOwesAfterScoring,
  hasWonOnePocket,
  pocketLabelShort,
  spotObjectBalls as spotOnePocketBalls
} from './onePocketLogic';`,
  `import {
  FOOT_POCKET_BOTTOM,
  ONE_POCKET_RACE,
  assignTargetPockets,
  pocketLabelShort,
  spotObjectBalls as spotOnePocketBalls
} from './onePocketLogic';`
);

src = src.replace(
  /\/\*\* Short foul label for seat \/ sticky notice \(splash still has the full sentence\)\. \*\/\nfunction foulShortLabel[\s\S]*?\n\}\n\n/,
  ''
);
console.log(src.includes('function foulShortLabel') ? 'FAIL foulShortLabel still present' : 'ok: foulShortLabel removed');

src = src.replace(
  /  \/\*\* Score \/ hold \/ spot object balls for One Pocket after the shot settles\. \*\/\n  const applyOnePocketPocketed = useCallback\(\(shooter, \{ foul = false, scratchCue = false \} = \{\}\) => \{[\s\S]*?\}, \[gameState\.balls\]\);\n  \n/,
  '  // Phase 3E: One Pocket pocket settle lives in rules/onePocket.js (legacy applyOnePocketPocketed removed).\n\n'
);
console.log(src.includes('const applyOnePocketPocketed') ? 'FAIL applyOnePocketPocketed still present' : 'ok: applyOnePocketPocketed removed');

src = src.replace(
  /  \/\/ Foul detection — Phase 3A pure classifier \(behavior-preserving\)\.\n  const detectFouls = useCallback\(\(\) => \{[\s\S]*?\}, \[isPushOut, firstBallHit, railContact, contactMade, getLowestNumberedBall, gameState\.balls, lowestNumberedBall, gameState\.cueBall\.visible, gameState\.gamePhase, objectBallsHitCushions, isEight, isOnePocket, shotPlayer\]\);\n\n  \/\/ Detect illegally pocketed balls \(CSI 10-Ball call-shot rules; off for 9-Ball\)\n  const detectIllegallyPocketedBalls = useCallback\(\(\) => \{[\s\S]*?\}, \[callShot, gameState\.gamePhase, isPushOut, calledBall, calledPocket, gameState\.balls\]\);\n\n  const handleFoul = useCallback\(\(foulType\) => \{[\s\S]*?\}, \[gameState\.currentPlayer, gameState\.balls, gameState\.gamePhase, shotPlayer, consecutiveFouls, offerTableTip, onGameEnd, showSplash, threeFoulRule, isEight, isOnePocket, isBreakShot, allowPushOut\]\);\n\n/,
  `  // Phase 3E: foul / illegal-call / break settle owned by discipline rules.evaluateShot
  // (detectFouls / detectIllegallyPocketedBalls / handleFoul legacy host path removed).

`
);
console.log(src.includes('const detectFouls') || src.includes('const handleFoul')
  ? 'FAIL detect/handle still present'
  : 'ok: detectFouls/handleFoul removed');

src = src.replace(
  '// Phase 3B/3C: 9/10/8 settlement via rules (single path). One Pocket stays legacy.',
  '// Phase 3E: all four disciplines settle via rules (single path). Legacy host settle removed.'
);

// Fix phase/push-out block that still references deleted gameWonThisStep vars
replaceOnce(
  'phase + push-out host enable',
  `      // Check if game phase is changing from 'break' to 'play'
      const wasBreakPhase = isBreak(gameState.gamePhase);
      debugLog('Step function - wasBreakPhase:', wasBreakPhase, 'allStopped:', allStopped, 'gamePhase:', gameState.gamePhase);
      
      setGameState(prev => ({
        ...prev,
        isAnimating: !allStopped,
        gamePhase: (gameWonThisStep || gameLostThisStep) ? prev.gamePhase : nextPhaseAfterShot(prev.gamePhase, allStopped)
      }));
      
      // Push out on the first shot after the break (legal or foul / BIH). Not used in 8-ball.
      if (
        !gameWonThisStep
        && !gameLostThisStep
        && allowPushOut
        && shouldEnablePushOut(gameState.gamePhase, allStopped)
      ) {
        debugLog('Setting pushOutAvailable to true');
        setPushOutAvailable(true);
        setFirstShotAfterBreak(false);
      }
`,
  `      // Host animating flag + phase advance. Rules syncPhase owns break→play when settled.
      const wasBreakPhase = isBreak(gameState.gamePhase);
      debugLog('Step function - wasBreakPhase:', wasBreakPhase, 'allStopped:', allStopped, 'gamePhase:', gameState.gamePhase);

      setGameState((prev) => ({
        ...prev,
        isAnimating: !allStopped,
        gamePhase: nextPhaseAfterShot(prev.gamePhase, allStopped)
      }));

      // Phase 3E: push-out availability is owned by rules (pushOutOffer / clearPushOutOffer),
      // not shouldEnablePushOut on the host.
`
);

const out = eol === '\r\n' ? src.replace(/\n/g, '\r\n') : src;
fs.writeFileSync(file, out);
console.log('written', {
  before,
  after: src.length,
  delta: before - src.length,
  lines: src.split('\n').length,
  eol: eol === '\r\n' ? 'CRLF' : 'LF'
});

for (const bad of [
  'detectFouls',
  'handleFoul',
  'applyOnePocketPocketed',
  'detectIllegallyPocketedBalls',
  'shouldEnablePushOut',
  'classifyFoul',
  'eightPocketOutcome',
  'hasWonOnePocket',
  'classifyOnePocketPocketed',
  'applyFoulBallPenalty',
  'foulShortLabel',
  'gameWonThisStep',
  'gameLostThisStep'
]) {
  // Comment mentions of removed symbols are OK; check live identifiers.
  const re = new RegExp(`\\b${bad}\\b`);
  const hits = [...src.matchAll(new RegExp(re, 'g'))].length;
  console.log(`${bad}: ${hits} hit(s)`);
}
