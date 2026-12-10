import { useCallback, useEffect, useMemo, useState } from 'react';
import { fargoDivisionsFor, fargoReportsFor } from '../data/usaplFargoRosterImport.js';
import { fetchFargoLeagueDivisions, fetchFargoTeamRosters } from '../services/usaplFargoRosters.js';

/**
 * FargoRate league divisions (straight from FargoRate's division dropdown), an 8-ball and a
 * 10-ball pick defaulting to the newest session, and the "players by team" lookup.
 * `lookup` = { reports, byId: { [fargoId]: { teams, error? } }, failed } once loaded.
 */
export function useFargoDivisionLookup() {
  const [fargoDivisions, setFargoDivisions] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [eightId, setEightIdState] = useState('');
  const [tenId, setTenIdState] = useState('');
  const [lookup, setLookup] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const eightOptions = useMemo(() => fargoDivisionsFor(fargoDivisions, '8'), [fargoDivisions]);
  const tenOptions = useMemo(() => fargoDivisionsFor(fargoDivisions, '10'), [fargoDivisions]);

  const loadDivisions = useCallback(async () => {
    setListLoading(true);
    setListError('');
    try {
      const list = await fetchFargoLeagueDivisions();
      setFargoDivisions(list);
      setEightIdState(fargoDivisionsFor(list, '8')[0]?.id || '');
      setTenIdState(fargoDivisionsFor(list, '10')[0]?.id || '');
    } catch (err) {
      setListError(err?.message || 'Could not load FargoRate divisions.');
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDivisions();
  }, [loadDivisions]);

  const resetLookup = () => {
    setLookup(null);
    setError('');
  };
  const setEightId = (id) => { setEightIdState(id); resetLookup(); };
  const setTenId = (id) => { setTenIdState(id); resetLookup(); };

  const lookUp = useCallback(async () => {
    const reports = fargoReportsFor(eightId, tenId);
    if (!reports.length) return null;
    setLoading(true);
    setError('');
    setLookup(null);
    try {
      const byId = await fetchFargoTeamRosters(reports.map((r) => r.id));
      const failed = reports.filter((r) => byId[r.id]?.error);
      if (failed.length === reports.length) throw new Error(byId[failed[0].id].error);
      const next = { reports, byId, failed };
      setLookup(next);
      return next;
    } catch (err) {
      setError(err?.message || 'Could not reach FargoRate.');
      return null;
    } finally {
      setLoading(false);
    }
  }, [eightId, tenId]);

  return {
    eightOptions,
    tenOptions,
    eightId,
    setEightId,
    tenId,
    setTenId,
    canLookUp: Boolean(eightId || tenId),
    listLoading,
    listError,
    reloadDivisions: loadDivisions,
    lookup,
    lookUp,
    loading,
    error,
  };
}
