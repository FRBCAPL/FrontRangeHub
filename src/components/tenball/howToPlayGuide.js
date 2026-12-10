/**
 * Shared How to Play / Controls guide for all Play Pool modes.
 * Interface and shot flow only — per-game CSI rules live in each game’s tutorial / learn chips.
 */

export const HOW_TO_PLAY_STEPS = [
  {
    title: 'Power and spin',
    content:
      'The Power ladder beside the table sets how hard you intend to hit. \nThe Spin control sets english (follow, draw, left, right).\n\nWhen you Lock Aim, the game scores the lined-up shot — cut angle, distance, banks, kicks, and combinations — factors that determine the difficulty of the shot and affect the speed and size of the Stroke and Aim meters. Power and Spin also effect the difficulty of the shot. \n\n',
    proTip: 'Hover over the Power and Spin controls and scroll the mouse wheel. \n(Shift for finer steps). You can still change power and spin after Lock Aim until the Stroke meter opens.'
  },
  {
    title: 'Aiming',
    content:
      'Drag the cue from behind. \n Or\nOn desktop, move the mouse over the table. \nOn a phone or tablet, drag the felt. \nUse the ‹ › buttons to nudge the cueball aim line. \nThe mouse wheel fine-tunes aim — hold Shift for smaller steps.\n\nThe white path is the cueball aim line. \nThe ghost ball shows where the cueball would meet the object ball.',
    proTip: 'When the line looks right, Lock Aim. \nYou can still nudge with the wheel or ‹ › before you Shoot.'
  },
  {
    title: 'Lock Aim, then Shoot',
    content:
      'Tap Lock Aim (or click / tap the felt) to freeze the aim line. \nThe main button becomes Shoot.\n\nPress Shoot to start the hit. \nthat opens the Stroke and Aim timing meters.\n\nTo unlock and re-aim anytime before Shoot, click cancel or tap the felt.',
    proTip: 'If the shot will not start, check that any required call is set, \nthen Lock Aim and Shoot again.'
  },
  
  {
    title: 'Call shot, safety, push out',
    content:
      'When the game uses call shot,\n a banner above the table shows the called ball and pocket. \n\nTap a ball in the tracker below the table, then tap a pocket on the table. \nLock Aim can fill an aimed / obvious shot for you. \nClear call (or Escape) empties the call until you choose again.\n\nSometimes extra options appear next to the table — Push out? or Safety?. \nWhat they mean is covered in that game’s rules.',
    proTip: 'Banks, kicks, and combinations usually need you to pick the ball and pocket yourself.'
  },
 
  {
    title: 'Stroke and Aim timing meters',
    content:
      'After clicking Shoot:\n1) Stroke Accuracy Meter \nHow hard the cue actually hits according to your power setting. \nTap in the green (gold mark is perfect). \nDead center matches your power setting. \nLeft of center hits harder, right hits softer.\n\n2) Aim/Spin Accuracy Meter \nAppears right after the stroke meter. \nTap in the green to keep the locked line. \nMiss left or right and the cue pulls off your aim.\n\nCancel on either meter backs out so you can re-aim.',
    proTip: 'The main button label switches to Stroke! then Aim! \nWhile each meter is open — you can tap that too.'
  },
  {
    title: 'Table status and Game menu',
    content:
      'Player cards show names, whose turn it is (“to shoot”), \nand match or session score. \nThe ball tracker across the table shows which object balls are still up — tap a ball there when you need to call one.\n\nFoul notices open as a popup dialog (headline + short explanation). Tap OK when you are ready. A foul count can also show on a player’s card when consecutive fouls matter for that game.\n\nBottom of the screen: Back to Menu, Show Tutorial (that game’s rules), How to Play (this guide), and Game menu. Game menu offers Save & pause (when the table is idle — grayed out while balls are moving or the rack is over), Reset game, Reset match, and Edit match.',
    proTip: 'Use each game’s tutorial or learn chips for CSI rules. \nUse this guide for the controls.'
  },
  {
    title: 'Play Online: private match',
    content:
      'Pick a game, then Play Online.\n\nCreate a table: choose Private match, pick the format (single game, race, or best of, and who breaks), and decide whether others may watch. Share the code with your opponent.\nJoin a table: type your friend’s code.\n\nWhen both players tap Ready, a coin flip decides the first break and the rack opens. After the match you can both vote for a rematch.',
    proTip: 'Leaving in the middle of a match asks you to confirm first — your opponent is waiting on you.'
  },
  {
    title: 'Challenge tables (winner stays)',
    content:
      'A public challenge table works like the bar: the winner keeps the table and the next player in line plays them.\n\nHost one: Play Online → Public challenge table. It defaults to one game, winner breaks (you can change that before creating). Your table is listed on the Play Pool page with a gold crown.\n\nChallenge: open the table from the Play Pool page and tap Join the line. When it’s your turn, “You’re up!” gives you 30 seconds to Grab your cue or Pass.\n\nHolding the table: when a challenger steps up you get a New challenger box — tap Rack ’em up (it racks on its own after 30 seconds).\n\nLose and you can get Back of the line for another shot. Your win streak shows while you hold the table.',
    proTip: 'Sign in to host or join the line. Walking away mid-match is a forfeit; a dropped connection gets a minute to come back.'
  },
  {
    title: 'Watching and chat',
    content:
      'Watch live: tap a live table on the Play Pool page to watch without playing.\n\nLobby chat: the Lobby chat button on the Play Pool page is one room for everyone — guests can post with a name of their choice.\n\nTable chat: players and watchers share one chat per table, tagged Player or Watcher. Quick-chat buttons (Nice shot!, Good game, and more) send with one tap. On a computer the chat sits beside the table; on smaller screens tap the chat button (a badge counts new messages).',
    proTip: 'Chat at challenge tables needs sign-in. Keep it friendly — messages are short and language is filtered.'
  }
];

export const HOW_TO_PLAY_TOPIC = {
  id: 'how-to-play',
  label: 'How to Play / Controls',
  /** One step at a time in LearnTopicModal (progress + Back/Next). */
  paged: true,
  steps: HOW_TO_PLAY_STEPS
};
