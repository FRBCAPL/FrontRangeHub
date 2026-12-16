import { CONSIGNMENT_PATH } from '../data/consignmentConstants.js';

export function isConsignmentPath(pathname) {
  const p = String(pathname || '').replace(/\/+$/, '') || '/';
  return p === CONSIGNMENT_PATH || p.startsWith(`${CONSIGNMENT_PATH}/`);
}

export const CONSIGNMENT_TAG_SHEET_PATH = `${CONSIGNMENT_PATH}/tags`;

export function isConsignmentTagSheetPath(pathname) {
  return String(pathname || '').replace(/\/+$/, '') === CONSIGNMENT_TAG_SHEET_PATH;
}

export function isConsignmentPrintPath(pathname) {
  return String(pathname || '').includes(`${CONSIGNMENT_PATH}/tag/`) || isConsignmentTagSheetPath(pathname);
}

export function consignmentTagItemNumber(pathname) {
  const match = String(pathname || '').match(/\/consignment\/tag\/([^/?#]+)/i);
  return match ? decodeURIComponent(match[1]) : '';
}

export function consignmentItemPath(itemNumber) {
  return `${CONSIGNMENT_PATH}/item/${encodeURIComponent(itemNumber)}`;
}

export function consignmentTagPath(itemNumber) {
  return `${CONSIGNMENT_PATH}/tag/${encodeURIComponent(itemNumber)}`;
}

/** Hash link works on every domain without a server rewrite. */
export function consignmentItemHref(itemNumber) {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/#${consignmentItemPath(itemNumber)}`;
}

/**
 * Link meant to be pasted or posted. The item id is in the query string, which Facebook keeps.
 * index.html turns ?csitem= into the hash route before the app loads.
 */
export function consignmentShareHref(itemNumber, origin = '') {
  const base = origin || (typeof window !== 'undefined' ? window.location.origin : '');
  return `${base}/?csitem=${encodeURIComponent(String(itemNumber || ''))}`;
}

export function consignmentShopHref() {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/#${CONSIGNMENT_PATH}`;
}
