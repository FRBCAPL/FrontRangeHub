import { useCallback, useEffect, useMemo, useState } from 'react';
import { fargoReportsFor } from '../data/usaplFargoRosterImport.js';
import { fargoSessionTeams, pairFargoSessions } from '../data/usaplFargoSessions.js';
import { fetchFargoLeagueDivisions, fetchFargoTeamRosters } from '../services/usaplFargoRosters.js';
import {
  deleteUsaplFargoSession,
  listUsaplFargoSessions,
  saveUsaplFargoSession,
} from '../services/usaplFargoSessions.js';

/**
 * FargoRate sessions (paired 8-ball + 10-ball divisions from FargoRate's dropdown)
 * and their saved snapshots. `sessions` rows: { number, label, eight, ten, saved }.
 */
export function useUsaplFargoSessions() {
  const [divisions, setDivisions] = useState([]);
  const [fargo, setFargo] = useState([]);
  const [saved, setSaved] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyNumber, setBusyNumber] = useState(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError('');
    const [list, snapshots] = await Promise.allSettled([fetchFargoLeagueDivisions(), listUsaplFargoSessions()]);
    if (list.status === 'fulfilled') {
      setDivisions(list.value);
      setFargo(pairFargoSessions(list.value));
    }
    if (snapshots.status === 'fulfilled') setSaved(snapshots.value);
    const failed = [list, snapshots].find((r) => r.status === 'rejected');
    if (failed) setError(failed.reason?.message || 'Could not load sessions.');
    setLoading(false);
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const sessions = useMemo(() => {
    const byNumber = new Map(saved.map((s) => [s.number, s]));
    const list = fargo.map((s) => ({ ...s, saved: byNumber.get(s.number) || null }));
    saved.forEach((s) => {
      if (!fargo.some((f) => f.number === s.number)) list.push({ number: s.number, label: s.label, eight: null, ten: null, saved: s });
    });
    return list.sort((a, b) => b.number - a.number);
  }, [fargo, saved]);

  const saveSession = useCallback(async (session) => {
    const reports = fargoReportsFor(session.eight?.id, session.ten?.id);
    if (!reports.length) throw new Error(`${session.label} has no FargoRate divisions.`);
    setBusyNumber(session.number);
    try {
      const byId = await fetchFargoTeamRosters(reports.map((r) => r.id));
      const failed = reports.filter((r) => byId[r.id]?.error);
      if (failed.length) throw new Error(`${session.label}: ${byId[failed[0].id].error}`);
      const row = await saveUsaplFargoSession({
        number: session.number,
        label: session.label,
        eightDivisionId: session.eight?.id,
        tenDivisionId: session.ten?.id,
        teams: fargoSessionTeams({ reports, byId }),
      });
      setSaved((prev) => [...prev.filter((s) => s.number !== row.number), row]);
      return row;
    } finally {
      setBusyNumber(null);
    }
  }, []);

  const removeSession = useCallback(async (number) => {
    setBusyNumber(number);
    try {
      await deleteUsaplFargoSession(number);
      setSaved((prev) => prev.filter((s) => s.number !== number));
    } finally {
      setBusyNumber(null);
    }
  }, []);

  return {
    divisions,
    sessions,
    saved,
    latestNumber: sessions[0]?.number ?? null,
    loading,
    error,
    busyNumber,
    saveSession,
    removeSession,
    reload,
  };
}
