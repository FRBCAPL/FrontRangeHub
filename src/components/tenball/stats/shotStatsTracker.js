/**
 * Per-match shot stats (break & runs, run-outs, break stats, fouls, best turn) built
 * from session `settlement-committed` events. Pure — never touches gameplay.
 *
 * Terms:
 * - Break and run: the breaker wins the rack without ever leaving the table.
 * - Run-out: a player comes to the table later in the rack (3+ balls left) and wins it in that turn.
 * - Golden break: the rack is won on the break shot itself.
 */

/** Break-and-run / run-out / golden-break only make sense where a rack is won at the table. */
const RACK_RUN_DISCIPLINES = new Set(['eightball', 'nineball', 'tenball']);
const RUN_OUT_MIN_BALLS = 3;

function seatPair(value = 0) {
  return { 1: value, 2: value };
}

function emptyTotals() {
  return {
    racksPlayed: seatPair(),
    racksWon: seatPair(),
    breaks: seatPair(),
    breaksMade: seatPair(),
    dryBreaks: seatPair(),
    breakScratches: seatPair(),
    breakBalls: seatPair(),
    breakAndRuns: seatPair(),
    runOuts: seatPair(),
    goldenBreaks: seatPair(),
    fouls: seatPair(),
    scratches: seatPair(),
    bestTurn: seatPair(),
    highRun: seatPair()
  };
}

function bump(bag, seat, n = 1) {
  bag[seat] = (bag[seat] || 0) + n;
}

/**
 * @param {{ discipline: string }} args  stats discipline id (eightball, nineball, …)
 */
export function createShotStatsTracker({ discipline } = {}) {
  const rackRuns = RACK_RUN_DISCIPLINES.has(discipline);
  const countTurnBalls = discipline !== 'onepocket';
  let totals = emptyTotals();
  let rack = null;
  const seenShots = new Set();

  function startRack(breaker, partial = false) {
    rack = {
      breaker,
      partial,
      pushed: false,
      turns: 0,
      turnSeat: null,
      turnOver: true,
      turnBalls: 0,
      turnStartBalls: 0,
      turnFromBreak: false
    };
  }

  function onSettlement(payload) {
    const shot = payload?.shot;
    const s = shot?.shooter;
    if (s !== 1 && s !== 2) return;
    if (payload.shotId) {
      if (seenShots.has(payload.shotId)) return;
      seenShots.add(payload.shotId);
    }

    if (shot.isBreakShot) startRack(s);
    else if (!rack) startRack(null, true);

    if (rack.turnOver || rack.turnSeat !== s) {
      rack.turns += 1;
      rack.turnSeat = s;
      rack.turnOver = false;
      rack.turnBalls = 0;
      rack.turnStartBalls = Number(shot.objectBallsBefore) || 0;
      rack.turnFromBreak = Boolean(shot.isBreakShot);
    }

    const outcomes = Array.isArray(payload.outcomes) ? payload.outcomes : [];
    const fouled = outcomes.some((o) => o?.type === 'foul');
    const made = Array.isArray(shot.pocketed) ? shot.pocketed.length : 0;
    if (shot.isPushOut) rack.pushed = true;

    if (shot.isBreakShot) {
      bump(totals.breaks, s);
      bump(totals.breakBalls, s, made);
      bump(made > 0 ? totals.breaksMade : totals.dryBreaks, s);
      if (shot.cueScratched) bump(totals.breakScratches, s);
    }
    if (fouled) bump(totals.fouls, s);
    if (shot.cueScratched) bump(totals.scratches, s);

    if (!fouled && !shot.isPushOut && countTurnBalls) {
      rack.turnBalls += made;
      if (rack.turnBalls > totals.bestTurn[s]) totals.bestTurn[s] = rack.turnBalls;
    }

    const high = payload.rulesSnapshot?.straight?.highRun;
    if (high) {
      for (const seat of [1, 2]) {
        const v = Number(high[seat]) || 0;
        if (v > totals.highRun[seat]) totals.highRun[seat] = v;
      }
    }

    const keepsTable = !fouled
      && !shot.isPushOut
      && !payload.pendingDecision
      && Number(payload.rulesSnapshot?.shooter) === s;
    if (!keepsTable) rack.turnOver = true;

    const terminal = payload.gameTerminal;
    if (terminal && (terminal.kind === 'rack-win' || terminal.kind === 'game-loss')) {
      bump(totals.racksPlayed, 1);
      bump(totals.racksPlayed, 2);
      const w = Number(terminal.winner);
      if (w === 1 || w === 2) bump(totals.racksWon, w);
      const wonAtTable = terminal.kind === 'rack-win' && w === s && !fouled;
      if (rackRuns && wonAtTable && !rack.partial && !rack.pushed) {
        if (shot.isBreakShot) bump(totals.goldenBreaks, s);
        else if (rack.turns === 1 && rack.breaker === s) bump(totals.breakAndRuns, s);
        else if (!rack.turnFromBreak && rack.turnStartBalls >= RUN_OUT_MIN_BALLS) bump(totals.runOuts, s);
      }
      rack = null;
    }
  }

  return {
    /** Feed every session event ({ type, payload }); non-settlement events are ignored. */
    onEvent(event) {
      try {
        if (event?.type === 'settlement-committed') onSettlement(event.payload);
      } catch {
        /* stats must never affect play */
      }
    },
    /** Stats for one seat, shaped for `play_pool_match_results.details`. */
    summary(seat) {
      const s = Number(seat) === 2 ? 2 : 1;
      const pick = (bag) => bag[s] || 0;
      return {
        v: 1,
        racksPlayed: pick(totals.racksPlayed),
        racksWon: pick(totals.racksWon),
        breaks: pick(totals.breaks),
        breaksMade: pick(totals.breaksMade),
        dryBreaks: pick(totals.dryBreaks),
        breakScratches: pick(totals.breakScratches),
        breakBalls: pick(totals.breakBalls),
        breakAndRuns: pick(totals.breakAndRuns),
        runOuts: pick(totals.runOuts),
        goldenBreaks: pick(totals.goldenBreaks),
        fouls: pick(totals.fouls),
        scratches: pick(totals.scratches),
        bestTurn: pick(totals.bestTurn),
        highRun: pick(totals.highRun)
      };
    },
    reset() {
      totals = emptyTotals();
      rack = null;
      seenShots.clear();
    }
  };
}
