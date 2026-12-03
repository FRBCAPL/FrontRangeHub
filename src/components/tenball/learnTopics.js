import {
  BREAK_OPENING_TIP,
  EIGHT_BREAK_OPENING_TIP,
  EIGHTBALL_TUTORIAL_STEPS,
  NINE_BREAK_OPENING_TIP,
  NINEBALL_TUTORIAL_STEPS,
  ONE_POCKET_BREAK_OPENING_TIP,
  ONE_POCKET_TUTORIAL_STEPS,
  STRAIGHT_POOL_BREAK_OPENING_TIP,
  STRAIGHT_POOL_TUTORIAL_STEPS,
  TUTORIAL_STEPS
} from './tutorialGuide';
import { HOW_TO_PLAY_TOPIC } from './howToPlayGuide';
import { CSI_GAME_SECTIONS } from './csiOfficialRules';

const EIGHT_CSI = CSI_GAME_SECTIONS.eightball;
const NINE_CSI = CSI_GAME_SECTIONS.nineball;
const TEN_CSI = CSI_GAME_SECTIONS.tenball;
const ONE_POCKET_CSI = CSI_GAME_SECTIONS.onepocket;
const STRAIGHT_CSI = CSI_GAME_SECTIONS.straightpool;

const step = (title) => TUTORIAL_STEPS.find((item) => item.title === title);
const nineStep = (title) => NINEBALL_TUTORIAL_STEPS.find((item) => item.title === title);
const eightStep = (title) => EIGHTBALL_TUTORIAL_STEPS.find((item) => item.title === title);
const oneStep = (title) => ONE_POCKET_TUTORIAL_STEPS.find((item) => item.title === title);
const spStep = (title) => STRAIGHT_POOL_TUTORIAL_STEPS.find((item) => item.title === title);

export { HOW_TO_PLAY_TOPIC };

/**
 * Launcher learn chips — Official CSI sits under the game title;
 * What You’ll Learn keeps four chips (Overview + Break + Fouls + specialty).
 */

export const LEARN_TOPICS = [
  {
    id: 'ten-csi',
    label: 'Official CSI 10-Ball Rules',
    openOfficialCsi: TEN_CSI
  },
  {
    id: 'rules',
    label: '10-Ball Overview',
    steps: [
      step('Welcome to 10-Ball!'),
      step('Winning the Game'),
      step('Call Shot Rules'),
      step('Illegal Ball')
    ]
  },
  {
    id: 'break',
    label: 'Break/Push Out',
    steps: [step('The Break Shot'), step('Push Out Option')],
    moreTips: [BREAK_OPENING_TIP]
  },
  {
    id: 'fouls',
    label: 'Fouls & Penalties',
    steps: [step('Fouls and Penalties')],
    moreTips: [
      'Scratch. The cue ball went in. The other player has ball in hand.',
      'The lowest numbered ball had to be hit first. Hitting another ball is a foul, and the other player has ball in hand.',
      'After the hit, a ball has to reach a rail or be pocketed. This is a foul. The other player has ball in hand.',
      'The cue ball missed every ball. The other player has ball in hand.',
      'The break did not pocket a ball or drive four balls to a rail. The other player has ball in hand.'
    ]
  },
  {
    id: 'ten-strategy',
    label: 'Strategy Tips',
    steps: [step('Strategy Tips'), step('Ready to Play!')],
    moreTips: [
      'Think one ball ahead: leave shape on the next lowest when you can.',
      'When the leave is ugly, a safe or a push-out often beats a hero shot.'
    ]
  }
];

export const NINE_LEARN_TOPICS = [
  {
    id: 'nine-csi',
    label: 'Official CSI 9-Ball Rules',
    openOfficialCsi: NINE_CSI
  },
  {
    id: 'nine-rules',
    label: '9-Ball Overview',
    steps: [
      nineStep('Welcome to 9-Ball!'),
      nineStep('The 9-Ball Rack'),
      nineStep('Continuing Play'),
      nineStep('Ready to Play!')
    ]
  },
  {
    id: 'nine-break',
    label: 'Break/Push Out',
    steps: [nineStep('The Break Shot'), nineStep('Push Out After the Break')],
    moreTips: [NINE_BREAK_OPENING_TIP]
  },
  {
    id: 'nine-fouls',
    label: 'Fouls & Three Fouls',
    steps: [nineStep('Fouls and Three Fouls')],
    moreTips: [
      'Scratch. The cue ball went in. The other player has ball in hand.',
      'The lowest numbered ball had to be hit first. Hitting another ball is a foul, and the other player has ball in hand.',
      'After the hit, a ball has to reach a rail or be pocketed. This is a foul. The other player has ball in hand.'
    ]
  },
  {
    id: 'nine-winning',
    label: 'Winning the 9',
    steps: [
      {
        title: 'How You Win',
        content:
          'Legally pocket the 9-ball to win — on the break, on a combination, or after you work down to the 9. Always hit the lowest numbered ball on the table first. No call shot in 9-Ball.',
        proTip: 'A legal hit that drops the 9 wins the game.'
      }
    ],
    moreTips: [
      '9 on a legal break wins.',
      'If you foul and the 9 goes down, the 9 is spotted and the opponent gets ball in hand.',
      'An illegally pocketed 9 is spotted; other illegally pocketed balls stay down.'
    ]
  }
];

