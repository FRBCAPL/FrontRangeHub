import React, { useState, useEffect, useRef, forwardRef, useImperativeHandle } from 'react';
import ContextualTip from './ContextualTip';
import {
  BREAK_OPENING_TIP,
  EIGHT_BREAK_OPENING_TIP,
  NINE_BREAK_OPENING_TIP,
  ONE_POCKET_BREAK_OPENING_TIP,
  STRAIGHT_POOL_BREAK_OPENING_TIP
} from './tutorialGuide';
import { GAME_EIGHT, GAME_NINE, GAME_ONE_POCKET, GAME_STRAIGHT } from './gameRules';

const TIP_MUTE_KEY = 'frph-tenball-tip-mute';

export function readMutedTipSeats() {
  try {
    const raw = JSON.parse(localStorage.getItem(TIP_MUTE_KEY) || '[]');
    return new Set(Array.isArray(raw) ? raw.map(Number) : []);
  } catch {
    return new Set();
  }
}

export function writeMutedTipSeats(seats) {
  localStorage.setItem(TIP_MUTE_KEY, JSON.stringify([...seats]));
}

const TipManager = forwardRef(({ onTipShown, gameType, audienceSeat = null }, ref) => {
  const openingTip = {
    key: 'break-open',
    text: gameType === GAME_NINE
      ? NINE_BREAK_OPENING_TIP
      : gameType === GAME_EIGHT
        ? EIGHT_BREAK_OPENING_TIP
        : gameType === GAME_ONE_POCKET
          ? ONE_POCKET_BREAK_OPENING_TIP
          : gameType === GAME_STRAIGHT
            ? STRAIGHT_POOL_BREAK_OPENING_TIP
            : BREAK_OPENING_TIP
  };
  // Mounted only after the rules tutorial is closed — start with the break tip.
  const [queue, setQueue] = useState(() => [openingTip]);
  const [currentTip, setCurrentTip] = useState(null);
  const [isTipVisible, setIsTipVisible] = useState(false);
  const [tipsAllowed, setTipsAllowed] = useState(true);
  const seen = useRef(new Set([openingTip.key]));
  const audienceSeatRef = useRef(audienceSeat);
  audienceSeatRef.current = audienceSeat;

  const enqueue = (tip) => {
    if (window.__tenballTipAllow === false) return;
    if (!tip?.key || !tip?.text) return;
    // Most tips show once per game. Ball-in-hand / foul tips may repeat.
    if (!tip.repeat && seen.current.has(tip.key)) return;
    if (!tip.repeat) seen.current.add(tip.key);
    window.dispatchEvent(new CustomEvent('tableTipVisibility', { detail: { open: true } }));
    setQueue((pending) => [...pending, {
      ...tip,
      // Coach tips (and explicit sticky) require OK — no auto-dismiss.
      sticky: Boolean(tip.sticky) || String(tip.key).startsWith('coach-')
    }]);
    onTipShown?.(tip.key);
  };

  useImperativeHandle(ref, () => ({
    triggerTip: (tipKey) => enqueue({ key: tipKey, text: tipKey }),
    resetTips: () => {
      seen.current = new Set();
      setQueue([]);
      setCurrentTip(null);
      setIsTipVisible(false);
    }
  }));

  useEffect(() => {
    const sync = () => setTipsAllowed(window.__tenballTipAllow !== false);
    window.addEventListener('tableTipAudience', sync);
    return () => window.removeEventListener('tableTipAudience', sync);
  }, []);

  useEffect(() => () => {
    window.dispatchEvent(new CustomEvent('tableTipVisibility', { detail: { open: false } }));
  }, []);

  useEffect(() => {
    // Local mute: drop pending tips only. Never force-close a tip the player is reading
    // (and never sync dismiss across online seats — each client has its own TipManager).
    if (!tipsAllowed) {
      setQueue([]);
      return;
    }
    if (isTipVisible || queue.length === 0) return;
    const [next, ...rest] = queue;
    setQueue(rest);
    setCurrentTip(next);
    setIsTipVisible(true);
  }, [isTipVisible, queue, tipsAllowed]);

  useEffect(() => {
    const open = isTipVisible || queue.length > 0;
    window.dispatchEvent(new CustomEvent('tableTipVisibility', { detail: { open } }));
  }, [isTipVisible, queue.length]);

  useEffect(() => {
    const onTableTip = (event) => {
      const { key, text, repeat, sticky } = event.detail || {};
      enqueue({ key, text, repeat: Boolean(repeat), sticky: Boolean(sticky) });
    };
    window.addEventListener('tableTip', onTableTip);
    return () => window.removeEventListener('tableTip', onTableTip);
  }, []);

  // Host can dismiss a tip key (e.g. break-open after Straight Pool opening completes).
  useEffect(() => {
    const onDismiss = (event) => {
      const key = event.detail?.key;
      if (!key) return;
      setQueue((pending) => pending.filter((t) => t.key !== key));
      setCurrentTip((cur) => {
        if (cur?.key === key) {
          setIsTipVisible(false);
          return null;
        }
        return cur;
      });
    };
    window.addEventListener('tableTipDismiss', onDismiss);
    return () => window.removeEventListener('tableTipDismiss', onDismiss);
  }, []);

  return (
    <ContextualTip
      tip={currentTip?.text}
      isVisible={isTipVisible}
      sticky={Boolean(currentTip?.sticky)}
      onClose={() => {
        setIsTipVisible(false);
        setCurrentTip(null);
      }}
      onStopTips={() => {
        const seat = Number(audienceSeatRef.current);
        window.dispatchEvent(new CustomEvent('tableTipMute', {
          detail: { seat: (seat === 1 || seat === 2) ? seat : undefined }
        }));
        // The player asked to stop — close this tip too, not just future ones.
        setQueue([]);
        setIsTipVisible(false);
        setCurrentTip(null);
      }}
    />
  );
});

export default TipManager;
