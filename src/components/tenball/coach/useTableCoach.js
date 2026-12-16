/**
 * Tutorial / lesson coach — one situational tip per seat turn.
 * Escalation tips (e.g. push recommended after Shoot Normally) may fire once more.
 */
import { useEffect, useRef } from 'react';
import { evaluateCoachTip } from './evaluateCoachTip.js';

/**
 * @param {object} args
 * @param {boolean} args.lessonOn
 * @param {(key: string, text: string, options?: { repeat?: boolean }) => void} args.offerTableTip
 * @param {object} args.ctx  fields for evaluateCoachTip (minus lessonOn)
 */
export function useTableCoach({ lessonOn, offerTableTip, ctx }) {
  const seatRef = useRef(null);
  const usedThisTurnRef = useRef(false);
  const escalationUsedRef = useRef(false);
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const offerRef = useRef(offerTableTip);
  offerRef.current = offerTableTip;

  const seat = ctx?.currentPlayer;

  // New shooter → allow a fresh coach tip (+ one escalation).
  useEffect(() => {
    if (seat == null) return;
    if (seatRef.current !== seat) {
      seatRef.current = seat;
      usedThisTurnRef.current = false;
      escalationUsedRef.current = false;
    }
  }, [seat]);

  // Declining push re-arms coach so we can recommend from the live layout.
  useEffect(() => {
    if (!ctx?.pushDeclined) return;
    if (!ctx?.pushOutAvailable) return;
    escalationUsedRef.current = false;
  }, [ctx?.pushDeclined, ctx?.pushOutAvailable]);

  useEffect(() => {
    if (!lessonOn) return undefined;

    const timer = window.setTimeout(() => {
      const live = ctxRef.current || {};
      if (live.isAnimating || live.humanControlsBlocked || live.blocked) return;

      const tip = evaluateCoachTip({ ...live, lessonOn: true });
      if (!tip?.key || !tip?.text) return;

      if (tip.escalation) {
        if (escalationUsedRef.current) return;
        escalationUsedRef.current = true;
      } else {
        if (usedThisTurnRef.current) return;
        usedThisTurnRef.current = true;
      }

      offerRef.current?.(tip.key, tip.text, { repeat: Boolean(tip.repeat) });
    }, 450);

    return () => window.clearTimeout(timer);
  }, [
    lessonOn,
    seat,
    ctx?.phase,
    ctx?.ballInHand,
    ctx?.cueRegion,
    ctx?.isOnePocket,
    ctx?.pushOutAvailable,
    ctx?.pushOutOfferVisible,
    ctx?.pushDeclined,
    ctx?.pushRecommended,
    ctx?.pushReason,
    ctx?.allowPushOut,
    ctx?.isPushOut,
    ctx?.aimLocked,
    ctx?.shotDifficulty,
    ctx?.safetyIntent,
    ctx?.isAnimating,
    ctx?.humanControlsBlocked,
    ctx?.blocked,
    ctx?.eightTableOpen,
    ctx?.lowestId,
    ctx?.isEight,
    ctx?.isStraightPool,
    ctx?.isRotation
  ]);
}
