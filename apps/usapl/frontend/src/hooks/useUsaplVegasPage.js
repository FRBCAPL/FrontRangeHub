import { useCallback, useEffect, useState } from 'react';
import { USAPL_VEGAS_CUP } from '../data/usaplVegasCup.js';
import {
  emptyVegasPage,
  getUsaplVegasPage,
  isUsaplVegasPageTableError,
  saveUsaplVegasPage,
  USAPL_VEGAS_PAGE_SQL,
} from '../services/usaplVegasPage.js';

export function useUsaplVegasPage(year = USAPL_VEGAS_CUP.year) {
  const [page, setPage] = useState(() => emptyVegasPage(year));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [tableMissing, setTableMissing] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setPage(await getUsaplVegasPage(year));
      setTableMissing(false);
      setError('');
    } catch (err) {
      setPage(emptyVegasPage(year));
      const missing = isUsaplVegasPageTableError(err);
      setTableMissing(missing);
      setError(missing ? USAPL_VEGAS_PAGE_SQL : (err?.message || 'Could not load the Vegas Cup page setting.'));
    } finally {
      setLoading(false);
    }
  }, [year]);

  useEffect(() => {
    reload();
  }, [reload]);

  const save = useCallback(async (next) => {
    setSaving(true);
    setError('');
    try {
      const saved = await saveUsaplVegasPage({ year, ...next });
      setPage(saved);
      setTableMissing(false);
      return saved;
    } catch (err) {
      const missing = isUsaplVegasPageTableError(err);
      setTableMissing(missing);
      setError(missing ? USAPL_VEGAS_PAGE_SQL : (err?.message || 'Could not save the Vegas Cup page setting.'));
      throw err;
    } finally {
      setSaving(false);
    }
  }, [year]);

  return { ...page, loading, saving, error, tableMissing, reload, save };
}