export const ONE_POCKET_LEARN_TOPICS = [
  {
    id: 'one-pocket-csi',
    label: 'Official CSI One Pocket Rules',
    openOfficialCsi: ONE_POCKET_CSI
  },
  {
    id: 'one-pocket-rules',
    label: 'One Pocket Overview',
    steps: [
      oneStep('Welcome to One Pocket!'),
      oneStep('Scoring'),
      oneStep('The Rack and Pocket Choice'),
      oneStep('Ready to Play!')
    ],
    moreTips: ['First to eight with no owes wins. Making their eighth for them loses the game.']
  },
  {
    id: 'one-pocket-break',
    label: 'Break Requirements',
    steps: [oneStep('The Break')],
    moreTips: [ONE_POCKET_BREAK_OPENING_TIP]
  },
  {
    id: 'one-pocket-fouls',
    label: 'Fouls and Owes',
    steps: [oneStep('Fouls')],
    moreTips: [
      'Each foul spots one of your scored balls, or you owe one.',
      'Scratch: opponent gets ball in hand behind the head string.',
      'Three successive fouls lose the game.'
    ]
  },
  {
    id: 'one-pocket-spotting',
    label: 'Illegal Balls & Spotting',
    steps: [
      {
        title: 'Wrong-Pocket Balls',
        content:
          'Only the two foot-corner pockets score. A ball in any other pocket is illegal and is spotted when your inning ends. A ball you put in their pocket scores for them — and if that was their eighth, you lose unless you scratch on that stroke.',
        proTip: 'Watch both holes. Defense is keeping balls out of theirs as much as putting them in yours.'
      }
    ],
    moreTips: [
      'Owed balls from fouls are spotted after your next scoring inning until the debt is clear.',
      'Illegal balls stay down only until the inning ends — then they come back to the spot.'
    ]
  }
];

export const EIGHT_LEARN_TOPICS = [
  {
    id: 'eight-csi',
    label: 'Official CSI 8-Ball Rules',
    openOfficialCsi: EIGHT_CSI
  },
  {
    id: 'eight-rules',
    label: '8-Ball Overview',
    steps: [
      eightStep('The Goal'),
      eightStep('Assigning Groups'),
      eightStep('Calling Your Shot')
    ],
    moreTips: [
      'Clear your group first. Call the 8 and the pocket, then pocket it legally to win.',
      '8 on the break is spotted. 8 on the break with a scratch is not a loss — opponent gets ball in hand.'
    ]
  },
  {
    id: 'eight-break',
    label: 'Rack, Break & Groups',
    steps: [eightStep('Rack & Break'), eightStep('Assigning Groups')],
    moreTips: [EIGHT_BREAK_OPENING_TIP]
  },
  {
    id: 'eight-fouls',
    label: 'Fouls and the 8',
    steps: [eightStep('Fouls'), eightStep('The 8-Ball')],
    moreTips: [
      'Scratch or any other foul: opponent gets ball in hand anywhere.',
      'Wrong ball first → ball in hand anywhere.',
      'Foul on the 8 with the 8 still up is only ball in hand — not loss of game.',
      'Pocketing the 8 on a foul (including a scratch) is loss of game.',
      'No three-foul rule in 8-Ball.'
    ]
  },
  {
    id: 'eight-safeties',
    label: 'Safeties',
    steps: [
      {
        title: 'Pocket Safety',
        content:
          'Tap Safety? before you shoot to declare a pocket safety. You still need a legal hit. Any ball you pocket stays down, but your turn ends and your opponent shoots. On an open table, a safety does not claim a group.',
        proTip: 'Use Safety? when you can bury the cue or leave a tough shot while still making a ball.'
      }
    ],
    moreTips: [
      'Declare Safety? before the stroke — it is optional.',
      'Unlike Straight Pool, balls pocketed on an 8-Ball safety stay down.',
      'After groups are set, pocketing one of yours on a safety still gives up the table.'
    ]
  }
];

export const STRAIGHT_POOL_LEARN_TOPICS = [
  {
    id: 'sp-csi',
    label: 'Official CSI Straight Pool Rules',
    openOfficialCsi: STRAIGHT_CSI
  },
  {
    id: 'sp-rules',
    label: 'Straight Pool Overview',
    steps: [
      spStep('Welcome to Straight Pool (14.1)!'),
      spStep('Call Shot'),
      spStep('Ready to Play!')
    ],
    moreTips: [
      'Reach the agreed points target first. Scores can go negative — but you can always come back!',
      '14-ball re-racks keep your inning going — preserve a break ball when you can.'
    ]
  },
  {
    id: 'sp-break',
    label: 'Opening Break',
    steps: [
      spStep('The Opening Break'),
      spStep('Rack Continuation'),
      spStep('Strategy: Break-Ball Preservation')
    ],
    moreTips: [STRAIGHT_POOL_BREAK_OPENING_TIP]
  },
  {
    id: 'sp-fouls',
    label: 'Fouls & Three Fouls',
    steps: [spStep('Fouls and Penalties')],
    moreTips: [
      'Standard foul: −1 point; opponent takes the cue ball in position (CSI 6-13).',
      'Scratch or jumped cue: −1 and kitchen ball in hand (CSI 6-15).',
      'Opening break violation: −2 points; opponent may accept or require a re-rack (not a successive foul).',
      'Deliberate foul: −16 points; opponent gets choice of play options (not a successive foul).',
      'Third consecutive foul: foul points + extra −15, then full 15-ball re-rack and a new opening break (not game loss).'
    ]
  },
  {
    id: 'sp-safeties',
    label: 'Safeties',
    steps: [spStep('Declaring a Safety')],
    moreTips: [
      'Declare Safety? before the stroke.',
      'Balls pocketed on a safety are spotted.',
      'A safety clears your consecutive foul count.'
    ]
  }
];
