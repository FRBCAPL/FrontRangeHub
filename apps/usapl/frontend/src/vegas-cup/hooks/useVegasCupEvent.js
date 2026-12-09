import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyCommand, deriveTournament } from '../engine/vcEngine.js';
import { compareLocal, readLocal } from '../services/vegasCupLocal.js';
import { createSyncController } from '../services/vcSyncController.js';
import { newOpId } from '../vcDisplay.js';
import { vegasCupStore } from './vegasCupClient.js';
import { supabase } from '@shared/config/supabase.js';
import { USAPL_TENANT_ID } from '../../data/usaplConstants.js';
import { createBoardNotifier } from '../services/vcPublicBoard.js';

/**
 * Loads one Vegas Cup event and runs every director action through the
 * engine, then saves with revision protection. `recovery` is set when this
 * computer holds unsaved work from an earlier session.
 */
export function useVegasCupEvent(eventId) {
  const [row, setRow] = useState(null);
  const [state, setState] = useState(null);
  const [sync, setSync] = useState(null);
  const [recovery, setRecovery] = useState(null);
  const [loadError, setLoadError] = useState('');
  const controller = useRef(null);
  const stateRef = useRef(null);
  const notifier = useRef(null);

  useEffect(() => {
    notifier.current = createBoardNotifier(supabase, USAPL_TENANT_ID);
    return () => { notifier.current?.close(); notifier.current = null; };
  }, []);

  const start = useCallback((serverRow, initialState) => {
    controller.current?.dispose();
    stateRef.current = initialState;
    setState(initialState);
    controller.current = createSyncController({
      store: vegasCupStore,
      storage: window.localStorage,
      eventId: serverRow.id,
      revision: serverRow.revision,
      state: serverRow.state,
      onChange: setSync,
      onSaved: (revision) => notifier.current?.notify(serverRow.id, revision),
    });
    setSync(controller.current.get());
  }, []);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const serverRow = await vegasCupStore.loadEvent(eventId);
      if (!serverRow) throw new Error('Event not found.');
      setRow(serverRow);
      const decision = compareLocal(serverRow, readLocal(window.localStorage, eventId));
      setRecovery(decision.kind === 'server' ? null : decision);
      start(serverRow, serverRow.state);
    } catch (err) {
      setLoadError(err.message || String(err));
    }
  }, [eventId, start]);

  useEffect(() => {
    load();
    return () => controller.current?.dispose();
  }, [load]);

  useEffect(() => {
    const warn = (e) => {
      if (controller.current?.get().dirty) { e.preventDefault(); e.returnValue = ''; }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const commit = useCallback((next) => {
    if (!controller.current?.apply(next)) return false;
    stateRef.current = next;
    setState(next);
    return true;
  }, []);

  const dispatch = useCallback((type, payload = {}) => {
    const current = stateRef.current;
    if (!current) return { ok: false, error: 'Event not loaded.' };
    if (controller.current?.get().stale) {
      return { ok: false, error: 'This event changed in another window. Reload before making changes.' };
    }
    const res = applyCommand(current, { opId: newOpId(), type, payload });
    if (res.ok && !res.duplicate) commit(res.state);
    return res;
  }, [commit]);

  const restoreState = useCallback((nextState) => {
    const ok = commit(nextState);
    setRecovery(null);
    return ok;
  }, [commit]);

  const view = useMemo(() => (state ? deriveTournament(state) : null), [state]);

  return {
    row,
    state,
    view,
    sync,
    recovery,
    loadError,
    dispatch,
    restoreState,
    dismissRecovery: () => setRecovery(null),
    reload: load,
    retrySave: () => controller.current?.retryNow(),
  };
}
