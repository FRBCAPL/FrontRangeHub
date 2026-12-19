import React, { useState } from 'react';
import { sortUsaplSignups, usaplSignupIsDone } from '../../data/usaplSignupInbox.js';
import UsaplInboxSignupCard from './UsaplInboxSignupCard.jsx';

export default function UsaplInboxSignupList({ signups, divisions, loading, onReload }) {
  const [showDone, setShowDone] = useState(false);
  const sorted = sortUsaplSignups(signups);
  const waiting = sorted.filter((row) => !usaplSignupIsDone(row.status));
  const finished = sorted.filter((row) => usaplSignupIsDone(row.status));
  const shown = showDone ? sorted : waiting;

  return (
    <>
      {finished.length ? (
        <label className="usapl-inbox-show-done">
          <input
            type="checkbox"
            checked={showDone}
            onChange={(event) => setShowDone(event.target.checked)}
          />
          Show finished signups ({finished.length})
        </label>
      ) : null}
      {shown.map((row) => (
        <UsaplInboxSignupCard
          key={row.id}
          row={row}
          divisions={divisions}
          onReload={onReload}
        />
      ))}
      {!loading && !signups.length ? <p>No signups yet.</p> : null}
      {!loading && signups.length > 0 && !waiting.length && !showDone ? <p>No signups waiting.</p> : null}
    </>
  );
}
