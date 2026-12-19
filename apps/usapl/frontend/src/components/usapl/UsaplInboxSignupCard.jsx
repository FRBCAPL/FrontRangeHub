import React from 'react';
import { usaplPersonName } from '../../data/usaplContact.js';
import { USAPL_SIGNUP_STATUS } from '../../data/usaplInboxStatus.js';
import { updateUsaplSignupStatus } from '../../services/usaplSubmissions.js';
import UsaplInboxContactActions from './UsaplInboxContactActions.jsx';
import UsaplInboxSignupDetail from './UsaplInboxSignupDetail.jsx';
import UsaplInboxSignupAddEmail from './UsaplInboxSignupAddEmail.jsx';
import UsaplInboxSignupDuezyButton from './UsaplInboxSignupDuezyButton.jsx';
import UsaplInboxSignupEmail from './UsaplInboxSignupEmail.jsx';
import UsaplInboxSignupRemove from './UsaplInboxSignupRemove.jsx';
import UsaplInboxStatus from './UsaplInboxStatus.jsx';

export default function UsaplInboxSignupCard({ row, divisions, onReload }) {
  const title = row.team_name || usaplPersonName(row.captain) || 'Signup';
  return (
    <section className="usapl-card" style={{ marginBottom: 12 }}>
      <h2>{title}</h2>
      <UsaplInboxSignupDetail row={row} divisions={divisions} />
      <UsaplInboxContactActions person={row.captain} />
      <UsaplInboxSignupEmail signup={row} divisions={divisions} />
      <UsaplInboxSignupAddEmail signup={row} onDone={onReload} />
      <UsaplInboxSignupDuezyButton signup={row} onDone={onReload} />
      <UsaplInboxStatus
        label="Your tracking"
        hint={row.kind === 'full_team'
          ? 'Use Save names in Duezy to copy the team. This menu is only a reminder for you.'
          : 'For your inbox only. Place this player or partial team yourself, then mark it done.'}
        value={row.status || 'new'}
        options={USAPL_SIGNUP_STATUS}
        onChange={(status) => updateUsaplSignupStatus(row.id, status).then(onReload)}
      />
      <UsaplInboxSignupRemove signup={row} title={title} onDone={onReload} />
    </section>
  );
}
