/**
 * Play Pool coach planner.
 * Ranks legal makes, picks a tip/stroke/pace, and offers a safety when the make is poor.
 * Teaching only — the computer keeps its own shot planner.
 */
import { BALL_RADIUS } from '../constants.js';
import {
  legalObjectBallIds,
  tableIsOpen
} from '../eightBallLogic.js';
import {
  applyPatternHelp,
  cueLeaveAfterHit,
  identifyPatternNext
} from '../patternHelp.js';
import { suggestShotPower } from '../shotPowerSuggestion.js';
import { buildCoachCard, coachOptionCopy, shortPocket, spokenCut } from './coachTalk.js';
import {
  liveBalls,
  pathClear,
  readCoachTable
} from './coachRead.js';

const MAX_MAKE_CUT = 1.15;
const THIN_CUT = 0.62;
const SAFETY_POT_CUT = 0.82;
const LEAVE_ALIGN = 0.55;

const TIP_CHOICES = [
  { follow: 0, english: 0, englishDirection: 90, tipLabel: 'Center', strokeLabel: 'Stun' },
  { follow: 0.46, english: 0.46, englishDirection: 270, tipLabel: 'Follow', strokeLabel: 'Follow' },
  { follow: -0.4, english: 0.4, englishDirection: 90, tipLabel: 'Draw', strokeLabel: 'Draw' }
];

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const angleDiff = (a, b) => {
  let diff = Math.abs(a - b);
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  return diff;
};

export function coachPocketLabel(pocketId) {
  return shortPocket(pocketId);
}

function cutLabel(cut) {
  return spokenCut(cut);
}

function paceLabel(power) {
  if (power < 0.28) return 'soft';
  if (power < 0.44) return 'medium';
  return 'firm';
}

function ghostFor(ball, pocket, radius) {
  const dx = pocket.x - ball.x;
  const dy = pocket.y - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  return {
    x: ball.x - (dx / len) * radius * 2,
    y: ball.y - (dy / len) * radius * 2
  };
}

function legalCoachBalls({
  balls,
  rotation,
  eightBall,
  groups,
  currentPlayer
}) {
  const live = liveBalls(balls);
  if (rotation) {
    if (!live.length) return [];
    const lowest = live.reduce((best, ball) => (ball.id < best.id ? ball : best));
    return [lowest];
  }
  if (!eightBall) return [];
  const ids = new Set(legalObjectBallIds(balls, groups, currentPlayer));
  return live.filter((ball) => ids.has(ball.id));
}

function nextBallForShot(balls, ball, ctx) {
  const calledBall = ctx.eightBall && tableIsOpen(ctx.groups) ? ball.id : ctx.calledBall;
  const identified = identifyPatternNext({
    balls,
    aimedId: ball.id,
    rotation: ctx.rotation,
    eightBall: ctx.eightBall,
    groups: ctx.groups,
    currentPlayer: ctx.currentPlayer,
    calledBall
  });
  if (identified.next) return identified.next;
  const candidates = identified.candidates || [];
  if (!candidates.length) return null;
  return candidates.slice().sort((a, b) => (
    Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y)
  ))[0];
}

function leaveScore(origin, next, leave) {
  if (!next || !(leave.speed > 0.15)) return leave.speed <= 0.15 ? 8 : 0;
  const dx = next.x - origin.x;
  const dy = next.y - origin.y;
  const dist = Math.hypot(dx, dy) || 1;
  const align = (leave.vx * dx + leave.vy * dy) / (leave.speed * dist);
  if (align < LEAVE_ALIGN) return align * 20;
  return 36 + align * 28 - dist * 0.04;
}

function leaveAlign(origin, next, leave) {
  if (!next || !leave || !(leave.speed > 0.15)) return 0;
  const dx = next.x - origin.x;
  const dy = next.y - origin.y;
  const dist = Math.hypot(dx, dy) || 1;
  return (leave.vx * dx + leave.vy * dy) / (leave.speed * dist);
}

