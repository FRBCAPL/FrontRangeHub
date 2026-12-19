import { usaplPersonName } from './usaplContact.js';
import { USAPL_CONTACT } from './usaplConstants.js';
import { labelUsaplDivisions } from './usaplDivisionIds.js';
import { usaplSignupKindLabel } from './usaplSignupInbox.js';

export const USAPL_SIGNUP_EMAIL_RECEIVED = 'received';
export const USAPL_SIGNUP_EMAIL_NEXT = 'next';
export const USAPL_SIGNUP_EMAIL_WRITE = 'write';

function firstName(person) {
  return String(person?.firstName || '').trim() || usaplPersonName(person) || 'there';
}

function signupLine(signup, divisions) {
  const kind = usaplSignupKindLabel(signup?.kind);
  const team = String(signup?.team_name || '').trim();
  const nights = labelUsaplDivisions(signup?.division_id, divisions);
  return [kind, team, nights].filter(Boolean).join(' · ');
}

function signOff() {
  return [
    '',
    'Questions? Call or text ' + USAPL_CONTACT.phoneDisplay + ' or email ' + USAPL_CONTACT.email + '.',
    '',
    USAPL_CONTACT.operatorName,
    USAPL_CONTACT.name,
  ].join('\n');
}

export function usaplSignupEmailLooksValid(value) {
  const email = String(value || '').trim();
  const at = email.indexOf('@');
  return at > 0 && at < email.length - 3 && email.includes('.') && !/\s/.test(email);
}

export function usaplSignupEmailRecipients(signup) {
  const people = [signup?.captain, ...(Array.isArray(signup?.players) ? signup.players : [])];
  const seen = new Set();
  const recipients = [];
  for (const person of people) {
    const email = String(person?.email || '').trim();
    const key = email.toLowerCase();
    if (!email || seen.has(key)) continue;
    seen.add(key);
    recipients.push({
      email,
      name: usaplPersonName(person) || email,
    });
  }
  return recipients;
}

export function usaplSignupEmailDraft(kind, signup, divisions = []) {
  const name = firstName(signup?.captain);
  const line = signupLine(signup, divisions);
  if (kind === USAPL_SIGNUP_EMAIL_NEXT) {
    const next = signup?.kind === 'full_team'
      ? 'Please send or update your team roster when you can, so we can get everyone on the right night.'
      : 'We will follow up about a team and a night that fit this signup.';
    return {
      subject: 'Next steps for your Front Range USA Pool League signup',
      message: [`Hi ${name},`, '', `Thanks again for signing up${line ? ` (${line})` : ''}.`, next, signOff()].join('\n'),
    };
  }
  if (kind === USAPL_SIGNUP_EMAIL_WRITE) {
    return {
      subject: 'Front Range USA Pool League',
      message: [`Hi ${name},`, '', '', signOff()].join('\n'),
    };
  }
  return {
    subject: 'We received your Front Range USA Pool League signup',
    message: [
      `Hi ${name},`,
      '',
      'Thanks for signing up with Front Range USA Pool League.',
      line ? `We received your signup: ${line}.` : 'We received your signup.',
      'The league office will follow up.',
      signOff(),
    ].join('\n'),
  };
}
