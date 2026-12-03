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

/** Mode cards stay rules-only; controls live under the shared How to Play button. */
export const LEARN_TOPICS = [
  {
    id: 'ten-csi',
    label: 'Official CSI 10-Ball Rules',
    // Opens in-app CSI PDF viewer at §4 (not the learn-topic modal).
    openOfficialCsi: TEN_CSI
  },
  {
    id: 'rules',
    label: '10-Ball Overview',
    steps: [step('Welcome to 10-Ball!'), step('Winning the Game')]
  },
  {
    id: 'break',
    label: 'Break/Push Out Requirements',
    steps: [step('The Break Shot'), step('Push Out Option')],
    moreTips: [BREAK_OPENING_TIP]
  },
  {
    id: 'call',
    label: 'Call Shot/Ball in Hand Requirements',
    steps: [step('Call Shot Rules')],
    moreTips: [
      'Scratch. The cue ball went in. The other player has ball in hand.',
      'The lowest numbered ball had to be hit first. Hitting another ball is a foul, and the other player has ball in hand.',
      'After the hit, a ball has to reach a rail or be pocketed. This is a foul. The other player has ball in hand.'
    ]
  },
  {
    id: 'illegal',
    label: "Illegally Pocketed Balls/Opponent's Option",
    steps: [step('Illegal Ball')]
  },
  {
    id: 'fouls',
    label: 'Foul Detection and Penalties',
    steps: [step('Fouls and Penalties')],
    moreTips: [
      'The cue ball missed every ball. The other player has ball in hand.',
      'The cue ball hit a cushion before the 1-ball. The other player has ball in hand.',
      'The break did not pocket a ball or drive four balls to a rail. The other player has ball in hand.'
    ]
  },
  {
    id: 'planning',
    label: 'Advanced Shot Planning',
    steps: [step('Strategy Tips')]
  }
];

export const NINE_LEARN_TOPICS = [
  {
    id: 'nine-csi',
    label: 'Official CSI 9-Ball Rules',
    // Opens in-app CSI PDF viewer at §3 (not the learn-topic modal).
    openOfficialCsi: NINE_CSI
  },
  {
    id: 'nine-rules',
    label: '9-Ball Overview',
    steps: [nineStep('Welcome to 9-Ball!'), nineStep('Continuing Play')]
  },
  {
    id: 'nine-rack',
    label: '9-Ball Rack',
    steps: [nineStep('The 9-Ball Rack')]
  },
  {
    id: 'nine-break',
    label: 'Break/Push Out Requirements',
    steps: [nineStep('The Break Shot'), nineStep('Push Out After the Break')],
    moreTips: [NINE_BREAK_OPENING_TIP]
  },
  {
    id: 'nine-fouls',
    label: 'Fouls and Three Fouls',
    steps: [nineStep('Fouls and Three Fouls')],
    moreTips: [
      'Scratch. The cue ball went in. The other player has ball in hand.',
      'The lowest numbered ball had to be hit first. Hitting another ball is a foul, and the other player has ball in hand.',
      'After the hit, a ball has to reach a rail or be pocketed. This is a foul. The other player has ball in hand.'
    ]
  },
  {
    id: 'nine-win',
    label: 'Winning the Game',
    steps: [nineStep('Ready to Play!')],
    moreTips: ['Legally pocket the 9-ball to win, including on the break or on a combination after contacting the lowest ball first.']
  }
];

export const ONE_POCKET_LEARN_TOPICS = [
  {
    id: 'one-pocket-csi',
    label: 'Official CSI One Pocket Rules',
    // Opens in-app CSI PDF viewer at §5 (not the learn-topic modal).
    openOfficialCsi: ONE_POCKET_CSI
  },
  {
    id: 'one-pocket-rules',
    label: 'One Pocket Overview',
    steps: [oneStep('Welcome to One Pocket!'), oneStep('Scoring')]
  },
  {
    id: 'one-pocket-rack',
    label: 'Rack and Pocket Choice',
    steps: [oneStep('The Rack and Pocket Choice')]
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
    id: 'one-pocket-win',
    label: 'Winning the Game',
    steps: [oneStep('Ready to Play!')],
    moreTips: ['First to eight with no owes wins. Making their eighth for them loses the game.']
  }
];

export const EIGHT_LEARN_TOPICS = [
  {
    id: 'eight-csi',
    label: 'Official CSI 8-Ball Rules',
    // Opens in-app CSI PDF viewer at §2 (not the learn-topic modal).
    openOfficialCsi: EIGHT_CSI
  },
  {
    id: 'eight-rules',
    label: '8-Ball Overview',
    steps: [eightStep('The Goal'), eightStep('Calling Your Shot')]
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
      'No three-foul rule in 8-Ball.',
      'Safety?: pocket a ball on a declared safety and the turn still ends — balls stay down.'
    ]
  }
];

export const STRAIGHT_POOL_LEARN_TOPICS = [
  {
    id: 'sp-csi',
    label: 'Official CSI Straight Pool Rules',
    // Opens in-app CSI PDF viewer at §6 / 14.1 (not the learn-topic modal).
    openOfficialCsi: STRAIGHT_CSI
  },
  {
    id: 'sp-rules',
    label: 'Straight Pool Overview',
    steps: [spStep('Welcome to Straight Pool (14.1)!')]
  },
  {
    id: 'sp-break',
    label: 'Opening Break Requirement',
    steps: [spStep('The Opening Break')],
    moreTips: [STRAIGHT_POOL_BREAK_OPENING_TIP]
  },
  {
    id: 'sp-call',
    label: 'Call Shot & Safety',
    steps: [spStep('Call Shot'), spStep('Declaring a Safety')]
  },
  {
    id: 'sp-fouls',
    label: 'Fouls and Three-Foul Rule',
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
    id: 'sp-rack',
    label: 'Subsequent Racks & Break Ball',
    steps: [spStep('Rack Continuation'), spStep('Strategy: Break-Ball Preservation')]
  },
  {
    id: 'sp-win',
    label: 'Winning the Game',
    steps: [spStep('Ready to Play!')],
    moreTips: ['Reach the agreed points target first. Scores can go negative — but you can always come back!']
  }
];