function traceLeave(origin, leave, radius) {
  const minX = FELT_LEFT + radius;
  const maxX = FELT_RIGHT - radius;
  const minY = FELT_TOP + radius;
  const maxY = FELT_BOTTOM - radius;
  let x = origin.x;
  let y = origin.y;
  if (!leave || !(leave.speed > 0.2)) {
    return { x, y, rails: 0, dirX: 0, dirY: 0 };
  }
  let dirX = leave.vx / leave.speed;
  let dirY = leave.vy / leave.speed;
  let remain = clamp(leave.speed * 14, 22, 190);
  let rails = 0;
  for (let hop = 0; hop < 2 && remain > 1; hop += 1) {
    let tx = Infinity;
    let ty = Infinity;
    if (dirX > 1e-4) tx = (maxX - x) / dirX;
    else if (dirX < -1e-4) tx = (minX - x) / dirX;
    if (dirY > 1e-4) ty = (maxY - y) / dirY;
    else if (dirY < -1e-4) ty = (minY - y) / dirY;
    const hitX = tx > 0.4 && tx < remain;
    const hitY = ty > 0.4 && ty < remain;
    if (!hitX && !hitY) {
      x += dirX * remain;
      y += dirY * remain;
      break;
    }
    const travel = Math.min(hitX ? tx : Infinity, hitY ? ty : Infinity);
    x += dirX * travel;
    y += dirY * travel;
    remain -= travel;
    if (hitX && Math.abs(tx - travel) < 0.05) dirX = -dirX;
    if (hitY && Math.abs(ty - travel) < 0.05) dirY = -dirY;
    rails += 1;
    x = clamp(x, minX, maxX);
    y = clamp(y, minY, maxY);
  }
  return {
    x: clamp(x, minX, maxX),
    y: clamp(y, minY, maxY),
    rails,
    dirX,
    dirY
  };
}

function classifyLeave(ghost, leave, ballId, next, balls, radius) {
  const align = leaveAlign(ghost, next, leave);
  const end = traceLeave(ghost, leave, radius);
  const shapeOpen = Boolean(next) && pathClear(
    end.x,
    end.y,
    next.x,
    next.y,
    balls,
    new Set([ballId, next.id]),
    radius
  );
  let leaveNote = 'away';
  if (!leave || !(leave.speed > 0.2)) leaveNote = 'short';
  else if (align >= LEAVE_ALIGN) leaveNote = 'toward';
  return { leaveNote, leaveAlign: align, leaveEnd: end, shapeOpen };
}

function pickTip(shot, next, balls, ballId, radius) {
  let best = null;
  TIP_CHOICES.forEach((tip) => {
    const leave = cueLeaveAfterHit({
      power: shot.power,
      cueDist: shot.cueDist,
      rails: 0,
      contactAngle: shot.aimAngle,
      send: shot.send,
      follow: tip.follow
    });
    const classified = classifyLeave(shot.ghost, leave, ballId, next, balls, radius);
    let score = leaveScore(shot.ghost, next, leave);
    if (classified.leaveNote === 'toward') score += 24;
    else if (classified.shapeOpen) score += 10;
    // Center ball when the natural angle already sends the cue to the next ball.
    if (tip.follow === 0 && classified.leaveNote === 'toward') score += 8;
    if (!best || score > best.score) best = { ...tip, score, leave, ...classified };
  });
  return best || { ...TIP_CHOICES[0], score: 0, leaveNote: 'short', shapeOpen: false };
}

