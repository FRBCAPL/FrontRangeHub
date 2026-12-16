import React, { lazy, Suspense } from 'react';
import { displayVegasWinners } from '../../data/usaplVegasPageMode.js';
import { useUsaplVegasPage } from '../../hooks/useUsaplVegasPage.js';
import { useVegasCupTvBoard } from '../../vegas-cup/hooks/useVegasCupTvBoard.js';
import UsaplVegasCupWelcome from './UsaplVegasCupWelcome.jsx';
import UsaplVegasSeedBoard from './UsaplVegasSeedBoard.jsx';
import UsaplVegasCupJourney from './UsaplVegasCupJourney.jsx';
import UsaplVegasCupRedemption from './UsaplVegasCupRedemption.jsx';
import UsaplVegasCupFinals from './UsaplVegasCupFinals.jsx';
import UsaplVegasCupFormat from './UsaplVegasCupFormat.jsx';

const VegasCupPublicBracket = lazy(() => import('../../vegas-cup/components/VegasCupPublicBracket.jsx'));

export default function UsaplVegasCupPage({ canAdmin = false }) {
  const page = useUsaplVegasPage();
  const { view } = useVegasCupTvBoard(null);
  const after = page.phase === 'after';
  const winners = after ? displayVegasWinners(page, view).winners : [];

  return (
    <div className="usapl-page usapl-home usapl-vegas-page">
      <UsaplVegasCupWelcome after={after} winners={winners} photos={page.photos || []} />
      <div className="usapl-vegas-cards">
        <Suspense fallback={null}>
          <VegasCupPublicBracket />
        </Suspense>
        {after ? null : <UsaplVegasCupFormat />}
        {after ? null : <UsaplVegasSeedBoard canAdmin={canAdmin} />}
        <UsaplVegasCupJourney />
        <UsaplVegasCupRedemption />
        <UsaplVegasCupFinals />
      </div>
    </div>
  );
}
