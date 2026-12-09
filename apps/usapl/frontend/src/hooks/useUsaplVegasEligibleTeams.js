import { useCallback, useEffect, useMemo, useState } from 'react';
import { USAPL_VEGAS_CUP } from '../data/usaplVegasCup.js';
import { normalizeUsaplTeamKey } from '../data/usaplVegasSeeds.js';
import {
  addUsaplVegasEligibleTeam,
  isUsaplVegasEligibleTeamsTableError,
  listUsaplVegasEligibleTeams,
  removeUsaplVegasEligibleTeam,
  USAPL_VEGAS_ELIGIBLE_TEAMS_SQL,
} from '../services/usaplVegasEligibleTeams.js';

export function useUsaplVegasEligibleTeams(year = USAPL_VEGAS_CUP.year) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tableMissing, setTableMissing] = useState(false);
  const [busyKey, setBusyKey] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await listUsaplVegasEligibleTeams(year));
      setTableMissing(false);
      setError('');
    } catch (err) {
      setRows([]);
      const missing = isUsaplVegasEligibleTeamsTableError(err);
      setTableMissing(missing);
      setError(missing
        ? USAPL_VEGAS_ELIGIBLE_TEAMS_SQL
        : (err?.message || 'Could not load eligible teams.'));
    } finally {
      setLoading(false);
    }
  }, [year]);

  useEffect(() => {
    reload();
  }, [reload]);

  const byKey = useMemo(() => {
    const map = new Map();
    rows.forEach((row) => {
      if (row?.teamKey) map.set(row.teamKey, row);
    });
    return map;
  }, [rows]);

  const addTeam = useCallback(async (teamName, notes = '') => {
    const key = normalizeUsaplTeamKey(teamName);
    setBusyKey(key);
    setError('');
    try {
      await addUsaplVegasEligibleTeam(teamName, { year, notes });
      await reload();
    } catch (err) {
      setError(err?.message || 'Could not add eligible team.');
      throw err;
    } finally {
      setBusyKey('');
    }
  }, [reload, year]);

  const removeTeam = useCallback(async (teamName) => {
    const key = normalizeUsaplTeamKey(teamName);
    setBusyKey(key);
    setError('');
    try {
      await removeUsaplVegasEligibleTeam(teamName, year);
      await reload();
    } catch (err) {
      setError(err?.message || 'Could not remove eligible team.');
      throw err;
    } finally {
      setBusyKey('');
    }
  }, [reload, year]);

  return {
    rows,
    byKey,
    loading,
    error,
    tableMissing,
    busyKey,
    addTeam,
    removeTeam,
    reload,
  };
}
