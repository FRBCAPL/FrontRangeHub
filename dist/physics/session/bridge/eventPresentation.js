/**
 * Phase 4F.2 — map structured session events → coaching / splash presentation plans.
 * Reuses buildFoulInstruction. Does not re-evaluate rules authority.
 */
import { buildFoulInstruction } from '../../rules/host/foulPresentation.js';
import { SESSION_EVENT_TYPES } from '../contracts.js';

export const EVENT_PRESENTATION_VERSION = '4f.2';

/**
 * @param {object} args
 * @param {object} args.event  session bus event { type, seq, payload }
 * @param {object} args.snapshot  snapshot after or at event
 * @param {object} [args.names]  { 1: 'P1', 2: 'P2' }
 */
export function mapEventToPresentation({ event, snapshot, names = {} }) {
  if (!event) return null;
  const type = event.type;
  const payload = event.payload || {};
  const plans = [];

  if (type === SESSION_EVENT_TYPES.SETTLEMENT_COMMITTED) {
    const outcomes = payload.outcomes || [];
    const family = disciplineFamily(snapshot?.discipline);
    const shooter = snapshot?.rules?.shooter;
    // Foul splash already names the incoming seat — a same-batch "X's turn" splash
    // overwrites SCRATCH / foulReason and makes the table feel jumpy.
    const settlementHasFoul = outcomes.some((o) => o?.type === 'foul');
    const threeFoulLoser = outcomes.find(
      (o) => o?.type === 'game-loss' && o.reason === 'three-foul'
    )?.loser ?? null;
    const spottedMoney = outcomes.find(
      (o) => o?.type === 'spot-balls'
        && (o.reason === 'foul-with-money' || o.reason === 'illegal-or-early-money')
        && Array.isArray(o.ids)
        && o.ids.length
    );
    const spottedMoneyBallId = spottedMoney ? Number(spottedMoney.ids[0]) : null;
    for (const outcome of outcomes) {
      if (outcome.type === 'foul') {
        const fouled = outcome.player ?? shooter;
        const instr = buildFoulInstruction({
          foulCode: outcome.code || outcome.foulCode || 'foul',
          family,
          fouledPlayer: fouled,
          fouledName: names[fouled] || `Player ${fouled}`,
          incomingName: names[otherSeat(fouled)] || `Player ${otherSeat(fouled)}`,
          nextBallId: outcome.detail?.nextBallId ?? outcome.nextBallId ?? null,
          firstBallHitId: outcome.detail?.firstBallHitId ?? outcome.firstBallHitId ?? null,
          threeFoulWarnNow: Boolean(outcome.detail?.threeFoulWarnNow),
          threeFoulLoss: Boolean(outcome.detail?.threeFoulLoss)
            || (threeFoulLoser != null && Number(threeFoulLoser) === Number(fouled)),
          illegalBreak: Boolean(outcome.detail?.illegalBreak),
          tableOpen: Boolean(outcome.detail?.tableOpen),
          onEight: Boolean(outcome.detail?.onEight),
          shooterGroup: outcome.detail?.shooterGroup ?? null,
          allowPushOutAfterBreakFoul: Boolean(outcome.detail?.allowPushOutAfterBreakFoul),
          spottedMoneyBallId: Number.isFinite(spottedMoneyBallId) ? spottedMoneyBallId : null
        });
        plans.push(Object.freeze({
          kind: 'foul',
          tipId: instr.tipId,
          tip: instr.foulTip,
          splashPrimary: instr.splashPrimary,
          foulReason: instr.foulReason,
          handLine: instr.handLine,
          headline: instr.headline,
          fouledPlayer: Number(fouled) === 2 ? 2 : 1,
          repeat: true
        }));
      } else if (outcome.type === 'warning' || outcome.code === 'three_foul_warning') {
        const isStraightPool = snapshot?.discipline === 'straightpool';
        plans.push(Object.freeze({
          kind: 'warning',
          tipId: 'three-foul-warning',
          tip: isStraightPool
            ? 'Warning: two consecutive fouls — a third costs an additional 15 points and a re-rack.'
            : 'Warning: two consecutive fouls — a third loses the game.',
          repeat: true
        }));
      } else if (outcome.type === 'event' && outcome.event?.type === 'stalemate-watch') {
        plans.push(Object.freeze({
          kind: 'warning',
          tipId: 'straight-stalemate-watch',
          tip: 'No scoring progress for several innings — a stalemate re-rack may be called.',
          repeat: false
        }));
      } else if (outcome.type === 'rerack' && outcome.reason === 'subsequent-14') {
        plans.push(Object.freeze({
          kind: 'info',
          tipId: 'straight-subsequent-rack',
          tip: '14-ball re-rack (CSI 6-8). If the cue interfered with the rack, it is placed in the kitchen under Fig 6-2 — that is not a scratch.',
          repeat: true
        }));
      } else if (outcome.type === 'score' || outcome.type === 'continue') {
        /* scoring HUD updates via gameplay projection — optional tip omitted */
      } else if (outcome.type === 'switch-shooter' && outcome.player) {
        if (settlementHasFoul) {
          // Foul handLine / banner owns the handoff copy for this settle.
          continue;
        }
        const seat = Number(outcome.player) === 2 ? 2 : 1;
        const nextName = names[seat] || `Player ${seat}`;
        plans.push(Object.freeze({
          kind: 'info',
          tipId: 'turn-switch',
          tip: `${nextName}'s turn`,
          splashPrimary: `${nextName}'s turn`,
          tone: 'turn',
          repeat: false
        }));
      }
    }
    if (payload.gameTerminal) {
      const t = payload.gameTerminal;
      const winSeat = t.winner === 1 || t.winner === 2 ? t.winner : null;
      const winName = winSeat != null ? (names[winSeat] || `Player ${winSeat}`) : null;
      plans.push(Object.freeze({
        kind: 'game-terminal',
        winner: winSeat,
        reason: t.reason || t.kind || 'game-complete',
        tipId: 'game-won',
        tip: winName ? `${winName} wins` : (t.reason || 'Game complete'),
        wins: snapshot?.match?.wins
          ? Object.freeze({ ...(snapshot.match.wins) })
          : null
      }));
    }
  }

  if (type === SESSION_EVENT_TYPES.DECISION_REQUIRED) {
    const d = payload.decision || snapshot?.pendingDecision;
    plans.push(Object.freeze({
      kind: 'decision-card',
      decision: d ? Object.freeze(structuredCloneSafe(d)) : null
    }));
  }

  if (type === SESSION_EVENT_TYPES.DECISION_RESOLVED) {
    const kind = payload.kind || '';
    const option = payload.option || '';
    const shooterSeat = Number(payload.shooter ?? snapshot?.rules?.shooter) === 2 ? 2 : 1;
    const shooterName = names[shooterSeat] || `Player ${shooterSeat}`;
    if (kind === 'push-out-accept-return') {
      if (option === 'return-shot') {
        plans.push(Object.freeze({
          kind: 'info',
          tipId: 'push-out-returned',
          tip: `Shot returned — ${shooterName} shoots again.`,
          splashPrimary: 'Shot returned',
          splashFollow: `${shooterName} shoots again`,
          tone: 'turn',
          repeat: false
        }));
      } else if (option === 'accept-table') {
        plans.push(Object.freeze({
          kind: 'info',
          tipId: 'push-out-accepted',
          tip: `Push out accepted — ${shooterName}'s turn.`,
          splashPrimary: 'Push out accepted',
          splashFollow: `${shooterName}'s turn`,
          tone: 'turn',
          repeat: false
        }));
      }
    }
  }

  if (type === SESSION_EVENT_TYPES.GAME_COMPLETE) {
    const term = payload.terminal || null;
    plans.push(Object.freeze({
      kind: 'game-complete',
      gameId: payload.gameId,
      winner: term?.winner ?? null,
      terminal: term ? Object.freeze(structuredCloneSafe(term)) : null,
      wins: payload.wins ? Object.freeze({ ...payload.wins }) : null
    }));
  }

  if (type === SESSION_EVENT_TYPES.MATCH_COMPLETE) {
    const winSeat = payload.winner === 1 || payload.winner === 2 ? payload.winner : null;
    const winName = winSeat != null ? (names[winSeat] || `Player ${winSeat}`) : null;
    plans.push(Object.freeze({
      kind: 'match-complete',
      matchId: payload.matchId,
      winner: winSeat,
      wins: payload.wins ? Object.freeze({ ...payload.wins }) : null,
      tip: winName ? `${winName} wins the match` : 'Match complete'
    }));
  }

  if (type === SESSION_EVENT_TYPES.SETTLEMENT_FAULT
    || type === SESSION_EVENT_TYPES.SIMULATION_FAULT) {
    plans.push(Object.freeze({
      kind: 'fault',
      faultType: type,
      tipId: 'rules-error',
      tip: 'Engine fault — recover shot or restart rack (if authorized).',
      repeat: true
    }));
  }

  if (!plans.length) return null;
  return Object.freeze({
    version: EVENT_PRESENTATION_VERSION,
    eventType: type,
    seq: event.seq,
    plans: Object.freeze(plans)
  });
}

function disciplineFamily(discipline) {
  if (discipline === 'eightball') return 'eightball';
  if (discipline === 'onepocket') return 'onepocket';
  if (discipline === 'straightpool') return 'straightpool';
  return 'rotation';
}

function otherSeat(seat) {
  return Number(seat) === 1 ? 2 : 1;
}

function structuredCloneSafe(value) {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch {
      /* fall through */
    }
  }
  return JSON.parse(JSON.stringify(value));
}
