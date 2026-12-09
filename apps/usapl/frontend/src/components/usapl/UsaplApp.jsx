import React, { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import UsaplNav from './UsaplNav.jsx';
import UsaplHome from './UsaplHome.jsx';
import UsaplJoinPage, { UsaplRosterRedirect } from './UsaplJoinPage.jsx';
import UsaplDivisionsPage from './UsaplDivisionsPage.jsx';
import UsaplPastDivisionsPage from './UsaplPastDivisionsPage.jsx';
import UsaplDivisionDetail from './UsaplDivisionDetail.jsx';
import UsaplVegasCupPage from './UsaplVegasCupPage.jsx';
import UsaplRulesPage from './UsaplRulesPage.jsx';
import UsaplInfoPage from './UsaplInfoPage.jsx';
import UsaplDuesPage from './UsaplDuesPage.jsx';
import useUsaplPageVisitTracker from '../../hooks/useUsaplPageVisitTracker.js';
import UsaplAdminInbox from './UsaplAdminInbox.jsx';
import UsaplAdminDivisions from './UsaplAdminDivisions.jsx';
import UsaplAdminArchived from './UsaplAdminArchived.jsx';
import UsaplAdminLocations from './UsaplAdminLocations.jsx';
import UsaplAdminVisits from './UsaplAdminVisits.jsx';
import UsaplAdminIncomePage from './UsaplAdminIncomePage.jsx';
import UsaplAdminBylaws from './UsaplAdminBylaws.jsx';
import UsaplPayoutChartPage from './UsaplPayoutChartPage.jsx';
import './usapl.css';
import './usapl-mobile.css';
import './usaplForms.css';
import './usaplIncome.css';

const USAPL_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Baloo+2:wght@800&family=Paytone+One&display=swap';

const UsaplBylawsPage = lazy(() => import('./UsaplBylawsPage.jsx'));
const VegasCupAdminPage = lazy(() => import('../../vegas-cup/components/VegasCupAdminPage.jsx'));
const VegasCupTvPage = lazy(() => import('../../vegas-cup/components/VegasCupTvPage.jsx'));
const vegasCupTv = (
  <Suspense fallback={<p className="usapl-lede">Loading Vegas Cup board…</p>}>
    <VegasCupTvPage />
  </Suspense>
);

export default function UsaplApp({ canAdmin = false }) {
  useUsaplPageVisitTracker();
  useEffect(() => {
    let link = document.querySelector('link[data-usapl-font="usapl-display"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'stylesheet';
      link.setAttribute('data-usapl-font', 'usapl-display');
      document.head.appendChild(link);
    }
    link.href = USAPL_FONTS_HREF;
  }, []);

  return (
    <div className="usapl-app">
      <UsaplNav canAdmin={canAdmin} />
      <Routes>
        <Route index element={<UsaplHome />} />
        <Route path="signup" element={<UsaplJoinPage />} />
        <Route path="roster" element={<UsaplRosterRedirect />} />
        <Route path="divisions" element={<UsaplDivisionsPage />} />
        <Route path="past-divisions" element={<UsaplPastDivisionsPage />} />
        <Route path="divisions/:divisionId" element={<UsaplDivisionDetail />} />
        <Route path="vegas-cup" element={<UsaplVegasCupPage canAdmin={canAdmin} />} />
        <Route path="vegas-cup/tv" element={vegasCupTv} />
        <Route path="vegas-cup/tv/:eventId" element={vegasCupTv} />
        <Route path="rules" element={<UsaplRulesPage />} />
        <Route path="info" element={<UsaplInfoPage />} />
        <Route
          path="bylaws"
          element={(
            <Suspense fallback={<p className="usapl-lede">Loading by-laws…</p>}>
              <UsaplBylawsPage />
            </Suspense>
          )}
        />
        <Route path="dues" element={<UsaplDuesPage />} />
        <Route path="payout-chart" element={<UsaplPayoutChartPage />} />
        <Route path="singles" element={<Navigate to="/usapl" replace />} />
        <Route
          path="admin"
          element={canAdmin ? <UsaplAdminInbox /> : <Navigate to="/usapl" replace />}
        />
        <Route
          path="admin/divisions"
          element={canAdmin ? <UsaplAdminDivisions /> : <Navigate to="/usapl" replace />}
        />
        <Route
          path="admin/archived"
          element={canAdmin ? <UsaplAdminArchived /> : <Navigate to="/usapl" replace />}
        />
        <Route
          path="admin/locations"
          element={canAdmin ? <UsaplAdminLocations /> : <Navigate to="/usapl" replace />}
        />
        <Route
          path="admin/visits"
          element={canAdmin ? <UsaplAdminVisits /> : <Navigate to="/usapl" replace />}
        />
        <Route
          path="admin/income"
          element={canAdmin ? <UsaplAdminIncomePage /> : <Navigate to="/usapl" replace />}
        />
        <Route
          path="admin/bylaws"
          element={canAdmin ? <UsaplAdminBylaws /> : <Navigate to="/usapl" replace />}
        />
        <Route
          path="admin/vegas-cup"
          element={canAdmin ? (
            <Suspense fallback={<p className="usapl-lede">Loading Vegas Cup…</p>}>
              <VegasCupAdminPage />
            </Suspense>
          ) : <Navigate to="/usapl" replace />}
        />
        <Route path="*" element={<Navigate to="/usapl" replace />} />
      </Routes>
    </div>
  );
}
