import { useRef } from 'react';
import useBackClose from '@shared/hooks/useBackClose.js';
import { askTournament } from './tournamentDialog.jsx';

const LIVE_SCREENS = new Set(['cash-climb', 'cash-climb-v3', 'break-and-run', 'showdown', 'elim-play']);

/**
 * Browser Back inside the tournament hub steps back a screen instead of leaving the app.
 * Live event screens ask first; the event keeps running in Current Tournaments.
 */
export default function useTournamentBackNav({ screen, onLeaveLive, onBackToNew, onBackHome }) {
  const askingRef = useRef(false);
  const live = LIVE_SCREENS.has(screen);

  const stepBack = () => {
    if (screen === 'elim-create' || screen === 'smart-builder') onBackToNew();
    else onBackHome();
  };

  const confirmLeaveLive = async () => {
    if (askingRef.current) return;
    askingRef.current = true;
    try {
      const ok = await askTournament({
        title: 'Leave this event?',
        message: 'It stays in Current Tournaments so you can open it again. It will not be erased.',
        confirmLabel: 'Leave event',
      });
      if (ok) onLeaveLive();
    } finally {
      askingRef.current = false;
    }
  };

  useBackClose(screen !== 'home', stepBack, { onBackRequest: live ? confirmLeaveLive : undefined });
}
