/**
 * Shared How to Play / Controls guide for all Play Pool modes.
 * Interface and shot flow only — per-game CSI rules live in each game’s tutorial / learn chips.
 * Keep each step short enough to fit the paged modal without scrolling (phone ~390×800).
 */

export const HOW_TO_PLAY_STEPS = [
  {
    title: 'Power and spin',
    content:
      'The Power ladder beside the table sets how hard you intend to hit.\nThe Spin control sets english (follow, draw, left, right).\n\nWhen you Lock Aim, the game rates the shot — cut angle, distance, banks, kicks, combinations, power and spin. Harder shots make the Stroke and Aim meters faster and smaller.',
    proTip: 'Hover over Power or Spin and scroll the mouse wheel (Shift for finer steps). You can still change them after Lock Aim until the Stroke meter opens.'
  },
  {
    title: 'Aiming',
    content:
      'Drag the cue from behind.\nOr\nOn desktop, move the mouse over the table.\nOn a phone or tablet, drag the felt.\nUse the ‹ › buttons to nudge the cueball aim line.\nThe mouse wheel fine-tunes aim — hold Shift for smaller steps.\n\nThe white path is the cueball aim line.\nThe ghost ball shows where the cueball would meet the object ball.',
    proTip: 'When the line looks right, Lock Aim.\nYou can still nudge with the wheel or ‹ › before you Shoot.'
  },
  {
    title: 'Lock Aim, then Shoot',
    content:
      'Tap Lock Aim (or click / tap the felt) to freeze the aim line.\nThe main button becomes Shoot.\n\nPress Shoot to start the hit — that opens the Stroke and Aim timing meters.\n\nTo unlock and re-aim anytime before Shoot, click Cancel or tap the felt.',
    proTip: 'If the shot will not start, check that any required call is set, then Lock Aim and Shoot again.'
  },
  {
    title: 'Call shot, safety, push out',
    content:
      'When the game uses call shot,\na banner above the table shows the called ball and pocket.\n\nTap a ball in the tracker below the table, then tap a pocket on the table.\nLock Aim can fill an aimed / obvious shot for you.\nClear call (or Escape) empties the call until you choose again.\n\nSometimes extra options appear next to the table — Push out? or Safety?.\nWhat they mean is covered in that game’s rules.',
    proTip: 'Banks, kicks, and combinations usually need you to pick the ball and pocket yourself.'
  },
  {
    title: 'Stroke and Aim timing meters',
    content:
      'After Shoot, two meters open one after the other.\n\n1) Stroke meter — how hard the cue actually hits.\nTap in the green (the gold mark is perfect). Left of center hits harder, right hits softer.\n\n2) Aim / Spin meter — tap in the green to keep your locked line. Miss left or right and the cue pulls off your aim.\n\nCancel on either meter backs out so you can re-aim.',
    proTip: 'The main button reads Stroke! then Aim! while each meter is open — you can tap that too.'
  },
  {
    title: 'Table status and fouls',
    content:
      'Player cards show names, whose turn it is (“to shoot”), and the match or session score.\n\nThe ball tracker shows which object balls are still up — tap a ball there when you need to call one.\n\nFouls open a popup with a short explanation — tap OK when you are ready. A foul count shows on a player’s card when consecutive fouls matter for that game.',
    proTip: 'Use each game’s tutorial or learn chips for CSI rules. Use this guide for the controls.'
  },
  {
    title: 'Buttons under the table',
    content:
      'Back to Menu — leave the table.\nGame Tutorial — that game’s rules.\nHow to Play — this guide.\nChat — lobby chat (and table chat online).\n\nGame menu — Save & pause (when the table is idle), Reset game, Reset match, and Edit match.',
    proTip: 'Save & pause is grayed out while balls are moving or the rack is over.'
  },
  {
    title: 'Play Online: private match',
    content:
      'Pick a game, then Play Online.\n\nCreate a table: choose Private match, pick the format (single game, race, or best of, and who breaks), and decide whether others may watch. Share the code with your opponent.\nJoin a table: type your friend’s code.\n\nWhen both players tap Ready, a coin flip decides the first break. After the match you can both vote for a rematch.',
    proTip: 'Leaving in the middle of a match asks you to confirm first — your opponent is waiting on you.'
  },
  {
    title: 'Challenge tables (winner stays)',
    content:
      'A public challenge table works like the bar: the winner keeps the table and the next player in line plays them.\n\nHost one: Play Online → Public challenge table. It defaults to one game, winner breaks. Your table shows on the Play Pool page with a gold crown.\n\nChallenge: open the table from the Play Pool page and tap Join the line.',
    proTip: 'Sign in to host or join the line.'
  },
  {
    title: 'Your turn at a challenge table',
    content:
      'When it’s your turn, “You’re up!” gives you 30 seconds to Grab your cue or Pass.\n\nHolding the table: when a challenger steps up, tap Rack ’em up (it racks on its own after 30 seconds). Your win streak shows while you hold the table.\n\nLose and you can get Back of the line for another shot.',
    proTip: 'Walking away mid-match is a forfeit; a dropped connection gets a minute to come back.'
  },
  {
    title: 'Watching and chat',
    content:
      'Watch live: tap a live table on the Play Pool page to watch without playing.\n\nLobby chat is one room for everyone on Play Pool — open it from the Lobby chat button, or the Chat button during a game. Tap “here now” to see who is in.\n\nOnline, the chat has Table and Lobby tabs. Table chat is shared by the players and watchers.',
    proTip: 'Chat at challenge tables needs sign-in. Keep it friendly — language is filtered.'
  }
];

export const HOW_TO_PLAY_TOPIC = {
  id: 'how-to-play',
  label: 'How to Play / Controls',
  /** One step at a time in LearnTopicModal (progress + Back/Next). */
  paged: true,
  steps: HOW_TO_PLAY_STEPS
};