function scoreMake(cue, ball, pocket, balls, pockets, ctx) {
  const radius = ctx.ballRadius || BALL_RADIUS;
  const ghost = ghostFor(ball, pocket, radius);
  const ignore = new Set([ball.id]);
  if (!pathClear(cue.x, cue.y, ghost.x, ghost.y, balls, ignore, radius)) return null;
  if (!pathClear(ball.x, ball.y, pocket.x, pocket.y, balls, ignore, radius)) return null;

  const aimAngle = Math.atan2(ghost.y - cue.y, ghost.x - cue.x);
  const send = Math.atan2(pocket.y - ball.y, pocket.x - ball.x);
  const cut = angleDiff(aimAngle, send);
  if (cut > MAX_MAKE_CUT) return null;

  const pace = suggestShotPower({
    cue,
    balls,
    aimAngle,
    pockets,
    calledPocketId: pocket.id,
    ballRadius: radius
  });
  if (!pace || pace.kind === 'hit' || pace.kind === 'open' || pace.kind === 'break') return null;
  if (pace.objectId != null && pace.objectId !== ball.id) return null;

  const cueDist = Number(pace.cueDist) || Math.hypot(ghost.x - cue.x, ghost.y - cue.y);
  const objectTravel = Math.hypot(pocket.x - ball.x, pocket.y - ball.y);
  const next = nextBallForShot(balls, ball, ctx);
  const liveGhost = {
    x: Number.isFinite(pace.ghostX) ? pace.ghostX : ghost.x,
    y: Number.isFinite(pace.ghostY) ? pace.ghostY : ghost.y
  };
  const liveSend = Number.isFinite(pace.send) ? pace.send : send;
  const liveContact = Number.isFinite(pace.contactAngle) ? pace.contactAngle : aimAngle;
  const draft = {
    aimAngle: liveContact,
    send: liveSend,
    ghost: liveGhost,
    cueDist,
    power: pace.power
  };
  const tip = pickTip(draft, next, balls, ball.id, radius);
  const calledBall = ctx.eightBall ? (ctx.calledBall ?? ball.id) : ctx.calledBall;
  const helped = applyPatternHelp({
    ...pace,
    objectId: pace.objectId ?? ball.id,
    pocketId: pace.pocketId || pocket.id,
    ghostX: liveGhost.x,
    ghostY: liveGhost.y,
    contactAngle: liveContact,
    send: liveSend,
    cueDist,
    rails: pace.rails || 0
  }, {
    balls,
    ballRadius: radius,
    rotation: ctx.rotation,
    eightBall: ctx.eightBall,
    groups: ctx.groups,
    currentPlayer: ctx.currentPlayer,
    calledBall,
    follow: tip.follow
  });
  const power = Number(helped?.power) > 0 ? helped.power : pace.power;
  const leave = cueLeaveAfterHit({
    power,
    cueDist,
    rails: pace.rails || 0,
    contactAngle: liveContact,
    send: liveSend,
    follow: tip.follow
  });
  const classified = classifyLeave(liveGhost, leave, ball.id, next, balls, radius);
  const scratchRisk = Boolean(classified.leaveEnd) && (pockets || []).some((pocket) => (
    Math.hypot(classified.leaveEnd.x - pocket.x, classified.leaveEnd.y - pocket.y) < 34
  ));
  const makeScore = 180 - cut * 160 - objectTravel * 0.18 - cueDist * 0.08;
  const score = makeScore + (tip.score || 0);

  return {
    id: `make-${ball.id}-${pocket.id}`,
    kind: cut > THIN_CUT ? 'thin' : 'make',
    ballId: ball.id,
    pocketId: pocket.id,
    aimAngle,
    power,
    english: tip.english,
    englishDirection: tip.englishDirection,
    follow: tip.follow,
    tipLabel: tip.tipLabel,
    strokeLabel: tip.strokeLabel,
    paceLabel: paceLabel(power),
    cut,
    cutLabel: cutLabel(cut),
    nextBallId: next?.id ?? null,
    safety: false,
    score,
    ghost: liveGhost,
    leave,
    leaveNote: classified.leaveNote,
    shapeOpen: classified.shapeOpen,
    leaveEnd: classified.leaveEnd,
    scratchRisk,
    label: `${ball.id} → ${coachPocketLabel(pocket.id)}`,
    detail: `${tip.tipLabel} · ${paceLabel(power)} · ${Math.round(power * 100)}%`
  };
}

function ballsAfterPot(balls, ballId) {
  return (balls || []).map((ball) => (
    ball && ball.id === ballId
      ? { ...ball, pocketed: true, visible: false }
      : ball
  ));
}

function estimateLeaveCue(shot, radius) {
  if (shot?.leaveEnd && Number.isFinite(shot.leaveEnd.x)) {
    return { x: shot.leaveEnd.x, y: shot.leaveEnd.y };
  }
  const origin = shot?.ghost;
  if (!origin || !Number.isFinite(origin.x) || !Number.isFinite(origin.y)) return null;
  return traceLeave(origin, shot.leave, radius);
}

