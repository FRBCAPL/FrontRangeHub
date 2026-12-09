import { useCallback, useEffect, useMemo, useState } from 'react';
import { USAPL_VEGAS_CUP } from '../data/usaplVegasCup.js';
import { normalizeUsaplTeamKey } from '../data/usaplVegasSeeds.js';
import {
  deleteUsaplVegasRoster,
  isUsaplVegasRostersTableError,
  listUsaplVegasRosters,
  upsertUsaplVegasRoster,
  USAPL_VEGAS_ROSTERS_SQL,
} from '../services/usaplVegasRosters.js';

export function useUsaplVegasRosters(year = USAPL_VEGAS_CUP.year) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tableMissing, setTableMissing] = useState(false);
  const [busyKey, setBusyKey] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await listUsaplVegasRosters(year));
      setTableMissing(false);
      setError('');
    } catch (err) {
      setRows([]);
      const missing = isUsaplVegasRostersTableError(err);
      setTableMissing(missing);
      setError(missing ? USAPL_VEGAS_ROSTERS_SQL : (err?.message || 'Could not load Vegas rosters.'));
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

  const saveRoster = useCallback(async ({ teamName, players, notes }) => {
    const key = normalizeUsaplTeamKey(teamName);
    setBusyKey(key);
    setError('');
    try {
      await upsertUsaplVegasRoster({ teamName, players, notes, year });
      await reload();
    } catch (err) {
      setError(err?.message || 'Could not save roster.');
      throw err;
    } finally {
      setBusyKey('');
    }
  }, [reload, year]);

  const clearRoster = useCallback(async (teamName) => {
    const key = normalizeUsaplTeamKey(teamName);
    setBusyKey(key);
    setError('');
    try {
      await deleteUsaplVegasRoster(teamName, year);
      await reload();
    } catch (err) {
      setError(err?.message || 'Could not clear roster.');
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
    saveRoster,
    clearRoster,
    reload,
  };
}
