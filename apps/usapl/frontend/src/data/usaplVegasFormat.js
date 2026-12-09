import { USAPL_VEGAS_CUP } from './usaplVegasCup.js';

export const USAPL_VEGAS_FORMAT = [
  {
    title: 'Preliminary round',
    when: USAPL_VEGAS_CUP.vegasStartTime,
    points: [
      'Teams that did not win a division play two 8-ball matches each, against opponents drawn at random.',
      'Lose both and you are out. Teams with one loss or none move on to the main bracket, and a loss carries with them.',
    ],
  },
  {
    title: 'Division winners',
    when: `Be there by ${USAPL_VEGAS_CUP.vegasDivisionWinnersArrive}`,
    points: [
      'Division winners skip the preliminary round and start in the main bracket, each in its own first-round match.',
      'Division winners are seeded by how many divisions they won; tied teams are placed by random draw. This year every division winner has one win, so their first-round spots were drawn at random.',
    ],
  },
  {
    title: 'Main bracket',
    when: USAPL_VEGAS_CUP.vegasMainBracketStart,
    points: [
      'Preliminary survivors are drawn into the open first-round spots. Any spot left over is a bye.',
      'Upper bracket matches are 8-ball. Lower (one-loss) bracket matches are 10-ball.',
      'A second loss eliminates a team anywhere in the bracket, including a loss carried over from the preliminary round.',
      'If nine teams reach the main bracket, one preliminary survivor waits out the first round and then plays a 10-ball match against the first eligible team to lose in the upper bracket. The waiting team is the survivor with the smallest winning margin in the preliminary round (then lowest point differential, then fewest points; a random draw if still tied).',
    ],
  },
];

export const USAPL_VEGAS_FORMAT_FINALE = {
  kicker: 'The finish',
  headline: 'Two teams are going to Vegas!',
  points: [
    'The upper bracket winner and the lower bracket winner both qualify for the USAPL National Championships in Las Vegas.',
    'No final between them and no reset. Win your side of the bracket and you are going to Vegas.',
  ],
  trophy: 'The Vegas Cup is a traveling trophy: the upper bracket winner’s host bar keeps it for a year.',
};