function bestMakeFrom(cue, balls, pockets, ctx) {
  const legal = legalCoachBalls({ balls, ...ctx });
  let best = null;
  legal.forEach((ball) => {
    (pockets || []).forEach((pocket) => {
      const shot = scoreMake(cue, ball, pocket, balls, pockets, ctx);
      if (shot && (!best || shot.score > best.score)) best = shot;
    });
  });
  return best;
}

/** One-ball look-ahead from the planned leave. Independent of the player's aim. */
function planPattern(shot, balls, pockets, ctx) {
  if (!shot || shot.safety || !shot.pocketId || !shot.ghost) return null;
  const radius = ctx.ballRadius || BALL_RADIUS;
  const leaveCue = estimateLeaveCue(shot, radius);
  if (!leaveCue) return null;
  const rest = ballsAfterPot(balls, shot.ballId);
  const nextMake = bestMakeFrom(leaveCue, rest, pockets, ctx);
  const afterBalls = nextMake ? ballsAfterPot(rest, nextMake.ballId) : rest;
  const thenBall = nextMake
    ? nextBallForShot(afterBalls, { id: nextMake.ballId, x: nextMake.ghost?.x, y: nextMake.ghost?.y }, ctx)
    : nextBallForShot(rest, { id: shot.ballId, x: leaveCue.x, y: leaveCue.y }, ctx);
  return {
    leaveCue,
    nextBallId: nextMake?.ballId ?? shot.nextBallId ?? null,
    nextPocketId: nextMake?.pocketId ?? null,
    nextMakeScore: nextMake?.score ?? 0,
    thenBallId: thenBall?.id ?? null
  };
}

function planSafety(cue, balls, legal, ctx) {
  const radius = ctx.ballRadius || BALL_RADIUS;
  const ball = legal[0];
  if (!ball || !cue) return null;

  const base = Math.atan2(ball.y - cue.y, ball.x - cue.x);
  const dist = Math.hypot(ball.x - cue.x, ball.y - cue.y) || 1;
  const graze = Math.asin(Math.min(0.95, (radius * 1.85) / dist));
  const sides = [];
  for (let step = -6; step <= 6; step += 1) {
    if (step === 0) continue;
    sides.push((step / 6) * graze * 0.92);
  }
  let best = null;
  sides.forEach((offset) => {
    const aimAngle = base + offset;
    const pace = suggestShotPower({
      cue,
      balls,
      aimAngle,
      pockets: ctx.pockets,
      ballRadius: radius
    });
    if (!pace || pace.objectId !== ball.id) return;
    const potCut = Number(pace.cut);
    const pocket = (ctx.pockets || []).find((item) => item.id === pace.pocketId);
    const potPathOpen = Boolean(pocket) && pathClear(
      ball.x,
      ball.y,
      pocket.x,
      pocket.y,
      balls,
      new Set([ball.id]),
      radius
    );
    const looksLikePot = (pace.kind === 'direct' || pace.kind === 'kick' || pace.kind === 'bank')
      && Number.isFinite(potCut)
      && potCut < SAFETY_POT_CUT
      && potPathOpen;
    if (looksLikePot) return;
    const thin = Math.abs(offset) > graze * 0.55;
    const score = 40 + Math.abs(offset) * 18 - (pace.rails || 0) * 4;
    if (!best || score > best.score) {
      best = {
        id: `safety-${ball.id}`,
        kind: 'safety',
        ballId: ball.id,
        pocketId: null,
        aimAngle,
        power: 0.24,
        english: 0,
        englishDirection: 90,
        follow: 0,
        tipLabel: 'Center',
        strokeLabel: 'Soft',
        paceLabel: 'soft',
        cut: Math.abs(offset),
        cutLabel: thin ? 'thin hit' : 'legal hit',
        nextBallId: null,
        safety: true,
        score,
        label: `Safety on the ${ball.id}`,
        detail: `${thin ? 'Thin hit' : 'Legal hit'} · soft · 24%`
      };
    }
  });
  return best;
}

