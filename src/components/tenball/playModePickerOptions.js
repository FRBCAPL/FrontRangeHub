/**
 * Copy + mode ids for the launcher "Play" picker.
 * Mode ids must match what TenBallTutorial's onModeSelect expects.
 * The offline option uses the tutorial id so tips default on; setup lets players turn them off.
 */

export function buildPickerGame({
  discipline,
  title,
  ballSrc,
  accent,
  tutorialId
}) {
  return {
    title,
    ballSrc,
    accent,
    options: [
      {
        kind: 'play',
        modeId: tutorialId,
        title: `Play ${title}`,
        summary: 'Play the computer or a friend on this device.',
        details: [
          'Tutorial tips are on by default — the coach explains rules, fouls, ball in hand, push-outs, and safeties as they come up.',
          'Turn tips off when you set up the match, or anytime during the game (and back on).'
        ]
      },
      {
        kind: 'online',
        modeId: `${discipline}-online-private`,
        title: 'Play Online',
        summary: 'Play a friend with a code, or open a public challenge table.',
        details: [
          'Private: create a room and share the code, or enter a friend’s code to join.',
          'Challenge table: winner stays and breaks — join the line and play the winner, one game at a time.',
          'Watch live tables and chat with players and watchers.'
        ]
      }
    ]
  };
}
