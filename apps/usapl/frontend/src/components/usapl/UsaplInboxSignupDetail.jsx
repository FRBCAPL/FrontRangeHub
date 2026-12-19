import React from 'react';
import { usaplPersonName, usaplPreferredContactLabel } from '../../data/usaplContact.js';
import { labelUsaplDivisions } from '../../data/usaplDivisionIds.js';
import { usaplAddressLine, usaplSignupKindLabel } from '../../data/usaplSignupInbox.js';

function personLine(player) {
  return [
    usaplPersonName(player),
    player?.dob ? `DOB ${player.dob}` : '',
    player?.email || '',
    player?.phone || '',
    usaplAddressLine(player),
    player?.preferredContact ? `Prefers ${usaplPreferredContactLabel(player.preferredContact)}` : '',
  ].filter(Boolean).join(' · ');
}

export default function UsaplInboxSignupDetail({ row, divisions }) {
  const extras = Array.isArray(row.players) ? row.players.filter((player) => usaplPersonName(player)) : [];
  return (
    <>
      <p>
        {usaplSignupKindLabel(row.kind)}
        {row.player_count ? ` · ${row.player_count} player${row.player_count === 1 ? '' : 's'}` : ''}
        {' · '}
        {labelUsaplDivisions(row.division_id, divisions) || 'no division'}
        {row.location ? ` · ${row.location}` : ''}
      </p>
      <p>
        {row.kind === 'full_team' && row.captain?.isCaptain ? 'Captain: ' : 'Contact: '}
        {personLine(row.captain) || 'No contact details'}
      </p>
      {extras.length ? (
        <ul className="usapl-inbox-players">
          {extras.map((player, index) => (
            <li key={`${row.id}-player-${index}`}>{personLine(player)}</li>
          ))}
        </ul>
      ) : (
        <p className="usapl-meta">No other players were listed on this signup.</p>
      )}
      <p className="usapl-meta">{row.created_at ? new Date(row.created_at).toLocaleString() : ''}</p>
    </>
  );
}