const FELT_LEFT = 30;
const FELT_RIGHT = 570.77;
const FELT_TOP = 24.5;
const FELT_BOTTOM = 270.18;

function mirrorTargets(ball, radius) {
  const top = FELT_TOP + radius;
  const bottom = FELT_BOTTOM - radius;
  const left = FELT_LEFT + radius;
  const right = FELT_RIGHT - radius;
  return [
    { x: ball.x, y: 2 * top - ball.y },
    { x: ball.x, y: 2 * bottom - ball.y },
    { x: 2 * left - ball.x, y: ball.y },
    { x: 2 * right - ball.x, y: ball.y }
  ];
}

function kickShotFromAim(cue, ball, aimAngle, balls, pockets, ctx, preferMake) {
  const radius = ctx.ballRadius || BALL_RADIUS;
  const pace = suggestShotPower({
    cue,
    balls,
    aimAngle,
    pockets,
    ballRadius: radius
  });
  if (!pace || pace.objectId !== ball.id || !(pace.rails > 0)) return null;
  const pocketId = pace.pocketId || null;
  const pocket = (pockets || []).find((item) => item.id === pocketId);
  const potPathOpen = Boolean(pocket) && pathClear(
    ball.x,
    ball.y,
    pocket.x,
    pocket.y,
    balls,
    new Set([ball.id]),
    radius
  );
  const pot = preferMake
    && pocketId
    && potPathOpen
    && (pace.kind === 'kick' || pace.kind === 'direct' || pace.kind === 'bank')
    && Number(pace.cut) < 0.72;
  if (preferMake && !pot) return null;
  const power = pot ? pace.power : 0.36;
  const next = pot ? nextBallForShot(balls, ball, ctx) : null;
  return {
    id: pot ? `kick-${ball.id}-${pocketId}` : `kickhit-${ball.id}`,
    kind: pot ? 'kick' : 'kickhit',
    ballId: ball.id,
    pocketId: pot ? pocketId : null,
    aimAngle,
    power,
    english: 0,
    englishDirection: 90,
    follow: 0,
    tipLabel: 'Center',
    strokeLabel: 'Kick',
    paceLabel: paceLabel(power),
    cut: Number(pace.cut) || 0,
    cutLabel: pot ? cutLabel(Number(pace.cut) || 0) : 'kick hit',
    nextBallId: next?.id ?? null,
    safety: false,
    score: pot ? 70 - (Number(pace.cut) || 0) * 40 : 24,
    label: pot ? `${ball.id} → ${coachPocketLabel(pocketId)}` : `Kick to the ${ball.id}`,
    detail: pot
      ? `Kick · ${paceLabel(power)} · ${Math.round(power * 100)}%`
      : `Kick hit · ${Math.round(power * 100)}%`
  };
}

function findKickShot(cue, balls, legal, ctx, preferMake) {
  if (!cue) return null;
  const radius = ctx.ballRadius || BALL_RADIUS;
  const pockets = ctx.pockets || [];
  let best = null;
  legal.forEach((ball) => {
    mirrorTargets(ball, radius).forEach((target) => {
      const aimAngle = Math.atan2(target.y - cue.y, target.x - cue.x);
      const shot = kickShotFromAim(cue, ball, aimAngle, balls, pockets, ctx, preferMake);
      if (shot && (!best || shot.score > best.score)) best = shot;
    });
  });
  return best;
}

function planLegalHit(cue, balls, legal, ctx) {
  const ball = legal[0];
  if (!ball || !cue) return null;
  const radius = ctx.ballRadius || BALL_RADIUS;
  const aimAngle = Math.atan2(ball.y - cue.y, ball.x - cue.x);
  const pace = suggestShotPower({
    cue,
    balls,
    aimAngle,
    pockets: ctx.pockets,
    ballRadius: radius
  });
  if (!pace || pace.objectId !== ball.id) return null;
  return {
    id: `hit-${ball.id}`,
    kind: 'hit',
    ballId: ball.id,
    pocketId: null,
    aimAngle,
    power: 0.28,
    english: 0,
    englishDirection: 90,
    follow: 0,
    tipLabel: 'Center',
    strokeLabel: 'Soft',
    paceLabel: 'soft',
    cut: 0,
    cutLabel: 'legal hit',
    nextBallId: null,
    safety: false,
    score: 20,
    label: `Hit the ${ball.id}`,
    detail: 'Legal hit · soft · 28%'
  };
}

