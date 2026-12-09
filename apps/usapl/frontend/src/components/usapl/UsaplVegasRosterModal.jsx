import React, { useState } from 'react';
import UsaplDivisionFactsModal from './UsaplDivisionFactsModal.jsx';
import UsaplVegasRosterEditForm, {
  UsaplVegasRosterEditFooter,
} from './UsaplVegasRosterEditForm.jsx';
import UsaplVegasRosterView from './UsaplVegasRosterView.jsx';

export default function UsaplVegasRosterModal({
  teamName,
  roster,
  canAdmin = false,
  busy = false,
  onSave,
  onClear,
  onClose,
}) {
  const [editing, setEditing] = useState(canAdmin && !roster?.players?.length);

  return (
    <UsaplDivisionFactsModal
      kicker="Vegas Cup roster"
      title={teamName}
      onClose={onClose}
      className="usapl-vegas-roster-modal"
      footer={editing ? (
        <UsaplVegasRosterEditFooter
          roster={roster}
          busy={busy}
          onCancel={() => {
            if (roster?.players?.length) setEditing(false);
            else onClose?.();
          }}
        />
      ) : null}
    >
      {editing ? (
        <UsaplVegasRosterEditForm
          teamName={teamName}
          roster={roster}
          busy={busy}
          onSave={async (payload) => {
            await onSave?.(payload);
            setEditing(false);
          }}
          onClear={async (name) => {
            await onClear?.(name);
            setEditing(false);
          }}
        />
      ) : (
        <>
          <UsaplVegasRosterView roster={roster} teamName={teamName} />
          {canAdmin ? (
            <div className="usapl-actions usapl-vegas-roster-admin">
              <button type="button" className="usapl-btn-secondary" onClick={() => setEditing(true)}>
                {roster?.players?.length ? 'Edit roster' : 'Add roster'}
              </button>
            </div>
          ) : null}
        </>
      )}
    </UsaplDivisionFactsModal>
  );
}
