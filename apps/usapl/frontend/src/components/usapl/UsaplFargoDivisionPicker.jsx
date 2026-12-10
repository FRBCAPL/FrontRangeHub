import React from 'react';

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

/** 8-ball + 10-ball FargoRate division pickers fed by useFargoDivisionLookup(). */
export default function UsaplFargoDivisionPicker({ fargo, busy = false, idPrefix = 'usapl-fargo', onLookUp, lookUpLabel = 'Look up' }) {
  if (fargo.listLoading) return <p className="usapl-meta">Loading FargoRate divisions…</p>;
  if (fargo.listError) {
    return (
      <div>
        <p className="usapl-note">{fargo.listError}</p>
        <button type="button" className="usapl-btn-secondary" onClick={fargo.reloadDivisions}>Try again</button>
      </div>
    );
  }
  const disabled = busy || fargo.loading;
  return (
    <div className="usapl-fargo-picker">
      <DivisionSelect
        id={`${idPrefix}-eight`}
        label="8-Ball division"
        options={fargo.eightOptions}
        value={fargo.eightId}
        onChange={fargo.setEightId}
        disabled={disabled}
      />
      <DivisionSelect
        id={`${idPrefix}-ten`}
        label="10-Ball division"
        options={fargo.tenOptions}
        value={fargo.tenId}
        onChange={fargo.setTenId}
        disabled={disabled}
      />
      <div className="usapl-actions">
        <button type="button" className="usapl-btn" disabled={disabled || !fargo.canLookUp} onClick={onLookUp}>
          {fargo.loading ? 'Looking up…' : lookUpLabel}
        </button>
      </div>
      {fargo.error ? <p className="usapl-note">{fargo.error}</p> : null}
    </div>
  );
}
