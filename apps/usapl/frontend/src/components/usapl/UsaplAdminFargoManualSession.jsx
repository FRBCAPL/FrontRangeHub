import React, { useMemo, useState } from 'react';
import { fargoDivisionsFor } from '../../data/usaplFargoRosterImport.js';
import { fargoSessionNumber } from '../../data/usaplFargoSessions.js';

function DivisionSelect({ id, label, options, value, onChange, disabled }) {
  return (
    <div className="usapl-fargo-import-row">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        <option value="">— none —</option>
        {options.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
      </select>
    </div>
  );
}

/** Pick the 8-ball / 10-ball FargoRate divisions yourself and save them as a session. */
export default function UsaplAdminFargoManualSession({ divisions, busy = false, onSave }) {
  const eightOptions = useMemo(() => fargoDivisionsFor(divisions, '8'), [divisions]);
  const tenOptions = useMemo(() => fargoDivisionsFor(divisions, '10'), [divisions]);
  const [eightId, setEightId] = useState('');
  const [tenId, setTenId] = useState('');
  const [number, setNumber] = useState('');

  const eight = eightOptions.find((d) => d.id === eightId) || null;
  const ten = tenOptions.find((d) => d.id === tenId) || null;
  const guessed = fargoSessionNumber(eight?.name || ten?.name || '');
  const sessionNumber = Number(number) || guessed || '';

  const save = () => {
    if (!sessionNumber || (!eight && !ten)) return;
    onSave({ number: sessionNumber, label: `Session ${sessionNumber}`, eight, ten });
  };

  if (!divisions.length) return null;

  return (
    <details className="usapl-fargo-import" open>
      <summary>Choose divisions from the FargoRate dropdown</summary>
      <div className="usapl-fargo-picker">
        <DivisionSelect id="usapl-manual-eight" label="8-Ball division" options={eightOptions} value={eightId} onChange={setEightId} disabled={busy} />
        <DivisionSelect id="usapl-manual-ten" label="10-Ball division" options={tenOptions} value={tenId} onChange={setTenId} disabled={busy} />
        <div className="usapl-fargo-import-row">
          <label htmlFor="usapl-manual-number">Session #</label>
          <input
            id="usapl-manual-number"
            type="number"
            min="1"
            max="99"
            className="usapl-fargo-session-number"
            value={number}
            placeholder={guessed ? String(guessed) : ''}
            disabled={busy}
            onChange={(e) => setNumber(e.target.value)}
          />
        </div>
        <div className="usapl-actions">
          <button type="button" className="usapl-btn" disabled={busy || !sessionNumber || (!eight && !ten)} onClick={save}>
            Save as Session {sessionNumber || '?'}
          </button>
        </div>
      </div>
      <p className="usapl-meta">Saving over a session number that&apos;s already saved replaces it. The highest session number counts as most recent.</p>
    </details>
  );
}
