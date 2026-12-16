import React, { useCallback, useState } from 'react';
import ConsignmentShareModal from './ConsignmentShareModal.jsx';
import './consignment-share.css';

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path fill="currentColor" d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7a3.3 3.3 0 0 0 0-1.39l7.05-4.11A2.99 2.99 0 1 0 15 5c0 .17.02.33.05.49L8 9.6a3 3 0 1 0 0 4.8l7.12 4.16c-.03.16-.05.32-.05.48a3 3 0 1 0 3-2.96z" />
    </svg>
  );
}

/** Opens the share window for one shop item. */
export default function ConsignmentShareButton({ item }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  if (!item?.item_number) return null;
  return (
    <>
      <button type="button" className="cs-share" onClick={() => setOpen(true)}>
        <ShareIcon />
        <span>Share</span>
      </button>
      {open ? <ConsignmentShareModal item={item} onClose={close} /> : null}
    </>
  );
}
