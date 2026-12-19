import React from 'react';
import { usaplPhoneHref } from '../../data/usaplSignupInbox.js';

export default function UsaplInboxContactActions({ person }) {
  const phone = usaplPhoneHref(person?.phone);
  const preferred = person?.preferredContact;
  if (!phone) return null;

  return (
    <div className="usapl-actions usapl-inbox-contact">
      {phone ? (
        <a className={preferred === 'phone' ? 'usapl-btn' : 'usapl-btn-secondary'} href={`tel:${phone}`}>
          Call
        </a>
      ) : null}
      {phone ? (
        <a className={preferred === 'text' ? 'usapl-btn' : 'usapl-btn-secondary'} href={`sms:${phone}`}>
          Text
        </a>
      ) : null}
    </div>
  );
}
