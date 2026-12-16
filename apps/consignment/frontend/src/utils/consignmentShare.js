import { itemLabel } from '../data/consignmentConstants.js';

/** Live site. Facebook shows this name on the link instead of a database address. */
export const SHOP_PUBLIC_ORIGIN = 'https://frontrangepool.com';

/** Item numbers allowed in a share link. Kept in sync with the check in FrontEnd/index.html. */
export function isShareItemNumber(value) {
  return /^[A-Za-z0-9-]{1,40}$/.test(String(value || ''));
}

export function shareItemText(item) {
  const name = String(item?.name || '').trim() || 'Shop item';
  const label = itemLabel(item);
  const headline = label ? `${label} — ${name}` : name;
  const description = String(item?.description || '').replace(/\s+/g, ' ').trim();
  const blurb = description.length > 180 ? `${description.slice(0, 177).trim()}…` : description;
  return [headline, blurb, 'Front Range Pool Hub shop'].filter(Boolean).join('\n');
}

/** Public link for the item. Opens the cue, and carries the name, description, and photo for Facebook. */
export function shareItemUrl(item) {
  return consignmentFacebookTarget(item?.item_number);
}

/** Public page for one item. The file carries the name, description, and photo. */
export function consignmentFacebookTarget(itemNumber) {
  return `${SHOP_PUBLIC_ORIGIN}/item-share/${encodeURIComponent(String(itemNumber || ''))}.html`;
}

/** Words plus the item link, ready to paste into the Facebook message box. */
export function shareItemPost(item) {
  return `${shareItemText(item)}\n${shareItemUrl(item)}`;
}

/** Facebook's share page, with the item page filled in. The person still taps Post. */
export function facebookShareUrl(itemNumber) {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(consignmentFacebookTarget(itemNumber))}`;
}
