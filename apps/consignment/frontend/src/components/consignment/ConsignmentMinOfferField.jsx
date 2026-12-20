import React from 'react';
import { formatDollars } from '../../utils/consignmentMoney.js';
import { offerHalf } from '../../utils/consignmentOfferMath.js';

/** Asking price the minimum is checked against: shop price, or the auction opening bid. */
export function minOfferAsking(item, shopPrice = null) {
  if (item?.sale_method === 'auction') {
    const open = item.auction?.opening_bid;
    return open == null || open === '' ? null : Number(open);
  }
  const price = shopPrice ?? item?.selling_price;
  return price == null || price === '' ? null : Number(price);
}

/** Blank means half the asking price. Amounts are before tax, same as offers. */
export default function ConsignmentMinOfferField({ id, value, onChange, asking, auction = false }) {
  const half = offerHalf(asking);
  return (
    <div className="cs-field">
      <label htmlFor={id}>Minimum offer ($, before tax)</label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        step="0.01"
        min="0"
        value={value}
        onChange={onChange}
        placeholder={half ? `Blank uses ${formatDollars(half)}` : 'Optional'}
      />
      <p className="cs-hint">
        {half
          ? `Leave blank and offers start at ${formatDollars(half)}, half the ${auction ? 'opening bid' : 'shop price'}. A higher minimum must stay below ${formatDollars(asking)}. Buyers see this floor. Offers already waiting stay open.`
          : `Leave blank and offers start at half the ${auction ? 'opening bid' : 'shop price'} once that price is set.`}
      </p>
    </div>
  );
}
