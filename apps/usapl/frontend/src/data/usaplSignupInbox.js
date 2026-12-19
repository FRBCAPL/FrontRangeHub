import { usaplSignupKindMeta } from './usaplSignupSteps.js';

export function usaplSignupIsDone(status) {
  return status === 'placed';
}

export function usaplSignupKindLabel(kind) {
  return usaplSignupKindMeta(kind).label;
}

export function sortUsaplSignups(rows = []) {
  const rank = { new: 0, reviewed: 1, placed: 2 };
  return [...rows].sort((a, b) => {
    const left = rank[a.status] ?? 0;
    const right = rank[b.status] ?? 0;
    if (left !== right) return left - right;
    return String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });
}

export function usaplPhoneHref(phone) {
  const digits = String(phone || '').replace(/[^\d+]/g, '');
  return digits.replace(/(?!^)\+/g, '');
}

export function usaplAddressLine(player) {
  const street = String(player?.address || '').trim();
  const city = [player?.city, player?.state].map((part) => String(part || '').trim()).filter(Boolean).join(', ');
  const zip = String(player?.zip || '').trim();
  return [street, city, zip].filter(Boolean).join(' · ');
}
