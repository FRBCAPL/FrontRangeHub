import React, { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { createElimTournament } from './elimSeed.js';
import CreateTournamentForm from './CreateTournamentForm';
import ElimPlayScreen from './ElimPlayScreen';
import CashClimbApp from './cash-climb/CashClimbApp';
import BreakAndRunApp from './break-and-run/BreakAndRunApp.jsx';
import ShowdownApp from './showdown/operator/ShowdownApp.jsx';
import CashClimbV3App from './cash-climb-v3/app/CashClimbV3App.jsx';
import { cashClimbV3Store } from './cash-climb-v3/app/cashClimbV3Store.js';
import { listCashClimbV3HubEvents } from './cash-climb-v3/app/cashClimbV3Hub.js';
import { listCashClimbV3ForHub, removeCashClimbV3FromHub } from './cash-climb-v3/app/cashClimbV3HubActions.js';
import { cashClimbV3Cloud, cashClimbV3SyncStore } from './cash-climb-v3/cloud/cashClimbV3Cloud.js';
import { loadShowdown } from './showdown/operator/showdownStore.js';
import { showdownCloud } from './showdown/cloud/showdownCloud.js';
import { listShowdownsForHub, openShowdownFromHub, removeShowdownFromHub } from './showdown/cloud/showdownHubActions.js';
import { loadCashClimb, saveCashClimb, clearCashClimb } from './cash-climb/cashClimbStore';
import { loadBreakAndRun, saveBreakAndRun, clearBreakAndRun } from './break-and-run/breakAndRunStore.js';
import { sanitizeBreakAndRun, formatMoney as formatBreakAndRunMoney } from './break-and-run/breakAndRunEngine.js';
import {
  listSavedBreakAndRunEvents,
  listLiveBreakAndRunEvents,
  loadBreakAndRunEventById,
  deleteBreakAndRunEvent,
  parkLiveBreakAndRunEvent,
} from './break-and-run/breakAndRunCloud.js';
import { sanitizeCashClimb } from './cash-climb/cashClimbEngine.js';
import { preferTournamentCopy, withTournamentTimestamp, tournamentTime } from './cash-climb/cashClimbSaved.js';
import { CASH_CLIMB_SUBMIT_HASH } from './cash-climb/cashClimbSubmit.js';
import { openCashClimbTv } from './cash-climb/cashClimbTv.js';
import {
  listSavedCashClimbEvents,
  listLiveCashClimbEvents,
  loadCashClimbEventById,
  deleteCashClimbEvent,
  retireCashClimbEvent,
} from './cash-climb/cashClimbCloud.js';
import { clearLoginReturn } from './tournamentOperators.js';
import { loadElim, saveElim, clearElim } from './elimStore.js';
import { withElimStatus, elimIdsEqual, reopenEndedElim } from './elimStatus.js';
import {
  syncElimCloud,
  parkLiveElimEvent,
  loadLiveElimEvent,
  loadElimEventById,
  listSavedElimEvents,
  listLiveElimEvents,
  deleteElimEvent,
} from './elimCloud.js';
import TournamentHubHome from './TournamentHubHome.jsx';
import TournamentFormatPicker from './TournamentFormatPicker.jsx';
import TournamentEventsScreen from './TournamentEventsScreen.jsx';
import { smartBuilderAvailable } from './smart-builder/smartBuilderAccess.js';
import {
  mergeHubEvents,
  filterCurrentEvents,
  filterCompletedEvents,
  isCashClimbHubEvent,
  isBreakAndRunHubEvent,
  isShowdownHubEvent,
  isCashClimbV3HubEvent,
} from './tournamentHubEvents.js';
import { askTournament, tellTournament } from './tournamentDialog.jsx';
import useTournamentBackNav from './useTournamentBackNav.js';
import './TournamentBracketApp.css';
import './cash-climb/CashClimb.css';

const SmartBuilderApp = React.lazy(() => import('./smart-builder/SmartBuilderApp.jsx'));

export default function TournamentBracketApp() {
  const navigate = useNavigate();
  useEffect(() => {
    clearLoginReturn();
  }, []);
  const [screen, setScreen] = useState('home');
  const [leaveTo, setLeaveTo] = useState('home');
  const [cashClimbIntent, setCashClimbIntent] = useState('open');
  const [breakAndRunIntent, setBreakAndRunIntent] = useState('open');
  const [elimType, setElimType] = useState('single');
  const [tournament, setTournament] = useState(loadElim);
  const [savedElim, setSavedElim] = useState([]);
  const [savedCashClimb, setSavedCashClimb] = useState([]);
  const [savedBreakAndRun, setSavedBreakAndRun] = useState([]);
  const [savedShowdown, setSavedShowdown] = useState([]);
  const [savedCashClimbV3, setSavedCashClimbV3] = useState(() => listCashClimbV3HubEvents(cashClimbV3Store(), { syncStore: cashClimbV3SyncStore() }));
  const [cashClimbV3Open, setCashClimbV3Open] = useState({ intent: 'open', eventId: null });
  const [handoff, setHandoff] = useState(null);
  const [hubLoaded, setHubLoaded] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setHubLoaded(true), 8000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (handoff) setHandoff(null);
  }, [handoff]);

  const persist = useCallback((t) => {
    const next = t ? withTournamentTimestamp(withElimStatus(t)) : null;
    setTournament(next);
    saveElim(next);
    if (next) syncElimCloud(next);
  }, []);

  const refreshSaved = useCallback(async () => {
    try {
      const [elim, cash, bnr, elimLive, cashLive, bnrLive] = await Promise.all([
        listSavedElimEvents(),
        listSavedCashClimbEvents(),
        listSavedBreakAndRunEvents(),
        listLiveElimEvents(),
        listLiveCashClimbEvents(),
        listLiveBreakAndRunEvents(),
      ]);
      setSavedElim([...elimLive, ...elim]);
      setSavedCashClimb([...cashLive, ...cash]);
      setSavedBreakAndRun([...bnrLive, ...bnr]);
      setSavedShowdown(await listShowdownsForHub(showdownCloud));
      setSavedCashClimbV3(await listCashClimbV3ForHub({ cloud: cashClimbV3Cloud, store: cashClimbV3Store(), syncStore: cashClimbV3SyncStore() }));
    } finally {
      setHubLoaded(true);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const applyCopy = (local, cloud, { allowSync = false } = {}) => {
      const chosen = preferTournamentCopy(local, cloud);
      if (!chosen || cancelled) return;
      if (!local || tournamentTime(chosen) > tournamentTime(local)) {
        const restored = withElimStatus(chosen);
        setTournament(restored);
        saveElim(restored);
        return;
      }
      if (allowSync && local) syncElimCloud(local);
    };
    const hydrate = async () => {
      const local = loadElim();
      const byId = local?.id ? (await loadElimEventById(local.id)).tournament : null;
      const live = byId || (await loadLiveElimEvent()).tournament;
      if (cancelled) return;
      applyCopy(local, live, { allowSync: true });
      if (!cancelled) await refreshSaved();
    };
    hydrate();
    const pull = async () => {
      const local = loadElim();
      if (!local?.id || cancelled) return;
      const cloud = (await loadElimEventById(local.id)).tournament;
      if (cancelled || !cloud) return;
      applyCopy(local, cloud);
    };
    const timer = setInterval(pull, 10000);
    const onFocus = () => pull();
    window.addEventListener('focus', onFocus);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [refreshSaved]);

  const goHome = () => {
    setCashClimbIntent('open');
    setBreakAndRunIntent('open');
    setLeaveTo('home');
    setScreen('home');
    refreshSaved();
  };

  const keepCurrentElim = async () => {
    if (!tournament?.id || tournament.status === 'completed' || tournament.status === 'ended') return true;
    const result = await parkLiveElimEvent(withTournamentTimestamp(tournament));
    if (result.error) {
      await tellTournament({
        title: 'Could not save',
        message: 'Could not save the current elimination event first. Sign in and try again so it is not lost.',
      });
      return false;
    }
    return true;
  };

  const handleCreate = async (config) => {
    if (!(await keepCurrentElim())) return;
    persist(createElimTournament(config));
    setScreen('elim-play');
    refreshSaved();
  };

  const leaveElimToHome = () => {
    clearElim();
    setTournament(null);
    goHome();
  };

  const handleNewElim = async () => {
    if (tournament && tournament.status === 'in-progress') {
      const ok = await askTournament({
        title: 'Leave this bracket?',
        message: 'It stays in Current Tournaments so you can open it again. It will not be erased.',
        confirmLabel: 'Leave bracket',
      });
      if (!ok) return;
      if (!(await keepCurrentElim())) return;
    }
    leaveElimToHome();
  };

  const handleRemoveElim = async () => {
    if (!tournament?.id) return;
    const ok = await askTournament({
      title: 'Remove this tournament?',
      message: 'It will be removed from the database and this tablet. This cannot be undone.',
      confirmLabel: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    await deleteElimEvent(tournament.id);
    leaveElimToHome();
  };

  const handleOpenSavedElim = async (item) => {
    if (!item?.tournament && !item?.id) return;
    if (tournament && tournament.status !== 'completed' && !elimIdsEqual(tournament.id, item.id)) {
      const ok = await askTournament({
        title: 'Switch events?',
        message: 'Switch this tablet to that event? The one you are on stays in Current Tournaments.',
        confirmLabel: 'Switch',
      });
      if (!ok) return;
      if (!(await keepCurrentElim())) return;
    }
    const fresh = item.id ? (await loadElimEventById(item.id)).tournament : null;
    const payload = reopenEndedElim(fresh || item.tournament);
    if (!payload) return;
    setTournament(payload);
    saveElim(payload);
    if (payload.status === 'in-progress') syncElimCloud(payload);
    setScreen('elim-play');
  };

  const handleRemoveSavedElim = async (item) => {
    if (!item?.id) return;
    const ok = await askTournament({
      title: 'Remove this tournament?',
      message: `Remove "${item.name}" from the database? This cannot be undone.`,
      confirmLabel: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    await deleteElimEvent(item.id);
    if (tournament && elimIdsEqual(tournament.id, item.id)) {
      clearElim();
      setTournament(null);
    }
    refreshSaved();
  };

  const handleOpenSavedCashClimb = async (item) => {
    if (!item?.tournament && !item?.id) return;
    const local = loadCashClimb();
    if (local && local.status !== 'completed' && String(local.id) !== String(item.id)) {
      const ok = await askTournament({
        title: 'Switch events?',
        message: 'Replace the Cash Climb King of the Hill event on this tablet with the saved one? The current event stays in the database.',
        confirmLabel: 'Switch',
      });
      if (!ok) return;
      if (local.status !== 'completed') retireCashClimbEvent(local);
    }
    const fresh = item.id ? (await loadCashClimbEventById(item.id)).tournament : null;
    const payload = fresh || item.tournament;
    if (!payload) return;
    saveCashClimb(sanitizeCashClimb(payload));
    setCashClimbIntent('open');
    setScreen('cash-climb');
  };

  const handleRemoveSavedCashClimb = async (item) => {
    if (!item?.id) return;
    const ok = await askTournament({
      title: 'Remove this tournament?',
      message: `Remove "${item.name}" from the database? This cannot be undone.`,
      confirmLabel: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    await deleteCashClimbEvent(item.id);
    const local = loadCashClimb();
    if (local && String(local.id) === String(item.id)) clearCashClimb();
    refreshSaved();
  };

  const handleOpenSavedBreakAndRun = async (item) => {
    if (!item?.tournament && !item?.id) return;
    const local = loadBreakAndRun();
    if (local && local.status !== 'completed' && String(local.id) !== String(item.id)) {
      const ok = await askTournament({
        title: 'Switch events?',
        message: 'Switch this tablet to that Break and Run? The one you are on stays in Current Tournaments.',
        confirmLabel: 'Switch',
      });
      if (!ok) return;
      if (local.status === 'in-progress') {
        const parked = await parkLiveBreakAndRunEvent(local);
        if (parked.error) {
          await tellTournament({
            title: 'Could not save',
            message: 'Could not save the current Break and Run first. Sign in and try again so it is not lost.',
          });
          return;
        }
      }
    }
    const fresh = item.id ? (await loadBreakAndRunEventById(item.id)).tournament : null;
    const payload = fresh || item.tournament;
    if (!payload) return;
    saveBreakAndRun(sanitizeBreakAndRun(payload));
    setBreakAndRunIntent('open');
    setScreen('break-and-run');
  };

  const handleRemoveSavedBreakAndRun = async (item) => {
    if (!item?.id) return;
    const ok = await askTournament({
      title: 'Remove this tournament?',
      message: `Remove "${item.name}" from the database? This cannot be undone.`,
      confirmLabel: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    await deleteBreakAndRunEvent(item.id);
    const local = loadBreakAndRun();
    if (local && String(local.id) === String(item.id)) clearBreakAndRun();
    refreshSaved();
  };

  const handleOpenSavedShowdown = async (item) => {
    const prompts = {
      confirm: (message) => askTournament({ title: 'Switch events?', message, confirmLabel: 'Switch' }),
      alert: (message) => tellTournament({ title: 'Could not open', message }),
    };
    if (await openShowdownFromHub(showdownCloud, item, prompts)) setScreen('showdown');
  };

  const handleRemoveSavedShowdown = async (item) => {
    const prompts = {
      confirm: (message) => askTournament({ title: 'Remove this tournament?', message, confirmLabel: 'Remove', tone: 'danger' }),
      alert: (message) => tellTournament({ title: 'Could not remove', message }),
    };
    if (await removeShowdownFromHub(showdownCloud, item, prompts)) refreshSaved();
  };

  const handleOpenSavedCashClimbV3 = (item) => {
    setCashClimbV3Open({ intent: 'open', eventId: item.id });
    setScreen('cash-climb-v3');
  };

  const handleRemoveSavedCashClimbV3 = (item) => {
    const removed = removeCashClimbV3FromHub(item, {
      store: cashClimbV3Store(), syncStore: cashClimbV3SyncStore(), confirm: (m) => window.confirm(m), alert: (m) => window.alert(m),
    });
    if (removed) refreshSaved();
  };

  const startNewCashClimbV3 = () => {
    setCashClimbV3Open({ intent: 'new', eventId: null });
    setLeaveTo('new');
    setScreen('cash-climb-v3');
  };

  const handleOpenHubEvent = (item) => {
    if (isCashClimbV3HubEvent(item)) handleOpenSavedCashClimbV3(item);
    else if (isShowdownHubEvent(item)) handleOpenSavedShowdown(item);
    else if (isBreakAndRunHubEvent(item)) handleOpenSavedBreakAndRun(item);
    else if (isCashClimbHubEvent(item)) handleOpenSavedCashClimb(item);
    else handleOpenSavedElim(item);
  };

  const handleRemoveHubEvent = (item) => {
    if (isCashClimbV3HubEvent(item)) return handleRemoveSavedCashClimbV3(item);
    if (isShowdownHubEvent(item)) return handleRemoveSavedShowdown(item);
    if (isBreakAndRunHubEvent(item)) return handleRemoveSavedBreakAndRun(item);
    if (isCashClimbHubEvent(item)) return handleRemoveSavedCashClimb(item);
    return handleRemoveSavedElim(item);
  };

  const startNewCashClimb = () => {
    setCashClimbIntent('new');
    setLeaveTo('new');
    setScreen('cash-climb');
  };

  const toTop = () => window.scrollTo?.(0, 0);

  const leaveBuilder = () => {
    setScreen('new');
    toTop();
  };

  /** One-time, in-memory: the setup screen reads it as it opens, then the effect above drops it. */
  const applyBuilderSettings = (next) => {
    if (next?.family !== 'cash-climb' && next?.family !== 'showdown') return;
    setHandoff(next);
    if (next.family === 'showdown') {
      setLeaveTo('new');
      setScreen('showdown');
    } else {
      startNewCashClimb();
    }
    toTop();
  };

  const startNewBreakAndRun = async () => {
    const existing = loadBreakAndRun();
    if (existing && existing.status !== 'completed' && existing.status !== 'ended') {
      const potLabel = formatBreakAndRunMoney(existing.currentPot);
      const ok = await askTournament({
        title: 'A pot is already open',
        message:
          `A Break & Run pot is already open (${potLabel}).\n\n` +
          'For the next play night, open that pot from Current Tournaments and use Start next session so money stays in one continuous pot.\n\n' +
          'Start setup for a brand-new separate pot anyway?',
        confirmLabel: 'Start new pot',
      });
      if (!ok) return;
    }
    setBreakAndRunIntent('new');
    setLeaveTo('new');
    setScreen('break-and-run');
  };

  const cashClimb = loadCashClimb();
  const breakAndRun = loadBreakAndRun();
  const elim = tournament;
  const hubEvents = mergeHubEvents({
    cashClimbSaved: savedCashClimb,
    elimSaved: savedElim,
    breakAndRunSaved: savedBreakAndRun,
    showdownSaved: savedShowdown,
    cashClimbV3Saved: savedCashClimbV3,
    localCashClimb: cashClimb,
    localElim: elim,
    localBreakAndRun: breakAndRun,
    localShowdown: loadShowdown(),
  });
  const currentEvents = filterCurrentEvents(hubEvents);
  const completedEvents = filterCompletedEvents(hubEvents);

  useTournamentBackNav({
    screen,
    onLeaveLive: () => {
      setCashClimbIntent('open');
      setBreakAndRunIntent('open');
      setCashClimbV3Open({ intent: 'open', eventId: null });
      setScreen(leaveTo);
      refreshSaved();
    },
    onBackToNew: leaveBuilder,
    onBackHome: goHome,
  });

  if (screen === 'cash-climb') {
    return (
      <div className="tournament-bracket-app">
        <CashClimbApp
          intent={cashClimbIntent}
          prefill={handoff?.family === 'cash-climb' ? handoff : null}
          onLeave={() => {
            setCashClimbIntent('open');
            setScreen(leaveTo);
            refreshSaved();
          }}
        />
      </div>
    );
  }

  if (screen === 'cash-climb-v3') {
    return (
      <div className="tournament-bracket-app">
        <CashClimbV3App
          key={`${cashClimbV3Open.intent}:${cashClimbV3Open.eventId || ''}`}
          intent={cashClimbV3Open.intent}
          eventId={cashClimbV3Open.eventId}
          onLeave={() => {
            setCashClimbV3Open({ intent: 'open', eventId: null });
            setScreen(leaveTo);
            refreshSaved();
          }}
        />
      </div>
    );
  }

  if (screen === 'break-and-run') {
    return (
      <div className="tournament-bracket-app">
        <BreakAndRunApp
          intent={breakAndRunIntent}
          onLeave={() => {
            setBreakAndRunIntent('open');
            setScreen(leaveTo);
            refreshSaved();
          }}
        />
      </div>
    );
  }

  if (screen === 'showdown') {
    return (
      <div className="tournament-bracket-app">
        <ShowdownApp
          prefill={handoff?.family === 'showdown' ? handoff : null}
          onLeave={() => { setScreen(leaveTo); refreshSaved(); }}
        />
      </div>
    );
  }

  if (screen === 'elim-create') {
    return (
      <div className="tournament-bracket-app">
        <header className="tb-header">
          <h1>{elimType === 'single' ? 'Single elimination' : 'Double elimination'}</h1>
          <p>Separate from the Ladder of Legends.</p>
        </header>
        <div className="tb-create">
          <CreateTournamentForm
            key={elimType}
            defaultType={elimType}
            onSubmit={handleCreate}
            onCancel={() => setScreen('new')}
          />
        </div>
      </div>
    );
  }

  if (screen === 'elim-play' && elim) {
    return (
      <ElimPlayScreen
        tournament={elim}
        onUpdate={persist}
        onNew={handleNewElim}
        onRemove={handleRemoveElim}
      />
    );
  }

  if (screen === 'smart-builder' && smartBuilderAvailable()) {
    return (
      <div className="tournament-bracket-app">
        <React.Suspense fallback={<p className="tb-header">Loading…</p>}>
          <SmartBuilderApp
            onBack={leaveBuilder}
            onUseSettings={applyBuilderSettings}
            showdownOpen={Boolean(loadShowdown())}
          />
        </React.Suspense>
      </div>
    );
  }

  if (screen === 'new') {
    return (
      <div className="tournament-bracket-app">
        <TournamentFormatPicker
          onSmartBuilder={smartBuilderAvailable() ? () => setScreen('smart-builder') : undefined}
          onCashClimbV3={startNewCashClimbV3}
          onCashClimb={startNewCashClimb}
          onShowdown={() => { setLeaveTo('new'); setScreen('showdown'); }}
          showdownResume={loadShowdown()?.name || ''}
          onBreakAndRun={startNewBreakAndRun}
          onSingleElim={() => {
            setElimType('single');
            setScreen('elim-create');
          }}
          onDoubleElim={() => {
            setElimType('double');
            setScreen('elim-create');
          }}
          onBack={goHome}
        />
      </div>
    );
  }

  if (screen === 'current' || screen === 'completed') {
    const isCurrent = screen === 'current';
    return (
      <div className="tournament-bracket-app">
        <TournamentEventsScreen
          title={isCurrent ? 'Current Tournaments' : 'Completed'}
          note={
            isCurrent
              ? 'Start on one device, then Open here on another to keep running. Starting a new bracket does not end the others. Players submit from the homepage.'
              : 'Finished events you can open or remove.'
          }
          emptyMessage={
            isCurrent
              ? 'No tournaments in progress. Start a new one from the Tournaments menu.'
              : 'No completed tournaments yet.'
          }
          events={isCurrent ? currentEvents : completedEvents}
          onOpen={(item) => {
            setLeaveTo(screen);
            handleOpenHubEvent(item);
          }}
          onRemove={handleRemoveHubEvent}
          onBack={goHome}
        />
      </div>
    );
  }

  return (
    <div className="tournament-bracket-app">
      <TournamentHubHome
        currentEvents={currentEvents}
        completedCount={completedEvents.length}
        loading={!hubLoaded}
        onOpenEvent={(item) => {
          setLeaveTo('home');
          handleOpenHubEvent(item);
        }}
        onNew={() => setScreen('new')}
        onCurrent={() => setScreen('current')}
        onCompleted={() => setScreen('completed')}
        onTvWide={() => openCashClimbTv('landscape')}
        onTvTall={() => openCashClimbTv('portrait')}
        onSubmit={() => navigate(CASH_CLIMB_SUBMIT_HASH)}
        onBackHome={() => navigate('/')}
      />
    </div>
  );
}
