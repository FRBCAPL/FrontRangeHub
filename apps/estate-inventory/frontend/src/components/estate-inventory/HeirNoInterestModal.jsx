import React from 'react';
import { createPortal } from 'react-dom';
import { saleAuctionCopy } from '@shared/utils/estateSaleAuctionCopy.js';
import useBackClose from '@shared/hooks/useBackClose.js';

/**
 * Confirm heir “no interest / approve for sale” without a browser alert.
 * Portaled above room browse when opened from a room’s item list.
 */
const HeirNoInterestModal = ({ open, itemName, onClose, onConfirm, busy }) => {
  useBackClose(open, onClose, { onBackRequest: busy ? () => {} : undefined });

  if (!open) return null;

  const modal = (
    <div className="estate-inventory ei-modal-portal">
      <div
        className="ei-modal-backdrop ei-heir-stack-backdrop"
        role="presentation"
        onClick={() => {
          if (!busy) onClose?.();
        }}
      >
        <div
          className="ei-modal ei-modal-settings ei-heir-stack-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ei-no-interest-title"
          onClick={(ev) => ev.stopPropagation()}
          style={{ height: 'auto', maxHeight: 'min(88vh, 88dvh)' }}
        >
          <div className="ei-modal-head">
            <h3 id="ei-no-interest-title">{saleAuctionCopy.releaseTitle}</h3>
            <button
              type="button"
              className="ei-modal-close"
              onClick={onClose}
              aria-label="Close"
              disabled={busy}
            >
              ×
            </button>
          </div>
          <div className="ei-modal-body">
            <p className="ei-settings-intro">
              {itemName ? (
                <>
                  Mark <strong>{itemName}</strong> as no interest and approve it for the sale
                  inventory?
                </>
              ) : (
                'Mark this item as no interest and approve it for the sale inventory?'
              )}
            </p>
            <p className="ei-settings-hint" style={{ marginTop: '0.65rem' }}>
              This means you do not wish to retain it for personal use and authorize the estate to
              list it for sale to help cover estate expenses.
            </p>
            <p className="ei-settings-hint" style={{ marginTop: '0.45rem' }}>
              It joins the sale inventory only after all named heirs also approve. Unclaimed items may
              still be added after the probate end date.
            </p>
          </div>
          <div className="ei-modal-foot ei-btn-row">
            <button type="button" className="ei-btn ei-btn-secondary" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="button" className="ei-btn" onClick={onConfirm} disabled={busy}>
              {busy ? 'Saving…' : 'Confirm'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modal, document.body);
  }
  return modal;
};

export default HeirNoInterestModal;
