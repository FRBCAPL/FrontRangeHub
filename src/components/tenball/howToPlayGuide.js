/**
 * Shared How to Play / Controls guide for all Play Pool modes.
 * Interface and shot flow only — per-game CSI rules live in each game’s tutorial / learn chips.
 */

export const HOW_TO_PLAY_STEPS = [
  {
    title: 'Power and spin',
    content:
      'The Power ladder beside the table sets how hard you intend to hit. \nThe Spin control sets english (follow, draw, left, right).\n\nWhen you Lock Aim, the game also scores the lined-up shot — cut angle, distance, banks, kicks, and combinations — and that geometry mainly paces the Stroke and Aim meters.\nPower and spin still nudge difficulty a little.\n\nSafeties and push-outs use a milder leave feel instead of a hard make.',
    proTip: 'Hover the Power ladder and scroll the mouse wheel to nudge power \n(Shift for finer steps). You can still change power and spin after Lock Aim until the Stroke meter opens.'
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
      'Tap Lock Aim (or click / tap the felt) to freeze the aim line. \nThe main button becomes Shoot.\n\nPress Shoot to start the hit. \nthat opens the Stroke and Aim timing meters.\n\nTo unlock and re-aim anytime before Shoot, click or tap the felt.',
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
    proTip: 'Use each game’s tutorial or learn chips for CSI rules. Use this guide for the controls.'
  }
];

export const HOW_TO_PLAY_TOPIC = {
  id: 'how-to-play',
  label: 'How to Play / Controls',
  /** One step at a time in LearnTopicModal (progress + Back/Next). */
  paged: true,
  steps: HOW_TO_PLAY_STEPS
};
