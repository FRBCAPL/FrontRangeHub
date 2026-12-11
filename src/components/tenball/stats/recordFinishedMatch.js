/**
 * Map a finished Play Pool match into a stats write (signed-in only).
 * Never throws into gameplay.
 */
import { recordPlayPoolMatchResult } from './playPoolStatsStore.js';
import {
  GAME_EIGHT,
  GAME_NINE,
  GAME_ONE_POCKET,
  GAME_STRAIGHT,
  GAME_TEN
} from '../gameRules.js';

function resolveMode({ online, vsComputer }) {
  if (online) return 'online_private';
  if (vsComputer) return 'solo_cpu';
  return 'local_h2h';
}

export function resolveStatsDiscipline(gameType) {
  const raw = String(gameType || '').toLowerCase();
  if (raw === GAME_EIGHT || raw.includes('eight')) return 'eightball';
  if (raw === GAME_NINE || raw.includes('nine')) return 'nineball';
  if (raw === GAME_ONE_POCKET || raw.includes('onepocket') || raw.includes('one-pocket')) {
    return 'onepocket';
  }
  if (raw === GAME_STRAIGHT || raw.includes('straight')) return 'straightpool';
  if (raw === GAME_TEN || raw.includes('ten')) return 'tenball';
  return null;
}

/**
 * @param {object} args
 * @param {object|null} args.account
 * @param {string} args.gameType
 * @param {boolean} args.vsComputer
 * @param {boolean} args.online
 * @param {number|null} args.mySeat  seat attributed to the account
 * @param {number|null} args.winnerSeat
 * @param {object|null} args.wins
 * @param {object|null} args.matchFormat
 * @param {object} args.playerNames
 * @param {string|null} [args.clientEventId]  stable id for write dedupe
 * @param {object|null} [args.details]  per-match shot stats from useShotStats
 */
export async function recordFinishedPlayPoolMatch(args = {}) {
  try {
    const userId = args.account?.userId;
    if (!userId) return { ok: false, reason: 'guest' };

    const discipline = resolveStatsDiscipline(args.gameType);
    if (!discipline) return { ok: false, reason: 'bad-discipline' };

    const mySeat = Number(args.mySeat) === 2 ? 2 : 1;
    const winnerSeat = Number(args.winnerSeat);
    let result = 'draw';
    if (winnerSeat === 1 || winnerSeat === 2) {
      result = winnerSeat === mySeat ? 'win' : 'loss';
    }

    const otherSeat = mySeat === 1 ? 2 : 1;
    const names = args.playerNames || {};
    const opponentLabel = args.online
      ? (names[otherSeat] || 'Online opponent')
      : (args.vsComputer ? 'Computer' : (names[otherSeat] || `Player ${otherSeat}`));

    const format = args.matchFormat || {};
    const matchFormat = format.type === 'race'
      ? `race-${format.to || format.raceTo || '?'}`
      : format.type === 'bestof'
        ? `bestof-${format.of || format.bestOf || '?'}`
        : 'single';

    return await recordPlayPoolMatchResult({
      userId,
      clientEventId: args.clientEventId || null,
      discipline,
      mode: resolveMode({ online: Boolean(args.online), vsComputer: Boolean(args.vsComputer) }),
      result,
      matchFormat,
      mySeat,
      winnerSeat: winnerSeat === 1 || winnerSeat === 2 ? winnerSeat : null,
      wins: args.wins || null,
      opponentLabel,
      details: args.details || null
    });
  } catch (err) {
    return { ok: false, reason: err?.message || String(err) };
  }
}