/**
 * @returns {{ card: object, options: object[], safetySuggested: boolean }}
 */
export function planCoachAdvice({
  cue,
  balls,
  pockets,
  rotation = false,
  eightBall = false,
  groups = null,
  currentPlayer = 1,
  calledBall = null,
  ballRadius = BALL_RADIUS,
  isBreak = false
} = {}) {
  const ctx = {
    rotation,
    eightBall,
    groups,
    currentPlayer,
    calledBall,
    ballRadius,
    pockets
  };

  if (!cue || isBreak || (!rotation && !eightBall)) {
    return {
      card: {
        title: 'Coach',
        line: isBreak
          ? 'Break the rack. Once the balls settle, we will read the run-out.'
          : 'The coach reads the table once the balls are set.',
        tip: '',
        ready: false
      },
      options: [],
      safetySuggested: false
    };
  }

  const legal = legalCoachBalls({ balls, rotation, eightBall, groups, currentPlayer });
  const tableRead = readCoachTable(cue, legal[0], balls, pockets, ballRadius);
  const makes = [];
  legal.forEach((ball) => {
    (pockets || []).forEach((pocket) => {
      const shot = scoreMake(cue, ball, pocket, balls, pockets, ctx);
      if (shot) makes.push(shot);
    });
  });
  if (!makes.length) {
    const kickMake = findKickShot(cue, balls, legal, ctx, true);
    if (kickMake) makes.push(kickMake);
  }
  makes.forEach((shot) => {
    const pattern = planPattern(shot, balls, pockets, ctx);
    shot.pattern = pattern;
    if (pattern?.nextMakeScore > 0) shot.score += Math.min(48, pattern.nextMakeScore * 0.12);
    if (pattern?.thenBallId != null) shot.score += 8;
  });
  makes.sort((a, b) => b.score - a.score);

  const best = makes[0] || null;
  const safetySuggested = !best || best.cut > THIN_CUT || best.score < 90;
  const safety = safetySuggested ? planSafety(cue, balls, legal, ctx) : null;
  const contact = (!best && !safety)
    ? (planLegalHit(cue, balls, legal, ctx) || findKickShot(cue, balls, legal, ctx, false))
    : null;
  // A make stays the suggested shot. Safety is the plan only when no make is on.
  const recommended = best || safety || contact;

  const options = [];
  makes.slice(0, 2).forEach((shot, index) => {
    const thin = shot.kind !== 'kick' && shot.cut > THIN_CUT;
    const copy = coachOptionCopy(shot, index);
    options.push({
      ...shot,
      kind: shot.kind === 'kick' ? 'kick' : (thin ? 'thin' : (index === 0 ? 'run' : 'make')),
      label: copy.label,
      detail: copy.detail
    });
  });
  if (safety) {
    const copy = coachOptionCopy(safety);
    options.push({ ...safety, label: copy.label, detail: copy.detail });
  }
  if (contact && !options.some((option) => option.id === contact.id)) {
    const copy = coachOptionCopy(contact);
    options.push({ ...contact, label: copy.label, detail: copy.detail });
  }

  return {
    card: buildCoachCard(recommended, legal, { safetyOffered: Boolean(safety), tableRead }),
    options,
    safetySuggested: Boolean(safety),
    recommendedId: recommended?.id || null
  };
}

/** Tip face for Side Cue: x right, y follow. */
export function tipFromCoachEnglish(english, englishDirection) {
  const amount = clamp(Number(english) || 0, 0, 1);
  const parsed = Number(englishDirection);
  const rad = ((Number.isFinite(parsed) ? parsed : 90) * Math.PI) / 180;
  return {
    tipX: Math.cos(rad) * amount,
    tipY: -Math.sin(rad) * amount
  };
}
