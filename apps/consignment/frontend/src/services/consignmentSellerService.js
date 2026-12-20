import { supabase } from '@shared/config/supabase.js';

const MISSING = 'Run supabase-migrations/consignment-seller-portal-2026-10.sql in the Supabase SQL editor, then refresh.';

/** Items the signed-in user consigned (matched by account or seller email). */
export async function loadMyItems() {
  const { data, error } = await supabase.rpc('my_consignment_items');
  if (error) {
    const msg = error.message || '';
    if (/my_consignment_items|schema cache|does not exist/i.test(msg)) throw new Error(MISSING);
    throw new Error(msg || 'Could not load your items.');
  }
  return Array.isArray(data) ? data : [];
}

const NEXT_STEP_MISSING = 'Run supabase-migrations/consignment-seller-next-step-2026-10.sql in the Supabase SQL editor, then refresh.';

/**
 * Seller's pick after an unsold auction: 'relist' (with a reserve), 'fixed' or 'keep'.
 * Returns { started, fee?, drop_pct? } — started is true when a free relist went live right away.
 */
export async function chooseNextStep(itemId, choice, reserve = null) {
  const { data, error } = await supabase.rpc('consignment_seller_next_step', {
    p_item_id: itemId,
    p_choice: choice,
    p_reserve: reserve === '' || reserve == null ? null : Number(reserve),
  });
  if (error) {
    const msg = error.message || '';
    if (/consignment_seller_next_step|schema cache|does not exist/i.test(msg)) throw new Error(NEXT_STEP_MISSING);
    throw new Error(msg || 'Could not save your choice.');
  }
  return data || {};
}

const LISTING_EDIT_MISSING = 'Run supabase-migrations/consignment-seller-listing-edit-2026-10.sql in the Supabase SQL editor, then refresh.';

/**
 * Seller edits their own listing. changes: any of name, brand, model, condition, specs, description, photo_urls.
 * Returns { changed, fields }.
 */
export async function updateMyListing(itemId, changes) {
  const { data, error } = await supabase.rpc('consignment_seller_update_listing', {
    p_item_id: itemId,
    p_changes: changes,
  });
  if (error) {
    const msg = error.message || '';
    if (/consignment_seller_update_listing|schema cache|does not exist/i.test(msg)) throw new Error(LISTING_EDIT_MISSING);
    throw new Error(msg || 'Could not save your changes.');
  }
  return data || {};
}

const TAX_INCLUDED_MISSING = 'Run supabase-migrations/consignment-tax-included-2026-11.sql in the Supabase SQL editor, then refresh.';

/** Marks a just-submitted (pending) item's price as tax included. */
export async function setMyItemTaxIncluded(itemId, included) {
  const { error } = await supabase.rpc('consignment_seller_set_tax_included', { p_item_id: itemId, p_included: included });
  if (error) {
    const msg = error.message || '';
    if (/consignment_seller_set_tax_included|schema cache|does not exist/i.test(msg)) throw new Error(TAX_INCLUDED_MISSING);
    throw new Error(msg || 'Could not save the tax-included setting.');
  }
}

const MIN_OFFER_MISSING = 'Run supabase-migrations/consignment-min-offer-2026-12.sql in the Supabase SQL editor, then refresh.';

/** Seller sets the lowest offer buyers can send. Null clears it and goes back to half the price. */
export async function setMyMinOffer(itemId, amount) {
  const { error } = await supabase.rpc('consignment_seller_set_min_offer', {
    p_item_id: itemId,
    p_amount: amount == null || amount === '' ? null : Number(amount),
  });
  if (error) {
    const msg = error.message || '';
    if (/consignment_seller_set_min_offer|schema cache|does not exist/i.test(msg)) throw new Error(MIN_OFFER_MISSING);
    throw new Error(msg || 'Could not save the minimum offer.');
  }
}

const AUCTION_LENGTH_MISSING = 'Run supabase-migrations/consignment-auction-length-2026-11.sql in the Supabase SQL editor, then refresh.';

/** Saves the auction length (7 or 14 days) the seller picked for a just-submitted (pending) item. */
export async function setMyItemAuctionDays(itemId, days) {
  const { error } = await supabase.rpc('consignment_seller_set_auction_days', { p_item_id: itemId, p_days: Number(days) });
  if (error) {
    const msg = error.message || '';
    if (/consignment_seller_set_auction_days|schema cache|does not exist/i.test(msg)) throw new Error(AUCTION_LENGTH_MISSING);
    throw new Error(msg || 'Could not save the auction length.');
  }
}

export async function currentUserEmail() {
  const { data } = await supabase.auth.getSession();
  return data?.session?.user?.email || '';
}
