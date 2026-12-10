import { useCallback, useEffect, useState } from 'react';
import useBackClose from '@shared/hooks/useBackClose.js';

/**
 * Browser Back from a Play Pool screen (table / tutorial / online) returns to the
 * launcher instead of leaving Play Pool. During a live match it asks first.
 */
export default function usePlayPoolBackNav({ currentMode, replayMode, onLeaveToMenu }) {
  const [onlineLive, setOnlineLive] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const playing = currentMode === 'tutorial' || currentMode === 'game';
  const onlineMatch = currentMode === 'online' && onlineLive;
  const needsConfirm = (playing && !replayMode) || onlineMatch;

  useEffect(() => {
    if (currentMode !== 'online') setOnlineLive(false);
    if (currentMode === 'menu') setConfirmOpen(false);
  }, [currentMode]);

  useBackClose(currentMode !== 'menu', onLeaveToMenu, {
    onBackRequest: needsConfirm ? () => setConfirmOpen(true) : undefined
  });

  const onStay = useCallback(() => setConfirmOpen(false), []);
  const onLeave = useCallback(() => {
    setConfirmOpen(false);
    onLeaveToMenu();
  }, [onLeaveToMenu]);

  return {
    setOnlineLive,
    leaveConfirmProps: { open: confirmOpen, online: onlineMatch, onStay, onLeave }
  };
}
