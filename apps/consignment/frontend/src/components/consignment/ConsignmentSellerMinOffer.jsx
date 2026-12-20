import React, { useState } from 'react';
import { setMyMinOffer } from '../../services/consignmentSellerService.js';
import { formatDollars } from '../../utils/consignmentMoney.js';
import { minOfferProblem, offerMinimum } from '../../utils/consignmentOfferMath.js';
import { listingEditState } from './ConsignmentMyListingDetails.jsx';
import ConsignmentMinOfferField, { minOfferAsking } from './ConsignmentMinOfferField.jsx';

/** My items: seller sets the lowest offer buyers can send. Hidden until the database column exists. */
export default function ConsignmentSellerMinOffer({ item, onSaved }) {
  const [value, setValue] = useState(item.min_offer_price == null ? '' : String(item.min_offer_price));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  if (!('min_offer_price' in item)) return null;
  if (!['pending', 'available'].includes(item.status)) return null;
  if (listingEditState(item) === 'locked') return null;

  const asking = minOfferAsking(item);
  const auction = item.sale_method === 'auction';
  const floor = offerMinimum(asking, item.min_offer_price);

  const save = async (e) => {
    e.preventDefault();
    const problem = minOfferProblem(value, asking);
    if (problem) { setError(problem); return; }
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      const raw = String(value).trim();
      await setMyMinOffer(item.id, raw === '' ? null : raw);
      setSaved(true);
      onSaved?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="cs-min-offer" onSubmit={save}>
      <ConsignmentMinOfferField
        id={`cs-min-offer-${item.id}`}
        value={value}
        onChange={(e) => { setValue(e.target.value); setError(''); setSaved(false); }}
        asking={asking}
        auction={auction}
      />
      {asking ? <p className="cs-meta">Buyers can offer from {formatDollars(floor)}.</p> : null}
      {saved ? <p className="cs-desc-saved">Saved. New offers use this minimum.</p> : null}
      {error ? <p className="cs-error" role="alert">{error}</p> : null}
      <button className="cs-btn-secondary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save minimum offer'}</button>
    </form>
  );
}
