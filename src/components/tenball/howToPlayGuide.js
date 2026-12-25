/**
 * Shared How to Play / Controls guide for all Play Pool modes.
 * Interface and shot flow only — per-game CSI rules live in each game’s tutorial / learn chips.
 * Keep each step short enough to fit the paged modal without scrolling (phone ~390×800).
 */

export const HOW_TO_PLAY_STEPS = [
  {
    demo: 'cue',
    title: 'The cue beside the table',
    content:
      'The cue on the right is how you shoot.\n\nDrag the tip to choose where it meets the cue ball and apply spin.\nClick and pull the rest of the cue back to load power. \nThen stroke forward through the ball.\nA longer backswing raises the power ceiling. \nA firm stroke through the ball delivers that Loaded pace. A slow push stays softer.\n\n"Try __% to pocket" \nIs the recommended pace to make the ball you are aimed at. Pull until Loaded matches that mark, then stroke through.\nTurn on Coach to mark the next ball, see shot options, and get tip, stroke, and pace advice.',
    proTip: 'Accurate strokes are key. \nFaster stoke is more powerful but harder to control. \nSmooth and consistent strokes are easier to control.'
  },
  {
    demo: 'aim',
    title: 'Aiming',
    content:
      'Drag the cue on the table to aim.\nGrab it from behind the cue and swing the line where you want to aim.\nOr move the mouse over the table and the aim line follows it.\n\nClick the table, or tap Lock Aim, to lock the line.\nThe ‹ › buttons and the mouse wheel nudge it. \nHold Shift for smaller steps.\n\nThe white path is the cue ball aim line.\nThe ghost ball shows where the cue ball would meet the object ball.',
    proTip: 'Click once the line looks right.\nYou can still nudge with the wheel or ‹ › before you stroke.'
  },
  {
    demo: 'lock',
    title: 'Lock Aim, then stroke',
    content:
      'Tap Lock Aim (or click / tap the felt) to freeze the aim line.\n\nThen use the cue beside the table. Pull it back, and stroke through the ball.\nLetting go before the cue comes back to the ball does not shoot.\n\nTo unlock and re-aim, click Cancel or tap the felt.',
    proTip: 'If the shot will not start, check that any required call is set, then Lock Aim and stroke the side cue again.'
  },
  {
    demo: 'call',
    title: 'Call shot, safety, push out',
    content:
      'When the game uses call shot,\na banner above the table shows the called ball and pocket.\n\nTap a ball in the tracker below the table, then tap a pocket on the table.\nLock Aim can fill an aimed / obvious shot for you.\nClear call (or Escape) empties the call until you choose again.\n\nSometimes extra options appear next to the table — Push out? or Safety?.\nWhat they mean is covered in that game’s rules.',
    proTip: 'Banks, kicks, and combinations usually need you to pick the ball and pocket yourself.'
  },
  {
    demo: 'power',
    title: 'Power and a straight stroke',
    content:
      'Loaded % follows the cue on warm-up strokes — it rises and falls as you pull back and come forward.\nThe last backswing locks that Loaded number.\nHit % is what the forward stroke actually delivered. \nIt stays up until the next stroke.\nStroke on through the ball to keep that speed. \nStopping on the ball makes Hit softer.\n\nA dashed line shows the straight path into the ball.\nCome forward on that same line. \nIf the line turns yellow or red, the cue has slid off and the shot will miss.',
    proTip: 'Pull until Loaded matches "Try __% to pocket", then stroke through the ball. Hit should land on that same number. A slow push stays soft.'
  },
  {
    demo: 'status',
    title: 'Table status and fouls',
    content:
      'Player cards show names, whose turn it is (“to shoot”), and the match or session score.\n\nThe ball tracker shows which object balls are still up — tap a ball there when you need to call one.\n\nFouls open a popup with a short explanation — tap OK when you are ready. A foul count shows on a player’s card when consecutive fouls matter for that game.',
    proTip: 'Use each game’s tutorial or learn chips for CSI rules. Use this guide for the controls.'
  },
  {
    demo: 'buttons',
    title: 'Buttons under the table',
    content:
      'Back to Menu — leave the table.\nGame Tutorial — that game’s rules.\nHow to Play — this guide.\nChat — lobby chat (and table chat online).\n\nGame menu — Save & pause (when the table is idle), Reset game, Reset match, and Edit match.',
    proTip: 'Save & pause is grayed out while balls are moving or the rack is over.'
  },
  {
    demo: 'online',
    title: 'Play Online: private match',
    content:
      'Pick a game, then Play Online.\n\nCreate a table: choose Private match, pick the format (single game, race, or best of, and who breaks), and decide whether others may watch. Share the code with your opponent.\nJoin a table: type your friend’s code.\n\nWhen both players tap Ready, a coin flip decides the first break. After the match you can both vote for a rematch.',
    proTip: 'Leaving in the middle of a match asks you to confirm first — your opponent is waiting on you.'
  },
  {
    demo: 'challenge',
    title: 'Challenge tables (winner stays)',
    content:
      'A public challenge table works like the bar: the winner keeps the table and the next player in line plays them.\n\nHost one: Play Online → Public challenge table. It defaults to one game, winner breaks. Your table shows on the Play Pool page with a gold crown.\n\nChallenge: open the table from the Play Pool page and tap Join the line.',
    proTip: 'Sign in to host a public challenge table. Guests can join the line and play.'
  },
  {
    demo: 'turn',
    title: 'Your turn at a challenge table',
    content:
      'When it’s your turn, “You’re up!” gives you 30 seconds to Grab your cue or Pass.\n\nHolding the table: when a challenger steps up, tap Rack ’em up (it racks on its own after 30 seconds). Your win streak shows while you hold the table.\n\nLose and you can get Back of the line for another shot.',
    proTip: 'Walking away mid-match is a forfeit; a dropped connection gets a minute to come back.'
  },
  {
    demo: 'watch',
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
